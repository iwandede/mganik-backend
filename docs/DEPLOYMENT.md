# 🚀 Deployment Guide

Production deployment guide for Inventory Control Center.

## Table of Contents
- [Prerequisites](#prerequisites)
- [Environment Setup](#environment-setup)
- [Database Setup](#database-setup)
- [Backend Deployment](#backend-deployment)
- [Frontend Deployment](#frontend-deployment)
- [Docker Deployment](#docker-deployment)
- [Monitoring](#monitoring)
- [Backup Strategy](#backup-strategy)

---

## Prerequisites

### Server Requirements
- **OS**: Ubuntu 20.04 LTS or newer
- **RAM**: Minimum 2GB (4GB recommended)
- **CPU**: 2 cores minimum
- **Storage**: 20GB minimum

### Software Requirements
- Node.js 18+
- PostgreSQL 14+
- Nginx (for reverse proxy)
- PM2 (for process management)
- SSL certificate (Let's Encrypt)

---

## Environment Setup

### 1. Install Node.js

```bash
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs
node --version  # Should be 18+
```

### 2. Install PostgreSQL

```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

### 3. Install PM2

```bash
sudo npm install -g pm2
```

### 4. Install Nginx

```bash
sudo apt install nginx
sudo systemctl start nginx
sudo systemctl enable nginx
```

---

## Database Setup

### 1. Create Production Database

```bash
sudo -u postgres psql

CREATE DATABASE inventory_prod;
CREATE USER inventory_user WITH ENCRYPTED PASSWORD 'your_secure_password';
GRANT ALL PRIVILEGES ON DATABASE inventory_prod TO inventory_user;
\q
```

### 2. Configure PostgreSQL

Edit `/etc/postgresql/14/main/postgresql.conf`:

```conf
# Connection settings
max_connections = 100
shared_buffers = 256MB
effective_cache_size = 1GB
maintenance_work_mem = 64MB
checkpoint_completion_target = 0.9
wal_buffers = 16MB
default_statistics_target = 100
random_page_cost = 1.1
effective_io_concurrency = 200
work_mem = 2621kB
min_wal_size = 1GB
max_wal_size = 4GB
```

Restart PostgreSQL:
```bash
sudo systemctl restart postgresql
```

---

## Backend Deployment

### 1. Clone and Setup

```bash
cd /var/www
git clone <your-repo-url> inventory-app
cd inventory-app/backend
npm ci --production
```

### 2. Environment Configuration

Create `/var/www/inventory-app/backend/.env`:

```env
# Database
DATABASE_URL="postgresql://inventory_user:your_secure_password@localhost:5432/inventory_prod?schema=public"

# Server
PORT=3001
NODE_ENV=production

# CORS
CORS_ORIGIN=https://yourdomain.com

# Security (generate secure random strings)
JWT_SECRET=your_very_secure_random_string_here
```

### 3. Build and Migrate

```bash
# Generate Prisma Client
npm run prisma:generate

# Run migrations
npm run prisma:migrate deploy

# Build TypeScript
npm run build
```

### 4. PM2 Configuration

Create `ecosystem.config.js`:

```javascript
module.exports = {
  apps: [{
    name: 'inventory-backend',
    script: './dist/index.js',
    instances: 2,
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3001
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true
  }]
};
```

### 5. Start with PM2

```bash
pm2 start ecosystem.config.js
pm2 save
pm2 startup  # Follow instructions to enable auto-start
```

### 6. Verify Backend

```bash
curl http://localhost:3001/health
```

---

## Frontend Deployment

### 1. Setup

```bash
cd /var/www/inventory-app/frontend
npm ci --production
```

### 2. Environment Configuration

Create `/var/www/inventory-app/frontend/.env.production`:

```env
NEXT_PUBLIC_API_URL=https://api.yourdomain.com
```

### 3. Build

```bash
npm run build
```

### 4. PM2 Configuration

Add to `ecosystem.config.js`:

```javascript
{
  name: 'inventory-frontend',
  script: 'npm',
  args: 'start',
  cwd: '/var/www/inventory-app/frontend',
  env: {
    NODE_ENV: 'production',
    PORT: 3000
  }
}
```

### 5. Start

```bash
pm2 start ecosystem.config.js
pm2 save
```

---

## Nginx Configuration

### 1. Backend Reverse Proxy

Create `/etc/nginx/sites-available/api.yourdomain.com`:

```nginx
upstream backend {
    server localhost:3001;
}

server {
    listen 80;
    server_name api.yourdomain.com;

    location / {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 2. Frontend Reverse Proxy

Create `/etc/nginx/sites-available/yourdomain.com`:

```nginx
upstream frontend {
    server localhost:3000;
}

server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;

    location / {
        proxy_pass http://frontend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### 3. Enable Sites

```bash
sudo ln -s /etc/nginx/sites-available/api.yourdomain.com /etc/nginx/sites-enabled/
sudo ln -s /etc/nginx/sites-available/yourdomain.com /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

## SSL Certificate (Let's Encrypt)

### 1. Install Certbot

```bash
sudo apt install certbot python3-certbot-nginx
```

### 2. Obtain Certificates

```bash
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
sudo certbot --nginx -d api.yourdomain.com
```

### 3. Auto-Renewal

```bash
sudo certbot renew --dry-run
```

Certbot automatically adds a cron job for renewal.

---

## Docker Deployment (Alternative)

### 1. Build Images

```bash
cd /var/www/inventory-app

# Build backend
docker build -t inventory-backend:latest ./backend

# Build frontend
docker build -t inventory-frontend:latest ./frontend
```

### 2. Docker Compose

Use the provided `docker-compose.yml`:

```bash
docker-compose up -d
```

### 3. View Logs

```bash
docker-compose logs -f
```

---

## Monitoring

### 1. PM2 Monitoring

```bash
pm2 monit          # Real-time monitoring
pm2 list           # List all processes
pm2 logs           # View logs
pm2 restart all    # Restart all processes
```

### 2. Database Monitoring

```bash
sudo -u postgres psql inventory_prod

-- Active connections
SELECT count(*) FROM pg_stat_activity;

-- Long-running queries
SELECT pid, now() - query_start AS duration, query 
FROM pg_stat_activity 
WHERE state = 'active' AND now() - query_start > interval '5 minutes';

-- Database size
SELECT pg_size_pretty(pg_database_size('inventory_prod'));
```

### 3. System Monitoring

```bash
# CPU and Memory
htop

# Disk usage
df -h

# Nginx logs
tail -f /var/log/nginx/access.log
tail -f /var/log/nginx/error.log
```

### 4. Application Logs

```bash
# Backend logs
tail -f /var/www/inventory-app/backend/logs/combined.log

# PM2 logs
pm2 logs inventory-backend
```

---

## Backup Strategy

### 1. Database Backup

Create backup script `/usr/local/bin/backup-inventory.sh`:

```bash
#!/bin/bash

BACKUP_DIR="/var/backups/inventory"
DATE=$(date +%Y%m%d_%H%M%S)
FILENAME="inventory_prod_${DATE}.sql.gz"

mkdir -p $BACKUP_DIR

# Backup database
sudo -u postgres pg_dump inventory_prod | gzip > "${BACKUP_DIR}/${FILENAME}"

# Keep only last 7 days
find $BACKUP_DIR -name "*.sql.gz" -mtime +7 -delete

echo "Backup completed: ${FILENAME}"
```

Make it executable:
```bash
chmod +x /usr/local/bin/backup-inventory.sh
```

### 2. Automated Backup (Cron)

```bash
sudo crontab -e

# Daily backup at 2 AM
0 2 * * * /usr/local/bin/backup-inventory.sh >> /var/log/inventory-backup.log 2>&1
```

### 3. Restore from Backup

```bash
gunzip < /var/backups/inventory/inventory_prod_20250214.sql.gz | sudo -u postgres psql inventory_prod
```

---

## Security Checklist

- [x] Use environment variables for secrets
- [x] Enable SSL/HTTPS
- [x] Configure firewall (UFW)
- [x] Use strong database passwords
- [x] Regular security updates
- [x] Implement rate limiting
- [x] Add authentication (JWT)
- [x] Enable CORS properly
- [x] Regular backups
- [x] Monitor logs

### Firewall Configuration

```bash
sudo ufw allow ssh
sudo ufw allow http
sudo ufw allow https
sudo ufw enable
```

---

## Performance Optimization

### 1. Database Indexes

Already implemented in Prisma schema:
```prisma
@@index([categoryId])
@@index([productId])
@@index([createdAt])
```

### 2. Database Connection Pooling

Configure in Prisma:
```typescript
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
  connection_limit = 20
}
```

### 3. PM2 Cluster Mode

Already configured with 2 instances:
```javascript
instances: 2,
exec_mode: 'cluster'
```

### 4. Nginx Caching

Add to Nginx config:
```nginx
location /api/inventory/report {
    proxy_cache my_cache;
    proxy_cache_valid 200 30s;
    proxy_pass http://backend;
}
```

---

## Troubleshooting

### Backend Not Starting

```bash
# Check logs
pm2 logs inventory-backend

# Check if port is in use
sudo lsof -i :3001

# Check environment variables
pm2 env 0
```

### Database Connection Issues

```bash
# Test connection
psql -U inventory_user -h localhost -d inventory_prod

# Check PostgreSQL status
sudo systemctl status postgresql
```

### High CPU Usage

```bash
# Check processes
pm2 monit

# Database queries
SELECT * FROM pg_stat_activity WHERE state = 'active';
```

---

## Rollback Plan

### Quick Rollback

```bash
# Stop current version
pm2 stop all

# Restore previous version
cd /var/www/inventory-app
git checkout <previous-commit>
cd backend && npm ci && npm run build
cd ../frontend && npm ci && npm run build

# Restart
pm2 restart all
```

### Database Rollback

```bash
# Restore from backup
gunzip < /var/backups/inventory/backup.sql.gz | sudo -u postgres psql inventory_prod
```

---

## Maintenance Mode

Create maintenance page in Nginx:

```nginx
location / {
    return 503;
}

error_page 503 /maintenance.html;
location = /maintenance.html {
    root /var/www/maintenance;
}
```

---

## Contact & Support

For deployment issues:
1. Check application logs
2. Check Nginx logs
3. Check database logs
4. Review this guide

---

**Last Updated**: February 14, 2025
