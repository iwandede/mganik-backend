# ⚡ Quick Start Guide

Get the Inventory Control Center running in 5 minutes!

## Prerequisites Check

```bash
node --version   # Should be 18+
npm --version    # Should be 8+
psql --version   # Should be 14+
```

## 🚀 Quick Setup

### Step 1: Clone & Install

```bash
# Navigate to project
cd inventory-control-center

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### Step 2: Database Setup

```bash
# Create PostgreSQL database
createdb inventory_db

# Or using psql
psql -U postgres
CREATE DATABASE inventory_db;
\q
```

### Step 3: Configure Environment

**Backend** (`backend/.env`):
```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/inventory_db?schema=public"
PORT=3001
NODE_ENV=development
CORS_ORIGIN=http://localhost:3000
```

**Frontend** (`frontend/.env.local`):
```env
NEXT_PUBLIC_API_URL=http://localhost:3001
```

### Step 4: Initialize Database

```bash
cd backend

# Generate Prisma Client
npm run prisma:generate

# Run migrations
npm run prisma:migrate

# Seed sample data (optional)
npx ts-node prisma/seed.ts
```

### Step 5: Start Servers

**Terminal 1 - Backend**:
```bash
cd backend
npm run dev
```

**Terminal 2 - Frontend**:
```bash
cd frontend
npm run dev
```

### Step 6: Access Application

Open browser and navigate to:
```
http://localhost:3000
```

Backend API:
```
http://localhost:3001/health
```

---

## 🧪 Run Tests

### Backend Tests (including race condition test)

```bash
cd backend
npm test
```

Expected output:
```
PASS  src/tests/inventory.test.ts
  ✓ should prevent race condition with concurrent requests (150ms)
  ✓ should successfully reduce stock when sufficient (45ms)
  ✓ should reject reduction when stock insufficient (38ms)
  ✓ should automatically create stock log on reduction (42ms)
```

### Frontend Tests

```bash
cd frontend
npm test
```

---

## 🔍 Verify Installation

### Check Backend Health

```bash
curl http://localhost:3001/health
```

Expected response:
```json
{
  "status": "OK",
  "timestamp": "2025-02-14T10:30:00.000Z",
  "uptime": 123.45
}
```

### Check Database Connection

```bash
cd backend
npx prisma studio
```

Opens Prisma Studio at `http://localhost:5555` to view database.

### Test API Endpoint

```bash
# Get inventory report
curl http://localhost:3001/api/inventory/report

# Reduce stock (requires existing product ID)
curl -X PATCH http://localhost:3001/api/inventory/1/reduce \
  -H "Content-Type: application/json" \
  -d '{"quantity": 2}'
```

---

## 🐛 Troubleshooting

### Issue: "Cannot connect to database"

**Solution 1**: Check PostgreSQL is running
```bash
# macOS/Linux
pg_ctl status

# Or
sudo systemctl status postgresql
```

**Solution 2**: Verify DATABASE_URL in `.env`
```bash
cd backend
cat .env | grep DATABASE_URL
```

### Issue: "Port 3000 already in use"

**Solution**: Kill process or use different port
```bash
# Kill process on port 3000
lsof -ti:3000 | xargs kill -9

# Or change port in frontend
cd frontend
npm run dev -- -p 3001
```

### Issue: "Prisma Client not generated"

**Solution**: Generate Prisma Client
```bash
cd backend
npm run prisma:generate
```

### Issue: "Module not found"

**Solution**: Reinstall dependencies
```bash
# Backend
cd backend
rm -rf node_modules package-lock.json
npm install

# Frontend
cd frontend
rm -rf node_modules package-lock.json
npm install
```

---

## 📊 Sample Data

After seeding, you'll have:
- **4 Categories**: Electronics, Furniture, Clothing, Food & Beverages
- **9 Products**: Various items with different stock levels

To re-seed (⚠️ Warning: Clears existing data):
```bash
cd backend
npx prisma migrate reset
npx ts-node prisma/seed.ts
```

---

## 🎯 What to Try

1. **View Dashboard**: See all products grouped by category
2. **Reduce Stock**: Click "Reduce Stock" button, enter quantity
3. **Watch Sync**: See real-time sync indicator after reduction
4. **Test Race Condition**: Open 2 browser tabs, try reducing same product simultaneously
5. **Check Logs**: View `stock_logs` table in Prisma Studio

---

## 📚 Next Steps

1. Read [README.md](./README.md) for full documentation
2. Read [TECHNICAL_EXPLANATION.md](./TECHNICAL_EXPLANATION.md) for deep dive
3. Explore API endpoints at `http://localhost:3001/api/inventory`
4. Run tests to understand the implementation
5. Modify and experiment!

---

## ⚙️ Development Commands

### Backend
```bash
npm run dev          # Start dev server with hot reload
npm run build        # Build for production
npm run start        # Start production server
npm test             # Run tests
npm run prisma:studio # Open Prisma Studio
```

### Frontend
```bash
npm run dev          # Start dev server
npm run build        # Build for production
npm run start        # Start production server
npm test             # Run tests
npm run lint         # Run ESLint
```

---

## 🎉 Success!

If you see the dashboard with products, congratulations! The system is running correctly.

**Happy Coding! 🚀**
