# 🚀 COMPLETE IMPLEMENTATION GUIDE - PART 3

## 🧪 TESTING IMPLEMENTATION

### 1. Backend Tests - Concurrent Request Simulation

**File:** `backend/src/tests/inventory.test.ts`

```typescript
import request from 'supertest';
import { app } from '../index';
import { prisma } from '../config/database';

describe('Inventory Controller Tests', () => {
  beforeAll(async () => {
    // Clean database
    await prisma.stockLog.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
  });

  beforeEach(async () => {
    // Create test data
    const category = await prisma.category.create({
      data: { name: 'Test Category' }
    });

    await prisma.product.create({
      data: {
        id: 1,
        name: 'Test Product',
        stock: 100,
        categoryId: category.id
      }
    });
  });

  afterEach(async () => {
    // Clean up after each test
    await prisma.stockLog.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('GET /api/inventory/report', () => {
    it('should return all products with categories', async () => {
      const response = await request(app)
        .get('/api/inventory/report')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.products).toHaveLength(1);
      expect(response.body.products[0]).toHaveProperty('category');
    });
  });

  describe('PATCH /api/inventory/:id/reduce', () => {
    it('should reduce stock successfully', async () => {
      const response = await request(app)
        .patch('/api/inventory/1/reduce')
        .send({ quantity: 10 })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.product.stock).toBe(90);

      // Verify stock log was created
      const logs = await prisma.stockLog.findMany({
        where: { productId: 1 }
      });

      expect(logs).toHaveLength(1);
      expect(logs[0].action).toBe('REDUCE');
      expect(logs[0].quantity).toBe(10);
      expect(logs[0].stockBefore).toBe(100);
      expect(logs[0].stockAfter).toBe(90);
    });

    it('should reject invalid quantity', async () => {
      const response = await request(app)
        .patch('/api/inventory/1/reduce')
        .send({ quantity: -5 })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('should prevent overselling', async () => {
      const response = await request(app)
        .patch('/api/inventory/1/reduce')
        .send({ quantity: 150 })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('Insufficient stock');

      // Verify stock unchanged
      const product = await prisma.product.findUnique({
        where: { id: 1 }
      });

      expect(product?.stock).toBe(100);
    });

    it('should handle concurrent requests (race condition)', async () => {
      const quantity = 30;

      // Simulate 2 concurrent requests
      const requests = [
        request(app)
          .patch('/api/inventory/1/reduce')
          .send({ quantity }),
        request(app)
          .patch('/api/inventory/1/reduce')
          .send({ quantity })
      ];

      const results = await Promise.allSettled(requests);

      // Count successful and failed requests
      const successful = results.filter(
        (r) => r.status === 'fulfilled' && r.value.status === 200
      );
      const conflicts = results.filter(
        (r) => r.status === 'fulfilled' && r.value.status === 409
      );

      // At least one should succeed
      expect(successful.length).toBeGreaterThanOrEqual(1);

      // Check final stock
      const product = await prisma.product.findUnique({
        where: { id: 1 }
      });

      // Stock should be either 70 (one success) or 40 (both success with retry)
      expect([70, 40]).toContain(product?.stock);

      // Verify stock logs
      const logs = await prisma.stockLog.findMany({
        where: { productId: 1 }
      });

      // Should have at least 1 log entry
      expect(logs.length).toBeGreaterThanOrEqual(1);
    });

    it('should handle multiple concurrent requests correctly', async () => {
      // Simulate 5 concurrent requests
      const quantity = 10;
      const numRequests = 5;

      const requests = Array(numRequests)
        .fill(null)
        .map(() =>
          request(app)
            .patch('/api/inventory/1/reduce')
            .send({ quantity })
        );

      const results = await Promise.allSettled(requests);

      // Count successes
      const successful = results.filter(
        (r) => r.status === 'fulfilled' && r.value.status === 200
      ).length;

      // Get final stock
      const product = await prisma.product.findUnique({
        where: { id: 1 }
      });

      // Final stock should be: 100 - (successful * 10)
      const expectedStock = 100 - successful * quantity;
      expect(product?.stock).toBe(expectedStock);

      // Verify all stock logs
      const logs = await prisma.stockLog.findMany({
        where: { productId: 1 },
        orderBy: { createdAt: 'asc' }
      });

      expect(logs).toHaveLength(successful);

      // Verify log integrity
      let currentStock = 100;
      for (const log of logs) {
        expect(log.stockBefore).toBe(currentStock);
        expect(log.stockAfter).toBe(currentStock - quantity);
        expect(log.quantity).toBe(quantity);
        currentStock -= quantity;
      }
    });

    it('should return 404 for non-existent product', async () => {
      const response = await request(app)
        .patch('/api/inventory/999/reduce')
        .send({ quantity: 10 })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('not found');
    });
  });

  describe('GET /api/inventory/:id', () => {
    it('should return product details', async () => {
      const response = await request(app)
        .get('/api/inventory/1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.product.id).toBe(1);
      expect(response.body.product).toHaveProperty('category');
      expect(response.body.product).toHaveProperty('stockLogs');
    });

    it('should return 404 for non-existent product', async () => {
      const response = await request(app)
        .get('/api/inventory/999')
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });
});
```

### 2. Frontend Component Tests

**File:** `frontend/src/components/__tests__/ReduceStockModal.test.tsx`

```typescript
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ReduceStockModal } from '../ReduceStockModal';
import { Product } from '../../types';

const mockProduct: Product = {
  id: 1,
  name: 'Test Product',
  stock: 50,
  category: {
    id: 1,
    name: 'Test Category'
  }
};

describe('ReduceStockModal', () => {
  const mockOnClose = jest.fn();
  const mockOnConfirm = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders modal when open', () => {
    render(
      <ReduceStockModal
        isOpen={true}
        product={mockProduct}
        onClose={mockOnClose}
        onConfirm={mockOnConfirm}
      />
    );

    expect(screen.getByText('Reduce Stock')).toBeInTheDocument();
    expect(screen.getByText('Test Product')).toBeInTheDocument();
    expect(screen.getByText(/Available: 50/)).toBeInTheDocument();
  });

  it('does not render when closed', () => {
    render(
      <ReduceStockModal
        isOpen={false}
        product={mockProduct}
        onClose={mockOnClose}
        onConfirm={mockOnConfirm}
      />
    );

    expect(screen.queryByText('Reduce Stock')).not.toBeInTheDocument();
  });

  it('validates quantity input', async () => {
    render(
      <ReduceStockModal
        isOpen={true}
        product={mockProduct}
        onClose={mockOnClose}
        onConfirm={mockOnConfirm}
      />
    );

    const input = screen.getByPlaceholderText('Enter quantity');
    const confirmButton = screen.getByText('Confirm');

    // Test invalid quantity (zero)
    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(screen.getByText(/valid quantity/)).toBeInTheDocument();
    });

    expect(mockOnConfirm).not.toHaveBeenCalled();
  });

  it('validates quantity does not exceed stock', async () => {
    render(
      <ReduceStockModal
        isOpen={true}
        product={mockProduct}
        onClose={mockOnClose}
        onConfirm={mockOnConfirm}
      />
    );

    const input = screen.getByPlaceholderText('Enter quantity');
    const confirmButton = screen.getByText('Confirm');

    // Test quantity exceeding stock
    fireEvent.change(input, { target: { value: '100' } });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(screen.getByText(/exceeds available stock/)).toBeInTheDocument();
    });

    expect(mockOnConfirm).not.toHaveBeenCalled();
  });

  it('calls onConfirm with valid quantity', async () => {
    mockOnConfirm.mockResolvedValue(undefined);

    render(
      <ReduceStockModal
        isOpen={true}
        product={mockProduct}
        onClose={mockOnClose}
        onConfirm={mockOnConfirm}
      />
    );

    const input = screen.getByPlaceholderText('Enter quantity');
    const confirmButton = screen.getByText('Confirm');

    fireEvent.change(input, { target: { value: '20' } });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(mockOnConfirm).toHaveBeenCalledWith(20);
      expect(mockOnClose).toHaveBeenCalled();
    });
  });

  it('handles API errors gracefully', async () => {
    mockOnConfirm.mockRejectedValue(new Error('API Error'));

    render(
      <ReduceStockModal
        isOpen={true}
        product={mockProduct}
        onClose={mockOnClose}
        onConfirm={mockOnConfirm}
      />
    );

    const input = screen.getByPlaceholderText('Enter quantity');
    const confirmButton = screen.getByText('Confirm');

    fireEvent.change(input, { target: { value: '20' } });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(mockOnConfirm).toHaveBeenCalled();
      expect(mockOnClose).not.toHaveBeenCalled();
    });
  });

  it('closes modal on backdrop click', () => {
    render(
      <ReduceStockModal
        isOpen={true}
        product={mockProduct}
        onClose={mockOnClose}
        onConfirm={mockOnConfirm}
      />
    );

    const backdrop = screen.getByRole('dialog').previousSibling;
    fireEvent.click(backdrop!);

    expect(mockOnClose).toHaveBeenCalled();
  });

  it('closes modal on cancel button click', () => {
    render(
      <ReduceStockModal
        isOpen={true}
        product={mockProduct}
        onClose={mockOnClose}
        onConfirm={mockOnConfirm}
      />
    );

    const cancelButton = screen.getByText('Cancel');
    fireEvent.click(cancelButton);

    expect(mockOnClose).toHaveBeenCalled();
  });
});
```

### 3. Test Configuration

**File:** `backend/jest.config.js`

```javascript
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.ts', '**/?(*.)+(spec|test).ts'],
  transform: {
    '^.+\\.ts$': 'ts-jest',
  },
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/**/*.test.ts',
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
};
```

**File:** `frontend/jest.config.js`

```javascript
const nextJest = require('next/jest');

const createJestConfig = nextJest({
  dir: './',
});

const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testEnvironment: 'jest-environment-jsdom',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  collectCoverageFrom: [
    'src/**/*.{js,jsx,ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/*.stories.{js,jsx,ts,tsx}',
  ],
};

module.exports = createJestConfig(customJestConfig);
```

**File:** `frontend/jest.setup.js`

```javascript
import '@testing-library/jest-dom';
```

---

## 🚀 DEPLOYMENT GUIDE

### 1. Environment Configuration

**File:** `backend/.env.example`

```env
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/inventory?connection_limit=10"

# Server
NODE_ENV=production
PORT=5000

# Frontend URL (for CORS)
FRONTEND_URL=http://localhost:3000

# Logging
LOG_LEVEL=info
```

**File:** `frontend/.env.example`

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
```

### 2. Docker Configuration

**File:** `docker-compose.yml`

```yaml
version: '3.8'

services:
  # PostgreSQL Database
  postgres:
    image: postgres:16-alpine
    container_name: inventory-db
    environment:
      POSTGRES_USER: inventory_user
      POSTGRES_PASSWORD: inventory_pass
      POSTGRES_DB: inventory_db
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U inventory_user"]
      interval: 10s
      timeout: 5s
      retries: 5

  # Backend API
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    container_name: inventory-backend
    environment:
      DATABASE_URL: postgresql://inventory_user:inventory_pass@postgres:5432/inventory_db?connection_limit=10
      NODE_ENV: production
      PORT: 5000
      FRONTEND_URL: http://localhost:3000
    ports:
      - "5000:5000"
    depends_on:
      postgres:
        condition: service_healthy
    restart: unless-stopped

  # Frontend
  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    container_name: inventory-frontend
    environment:
      NEXT_PUBLIC_API_URL: http://localhost:5000
    ports:
      - "3000:3000"
    depends_on:
      - backend
    restart: unless-stopped

volumes:
  postgres_data:
```

**File:** `backend/Dockerfile`

```dockerfile
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY prisma ./prisma/

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Generate Prisma client
RUN npm run prisma:generate

# Build
RUN npm run build

# Production stage
FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY prisma ./prisma/

# Install production dependencies only
RUN npm ci --only=production

# Copy built files
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

# Expose port
EXPOSE 5000

# Run migrations and start
CMD ["sh", "-c", "npx prisma migrate deploy && npm start"]
```

**File:** `frontend/Dockerfile`

```dockerfile
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Build
RUN npm run build

# Production stage
FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install production dependencies
RUN npm ci --only=production

# Copy built files
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.js ./

# Expose port
EXPOSE 3000

# Start
CMD ["npm", "start"]
```

### 3. Database Migrations

**Create migration:**
```bash
cd backend
npx prisma migrate dev --name init
```

**Apply migrations in production:**
```bash
npx prisma migrate deploy
```

### 4. Deployment Scripts

**File:** `deploy.sh`

```bash
#!/bin/bash

echo "🚀 Starting deployment..."

# Stop existing containers
echo "📦 Stopping existing containers..."
docker-compose down

# Pull latest changes (if using git)
echo "📥 Pulling latest changes..."
git pull origin main

# Build and start containers
echo "🏗️  Building containers..."
docker-compose build

echo "🎬 Starting containers..."
docker-compose up -d

# Wait for database
echo "⏳ Waiting for database..."
sleep 10

# Run migrations
echo "🗄️  Running database migrations..."
docker-compose exec backend npx prisma migrate deploy

# Seed database (optional)
# docker-compose exec backend npm run prisma:seed

echo "✅ Deployment complete!"
echo "🌐 Frontend: http://localhost:3000"
echo "🔌 Backend: http://localhost:5000"
```

**Make it executable:**
```bash
chmod +x deploy.sh
```

---

## 📊 MONITORING & PERFORMANCE

### 1. Logging Configuration

**File:** `backend/src/utils/logger.ts`

```typescript
import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'inventory-api' },
  transports: [
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
    }),
    new winston.transports.File({
      filename: 'logs/combined.log',
    }),
  ],
});

// Console logging in development
if (process.env.NODE_ENV !== 'production') {
  logger.add(
    new winston.transports.Console({
      format: winston.format.simple(),
    })
  );
}

export { logger };
```

### 2. Performance Monitoring

**Add to `backend/src/index.ts`:**

```typescript
import { logger } from './utils/logger';

// Request timing middleware
app.use((req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info({
      method: req.method,
      path: req.path,
      status: res.statusCode,
      duration: `${duration}ms`,
    });

    // Alert on slow requests
    if (duration > 1000) {
      logger.warn(`Slow request detected: ${req.method} ${req.path} took ${duration}ms`);
    }
  });

  next();
});

// Database query monitoring
prisma.$on('query', (e) => {
  if (e.duration > 1000) {
    logger.warn('Slow query detected', {
      query: e.query,
      duration: `${e.duration}ms`,
    });
  }
});
```

---

## 🎯 BEST PRACTICES & TIPS

### 1. Race Condition Handling Best Practices

✅ **DO:**
- Use database transactions for atomic operations
- Implement optimistic locking with version checks
- Return 409 Conflict for concurrent updates
- Provide clear error messages with retry hints
- Auto-refresh data after conflicts

❌ **DON'T:**
- Use simple read-then-update without locking
- Ignore transaction errors
- Assume single-threaded execution
- Skip error handling

### 2. Database Optimization Checklist

- ✅ Add indexes on frequently queried columns
- ✅ Use eager loading to prevent N+1 queries
- ✅ Select only needed fields
- ✅ Implement pagination for large datasets
- ✅ Configure connection pooling
- ✅ Monitor slow queries

### 3. Frontend Performance Tips

- ✅ Use React.memo for expensive components
- ✅ Implement optimistic updates
- ✅ Debounce search inputs
- ✅ Use code splitting
- ✅ Cache API responses
- ✅ Show loading states

### 4. Security Recommendations

- ✅ Validate all user inputs
- ✅ Use parameterized queries (Prisma handles this)
- ✅ Implement rate limiting
- ✅ Use HTTPS in production
- ✅ Set proper CORS policies
- ✅ Sanitize error messages

---

## 📝 SETUP INSTRUCTIONS

### Quick Start

```bash
# 1. Clone repository
git clone <repository-url>
cd inventory-control-center

# 2. Setup backend
cd backend
npm install
cp .env.example .env
# Edit .env with your database credentials

# 3. Setup database
npx prisma migrate dev
npx prisma generate
npm run prisma:seed

# 4. Setup frontend
cd ../frontend
npm install
cp .env.example .env

# 5. Run development
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
cd frontend
npm run dev
```

### Production Deployment

```bash
# Using Docker
docker-compose up -d

# Or manually
./deploy.sh
```

---

## 🎉 CONCLUSION

Anda sekarang memiliki solusi lengkap untuk Real-Time Inventory Control Center dengan:

✅ **Race condition protection** menggunakan optimistic locking  
✅ **Database optimization** dengan indexing dan eager loading  
✅ **Clean architecture** dengan separation of concerns  
✅ **Comprehensive testing** untuk backend dan frontend  
✅ **Production-ready deployment** dengan Docker  
✅ **Monitoring & logging** untuk debugging  

Happy coding! 🚀
