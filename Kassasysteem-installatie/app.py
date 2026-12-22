"""
Payment & Invoice System
------------------------
Small LAN web app for vehicle inspection / insurance payments.

- Local SQLite database (data/kassa.db)
- Web access from other computers on the network (http://<this-pc-ip>:8765)
- Paid now or pay later (open invoices, partial payments)
- 80 mm thermal receipt printing
- Email open invoices to clients (SMTP)
"""
from __future__ import annotations

import contextlib
import datetime as dt
import functools
import os
import re
import secrets
import smtplib
import socket
import sqlite3
import ssl
import tempfile
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from email.message import EmailMessage

from flask import (Flask, abort, flash, g, jsonify, redirect, render_template,
                   request, send_file, send_from_directory, session, url_for)
from markupsafe import Markup, escape
from werkzeug.security import check_password_hash, generate_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.environ.get("KASSA_DATA_DIR", os.path.join(BASE_DIR, "data"))
DB_PATH = os.path.join(DATA_DIR, "kassa.db")
os.makedirs(DATA_DIR, exist_ok=True)

CATEGORIES = ["Keuring", "Verzekering", "Overig"]

DEFAULT_SETTINGS = {
    "company_name": "Mijn Bedrijf",
    "company_address": "Paramaribo, Suriname",
    "company_phone": "",
    "company_email": "",
    "company_reg": "",            # KKF / tax number shown on receipts
    "invoice_prefix": "INV",
    "currencies": "SRD,USD,EUR",
    "default_currency": "SRD",
    "payment_methods": "Contant,PIN,Bankoverschrijving,Mobiel betalen",
    "payment_terms_days": "14",
    "bank_details": "",           # shown on open invoices / emails
    "receipt_footer": "Bedankt voor uw betaling!",
    "smtp_host": "",
    "smtp_port": "587",
    "smtp_security": "starttls",  # starttls | ssl | none
    "smtp_user": "",
    "smtp_password": "",
    "smtp_from": "",
    "email_subject": "Factuur {number} - {company}",
    "email_message": "Geachte {client},\n\nHierbij ontvangt u factuur {number}. "
                     "Het openstaande bedrag is {balance}, te betalen vóór {due_date}.\n\nMet vriendelijke groet,\n{company}",
    "cash_method": "Contant",     # betaalwijze die als kasgeld wordt geteld bij de kasafsluiting
}

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL COLLATE NOCASE,
    password_hash TEXT NOT NULL, full_name TEXT, role TEXT NOT NULL DEFAULT 'cashier',
    active INTEGER NOT NULL DEFAULT 1, created_at TEXT);
CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT, email TEXT, address TEXT,
    id_number TEXT, notes TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS vehicles (
    id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES clients(id),
    plate TEXT NOT NULL, make TEXT, model TEXT, year TEXT, chassis TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL,
    price_cents INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY, number TEXT UNIQUE NOT NULL,
    client_id INTEGER NOT NULL REFERENCES clients(id), vehicle_id INTEGER REFERENCES vehicles(id),
    date TEXT NOT NULL, due_date TEXT, currency TEXT NOT NULL, total_cents INTEGER NOT NULL,
    reference TEXT, notes TEXT, status TEXT NOT NULL DEFAULT 'active', void_reason TEXT,
    created_by INTEGER REFERENCES users(id), created_at TEXT, emailed_at TEXT);
CREATE TABLE IF NOT EXISTS invoice_items (
    id INTEGER PRIMARY KEY, invoice_id INTEGER NOT NULL REFERENCES invoices(id),
    category TEXT, description TEXT NOT NULL, qty REAL NOT NULL DEFAULT 1,
    unit_cents INTEGER NOT NULL, line_cents INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY, invoice_id INTEGER NOT NULL REFERENCES invoices(id),
    date TEXT NOT NULL, amount_cents INTEGER NOT NULL, method TEXT NOT NULL, reference TEXT,
    received_by INTEGER REFERENCES users(id), created_at TEXT);
CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY, ts TEXT NOT NULL, user TEXT, action TEXT NOT NULL, details TEXT);
CREATE INDEX IF NOT EXISTS ix_inv_client ON invoices(client_id);
CREATE INDEX IF NOT EXISTS ix_inv_date ON invoices(date);
CREATE INDEX IF NOT EXISTS ix_pay_inv ON payments(invoice_id);
CREATE INDEX IF NOT EXISTS ix_pay_date ON payments(date);
CREATE INDEX IF NOT EXISTS ix_veh_client ON vehicles(client_id);
CREATE INDEX IF NOT EXISTS ix_veh_plate ON vehicles(plate);
CREATE TABLE IF NOT EXISTS day_closings (
    id INTEGER PRIMARY KEY, date TEXT NOT NULL, currency TEXT NOT NULL,
    user_id INTEGER NOT NULL DEFAULT 0,          -- 0 = alle kassiers samen
    opening_float_cents INTEGER NOT NULL DEFAULT 0, notes TEXT,
    total_diff_cents INTEGER NOT NULL DEFAULT 0,
    closed_by INTEGER REFERENCES users(id), created_at TEXT, updated_at TEXT,
    UNIQUE(date, currency, user_id));
CREATE TABLE IF NOT EXISTS day_closing_lines (
    id INTEGER PRIMARY KEY, closing_id INTEGER NOT NULL REFERENCES day_closings(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,                          -- 'method' (geld) of 'category' (keuring/verzekering)
    name TEXT NOT NULL, expected_cents INTEGER NOT NULL DEFAULT 0, actual_cents INTEGER,
    expected_count INTEGER, actual_count INTEGER);
"""

app = Flask(__name__)
app.config.update(
    PERMANENT_SESSION_LIFETIME=dt.timedelta(hours=12),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
)


# ---------------------------------------------------------------- database
def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=15, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db() -> None:
    conn = connect()
    conn.execute("PRAGMA journal_mode=WAL")
    conn.executescript(SCHEMA)
    for k, v in DEFAULT_SETTINGS.items():
        conn.execute("INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)", (k, v))
    conn.execute("INSERT OR IGNORE INTO settings(key, value) VALUES ('secret_key', ?)",
                 (secrets.token_hex(32),))
    if conn.execute("SELECT COUNT(*) FROM services").fetchone()[0] == 0:
        conn.executemany(
            "INSERT INTO services(name, category, price_cents) VALUES (?, ?, 0)",
            [("Keuring personenauto", "Keuring"),
             ("Herkeuring", "Keuring"),
             ("Verzekeringspremie WA", "Verzekering"),
             ("Verzekeringspremie all risk (casco)", "Verzekering")])
    for old, new in (("Inspection", "Keuring"), ("Insurance", "Verzekering"), ("Other", "Overig")):
        conn.execute("UPDATE services SET category=? WHERE category=?", (new, old))
        conn.execute("UPDATE invoice_items SET category=? WHERE category=?", (new, old))
    app.secret_key = conn.execute(
        "SELECT value FROM settings WHERE key='secret_key'").fetchone()[0]
    conn.close()


def db() -> sqlite3.Connection:
    if "db" not in g:
        g.db = connect()
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def q(sql, args=(), one=False):
    cur = db().execute(sql, args)
    rows = cur.fetchall()
    return (rows[0] if rows else None) if one else rows


@contextlib.contextmanager
def tx():
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        yield conn
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise


def settings() -> dict:
    if "settings" not in g:
        g.settings = {r["key"]: r["value"] for r in q("SELECT key, value FROM settings")}
    return g.settings


def audit(action: str, details: str = "") -> None:
    user = g.user["username"] if g.get("user") else None
    db().execute("INSERT INTO audit_log(ts, user, action, details) VALUES (?, ?, ?, ?)",
                 (now(), user, action, details))


# ---------------------------------------------------------------- helpers
def now() -> str:
    return dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def today() -> str:
    return dt.date.today().isoformat()


def parse_money(s: str | None) -> int:
    """Parse '1,234.56', '1.234,56', '1234,5' or '1234' into cents."""
    s = (s or "").strip().replace(" ", "").replace("\u00a0", "")
    if not s:
        return 0
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "," in s:
        s = s.replace(",", ".") if re.fullmatch(r"-?\d+,\d{1,2}", s) else s.replace(",", "")
    elif re.fullmatch(r"-?\d{1,3}(\.\d{3})+", s):
        s = s.replace(".", "")  # Nederlandse duizendtallen: 3.250 = 3250
    try:
        return int((Decimal(s) * 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))
    except InvalidOperation:
        raise ValueError(f"Ongeldig bedrag: {s}")


def parse_qty(s: str | None) -> float:
    try:
        v = float((s or "1").replace(",", "."))
    except ValueError:
        raise ValueError(f"Ongeldig aantal: {s}")
    if v <= 0:
        raise ValueError("Aantal moet groter zijn dan 0")
    return v


def fmt_money(cents, currency: str | None = None) -> str:
    cents = int(cents or 0)
    sign = "-" if cents < 0 else ""
    txt = sign + f"{abs(cents) / 100:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"{currency} {txt}" if currency else txt


def money_input(cents) -> str:
    return f"{int(cents or 0) / 100:.2f}".replace(".", ",")


def norm_plate(p: str) -> str:
    return re.sub(r"[\s\-]", "", (p or "").upper())


def split_list(value: str) -> list[str]:
    return [x.strip() for x in (value or "").split(",") if x.strip()]


INV_SQL = """
SELECT * FROM (
  SELECT i.*, c.name AS client_name, c.phone AS client_phone, c.email AS client_email,
         c.address AS client_address, c.id_number AS client_id_number,
         v.plate, v.make, v.model, v.year AS vyear, v.chassis,
         u.full_name AS created_by_name, u.username AS created_by_user,
         COALESCE((SELECT SUM(p.amount_cents) FROM payments p WHERE p.invoice_id = i.id), 0)
             AS paid_cents
  FROM invoices i
  JOIN clients c ON c.id = i.client_id
  LEFT JOIN vehicles v ON v.id = i.vehicle_id
  LEFT JOIN users u ON u.id = i.created_by
) t
"""

STATUS_SQL = {
    "open": "status='active' AND paid_cents < total_cents",
    "overdue": "status='active' AND paid_cents < total_cents AND due_date < date('now','localtime')",
    "paid": "status='active' AND paid_cents >= total_cents",
    "void": "status='void'",
}


def enrich(row) -> dict:
    inv = dict(row)
    inv["balance_cents"] = inv["total_cents"] - inv["paid_cents"]
    if inv["status"] == "void":
        st = "void"
    elif inv["paid_cents"] >= inv["total_cents"]:
        st = "paid"
    elif inv["due_date"] and inv["due_date"] < today():
        st = "overdue"
    elif inv["paid_cents"] > 0:
        st = "partial"
    else:
        st = "open"
    inv["pstatus"] = st
    return inv


def get_invoice(inv_id: int) -> dict:
    row = q(INV_SQL + " WHERE id = ?", (inv_id,), one=True)
    if not row:
        abort(404)
    return enrich(row)


def invoice_details(inv_id: int):
    inv = get_invoice(inv_id)
    items = q("SELECT * FROM invoice_items WHERE invoice_id=? ORDER BY id", (inv_id,))
    payments = q("""SELECT p.*, u.full_name AS user_name, u.username FROM payments p
                    LEFT JOIN users u ON u.id = p.received_by
                    WHERE invoice_id=? ORDER BY p.id""", (inv_id,))
    return inv, items, payments


def next_invoice_number(conn, date_str: str) -> str:
    year = date_str[:4]
    key = f"seq_{year}"
    row = conn.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
    seq = int(row["value"]) + 1 if row else 1
    conn.execute("INSERT OR REPLACE INTO settings(key, value) VALUES (?, ?)", (key, str(seq)))
    prefix = settings().get("invoice_prefix") or "INV"
    return f"{prefix}-{year}-{seq:05d}"


# ---------------------------------------------------------------- auth / csrf
def csrf_token() -> str:
    if "_csrf" not in session:
        session["_csrf"] = secrets.token_hex(16)
    return session["_csrf"]


def csrf_field() -> Markup:
    return Markup(f'<input type="hidden" name="_csrf" value="{csrf_token()}">')


@app.before_request
def load_user():
    g.user = None
    uid = session.get("uid")
    if uid:
        g.user = q("SELECT * FROM users WHERE id=? AND active=1", (uid,), one=True)
    ep = request.endpoint or ""
    if ep == "static":
        return None
    if request.method == "POST":
        sent, expected = request.form.get("_csrf") or "", session.get("_csrf") or ""
        if not expected or not secrets.compare_digest(sent, expected):
            abort(400, "Het formulier is verlopen. Ga terug, vernieuw de pagina en probeer opnieuw.")
    if not q("SELECT 1 FROM users LIMIT 1", one=True):
        return None if ep == "setup" else redirect(url_for("setup"))
    if g.user is None and ep not in ("login", "setup"):
        return redirect(url_for("login", next=request.full_path))
    return None


def admin_required(fn):
    @functools.wraps(fn)
    def wrapper(*a, **kw):
        if not g.user or g.user["role"] != "admin":
            abort(403)
        return fn(*a, **kw)
    return wrapper


@app.context_processor
def inject():
    return {
        "S": settings(),
        "current_user": g.get("user"),
        "csrf": csrf_field,
        "money": fmt_money,
        "money_input": money_input,
        "today": today(),
        "CATEGORIES": CATEGORIES,
        "css_version": int(os.path.getmtime(os.path.join(BASE_DIR, "static", "style.css"))),
    }


@app.template_filter("datefmt")
def datefmt(value):
    if not value:
        return ""
    try:
        return dt.date.fromisoformat(value[:10]).strftime("%d-%m-%Y")
    except ValueError:
        return value


STATUS_LABELS = {"paid": "Betaald", "open": "Open", "partial": "Deels betaald",
                 "overdue": "Te laat", "void": "Geannuleerd"}


@app.template_filter("diff")
def diff_filter(cents, currency=None):
    """Geldverschil: negatief = tekort, positief = te veel (over)."""
    if cents is None:
        return Markup('<span class="muted">–</span>')
    if cents == 0:
        return Markup('<span class="badge b-paid">Klopt</span>')
    word, cls = ("Tekort", "b-overdue") if cents < 0 else ("Over", "b-partial")
    return Markup(f'<span class="badge {cls}">{word} {escape(fmt_money(abs(cents), currency))}</span>')


@app.template_filter("catdiff")
def catdiff_filter(cents, currency=None):
    """Verschil tussen wat keuring/verzekeraar meldt en wat het systeem heeft gefactureerd."""
    if cents is None:
        return Markup('<span class="muted">–</span>')
    if cents == 0:
        return Markup('<span class="badge b-paid">Klopt</span>')
    sign = "+" if cents > 0 else "-"
    return Markup(f'<span class="badge b-overdue">Verschil {sign}{escape(fmt_money(abs(cents), currency))}</span>')


@app.template_filter("badge")
def badge(status):
    return Markup(f'<span class="badge b-{status}">{STATUS_LABELS.get(status, status)}</span>')


@app.route("/setup", methods=["GET", "POST"])
def setup():
    if q("SELECT 1 FROM users LIMIT 1", one=True):
        return redirect(url_for("login"))
    if request.method == "POST":
        f = request.form
        username = f.get("username", "").strip()
        pw = f.get("password", "")
        if len(username) < 3 or len(pw) < 6:
            flash("Gebruikersnaam minimaal 3 tekens en wachtwoord minimaal 6 tekens.", "error")
        elif pw != f.get("password2"):
            flash("Wachtwoorden zijn niet gelijk.", "error")
        else:
            with tx() as conn:
                cur = conn.execute(
                    "INSERT INTO users(username, password_hash, full_name, role, created_at) "
                    "VALUES (?, ?, ?, 'admin', ?)",
                    (username, generate_password_hash(pw), f.get("full_name", "").strip(), now()))
                if f.get("company_name", "").strip():
                    conn.execute("UPDATE settings SET value=? WHERE key='company_name'",
                                 (f["company_name"].strip(),))
            session.clear()
            session.permanent = True
            session["uid"] = cur.lastrowid
            flash("Welkom! Vul eerst uw bedrijfsgegevens, prijzen en e-mailinstellingen in.", "ok")
            return redirect(url_for("settings_page"))
    return render_template("setup.html")


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        user = q("SELECT * FROM users WHERE username=? AND active=1",
                 (request.form.get("username", "").strip(),), one=True)
        if user and check_password_hash(user["password_hash"], request.form.get("password", "")):
            session.clear()
            session.permanent = True
            session["uid"] = user["id"]
            nxt = request.args.get("next") or ""
            return redirect(nxt if nxt.startswith("/") and not nxt.startswith("//")
                            else url_for("dashboard"))
        flash("Verkeerde gebruikersnaam of wachtwoord.", "error")
    return render_template("login.html")


@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("login"))


@app.route("/account", methods=["GET", "POST"])
def account():
    if request.method == "POST":
        f = request.form
        if not check_password_hash(g.user["password_hash"], f.get("current", "")):
            flash("Huidig wachtwoord is onjuist.", "error")
        elif len(f.get("new", "")) < 6 or f.get("new") != f.get("new2"):
            flash("Nieuw wachtwoord moet minimaal 6 tekens zijn en beide velden moeten gelijk zijn.", "error")
        else:
            db().execute("UPDATE users SET password_hash=? WHERE id=?",
                         (generate_password_hash(f["new"]), g.user["id"]))
            flash("Wachtwoord gewijzigd.", "ok")
            return redirect(url_for("dashboard"))
    return render_template("account.html")


# ---------------------------------------------------------------- dashboard
@app.route("/")
def dashboard():
    t = today()
    received = q("""SELECT i.currency, p.method, SUM(p.amount_cents) AS total, COUNT(*) AS n
                    FROM payments p JOIN invoices i ON i.id = p.invoice_id
                    WHERE p.date = ? GROUP BY i.currency, p.method
                    ORDER BY i.currency, p.method""", (t,))
    received_tot = q("""SELECT i.currency, SUM(p.amount_cents) AS total FROM payments p
                        JOIN invoices i ON i.id = p.invoice_id WHERE p.date = ?
                        GROUP BY i.currency""", (t,))
    outstanding = q(f"""SELECT currency, COUNT(*) AS n, SUM(total_cents - paid_cents) AS total
                        FROM ({INV_SQL}) x WHERE {STATUS_SQL['open']} GROUP BY currency""")
    overdue = [enrich(r) for r in q(INV_SQL + f" WHERE {STATUS_SQL['overdue']} "
                                    "ORDER BY due_date LIMIT 15")]
    recent = [enrich(r) for r in q(INV_SQL + " ORDER BY id DESC LIMIT 12")]
    return render_template("dashboard.html", received=received, received_tot=received_tot,
                           outstanding=outstanding, overdue=overdue, recent=recent)


# ---------------------------------------------------------------- clients
@app.route("/clients")
def clients():
    s = request.args.get("q", "").strip()
    sql = """SELECT c.*,
               (SELECT GROUP_CONCAT(plate, ', ') FROM vehicles v WHERE v.client_id=c.id) AS plates,
               (SELECT COUNT(*) FROM invoices i WHERE i.client_id=c.id AND i.status='active') AS n_inv
             FROM clients c"""
    args: tuple = ()
    if s:
        like = f"%{s}%"
        sql += """ WHERE c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ? OR c.id_number LIKE ?
                   OR c.id IN (SELECT client_id FROM vehicles WHERE REPLACE(REPLACE(UPPER(plate),'-',''),' ','') LIKE ?)"""
        args = (like, like, like, like, f"%{norm_plate(s)}%")
    sql += " ORDER BY c.name LIMIT 300"
    return render_template("clients.html", clients=q(sql, args), search=s)


def client_from_form(f) -> dict:
    return {k: f.get(k, "").strip() for k in
            ("name", "phone", "email", "address", "id_number", "notes")}


@app.route("/clients/new", methods=["GET", "POST"])
def client_new():
    if request.method == "POST":
        c = client_from_form(request.form)
        if not c["name"]:
            flash("Naam is verplicht.", "error")
            return render_template("client_form.html", c=c)
        cur = db().execute(
            "INSERT INTO clients(name, phone, email, address, id_number, notes, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (c["name"], c["phone"], c["email"], c["address"], c["id_number"], c["notes"], now()))
        flash("Klant toegevoegd.", "ok")
        return redirect(url_for("client_view", cid=cur.lastrowid))
    return render_template("client_form.html", c={})


@app.route("/clients/<int:cid>")
def client_view(cid):
    c = q("SELECT * FROM clients WHERE id=?", (cid,), one=True) or abort(404)
    vehicles = q("SELECT * FROM vehicles WHERE client_id=? ORDER BY plate", (cid,))
    invoices = [enrich(r) for r in q(INV_SQL + " WHERE client_id=? ORDER BY id DESC", (cid,))]
    open_tot: dict[str, int] = {}
    for inv in invoices:
        if inv["pstatus"] in ("open", "partial", "overdue"):
            open_tot[inv["currency"]] = open_tot.get(inv["currency"], 0) + inv["balance_cents"]
    return render_template("client_view.html", c=c, vehicles=vehicles, invoices=invoices,
                           open_tot=open_tot)


@app.route("/clients/<int:cid>/edit", methods=["GET", "POST"])
def client_edit(cid):
    c = q("SELECT * FROM clients WHERE id=?", (cid,), one=True) or abort(404)
    if request.method == "POST":
        d = client_from_form(request.form)
        if not d["name"]:
            flash("Naam is verplicht.", "error")
            return render_template("client_form.html", c=d, edit=True)
        db().execute("UPDATE clients SET name=?, phone=?, email=?, address=?, id_number=?, notes=? "
                     "WHERE id=?", (*d.values(), cid))
        flash("Klant opgeslagen.", "ok")
        return redirect(url_for("client_view", cid=cid))
    return render_template("client_form.html", c=dict(c), edit=True)


@app.route("/clients/<int:cid>/vehicles", methods=["POST"])
def vehicle_add(cid):
    q("SELECT id FROM clients WHERE id=?", (cid,), one=True) or abort(404)
    f = request.form
    plate = f.get("plate", "").strip().upper()
    if not plate:
        flash("Kenteken is verplicht.", "error")
    else:
        db().execute("INSERT INTO vehicles(client_id, plate, make, model, year, chassis, created_at) "
                     "VALUES (?, ?, ?, ?, ?, ?, ?)",
                     (cid, plate, f.get("make", "").strip(), f.get("model", "").strip(),
                      f.get("year", "").strip(), f.get("chassis", "").strip(), now()))
        flash("Voertuig toegevoegd.", "ok")
    return redirect(url_for("client_view", cid=cid))


@app.route("/vehicles/<int:vid>/edit", methods=["GET", "POST"])
def vehicle_edit(vid):
    v = q("SELECT * FROM vehicles WHERE id=?", (vid,), one=True) or abort(404)
    if request.method == "POST":
        f = request.form
        plate = f.get("plate", "").strip().upper()
        if not plate:
            flash("Kenteken is verplicht.", "error")
        else:
            db().execute("UPDATE vehicles SET plate=?, make=?, model=?, year=?, chassis=? WHERE id=?",
                         (plate, f.get("make", "").strip(), f.get("model", "").strip(),
                          f.get("year", "").strip(), f.get("chassis", "").strip(), vid))
            flash("Voertuig opgeslagen.", "ok")
            return redirect(url_for("client_view", cid=v["client_id"]))
    return render_template("vehicle_form.html", v=v)


@app.route("/api/clients")
def api_clients():
    s = request.args.get("q", "").strip()
    if len(s) < 1:
        return jsonify([])
    like = f"%{s}%"
    rows = q("""SELECT DISTINCT c.id, c.name, c.phone, c.email FROM clients c
                LEFT JOIN vehicles v ON v.client_id = c.id
                WHERE c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ?
                   OR REPLACE(REPLACE(UPPER(v.plate),'-',''),' ','') LIKE ?
                ORDER BY c.name LIMIT 20""", (like, like, like, f"%{norm_plate(s)}%"))
    return jsonify([dict(r) for r in rows])


@app.route("/api/clients/<int:cid>/vehicles")
def api_vehicles(cid):
    rows = q("SELECT id, plate, make, model, year, chassis FROM vehicles WHERE client_id=? "
             "ORDER BY id DESC", (cid,))
    return jsonify([dict(r) for r in rows])


# ---------------------------------------------------------------- invoices
@app.route("/invoices")
def invoices():
    status = request.args.get("status", "all")
    s = request.args.get("q", "").strip()
    d_from = request.args.get("from", "")
    d_to = request.args.get("to", "")
    where, args = [], []
    if status in STATUS_SQL:
        where.append(f"({STATUS_SQL[status]})")
    if s:
        like = f"%{s}%"
        where.append("(number LIKE ? OR client_name LIKE ? OR client_phone LIKE ? OR reference LIKE ? "
                     "OR REPLACE(REPLACE(UPPER(plate),'-',''),' ','') LIKE ?)")
        args += [like, like, like, like, f"%{norm_plate(s)}%"]
    if d_from:
        where.append("date >= ?")
        args.append(d_from)
    if d_to:
        where.append("date <= ?")
        args.append(d_to)
    sql = INV_SQL + (" WHERE " + " AND ".join(where) if where else "") + " ORDER BY id DESC LIMIT 500"
    rows = [enrich(r) for r in q(sql, args)]
    totals: dict[str, list[int]] = {}
    for r in rows:
        if r["status"] != "void":
            t = totals.setdefault(r["currency"], [0, 0, 0])
            t[0] += r["total_cents"]
            t[1] += r["paid_cents"]
            t[2] += r["balance_cents"]
    return render_template("invoices.html", invoices=rows, status=status, search=s,
                           d_from=d_from, d_to=d_to, totals=totals)


@app.route("/invoices/new", methods=["GET", "POST"])
def invoice_new():
    S = settings()
    services = q("SELECT * FROM services WHERE active=1 ORDER BY category, name")
    prefill_client = None
    if request.args.get("client_id"):
        prefill_client = q("SELECT * FROM clients WHERE id=?", (request.args["client_id"],), one=True)
    form = request.form if request.method == "POST" else {}

    if request.method == "POST":
        try:
            inv_id, paid_now = create_invoice_from_form(request.form)
        except ValueError as e:
            flash(str(e), "error")
        else:
            inv = get_invoice(inv_id)
            if not paid_now and request.form.get("email_now") and inv["client_email"]:
                err = send_invoice_email(inv_id, inv["client_email"])
                flash(f"E-mailfout: {err}" if err else f"Factuur gemaild naar {inv['client_email']}.",
                      "error" if err else "ok")
            flash(f"Factuur {inv['number']} opgeslagen.", "ok")
            return redirect(url_for("invoice_view", inv_id=inv_id, print=1 if paid_now else None))

    due_default = (dt.date.today() + dt.timedelta(days=int(S.get("payment_terms_days") or 14))).isoformat()
    return render_template("invoice_new.html", services=services, form=form,
                           prefill_client=prefill_client, due_default=due_default,
                           currencies=split_list(S["currencies"]),
                           methods=split_list(S["payment_methods"]))


def create_invoice_from_form(f) -> tuple[int, bool]:
    S = settings()
    # ---- items
    cats, descs = f.getlist("item_category"), f.getlist("item_desc")
    qtys, prices = f.getlist("item_qty"), f.getlist("item_price")
    items = []
    for i, desc in enumerate(descs):
        desc = desc.strip()
        if not desc:
            continue
        qty = parse_qty(qtys[i] if i < len(qtys) else "1")
        unit = parse_money(prices[i] if i < len(prices) else "0")
        cat = cats[i] if i < len(cats) and cats[i] in CATEGORIES else "Overig"
        items.append((cat, desc, qty, unit, int(round(qty * unit))))
    if not items:
        raise ValueError("Voeg minimaal één regel (dienst) toe aan de factuur.")
    total = sum(it[4] for it in items)
    if total <= 0:
        raise ValueError("Het factuurtotaal moet groter zijn dan 0.")

    currency = f.get("currency") or S["default_currency"]
    if currency not in split_list(S["currencies"]):
        raise ValueError("Onbekende valuta.")
    date = f.get("date") or today()
    paid_now = f.get("payment_mode") == "paid"
    due_date = None if paid_now else (f.get("due_date") or date)
    pay_amount = 0
    if paid_now:
        pay_amount = parse_money(f.get("pay_amount")) or total
        if pay_amount > total:
            raise ValueError("Het betaalde bedrag is hoger dan het factuurtotaal.")
        if pay_amount < total:
            due_date = f.get("due_date") or date  # rest stays open
        method = f.get("pay_method") or "Contant"

    name = f.get("client_name", "").strip()
    phone, email = f.get("client_phone", "").strip(), f.get("client_email", "").strip()
    client_id = f.get("client_id", "").strip()
    plate = f.get("plate", "").strip().upper()

    with tx() as conn:
        # ---- client
        if client_id:
            row = conn.execute("SELECT * FROM clients WHERE id=?", (client_id,)).fetchone()
            if not row:
                raise ValueError("Gekozen klant niet gevonden.")
            client_id = row["id"]
            conn.execute("UPDATE clients SET phone=COALESCE(NULLIF(?,''), phone), "
                         "email=COALESCE(NULLIF(?,''), email) WHERE id=?", (phone, email, client_id))
        else:
            if not name:
                raise ValueError("Naam van de klant is verplicht.")
            client_id = conn.execute(
                "INSERT INTO clients(name, phone, email, address, id_number, created_at) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (name, phone, email, f.get("client_address", "").strip(),
                 f.get("client_id_number", "").strip(), now())).lastrowid
        # ---- vehicle
        vehicle_id = None
        if plate:
            vfields = [f.get(k, "").strip() for k in ("make", "model", "year", "chassis")]
            existing = None
            for v in conn.execute("SELECT * FROM vehicles WHERE client_id=?", (client_id,)):
                if norm_plate(v["plate"]) == norm_plate(plate):
                    existing = v
                    break
            if existing:
                vehicle_id = existing["id"]
                conn.execute("UPDATE vehicles SET make=COALESCE(NULLIF(?,''),make), "
                             "model=COALESCE(NULLIF(?,''),model), year=COALESCE(NULLIF(?,''),year), "
                             "chassis=COALESCE(NULLIF(?,''),chassis) WHERE id=?", (*vfields, vehicle_id))
            else:
                vehicle_id = conn.execute(
                    "INSERT INTO vehicles(client_id, plate, make, model, year, chassis, created_at) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?)", (client_id, plate, *vfields, now())).lastrowid
        # ---- invoice
        number = next_invoice_number(conn, date)
        inv_id = conn.execute(
            "INSERT INTO invoices(number, client_id, vehicle_id, date, due_date, currency, total_cents, "
            "reference, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (number, client_id, vehicle_id, date, due_date, currency, total,
             f.get("reference", "").strip(), f.get("notes", "").strip(), g.user["id"], now())).lastrowid
        conn.executemany(
            "INSERT INTO invoice_items(invoice_id, category, description, qty, unit_cents, line_cents) "
            "VALUES (?, ?, ?, ?, ?, ?)", [(inv_id, *it) for it in items])
        if paid_now and pay_amount > 0:
            conn.execute("INSERT INTO payments(invoice_id, date, amount_cents, method, reference, "
                         "received_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                         (inv_id, today(), pay_amount, method, f.get("pay_reference", "").strip(),
                          g.user["id"], now()))
        audit("invoice_create", f"{number} total {fmt_money(total, currency)}")
    return inv_id, paid_now


@app.route("/invoices/<int:inv_id>")
def invoice_view(inv_id):
    inv, items, payments = invoice_details(inv_id)
    return render_template("invoice_view.html", inv=inv, items=items, payments=payments,
                           methods=split_list(settings()["payment_methods"]),
                           autoprint=request.args.get("print"))


@app.route("/invoices/<int:inv_id>/pay", methods=["POST"])
def invoice_pay(inv_id):
    inv = get_invoice(inv_id)
    if inv["status"] == "void":
        abort(400)
    try:
        amount = parse_money(request.form.get("amount"))
    except ValueError as e:
        flash(str(e), "error")
        return redirect(url_for("invoice_view", inv_id=inv_id))
    if amount <= 0:
        flash("Vul een bedrag in.", "error")
    elif amount > inv["balance_cents"]:
        flash(f"Bedrag is hoger dan het openstaande saldo ({fmt_money(inv['balance_cents'], inv['currency'])}).",
              "error")
    else:
        with tx() as conn:
            conn.execute("INSERT INTO payments(invoice_id, date, amount_cents, method, reference, "
                         "received_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                         (inv_id, request.form.get("date") or today(), amount,
                          request.form.get("method") or "Contant", request.form.get("reference", "").strip(),
                          g.user["id"], now()))
            audit("payment_add", f"{inv['number']} {fmt_money(amount, inv['currency'])}")
        flash(f"Betaling van {fmt_money(amount, inv['currency'])} geregistreerd.", "ok")
        return redirect(url_for("invoice_view", inv_id=inv_id, print=1))
    return redirect(url_for("invoice_view", inv_id=inv_id))


@app.route("/payments/<int:pid>/delete", methods=["POST"])
@admin_required
def payment_delete(pid):
    p = q("SELECT p.*, i.number, i.currency FROM payments p JOIN invoices i ON i.id=p.invoice_id "
          "WHERE p.id=?", (pid,), one=True) or abort(404)
    with tx() as conn:
        conn.execute("DELETE FROM payments WHERE id=?", (pid,))
        audit("payment_delete", f"{p['number']} {fmt_money(p['amount_cents'], p['currency'])} "
                                f"{p['method']} of {p['date']} - reason: {request.form.get('reason', '')}")
    flash("Betaling verwijderd.", "ok")
    return redirect(url_for("invoice_view", inv_id=p["invoice_id"]))


@app.route("/invoices/<int:inv_id>/void", methods=["POST"])
@admin_required
def invoice_void(inv_id):
    inv = get_invoice(inv_id)
    if inv["paid_cents"] != 0:
        flash("Verwijder eerst de betalingen voordat u deze factuur annuleert.", "error")
    else:
        with tx() as conn:
            conn.execute("UPDATE invoices SET status='void', void_reason=? WHERE id=?",
                         (request.form.get("reason", "").strip(), inv_id))
            audit("invoice_void", f"{inv['number']} - {request.form.get('reason', '')}")
        flash(f"Factuur {inv['number']} is geannuleerd.", "ok")
    return redirect(url_for("invoice_view", inv_id=inv_id))


@app.route("/invoices/<int:inv_id>/receipt")
def invoice_receipt(inv_id):
    inv, items, payments = invoice_details(inv_id)
    return render_template("receipt.html", inv=inv, items=items, payments=payments,
                           printed_at=now(), autoprint=request.args.get("autoprint"))


@app.route("/invoices/<int:inv_id>/print")
def invoice_print(inv_id):
    inv, items, payments = invoice_details(inv_id)
    return render_template("invoice_a4.html", inv=inv, items=items, payments=payments)


@app.route("/invoices/<int:inv_id>/email", methods=["POST"])
def invoice_email(inv_id):
    to = request.form.get("to", "").strip()
    if not to:
        flash("Vul een e-mailadres in.", "error")
    else:
        err = send_invoice_email(inv_id, to)
        flash(f"E-mailfout: {err}" if err else f"Factuur gemaild naar {to}.", "error" if err else "ok")
    return redirect(url_for("invoice_view", inv_id=inv_id))


# ---------------------------------------------------------------- email
def smtp_send(msg: EmailMessage) -> None:
    S = settings()
    host, port = S.get("smtp_host"), int(S.get("smtp_port") or 587)
    if not host:
        raise RuntimeError("E-mail (SMTP) is niet ingesteld. Een beheerder kan dit doen onder Instellingen.")
    sec = S.get("smtp_security", "starttls")
    ctx = ssl.create_default_context()
    if sec == "ssl":
        server = smtplib.SMTP_SSL(host, port, context=ctx, timeout=30)
    else:
        server = smtplib.SMTP(host, port, timeout=30)
        if sec == "starttls":
            server.starttls(context=ctx)
    try:
        if S.get("smtp_user"):
            server.login(S["smtp_user"], S.get("smtp_password", ""))
        server.send_message(msg)
    finally:
        server.quit()


def send_invoice_email(inv_id: int, to: str) -> str | None:
    """Returns None on success, otherwise an error message."""
    S = settings()
    inv, items, payments = invoice_details(inv_id)
    fields = {
        "number": inv["number"], "company": S["company_name"], "client": inv["client_name"],
        "total": fmt_money(inv["total_cents"], inv["currency"]),
        "balance": fmt_money(inv["balance_cents"], inv["currency"]),
        "due_date": datefmt(inv["due_date"]) or "-",
    }
    try:
        subject = S["email_subject"].format(**fields)
        intro = S["email_message"].format(**fields)
    except (KeyError, ValueError, IndexError):
        subject = f"Factuur {inv['number']} - {S['company_name']}"
        intro = ""
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = S.get("smtp_from") or S.get("smtp_user") or S.get("company_email")
    msg["To"] = to
    if S.get("company_email"):
        msg["Reply-To"] = S["company_email"]
    lines = [intro, "", f"Factuur: {inv['number']}   Datum: {datefmt(inv['date'])}"]
    if inv["plate"]:
        lines.append(f"Voertuig: {inv['plate']} {inv['make'] or ''} {inv['model'] or ''}")
    lines += [f"- {it['description']}: {fmt_money(it['line_cents'], inv['currency'])}" for it in items]
    lines += ["", f"Totaal: {fields['total']}", f"Betaald: {fmt_money(inv['paid_cents'], inv['currency'])}",
              f"Openstaand: {fields['balance']}"]
    if S.get("bank_details"):
        lines += ["", "Betaalgegevens:", S["bank_details"]]
    msg.set_content("\n".join(lines))
    msg.add_alternative(render_template("email_invoice.html", inv=inv, items=items,
                                        payments=payments, intro=intro), subtype="html")
    try:
        smtp_send(msg)
    except Exception as e:  # noqa: BLE001 - show any SMTP problem to the user
        return str(e) or e.__class__.__name__
    db().execute("UPDATE invoices SET emailed_at=? WHERE id=?", (now(), inv_id))
    audit("invoice_email", f"{inv['number']} to {to}")
    return None


# ---------------------------------------------------------------- reports
def report_data(d_from: str, d_to: str) -> dict:
    payments = q("""SELECT p.*, i.number, i.currency, c.name AS client_name, v.plate,
                           u.full_name AS user_name, u.username
                    FROM payments p JOIN invoices i ON i.id = p.invoice_id
                    JOIN clients c ON c.id = i.client_id
                    LEFT JOIN vehicles v ON v.id = i.vehicle_id
                    LEFT JOIN users u ON u.id = p.received_by
                    WHERE p.date BETWEEN ? AND ? ORDER BY p.date, p.id""", (d_from, d_to))
    by_method = q("""SELECT i.currency, p.method, COUNT(*) AS n, SUM(p.amount_cents) AS total
                     FROM payments p JOIN invoices i ON i.id = p.invoice_id
                     WHERE p.date BETWEEN ? AND ? GROUP BY i.currency, p.method
                     ORDER BY i.currency, p.method""", (d_from, d_to))
    by_currency = q("""SELECT i.currency, COUNT(*) AS n, SUM(p.amount_cents) AS total
                       FROM payments p JOIN invoices i ON i.id = p.invoice_id
                       WHERE p.date BETWEEN ? AND ? GROUP BY i.currency""", (d_from, d_to))
    by_user = q("""SELECT COALESCE(u.full_name, u.username) AS who, i.currency, COUNT(*) AS n,
                          SUM(p.amount_cents) AS total
                   FROM payments p JOIN invoices i ON i.id = p.invoice_id
                   LEFT JOIN users u ON u.id = p.received_by
                   WHERE p.date BETWEEN ? AND ? GROUP BY who, i.currency ORDER BY who""",
                (d_from, d_to))
    by_category = q("""SELECT ii.category, i.currency, COUNT(DISTINCT i.id) AS n,
                              SUM(ii.line_cents) AS total
                       FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
                       WHERE i.status='active' AND i.date BETWEEN ? AND ?
                       GROUP BY ii.category, i.currency ORDER BY ii.category""", (d_from, d_to))
    outstanding = q(f"""SELECT currency, COUNT(*) AS n, SUM(total_cents - paid_cents) AS total
                        FROM ({INV_SQL}) x WHERE {STATUS_SQL['open']} GROUP BY currency""")
    return dict(payments=payments, by_method=by_method, by_currency=by_currency, by_user=by_user,
                by_category=by_category, outstanding=outstanding, d_from=d_from, d_to=d_to)


@app.route("/reports")
def reports():
    d_from = request.args.get("from") or today()
    d_to = request.args.get("to") or d_from
    return render_template("reports.html", **report_data(d_from, d_to))


@app.route("/reports/print")
def reports_print():
    d_from = request.args.get("from") or today()
    d_to = request.args.get("to") or d_from
    return render_template("report_receipt.html", printed_at=now(), **report_data(d_from, d_to))


# ---------------------------------------------------------------- beheerpaneel
def by_currency(rows) -> dict:
    return {r["currency"]: dict(r) for r in rows}


@app.route("/beheer")
@admin_required
def admin_panel():
    d_from = request.args.get("from") or dt.date.today().replace(day=1).isoformat()
    d_to = request.args.get("to") or today()
    invoiced = by_currency(q("""SELECT currency, COUNT(*) AS n, SUM(total_cents) AS total FROM invoices
                                WHERE status='active' AND date BETWEEN ? AND ? GROUP BY currency""", (d_from, d_to)))
    received = by_currency(q("""SELECT i.currency, COUNT(*) AS n, SUM(p.amount_cents) AS total
                                FROM payments p JOIN invoices i ON i.id = p.invoice_id
                                WHERE p.date BETWEEN ? AND ? GROUP BY i.currency""", (d_from, d_to)))
    period_open = by_currency(q(f"""SELECT currency, COUNT(*) AS n, SUM(total_cents - paid_cents) AS total
                                    FROM ({INV_SQL}) x WHERE {STATUS_SQL['open']} AND date BETWEEN ? AND ?
                                    GROUP BY currency""", (d_from, d_to)))
    open_now = by_currency(q(f"""SELECT currency, COUNT(*) AS n, SUM(total_cents - paid_cents) AS total
                                 FROM ({INV_SQL}) x WHERE {STATUS_SQL['open']} GROUP BY currency"""))
    overdue = by_currency(q(f"""SELECT currency, COUNT(*) AS n, SUM(total_cents - paid_cents) AS total
                                FROM ({INV_SQL}) x WHERE {STATUS_SQL['overdue']} GROUP BY currency"""))
    currencies = sorted(set(invoiced) | set(received) | set(open_now)) or [settings()["default_currency"]]
    empty = {"n": 0, "total": 0}
    summary = [dict(currency=c, invoiced=invoiced.get(c, empty), received=received.get(c, empty),
                    period_open=period_open.get(c, empty), open_now=open_now.get(c, empty),
                    overdue=overdue.get(c, empty)) for c in currencies]

    since = (dt.date.today().replace(day=1) - dt.timedelta(days=335)).replace(day=1).isoformat()
    months: dict = {}
    for r in q("""SELECT substr(date,1,7) AS m, currency, SUM(total_cents) AS total FROM invoices
                  WHERE status='active' AND date >= ? GROUP BY m, currency""", (since,)):
        months.setdefault((r["m"], r["currency"]), [0, 0])[0] = r["total"]
    for r in q("""SELECT substr(p.date,1,7) AS m, i.currency, SUM(p.amount_cents) AS total
                  FROM payments p JOIN invoices i ON i.id = p.invoice_id WHERE p.date >= ?
                  GROUP BY m, i.currency""", (since,)):
        months.setdefault((r["m"], r["currency"]), [0, 0])[1] = r["total"]
    monthly = [dict(month=m, currency=c, invoiced=v[0], received=v[1])
               for (m, c), v in sorted(months.items(), reverse=True)]

    top_open = q(f"""SELECT client_id, client_name, currency, COUNT(*) AS n,
                            SUM(total_cents - paid_cents) AS total
                     FROM ({INV_SQL}) x WHERE {STATUS_SQL['open']}
                     GROUP BY client_id, currency ORDER BY total DESC LIMIT 10""")
    closings = q("""SELECT d.*, u.full_name AS cashier, u.username AS cashier_user
                    FROM day_closings d LEFT JOIN users u ON u.id = d.user_id
                    ORDER BY d.date DESC, d.id DESC LIMIT 10""")
    missing = q("""SELECT DISTINCT p.date, i.currency FROM payments p JOIN invoices i ON i.id = p.invoice_id
                   WHERE p.date >= ? AND NOT EXISTS (SELECT 1 FROM day_closings d WHERE d.date = p.date
                         AND d.currency = i.currency AND d.user_id = 0)
                   ORDER BY p.date DESC""", ((dt.date.today() - dt.timedelta(days=31)).isoformat(),))
    return render_template("admin.html", summary=summary, monthly=monthly, top_open=top_open,
                           closings=closings, missing=missing, **report_data(d_from, d_to))


# ---------------------------------------------------------------- kasafsluiting
def closing_expected(date: str, currency: str, uid: int):
    """Wat het systeem zegt: ontvangen per betaalwijze en gefactureerd per soort."""
    p_args, c_args = [date, currency], [date, currency]
    p_filter = c_filter = ""
    if uid:
        p_filter, c_filter = " AND p.received_by = ?", " AND i.created_by = ?"
        p_args.append(uid)
        c_args.append(uid)
    methods = {r["method"]: (r["n"], r["total"] or 0) for r in q(
        f"""SELECT p.method, COUNT(*) AS n, SUM(p.amount_cents) AS total
            FROM payments p JOIN invoices i ON i.id = p.invoice_id
            WHERE p.date = ? AND i.currency = ?{p_filter} GROUP BY p.method""", p_args)}
    cats = {r["category"]: (int(round(r["n"] or 0)), r["total"] or 0) for r in q(
        f"""SELECT ii.category, SUM(ii.qty) AS n, SUM(ii.line_cents) AS total
            FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
            WHERE i.status = 'active' AND i.date = ? AND i.currency = ?{c_filter}
            GROUP BY ii.category""", c_args)}
    return methods, cats


def is_cash(name: str) -> bool:
    return name.strip().lower() == (settings().get("cash_method") or "Contant").strip().lower()


def method_diff(name, expected, actual, opening_float):
    if actual is None:
        return None
    return actual - (opening_float if is_cash(name) else 0) - expected


@app.route("/kasafsluiting", methods=["GET", "POST"])
@admin_required
def closing():
    S = settings()
    src = request.form if request.method == "POST" else request.args
    date = src.get("date") or today()
    currency = src.get("currency") or S["default_currency"]
    try:
        uid = int(src.get("user") or 0)
    except ValueError:
        uid = 0
    methods_exp, cats_exp = closing_expected(date, currency, uid)
    configured = split_list(S["payment_methods"])
    method_names = configured + [m for m in methods_exp if m not in configured]
    existing = q("SELECT * FROM day_closings WHERE date=? AND currency=? AND user_id=?",
                 (date, currency, uid), one=True)

    if request.method == "POST":
        f = request.form
        try:
            opening_float = parse_money(f.get("opening_float"))
            lines = []
            for i, name in enumerate(method_names):
                raw = f.get(f"m_{i}", "").strip()
                n_exp, amt_exp = methods_exp.get(name, (0, 0))
                lines.append(("method", name, amt_exp, parse_money(raw) if raw else None, n_exp, None))
            for i, name in enumerate(CATEGORIES):
                raw_a, raw_n = f.get(f"c_{i}_amt", "").strip(), f.get(f"c_{i}_n", "").strip()
                n_exp, amt_exp = cats_exp.get(name, (0, 0))
                try:
                    actual_n = int(raw_n) if raw_n else None
                except ValueError:
                    raise ValueError(f"Ongeldig aantal bij {name}: {raw_n}")
                lines.append(("category", name, amt_exp, parse_money(raw_a) if raw_a else None, n_exp, actual_n))
        except ValueError as e:
            flash(str(e), "error")
            return redirect(url_for("closing", date=date, currency=currency, user=uid))
        total_diff = sum(method_diff(l[1], l[2], l[3], opening_float) or 0 for l in lines if l[0] == "method")
        with tx() as conn:
            if existing:
                cid = existing["id"]
                conn.execute("UPDATE day_closings SET opening_float_cents=?, notes=?, total_diff_cents=?, "
                             "closed_by=?, updated_at=? WHERE id=?",
                             (opening_float, f.get("notes", "").strip(), total_diff, g.user["id"], now(), cid))
                conn.execute("DELETE FROM day_closing_lines WHERE closing_id=?", (cid,))
            else:
                cid = conn.execute(
                    "INSERT INTO day_closings(date, currency, user_id, opening_float_cents, notes, "
                    "total_diff_cents, closed_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (date, currency, uid, opening_float, f.get("notes", "").strip(), total_diff,
                     g.user["id"], now(), now())).lastrowid
            conn.executemany("INSERT INTO day_closing_lines(closing_id, kind, name, expected_cents, actual_cents, "
                             "expected_count, actual_count) VALUES (?, ?, ?, ?, ?, ?, ?)",
                             [(cid, *l) for l in lines])
            audit("kasafsluiting", f"{date} {currency} kassier={uid or 'alle'} verschil {fmt_money(total_diff, currency)}")
        flash(f"Kasafsluiting {datefmt(date)} opgeslagen. Verschil geld: {fmt_money(total_diff, currency)}.",
              "ok" if total_diff == 0 else "error")
        return redirect(url_for("closing", date=date, currency=currency, user=uid))

    saved = {}
    if existing:
        for l in q("SELECT * FROM day_closing_lines WHERE closing_id=?", (existing["id"],)):
            saved[(l["kind"], l["name"])] = l
    changed = False
    method_rows = []
    for i, name in enumerate(method_names):
        n_exp, amt_exp = methods_exp.get(name, (0, 0))
        s = saved.get(("method", name))
        if s and s["expected_cents"] != amt_exp:
            changed = True
        method_rows.append(dict(idx=i, name=name, cash=is_cash(name), n=n_exp, expected=amt_exp,
                                actual=s["actual_cents"] if s else None))
    cat_rows = []
    for i, name in enumerate(CATEGORIES):
        n_exp, amt_exp = cats_exp.get(name, (0, 0))
        s = saved.get(("category", name))
        if s and (s["expected_cents"] != amt_exp or (s["expected_count"] or 0) != n_exp):
            changed = True
        cat_rows.append(dict(idx=i, name=name, n=n_exp, expected=amt_exp,
                             actual=s["actual_cents"] if s else None,
                             actual_n=s["actual_count"] if s else None))
    cashiers = q("SELECT id, username, full_name FROM users ORDER BY username")
    return render_template("closing.html", date=date, currency=currency, uid=uid, existing=existing,
                           method_rows=method_rows, cat_rows=cat_rows, changed=changed, cashiers=cashiers,
                           currencies=split_list(S["currencies"]))


@app.route("/kasafsluitingen")
@admin_required
def closings():
    month = request.args.get("month") or today()[:7]
    rows = q("""SELECT d.*, u.full_name AS cashier, u.username AS cashier_user, c.full_name AS closer,
                       c.username AS closer_user,
                       (SELECT SUM(expected_cents) FROM day_closing_lines l WHERE l.closing_id=d.id AND kind='method') AS expected,
                       (SELECT SUM(actual_cents) FROM day_closing_lines l WHERE l.closing_id=d.id AND kind='method') AS counted
                FROM day_closings d LEFT JOIN users u ON u.id = d.user_id LEFT JOIN users c ON c.id = d.closed_by
                WHERE substr(d.date,1,7) = ? ORDER BY d.date DESC, d.id DESC""", (month,))
    totals: dict = {}
    for r in rows:
        totals[r["currency"]] = totals.get(r["currency"], 0) + r["total_diff_cents"]
    return render_template("closings.html", rows=rows, month=month, totals=totals)


@app.route("/kasafsluiting/<int:cid>/print")
@admin_required
def closing_print(cid):
    d = q("""SELECT d.*, u.full_name AS cashier, u.username AS cashier_user FROM day_closings d
             LEFT JOIN users u ON u.id = d.user_id WHERE d.id=?""", (cid,), one=True) or abort(404)
    lines = q("SELECT * FROM day_closing_lines WHERE closing_id=? ORDER BY kind DESC, id", (cid,))
    rows = []
    for l in lines:
        diff = None
        if l["kind"] == "method":
            diff = method_diff(l["name"], l["expected_cents"], l["actual_cents"], d["opening_float_cents"])
        elif l["actual_cents"] is not None:
            diff = l["actual_cents"] - l["expected_cents"]
        rows.append(dict(l, diff=diff, cash=is_cash(l["name"])))
    return render_template("closing_print.html", d=d, rows=rows, printed_at=now())


@app.route("/help/")
@app.route("/help/<path:name>")
def docs(name="gebruikershandleiding.html"):
    return send_from_directory(os.path.join(BASE_DIR, "docs"), name)


# ---------------------------------------------------------------- admin
@app.route("/services", methods=["GET", "POST"])
@admin_required
def services():
    if request.method == "POST":
        f = request.form
        try:
            price = parse_money(f.get("price"))
        except ValueError as e:
            flash(str(e), "error")
            return redirect(url_for("services"))
        cat = f.get("category") if f.get("category") in CATEGORIES else "Overig"
        name = f.get("name", "").strip()
        if not name:
            flash("Naam is verplicht.", "error")
        elif f.get("id"):
            db().execute("UPDATE services SET name=?, category=?, price_cents=?, active=? WHERE id=?",
                         (name, cat, price, 1 if f.get("active") else 0, f["id"]))
            flash("Dienst opgeslagen.", "ok")
        else:
            db().execute("INSERT INTO services(name, category, price_cents) VALUES (?, ?, ?)",
                         (name, cat, price))
            flash("Dienst toegevoegd.", "ok")
        return redirect(url_for("services"))
    return render_template("services.html",
                           services=q("SELECT * FROM services ORDER BY active DESC, category, name"))


SETTINGS_FIELDS = [k for k in DEFAULT_SETTINGS if k != "smtp_password"]


@app.route("/settings", methods=["GET", "POST"])
@admin_required
def settings_page():
    if request.method == "POST":
        f = request.form
        with tx() as conn:
            for k in SETTINGS_FIELDS:
                if k in f:
                    conn.execute("INSERT OR REPLACE INTO settings(key, value) VALUES (?, ?)",
                                 (k, f[k].strip()))
            if f.get("smtp_password"):
                conn.execute("INSERT OR REPLACE INTO settings(key, value) VALUES ('smtp_password', ?)",
                             (f["smtp_password"],))
            audit("settings_change")
        g.pop("settings", None)
        flash("Instellingen opgeslagen.", "ok")
        return redirect(url_for("settings_page"))
    return render_template("settings.html")


@app.route("/settings/test-email", methods=["POST"])
@admin_required
def settings_test_email():
    to = request.form.get("to", "").strip()
    S = settings()
    msg = EmailMessage()
    msg["Subject"] = f"Test-e-mail van {S['company_name']}"
    msg["From"] = S.get("smtp_from") or S.get("smtp_user")
    msg["To"] = to
    msg.set_content("E-mail vanuit het kassasysteem werkt.")
    try:
        smtp_send(msg)
        flash(f"Test-e-mail verzonden naar {to}.", "ok")
    except Exception as e:  # noqa: BLE001
        flash(f"E-mailfout: {e}", "error")
    return redirect(url_for("settings_page"))


@app.route("/users", methods=["GET", "POST"])
@admin_required
def users():
    if request.method == "POST":
        f = request.form
        action = f.get("action")
        if action == "add":
            username, pw = f.get("username", "").strip(), f.get("password", "")
            if len(username) < 3 or len(pw) < 6:
                flash("Gebruikersnaam minimaal 3 tekens en wachtwoord minimaal 6 tekens.", "error")
            elif q("SELECT 1 FROM users WHERE username=?", (username,), one=True):
                flash("Die gebruikersnaam bestaat al.", "error")
            else:
                db().execute("INSERT INTO users(username, password_hash, full_name, role, created_at) "
                             "VALUES (?, ?, ?, ?, ?)",
                             (username, generate_password_hash(pw), f.get("full_name", "").strip(),
                              "admin" if f.get("role") == "admin" else "cashier", now()))
                audit("user_add", username)
                flash(f"Gebruiker {username} toegevoegd.", "ok")
        elif action in ("reset", "toggle", "role"):
            uid = int(f.get("uid", 0))
            if uid == g.user["id"] and action != "reset":
                flash("U kunt uw eigen account hier niet wijzigen.", "error")
            elif action == "reset":
                if len(f.get("password", "")) < 6:
                    flash("Wachtwoord moet minimaal 6 tekens zijn.", "error")
                else:
                    db().execute("UPDATE users SET password_hash=? WHERE id=?",
                                 (generate_password_hash(f["password"]), uid))
                    flash("Wachtwoord opnieuw ingesteld.", "ok")
            elif action == "toggle":
                db().execute("UPDATE users SET active = 1 - active WHERE id=?", (uid,))
                flash("Gebruiker bijgewerkt.", "ok")
            else:
                db().execute("UPDATE users SET role = CASE role WHEN 'admin' THEN 'cashier' ELSE 'admin' END "
                             "WHERE id=?", (uid,))
                flash("Rol gewijzigd.", "ok")
        return redirect(url_for("users"))
    return render_template("users.html", users=q("SELECT * FROM users ORDER BY username"),
                           log=q("SELECT * FROM audit_log ORDER BY id DESC LIMIT 100"))


@app.route("/backup")
@admin_required
def backup():
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    dst = sqlite3.connect(path)
    with dst:
        db().backup(dst)
    dst.close()
    name = f"kassa-backup-{dt.datetime.now():%Y%m%d-%H%M}.db"
    return send_file(path, as_attachment=True, download_name=name)


@app.errorhandler(403)
def forbidden(_e):
    return render_template("message.html", title="Geen toegang",
                           text="Alleen een beheerder kan deze pagina openen."), 403


@app.errorhandler(404)
def not_found(_e):
    return render_template("message.html", title="Niet gevonden", text="Deze pagina bestaat niet."), 404


init_db()


def local_addresses() -> list[str]:
    ips = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except OSError:
        pass
    return sorted(ip for ip in ips if not ip.startswith("127."))


if __name__ == "__main__":
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8765"))
    probe = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        probe.bind((host, port))
    except OSError:
        print(f"\n  FOUT: poort {port} wordt al gebruikt door een ander programma (of het systeem draait al).")
        print("  Sluit het andere programma, of start met een andere poort:  set PORT=8766  en start opnieuw.\n")
        raise SystemExit(1)
    finally:
        probe.close()
    print("=" * 60)
    print(" Kassa- en factuursysteem is gestart")
    print(f"  Op deze computer:    http://localhost:{port}")
    for ip in local_addresses():
        print(f"  Andere computers:    http://{ip}:{port}")
    print(f"  Database:            {DB_PATH}")
    print("  Houd dit venster open. Druk op Ctrl+C om te stoppen.")
    print("=" * 60)
    try:
        from waitress import serve
        serve(app, host=host, port=port, threads=8)
    except ImportError:
        app.run(host=host, port=port, threaded=True)
