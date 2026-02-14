# 📦 Inventory Backend API

Real-Time Inventory Control Center Backend - Built with Express.js, TypeScript, and PostgreSQL.

## 📋 Table of Contents
- [Project Overview](#project-overview)
- [Folder Structure](#folder-structure)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Database Setup](#database-setup)
- [Running the Project](#running-the-project)
- [API Endpoints](#api-endpoints)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)

---

## 🎯 Project Overview

Inventory Backend adalah REST API untuk manajemen inventory real-time dengan fitur:
- ✅ Product Management (CRUD operations)
- ✅ Stock Management dengan Race Condition Prevention
- ✅ Category Management
- ✅ Stock Logs & Audit Trail
- ✅ Inventory Reports
- ✅ Input Validation & Error Handling
- ✅ Database Transactions untuk Data Consistency

---

## 📂 Folder Structure

```
mganik-api/
├── src/
│   ├── index.ts                 # Entry point aplikasi
│   ├── config/
│   │   └── database.ts          # Prisma client configuration
│   ├── controllers/
│   │   └── inventoryController.ts   # Business logic untuk inventory
│   ├── middleware/
│   │   ├── errorHandler.ts      # Error handling middleware
│   │   └── validation.ts        # Input validation rules
│   ├── routes/
│   │   └── inventory.ts         # API routes definition
│   ├── tests/
│   │   └── inventory.test.ts    # Unit tests
│   └── types/
│       └── index.ts             # TypeScript type definitions
│
├── prisma/
│   ├── schema.prisma            # Database schema definition
│   ├── seed.ts                  # Sample data population script
│   ├── README.md                # Prisma documentation
│   └── migrations/
│       ├── 20250214_init/       # Initial schema migration
│       │   └── migration.sql
│       └── 20250214_seed_data/  # Sample data migration
│           └── migration.sql
│
├── dist/                        # Compiled JavaScript output
├── node_modules/                # Project dependencies
│
├── .env                         # Environment variables (config)
├── .env.example                 # Environment template
├── .gitignore                   # Git ignore rules
├── tsconfig.json                # TypeScript configuration
├── jest.config.js               # Jest testing configuration
├── package.json                 # Project metadata & dependencies
├── package-lock.json            # Locked dependency versions
└── Dockerfile                   # Docker containerization

```

---

## 🔧 Prerequisites

Sebelum memulai, pastikan Anda sudah memiliki:

| Software | Version | Download |
|----------|---------|----------|
| Node.js | v18+ atau v20+ | [nodejs.org](https://nodejs.org) |
| npm | v9+ | Sudah termasuk dengan Node.js |
| PostgreSQL | v12+ | [postgresql.org](https://www.postgresql.org) |
| Git | Latest | [git-scm.com](https://git-scm.com) |

### Verifikasi Instalasi:
```bash
node --version    # v18.0.0 atau lebih tinggi
npm --version     # v9.0.0 atau lebih tinggi
psql --version    # PostgreSQL 12.0 atau lebih tinggi
```

---

## 📦 Installation

### Step 1: Clone Repository
```bash
git clone https://github.com/yourusername/mganik-api.git
cd mganik-api
```

### Step 2: Install Dependencies
```bash
npm install
```

Ini akan menginstall semua packages yang terdaftar di `package.json`

### Step 3: Setup Environment Variables
```bash
# Copy .env.example ke .env
cp .env.example .env
```

**Edit `.env` dengan konfigurasi Anda:**

```env
# Environment
NODE_ENV=development

# Server
PORT=3001

# Database (PostgreSQL)
# Format: postgresql://[user]:[password]@[host]:[port]/[database]
DATABASE_URL=postgresql://postgres:your_password@localhost:5432/inventory_db

# CORS - Frontend URL yang diizinkan
CORS_ORIGIN=http://localhost:3000

# Connection Pool
DATABASE_POOL_MIN=5
DATABASE_POOL_MAX=20
```

**Contoh konfigurasi lokal:**
```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/inventory_db
```

**Contoh dengan cloud database (Vercel, Render, etc):**
```env
DATABASE_URL=postgresql://user:password@remote-host.com:5432/database_name
```

### Step 4: Verify PostgreSQL Connection

```bash
# Test koneksi ke database (pastikan server PostgreSQL running)
psql -U postgres -h localhost -d postgres

# Jika berhasil, maka Anda siap melanjutkan
```

---

## 🗄️ Database Setup

### Step 1: Generate Prisma Client
```bash
npm run prisma:generate
```

Ini akan generate Prisma Client berdasarkan schema.prisma

### Step 2: Run Migrations & Auto-Seed

```bash
npm run prisma:migrate
```

Perintah ini akan secara otomatis:
- ✅ Create database jika belum ada
- ✅ Jalankan semua migration files
  - `20250214_init/` - Membuat tables (categories, products, stock_logs)
  - `20250214_seed_data/` - Insert sample data
- ✅ Jalankan seed.ts untuk populate produk
- ✅ Generate Prisma Client

**Output yang diharapkan:**
```
Environment variables loaded from .env
Prisma schema loaded from prisma/schema.prisma
✔ Your database is now in sync with your Prisma schema.

✨ Introspecting Prisma schema and implementing changes...

🌱 Starting database seeding...
✅ Categories created/verified: 5
✅ Products created: 20
🎉 Seeding completed successfully!
```

### Step 3: Verifikasi Database (Optional)

Gunakan Prisma Studio untuk melihat data secara visual:

```bash
npm run prisma:studio
```

Ini akan membuka UI di `http://localhost:5555` dimana Anda bisa:
- ✅ Lihat semua data di tabel
- ✅ Edit data secara real-time
- ✅ Lihat relationships antar tabel

---

## 🚀 Running the Project

### Development Mode (dengan Auto-Reload)

```bash
npm run dev
```

**Output:**
```
🚀 Server running on port 3001
📊 Environment: development
```

Server akan otomatis reload ketika ada perubahan file.

**Test health endpoint:**
```bash
curl http://localhost:3001/health
```

Expected response:
```json
{
  "status": "OK",
  "timestamp": "2026-02-14T10:30:45.123Z",
  "uptime": 5.234
}
```

### Production Mode

```bash
# 1. Build TypeScript ke JavaScript
npm run build

# 2. Jalankan compiled version
npm start
```

Ini akan:
- Generate folder `dist/` dengan JavaScript transpiled
- Menjalankan aplikasi dari `dist/index.js`

### Testing

```bash
# Run all tests
npm test

# Run specific test file
npm test -- src/tests/inventory.test.ts

# Run dengan coverage report
npm test -- --coverage
```

---

## 🔌 API Endpoints

### Base URL
```
http://localhost:3001/api/inventory
```

### Health Check
```
GET /health
Response: { status: "OK", timestamp, uptime }
```

### Categories

**Create Category**
```bash
POST /api/inventory/categories
Content-Type: application/json

{
  "name": "Electronics"
}
```

**Get All Categories**
```bash
GET /api/inventory/categories
```

### Products

**Create Product**
```bash
POST /api/inventory
Content-Type: application/json

{
  "name": "Laptop Dell",
  "stock": 15,
  "categoryId": 1
}
```

**Get Single Product**
```bash
GET /api/inventory/:id
```

**Get Inventory Report**
```bash
GET /api/inventory/report
```

**Reduce Stock**
```bash
PATCH /api/inventory/:id/reduce
Content-Type: application/json

{
  "quantity": 5
}
```

---

## 🧪 Testing dengan cURL

### 1. Create kategori terlebih dahulu
```bash
curl -X POST http://localhost:3001/api/inventory/categories \
  -H "Content-Type: application/json" \
  -d '{"name":"Electronics"}'
```

### 2. Lihat semua kategori
```bash
curl http://localhost:3001/api/inventory/categories
```

### 3. Create produk (gunakan categoryId dari response #1)
```bash
curl -X POST http://localhost:3001/api/inventory \
  -H "Content-Type: application/json" \
  -d '{"name":"Laptop","stock":10,"categoryId":1}'
```

### 4. Kurangi stock produk
```bash
curl -X PATCH http://localhost:3001/api/inventory/1/reduce \
  -H "Content-Type: application/json" \
  -d '{"quantity":5}'
```

### 5. Lihat laporan inventory
```bash
curl http://localhost:3001/api/inventory/report
```

---

## 📚 Useful npm Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Run development server with auto-reload |
| `npm run build` | Compile TypeScript to JavaScript |
| `npm start` | Run production server |
| `npm test` | Run unit tests |
| `npm run prisma:generate` | Generate Prisma Client |
| `npm run prisma:migrate` | Run migrations + seed |
| `npm run prisma:seed` | Run only the seed script |
| `npm run prisma:studio` | Open Prisma Studio UI (http://localhost:5555) |

---

## 🔍 Troubleshooting

### Error: Cannot find module '@prisma/client'
```bash
# Solution
npm run prisma:generate
npm install
```

### Error: Invalid value for '--ignoreDeprecations'
```bash
# Already fixed!
# File: tsconfig.json (ignoreDeprecations line sudah dihapus)
npm run build
```

### Database Connection Error
```
error code: P2024
error: Timed out fetching a new connection from the connection pool
```

**Solution:**
- Update `.env` dengan connection pool yang lebih besar
- Pastikan PostgreSQL server running
- Check DATABASE_URL format
  ```env
  DATABASE_URL=postgresql://user:password@host:5432/db?connection_limit=20&pool_timeout=20
  ```

### Foreign Key Constraint Violated
```
Foreign key constraint violated: `products_categoryId_fkey`
```

**Solution:**
- Pastikan categoryId sudah ada di database
- Buat category terlebih dahulu:
  ```bash
  curl -X POST http://localhost:3001/api/inventory/categories \
    -H "Content-Type: application/json" \
    -d '{"name":"Category Name"}'
  ```

### Port 3001 Already in Use
```bash
# Change PORT di .env atau kill existing process
PORT=3002 npm run dev

# Atau kill process menggunakan port 3001
lsof -ti:3001 | xargs kill -9
```

### Migration Failed / Need to Reset
```bash
# ⚠️ DANGER: Hapus semua data dan reset database
npm run prisma:migrate reset

# Ini akan:
# 1. Drop database
# 2. Create database baru
# 3. Jalankan semua migrations
# 4. Jalankan seed otomatis
```

---

## 📖 Additional Resources

- [Prisma Documentation](https://www.prisma.io/docs/)
- [Express.js Guide](https://expressjs.com/)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
- [PostgreSQL Docs](https://www.postgresql.org/docs/)

---

## 📝 License

ISC

---

## 👨‍💻 Quick Start Summary

```bash
# 1. Clone & install
git clone <repo-url>
cd mganik-api
npm install

# 2. Setup environment
cp .env.example .env
# Edit .env dengan DATABASE_URL Anda

# 3. Setup database
npm run prisma:migrate

# 4. Run development server
npm run dev

# 5. Test API
curl http://localhost:3001/health
```

Server Anda sekarang running di `http://localhost:3001` ✨

---

**Last Updated:** February 14, 2026
