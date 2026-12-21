import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Loader2, AlertCircle, Search, X, CheckCircle2, RefreshCw, RotateCcw } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import {
  traccarGetConnectionOptions,
  traccarGetUserLinked,
  traccarLinkPermission,
  traccarUnlinkPermission
} from '../../services/traccarApi';

// Mirrors traccar-web src/settings/UserConnectionsPage.jsx (endpoints + permission keys), verified for Traccar 6.12.2.
const CATEGORIES = [
  { id: 'devices', label: 'Devices', path: '/api/devices', key: 'deviceId', excludeAttributes: true,
    title: d => d.name, sub: d => `${d.uniqueId}` },
  { id: 'groups', label: 'Groups', path: '/api/groups', key: 'groupId', title: g => g.name, sub: g => `ID ${g.id}` },
  { id: 'geofences', label: 'Geofences', path: '/api/geofences', key: 'geofenceId', title: g => g.name, sub: g => `ID ${g.id}` },
  { id: 'notifications', label: 'Notifications', path: '/api/notifications', key: 'notificationId',
    title: n => n.description || n.type, sub: n => [n.type, n.notificators, n.always ? 'all devices' : null].filter(Boolean).join(' • ') },
  { id: 'calendars', label: 'Calendars', path: '/api/calendars', key: 'calendarId', title: c => c.name, sub: c => `ID ${c.id}` },
  { id: 'users', label: 'Users', path: '/api/users', key: 'managedUserId', excludeAttributes: true, managerOnly: true,
    title: u => u.name, sub: u => u.email },
  { id: 'computed', label: 'Computed Attributes', path: '/api/attributes/computed', key: 'attributeId',
    title: a => a.description, sub: a => `${a.attribute} (${a.type})` },
  { id: 'drivers', label: 'Drivers', path: '/api/drivers', key: 'driverId', title: d => d.name, sub: d => d.uniqueId },
  { id: 'commands', label: 'Saved Commands', path: '/api/commands', key: 'commandId',
    title: c => c.description || c.type, sub: c => c.type },
  { id: 'maintenance', label: 'Maintenance', path: '/api/maintenance', key: 'maintenanceId',
    title: m => m.name, sub: m => `${m.type} • start ${m.start} • period ${m.period}` }
];

const idSet = (arr) => new Set((Array.isArray(arr) ? arr : []).map(x => x.id));

function errText(err) {
  if (err?.status === 403 || err?.status === 400) return `Access denied by server. ${err.message}`;
  return err?.message || 'Unknown error';
}

function CategoryPanel({ cat, userId, isAdmin }) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState(null);
  const [linked, setLinked] = useState(null);   // Set of ids persisted on the server
  const [draft, setDraft] = useState(null);     // Set of ids the user wants
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);   // { ok, failed: [{id, action, error}], skipped }
  const [search, setSearch] = useState('');
  const [dropdown, setDropdown] = useState(false);
  const boxRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true); setLoadError(null);
    try {
      const [opts, lnk] = await Promise.all([
        traccarGetConnectionOptions(cat.path, { isAdmin, excludeAttributes: cat.excludeAttributes }),
        traccarGetUserLinked(cat.path, userId, { excludeAttributes: cat.excludeAttributes })
      ]);
      const optList = (Array.isArray(opts) ? opts : []).filter(o => !(cat.id === 'users' && o.id === Number(userId)));
      const lnkList = Array.isArray(lnk) ? lnk : [];
      // Linked entities not visible in the options list (e.g. manager scope) are still shown so they aren't dropped.
      const known = new Set(optList.map(o => o.id));
      setOptions([...optList, ...lnkList.filter(l => !known.has(l.id))]);
      const s = idSet(lnkList);
      setLinked(s); setDraft(new Set(s));
    } catch (err) {
      setLoadError(errText(err));
    } finally {
      setLoading(false);
    }
  }, [cat, userId, isAdmin]);

  useEffect(() => { if (open && options === null && !loading) load(); }, [open, options, loading, load]);

  useEffect(() => {
    const onDoc = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setDropdown(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const byId = useMemo(() => new Map((options || []).map(o => [o.id, o])), [options]);
  const toAdd = draft && linked ? [...draft].filter(id => !linked.has(id)) : [];
  const toRemove = draft && linked ? [...linked].filter(id => !draft.has(id)) : [];
  const dirty = toAdd.length + toRemove.length > 0;

  const filtered = useMemo(() => {
    const t = search.trim().toLowerCase();
    return (options || []).filter(o => !t ||
      [cat.title(o), cat.sub(o), o.id].some(v => String(v ?? '').toLowerCase().includes(t)));
  }, [options, search, cat]);

  const toggle = (id) => setDraft(d => { const n = new Set(d); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const label = (id) => { const o = byId.get(id); return o ? (cat.title(o) || `#${id}`) : `#${id}`; };

  const save = async (onlyIds) => {
    setSaving(true); setResult(null);
    // Re-read persisted links so we only send real differences (no duplicate POST / missing DELETE).
    let current = linked;
    try { current = idSet(await traccarGetUserLinked(cat.path, userId, { excludeAttributes: cat.excludeAttributes })); } catch { /* use cached */ }
    let adds = [...draft].filter(id => !current.has(id));
    let removes = [...current].filter(id => !draft.has(id));
    if (onlyIds) { adds = adds.filter(id => onlyIds.includes(id)); removes = removes.filter(id => onlyIds.includes(id)); }
    const skipped = (toAdd.length + toRemove.length) - (adds.length + removes.length);

    const ops = [
      ...adds.map(id => ({ id, action: 'link', run: () => traccarLinkPermission({ userId: Number(userId), [cat.key]: id }) })),
      ...removes.map(id => ({ id, action: 'unlink', run: () => traccarUnlinkPermission({ userId: Number(userId), [cat.key]: id }) }))
    ];
    const settled = await Promise.allSettled(ops.map(o => o.run()));
    const failed = [];
    settled.forEach((r, i) => { if (r.status === 'rejected') failed.push({ id: ops[i].id, action: ops[i].action, error: errText(r.reason) }); });

    // Refresh persisted state, keep failed changes in the draft so they can be retried.
    try {
      const fresh = idSet(await traccarGetUserLinked(cat.path, userId, { excludeAttributes: cat.excludeAttributes }));
      setLinked(fresh);
      setDraft(prev => {
        const n = new Set(fresh);
        failed.forEach(f => { f.action === 'link' ? n.add(f.id) : n.delete(f.id); });
        // preserve untouched pending edits when retrying a subset
        if (onlyIds) { [...prev].forEach(id => { if (!onlyIds.includes(id) && !current.has(id)) n.add(id); });
          [...current].forEach(id => { if (!onlyIds.includes(id) && !prev.has(id)) n.delete(id); }); }
        return n;
      });
    } catch (err) {
      failed.push({ id: null, action: 'refresh', error: errText(err) });
    }
    setResult({ ok: ops.length - failed.filter(f => f.id != null).length, failed, skipped: Math.max(0, skipped) });
    setSaving(false);
  };

  const reset = () => { setDraft(new Set(linked)); setResult(null); };
  const count = linked ? linked.size : null;

  return (
    <div className="border dark:border-slate-800 rounded-xl">
      <button type="button" onClick={() => setOpen(o => !o)} id={`conn-${cat.id}-toggle`}
        className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl font-semibold text-slate-700 dark:text-slate-200">
        <span className="flex items-center gap-2">
          {cat.label}
          {count !== null && <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/40 text-sky-600">{count} linked</span>}
          {dirty && <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">unsaved</span>}
        </span>
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="p-4 space-y-3">
          {loading && options === null ? (
            <div className="flex items-center gap-2 text-slate-500 text-xs"><Loader2 className="w-4 h-4 animate-spin text-sky-500" /> Loading {cat.label.toLowerCase()}…</div>
          ) : loadError ? (
            <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-600 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /><span className="flex-1 break-all">{loadError}</span>
              <Button size="sm" variant="secondary" onClick={load}>Retry</Button>
            </div>
          ) : options && (
            <>
              <div ref={boxRef} className="relative">
                <div className="min-h-[42px] w-full flex flex-wrap items-center gap-1.5 px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl focus-within:border-sky-500"
                  onClick={() => setDropdown(true)}>
                  {[...draft].map(id => (
                    <span key={id} className={`flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border ${
                      linked.has(id) ? 'bg-sky-50 border-sky-200 text-sky-700 dark:bg-sky-950/40 dark:border-sky-900' : 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-900'}`}>
                      {label(id)}
                      <button type="button" onClick={(e) => { e.stopPropagation(); toggle(id); }} disabled={saving}><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                  <div className="flex items-center gap-1 flex-1 min-w-[140px]">
                    <Search className="w-3.5 h-3.5 text-slate-400" />
                    <input id={`conn-${cat.id}-search`} value={search} onChange={e => { setSearch(e.target.value); setDropdown(true); }}
                      onFocus={() => setDropdown(true)} placeholder={`Search ${cat.label.toLowerCase()}…`}
                      className="flex-1 bg-transparent text-sm focus:outline-none py-1" />
                  </div>
                </div>
                {dropdown && (
                  <div className="absolute z-20 mt-1 w-full max-h-60 overflow-y-auto bg-white dark:bg-slate-900 border dark:border-slate-700 rounded-xl shadow-xl">
                    {filtered.length === 0 ? (
                      <p className="px-3 py-4 text-xs text-slate-400 text-center">{options.length ? 'No matches' : `No ${cat.label.toLowerCase()} available`}</p>
                    ) : filtered.map(o => (
                      <label key={o.id} className="flex items-center gap-2.5 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                        <input type="checkbox" checked={draft.has(o.id)} onChange={() => toggle(o.id)} disabled={saving} className="w-4 h-4 accent-sky-500" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm truncate text-slate-800 dark:text-slate-100">{cat.title(o) || `#${o.id}`}</div>
                          <div className="text-[11px] text-slate-500 truncate font-mono">ID {o.id}{cat.sub(o) ? ` • ${cat.sub(o)}` : ''}</div>
                        </div>
                        {linked.has(o.id) && <span className="text-[10px] font-bold text-sky-600">LINKED</span>}
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-500">
                  {dirty ? <>Pending: <b className="text-emerald-600">+{toAdd.length}</b> / <b className="text-rose-600">−{toRemove.length}</b></> : 'No pending changes'}
                </span>
                <div className="flex gap-2">
                  <button type="button" onClick={load} disabled={saving || loading} title="Reload from server" className="p-1.5 rounded-lg border dark:border-slate-700 text-slate-500 hover:text-sky-500">
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                  <Button size="sm" variant="secondary" onClick={reset} disabled={!dirty || saving} className="flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" />Reset</Button>
                  <Button size="sm" variant="primary" onClick={() => save()} disabled={!dirty || saving} id={`conn-${cat.id}-save`}>
                    {saving ? <span className="flex items-center gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" />Saving…</span> : 'Save'}
                  </Button>
                </div>
              </div>

              {result && (
                <div className={`p-2.5 rounded-xl text-xs border space-y-1 ${result.failed.length
                  ? 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-950/20 dark:border-rose-900/40'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/20 dark:border-emerald-900/40'}`}>
                  <div className="flex items-center gap-1.5 font-semibold">
                    {result.failed.length ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                    {result.ok} change(s) saved{result.failed.length ? `, ${result.failed.length} failed` : ''}{result.skipped ? `, ${result.skipped} already applied on server` : ''}.
                  </div>
                  {result.failed.map((f, i) => (
                    <div key={i} className="break-all">{f.id != null ? <b>{label(f.id)}</b> : null} {f.action}: {f.error}</div>
                  ))}
                  {result.failed.some(f => f.id != null) && (
                    <Button size="sm" variant="secondary" disabled={saving} onClick={() => save(result.failed.filter(f => f.id != null).map(f => f.id))}>Retry failed</Button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Traccar-style User Connections screen for an existing user.
 * props: isOpen, onClose, user ({id, name, email}), currentUser
 */
export default function UserConnectionsModal({ isOpen, onClose, user, currentUser }) {
  const isAdmin = !!currentUser?.administrator;
  const isManager = isAdmin || Number(currentUser?.userLimit || 0) !== 0;
  const cats = CATEGORIES.filter(c => !c.managerOnly || isManager);

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-w-2xl"
      title={`Connections — ${user?.name || user?.email || ''} (User #${user?.id})`}
      footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      {isOpen && user && (
        <div className="space-y-2.5" key={user.id}>
          <p className="text-[11px] text-slate-500">
            Each section saves independently and only sends the links you added or removed in that section.
          </p>
          {cats.map(c => <CategoryPanel key={`${user.id}-${c.id}`} cat={c} userId={user.id} isAdmin={isAdmin} />)}
        </div>
      )}
    </Modal>
  );
}
