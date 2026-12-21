# FleetFlow Vehicle Photo Album — Production Deployment Guide

Target Environment: **Ubuntu VPS (Contabo), Apache 2.4, MySQL 8+, Traccar, Node.js 20+ / 22+**

---

## 1. Architectural Architecture Overview

```text
[ Client Browser (React + Vite SPA) ]
                  │
                  ▼ HTTPS (Port 443)
       [ Apache 2.4 Reverse Proxy ]
         │                       │
         │ /api/session (Traccar)│ /api/vehicles/:id/photos & /uploads
         ▼                       ▼
  [ Traccar Server ]      [ Node.js Photo Backend (PM2) ]
    Port 8082               Port 5000 (127.0.0.1 only)
         │                       │
         ▼                       ▼
  [ Traccar DB ]          [ MySQL: fleetflow_photos ]
                          [ Disk: /var/lib/fleetflow-uploads/vehicles ]
```

---

## 2. Directory & Persistent Storage Setup

On the Contabo VPS, create the dedicated persistent directory for vehicle uploads:

```bash
# 1. Create upload storage directory outside the code repository
sudo mkdir -p /var/lib/fleetflow-uploads/vehicles

# 2. Assign ownership to the application user (e.g., www-data or ubuntu)
sudo chown -R www-data:www-data /var/lib/fleetflow-uploads
sudo chmod -R 750 /var/lib/fleetflow-uploads
```

---

## 3. MySQL Database Setup

Log into MySQL on the VPS (ensure MySQL is bound strictly to `127.0.0.1` in `/etc/mysql/mysql.conf.d/mysqld.cnf`):

```sql
-- 1. Create dedicated database for photos
CREATE DATABASE IF NOT EXISTS fleetflow_photos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 2. Create restricted database user (replace with a strong random password)
CREATE USER IF NOT EXISTS 'fleetflow_user'@'localhost' IDENTIFIED BY 'STRONG_RANDOM_PASSWORD_HERE';

-- 3. Grant privileges strictly on fleetflow_photos database
GRANT ALL PRIVILEGES ON fleetflow_photos.* TO 'fleetflow_user'@'localhost';
FLUSH PRIVILEGES;
```

---

## 4. Deploying the Backend Code & Running Migrations

```bash
# 1. Clone or copy backend to the application directory (e.g., /var/www/fleetflow/backend)
cd /var/www/fleetflow/backend

# 2. Install production dependencies
npm ci --omit=dev

# 3. Create production .env file
nano .env
```

### Production `.env` Example:
```env
PORT=5000
DATABASE_URL="mysql://fleetflow_user:STRONG_RANDOM_PASSWORD_HERE@localhost:3306/fleetflow_photos"
UPLOAD_DIR="/var/lib/fleetflow-uploads"
FRONTEND_ORIGIN="https://yourfleetflowdomain.com"
TRACCAR_BASE_URL="http://127.0.0.1:8082"
REQUIRE_AUTH="true"
API_SECRET_KEY="GENERATE_A_64_CHAR_HEX_SECRET_KEY"
```

### Apply Prisma Migration to Production Database:
```bash
# Run the migration to apply schema to MySQL:
npx prisma migrate deploy
# Or apply the SQL script directly:
mysql -u fleetflow_user -p fleetflow_photos < prisma/migrations/0_init/migration.sql
```

---

## 5. Process Manager (PM2 / Systemd)

Install PM2 globally if not already installed:
```bash
sudo npm install -g pm2
```

Start the photo backend service:
```bash
pm2 start src/server.js --name "fleetflow-photo-backend"
pm2 save
pm2 startup
```

Verify service is running:
```bash
pm2 status
curl http://127.0.0.1:5000/api/health
# Expected response: {"status":"ok","service":"fleetflow-photos-backend",...}
```

---

## 6. Apache Reverse Proxy Configuration

Enable required Apache modules:
```bash
sudo a2enmod proxy proxy_http headers ssl rewrite
```

Add reverse proxy directives to your Apache virtual host (`/etc/apache2/sites-available/fleetflow.conf` or `000-default-le-ssl.conf`):

```apache
<VirtualHost *:443>
    ServerName yourfleetflowdomain.com

    SSLEngine on
    SSLCertificateFile /etc/letsencrypt/live/yourfleetflowdomain.com/fullchain.pem
    SSLCertificateKeyFile /etc/letsencrypt/live/yourfleetflowdomain.com/privkey.pem

    # Frontend Static SPA
    DocumentRoot /var/www/fleetflow/frontend/dist
    <Directory /var/www/fleetflow/frontend/dist>
        AllowOverride All
        Require all granted
        # Fallback to index.html for client-side routing
        FallbackResource /index.html
    </Directory>

    # 1. Vehicle Photo API Endpoints
    ProxyPass /api/vehicles http://127.0.0.1:5000/api/vehicles
    ProxyPassReverse /api/vehicles http://127.0.0.1:5000/api/vehicles

    # 2. Uploaded Vehicle Image Serving
    ProxyPass /uploads http://127.0.0.1:5000/uploads
    ProxyPassReverse /uploads http://127.0.0.1:5000/uploads

    # 3. Traccar API & WebSocket (Existing Integration)
    ProxyPass /api/socket ws://127.0.0.1:8082/api/socket
    ProxyPassReverse /api/socket ws://127.0.0.1:8082/api/socket

    ProxyPass /api http://127.0.0.1:8082/api
    ProxyPassReverse /api http://127.0.0.1:8082/api

    # Upload Limit (e.g. 15MB to allow multi-file batches up to 10MB individual)
    LimitRequestBody 15728640
</VirtualHost>
```

Test and reload Apache:
```bash
sudo apache2ctl configtest
sudo systemctl reload apache2
```

---

## 7. Automated Backup Strategy

Create a backup script at `/usr/local/bin/backup-fleetflow.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/var/backups/fleetflow"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
RETENTION_DAYS=14

mkdir -p "${BACKUP_DIR}"

# 1. Backup MySQL Photo Database
mysqldump --single-transaction --quick \
  -u fleetflow_user -p'STRONG_RANDOM_PASSWORD_HERE' fleetflow_photos \
  | gzip > "${BACKUP_DIR}/fleetflow_photos_${TIMESTAMP}.sql.gz"

# 2. Backup Uploaded Files
tar -czf "${BACKUP_DIR}/vehicle_photos_${TIMESTAMP}.tar.gz" -C /var/lib/fleetflow-uploads .

# 3. Purge backups older than retention days
find "${BACKUP_DIR}" -type f -name "*.gz" -mtime +${RETENTION_DAYS} -delete

echo "[Backup Completed] ${TIMESTAMP}"
```

Make executable and schedule in cron:
```bash
sudo chmod +x /usr/local/bin/backup-fleetflow.sh

# Edit root crontab:
sudo crontab -e
# Add nightly backup at 02:30 AM:
30 2 * * * /usr/local/bin/backup-fleetflow.sh >> /var/log/fleetflow-backup.log 2>&1
```
