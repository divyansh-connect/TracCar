# FleetFlow Vehicle Photo Album — Backend Service

A dedicated Node.js + Express backend using **Prisma ORM** and **MySQL** for managing vehicle photo albums in the FleetFlow fleet management system.

---

## 1. Prerequisites
- **Node.js**: v20+ or v22+
- **MySQL**: Local XAMPP / phpMyAdmin or standalone MySQL server running on port 3306

---

## 2. Local Development Setup (XAMPP / MySQL)

### Step 1: Create Database in phpMyAdmin
1. Open XAMPP Control Panel and start **Apache** and **MySQL**.
2. Open phpMyAdmin at `http://localhost/phpmyadmin`.
3. Create a new database named:
   ```text
   fleetflow_photos
   ```
   (Collation: `utf8mb4_unicode_ci`)

### Step 2: Configure Environment Variables
Inside `backend/.env`:
```env
PORT=5000
DATABASE_URL="mysql://root:@localhost:3306/fleetflow_photos"
UPLOAD_DIR="./uploads"
FRONTEND_ORIGIN="http://localhost:5173"
TRACCAR_BASE_URL="http://5.189.167.49:8082"
REQUIRE_AUTH=false
```
*(If your local MySQL root user has a password, update `DATABASE_URL` to `mysql://root:yourpassword@localhost:3306/fleetflow_photos`)*

### Step 3: Run Database Migrations
Run the initial Prisma migration to create the `vehicle_photos` table:
```bash
cd backend
npx prisma db push
# Or run migration:
npm run prisma:migrate
```

### Step 4: Start the Backend Service
```bash
npm run dev
# Starts server at http://localhost:5000 with nodemon auto-reload
```

---

## 3. Starting the Full Project Separately

In Terminal 1 (Backend):
```bash
cd backend
npm run dev
```

In Terminal 2 (Frontend):
```bash
cd Frontend
npm run dev
```
The frontend is accessible at `http://localhost:5173`.

---

## 4. API Endpoints Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/vehicles/:deviceId/photos` | Fetch all photos for a vehicle |
| `POST` | `/api/vehicles/:deviceId/photos` | Upload up to 10 photos (field: `photos`) |
| `DELETE` | `/api/vehicles/:deviceId/photos/:photoId` | Delete a single photo |
| `GET` | `/uploads/...` | Static serving of uploaded vehicle images |

### Business Rules & Safeguards:
1. **10-Photo Limit**: Enforced per Traccar vehicle ID. Atomic check rejects excess uploads.
2. **File Validation**: Accepts JPEG, PNG, WEBP, GIF up to 10MB per image.
3. **Path Traversal Protection**: Prevents arbitrary disk deletion outside `UPLOAD_DIR`.
4. **Orphan Cleanup**: If a database error occurs, freshly uploaded files are purged automatically from disk.
