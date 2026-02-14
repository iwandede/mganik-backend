# 🚀 COMPLETE IMPLEMENTATION GUIDE

## 📁 Project Structure

```
inventory-control-center/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   └── database.ts          # Prisma client setup
│   │   ├── controllers/
│   │   │   └── inventoryController.ts  # Business logic
│   │   ├── middleware/
│   │   │   ├── errorHandler.ts      # Error handling
│   │   │   └── validation.ts        # Input validation
│   │   ├── routes/
│   │   │   └── inventory.ts         # API routes
│   │   ├── tests/
│   │   │   └── inventory.test.ts    # Unit & integration tests
│   │   ├── types/
│   │   │   └── index.ts             # TypeScript types
│   │   └── index.ts                 # Express app entry
│   ├── prisma/
│   │   ├── schema.prisma            # Database schema
│   │   └── seed.ts                  # Seed data
│   ├── package.json
│   ├── tsconfig.json
│   └── .env
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── InventoryTable.tsx
│   │   │   ├── ReduceStockModal.tsx
│   │   │   ├── StockSyncIndicator.tsx
│   │   │   └── __tests__/
│   │   │       └── ReduceStockModal.test.tsx
│   │   ├── hooks/
│   │   │   └── useInventory.ts
│   │   ├── pages/
│   │   │   ├── _app.tsx
│   │   │   └── index.tsx
│   │   ├── services/
│   │   │   └── api.ts
│   │   └── types/
│   │       └── index.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── next.config.js
│
├── docker-compose.yml
├── README.md
├── API_DOCUMENTATION.md
└── TECHNICAL_EXPLANATION.md
```

---

## 🗄️ BACKEND IMPLEMENTATION

### 1. Database Schema (Prisma)

**File:** `backend/prisma/schema.prisma`

```prisma
// This is your Prisma schema file,
// learn more about it in the docs: https://pris.ly/d/prisma-schema

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"  // Change to "sqlite" for development
  url      = env("DATABASE_URL")
}

model Product {
  id         Int         @id @default(autoincrement())
  name       String
  stock      Int
  categoryId Int
  category   Category    @relation(fields: [categoryId], references: [id])
  stockLogs  StockLog[]
  createdAt  DateTime    @default(now())
  updatedAt  DateTime    @updatedAt

  @@index([categoryId])
  @@index([stock])
  @@index([categoryId, stock])
}

model Category {
  id       Int       @id @default(autoincrement())
  name     String    @unique
  products Product[]
}

model StockLog {
  id          Int      @id @default(autoincrement())
  productId   Int
  product     Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  action      String   // "REDUCE", "ADD", "ADJUST"
  quantity    Int
  stockBefore Int
  stockAfter  Int
  createdAt   DateTime @default(now())

  @@index([productId])
  @@index([createdAt])
  @@index([productId, createdAt])
}
```

### 2. Database Configuration

**File:** `backend/src/config/database.ts`

```typescript
import { PrismaClient } from '@prisma/client';

// Singleton pattern for Prisma client
const globalForPrisma = global as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' 
      ? ['query', 'error', 'warn'] 
      : ['error'],
    errorFormat: 'minimal',
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

// Graceful shutdown
process.on('SIGINT', async () => {
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await prisma.$disconnect();
  process.exit(0);
});
```

### 3. TypeScript Types

**File:** `backend/src/types/index.ts`

```typescript
import { Product, Category, StockLog } from '@prisma/client';

export type ProductWithCategory = Product & {
  category: Category;
};

export type ProductWithLogs = Product & {
  stockLogs: StockLog[];
};

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
}

export interface ReduceStockRequest {
  quantity: number;
}

export interface ReduceStockResponse {
  success: boolean;
  product: ProductWithCategory;
  message?: string;
}

export interface InventoryReportResponse {
  success: boolean;
  products: ProductWithCategory[];
  total: number;
}
```

### 4. Controller Implementation (CORE LOGIC)

**File:** `backend/src/controllers/inventoryController.ts`

```typescript
import { Request, Response } from 'express';
import { prisma } from '../config/database';
import { Prisma } from '@prisma/client';

/**
 * PATCH /api/inventory/:id/reduce
 * Reduce product stock with race condition protection
 */
export const reduceStock = async (req: Request, res: Response) => {
  try {
    const productId = parseInt(req.params.id);
    const { quantity } = req.body;

    // Validate quantity
    if (!quantity || quantity <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Quantity must be greater than 0'
      });
    }

    // Execute in transaction with optimistic locking
    const result = await prisma.$transaction(
      async (tx) => {
        // 1. Fetch current product data
        const product = await tx.product.findUnique({
          where: { id: productId },
          include: { category: true }
        });

        if (!product) {
          throw new Error('Product not found');
        }

        // 2. Validate sufficient stock
        if (product.stock < quantity) {
          throw new Error(
            `Insufficient stock. Available: ${product.stock}, Requested: ${quantity}`
          );
        }

        const newStock = product.stock - quantity;

        // 3. Update with optimistic locking
        // The WHERE clause ensures we only update if stock hasn't changed
        const updateResult = await tx.product.updateMany({
          where: {
            id: productId,
            stock: product.stock  // ← CRITICAL: Race condition protection
          },
          data: {
            stock: newStock,
            updatedAt: new Date()
          }
        });

        // 4. Check if update was successful
        if (updateResult.count === 0) {
          // Stock was modified by another transaction
          throw new Error(
            'CONFLICT: Stock was modified by another user. Please refresh and try again.'
          );
        }

        // 5. Create audit log
        await tx.stockLog.create({
          data: {
            productId,
            action: 'REDUCE',
            quantity,
            stockBefore: product.stock,
            stockAfter: newStock
          }
        });

        // 6. Return updated product
        return {
          success: true,
          product: {
            ...product,
            stock: newStock
          }
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5000,  // Maximum wait time (ms)
        timeout: 10000  // Transaction timeout (ms)
      }
    );

    res.json(result);
  } catch (error: any) {
    console.error('Error in reduceStock:', error);

    // Handle conflict errors (race condition detected)
    if (error.message.includes('CONFLICT')) {
      return res.status(409).json({
        success: false,
        message: error.message.replace('CONFLICT: ', ''),
        retryable: true
      });
    }

    // Handle validation errors
    if (
      error.message.includes('Insufficient stock') ||
      error.message.includes('not found')
    ) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    // Handle database errors
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return res.status(500).json({
        success: false,
        message: 'Database error occurred'
      });
    }

    // Generic error
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

/**
 * GET /api/inventory/report
 * Get inventory report with optimized query
 */
export const getInventoryReport = async (req: Request, res: Response) => {
  try {
    // Query with eager loading (prevents N+1)
    const products = await prisma.product.findMany({
      select: {
        id: true,
        name: true,
        stock: true,
        category: {
          select: {
            id: true,
            name: true
          }
        },
        updatedAt: true
      },
      orderBy: [
        { stock: 'asc' },  // Low stock first
        { name: 'asc' }
      ]
    });

    res.json({
      success: true,
      products,
      total: products.length
    });
  } catch (error) {
    console.error('Error in getInventoryReport:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch inventory report'
    });
  }
};

/**
 * GET /api/inventory/:id
 * Get single product details
 */
export const getProductById = async (req: Request, res: Response) => {
  try {
    const productId = parseInt(req.params.id);

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        category: true,
        stockLogs: {
          orderBy: { createdAt: 'desc' },
          take: 10  // Last 10 logs
        }
      }
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    res.json({
      success: true,
      product
    });
  } catch (error) {
    console.error('Error in getProductById:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch product'
    });
  }
};
```

### 5. Validation Middleware

**File:** `backend/src/middleware/validation.ts`

```typescript
import { body, param, validationResult } from 'express-validator';
import { Request, Response, NextFunction } from 'express';

export const validateReduceStock = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('Product ID must be a positive integer')
    .toInt(),
  
  body('quantity')
    .isInt({ min: 1 })
    .withMessage('Quantity must be a positive integer')
    .toInt(),

  (req: Request, res: Response, next: NextFunction) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }
    next();
  }
];

export const validateProductId = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('Product ID must be a positive integer')
    .toInt(),

  (req: Request, res: Response, next: NextFunction) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID'
      });
    }
    next();
  }
];
```

### 6. Error Handler Middleware

**File:** `backend/src/middleware/errorHandler.ts`

```typescript
import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';

export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  console.error('Error occurred:', {
    message: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    path: req.path,
    method: req.method
  });

  // Prisma errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002':
        return res.status(409).json({
          success: false,
          message: 'Record already exists'
        });
      case 'P2025':
        return res.status(404).json({
          success: false,
          message: 'Record not found'
        });
      case 'P2003':
        return res.status(400).json({
          success: false,
          message: 'Foreign key constraint failed'
        });
      default:
        return res.status(500).json({
          success: false,
          message: 'Database error occurred'
        });
    }
  }

  // Validation errors
  if (err instanceof Prisma.PrismaClientValidationError) {
    return res.status(400).json({
      success: false,
      message: 'Invalid data provided'
    });
  }

  // Default error
  res.status(500).json({
    success: false,
    message: err.message || 'Internal server error'
  });
};

export const notFoundHandler = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.path} not found`
  });
};
```

### 7. Routes Configuration

**File:** `backend/src/routes/inventory.ts`

```typescript
import { Router } from 'express';
import {
  reduceStock,
  getInventoryReport,
  getProductById
} from '../controllers/inventoryController';
import {
  validateReduceStock,
  validateProductId
} from '../middleware/validation';

const router = Router();

/**
 * GET /api/inventory/report
 * Get all products with categories
 */
router.get('/report', getInventoryReport);

/**
 * GET /api/inventory/:id
 * Get product by ID
 */
router.get('/:id', validateProductId, getProductById);

/**
 * PATCH /api/inventory/:id/reduce
 * Reduce product stock
 */
router.patch('/:id/reduce', validateReduceStock, reduceStock);

export default router;
```

### 8. Express App Entry Point

**File:** `backend/src/index.ts`

```typescript
import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import inventoryRoutes from './routes/inventory';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

// Load environment variables
dotenv.config();

const app: Express = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(helmet());  // Security headers
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));  // Logging

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/inventory', inventoryRoutes);

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

// Start server
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
  });
}

export { app };
```

### 9. Database Seeding

**File:** `backend/prisma/seed.ts`

```typescript
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seeding...');

  // Clear existing data
  await prisma.stockLog.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();

  // Create categories
  const categories = await Promise.all([
    prisma.category.create({ data: { name: 'Electronics' } }),
    prisma.category.create({ data: { name: 'Furniture' } }),
    prisma.category.create({ data: { name: 'Office Supplies' } }),
  ]);

  console.log('✅ Created categories');

  // Create products
  const products = [
    { name: 'Laptop Dell XPS 13', stock: 50, categoryId: categories[0].id },
    { name: 'Mouse Logitech MX Master', stock: 100, categoryId: categories[0].id },
    { name: 'Keyboard Mechanical RGB', stock: 75, categoryId: categories[0].id },
    { name: 'Monitor 27" 4K', stock: 30, categoryId: categories[0].id },
    { name: 'Webcam HD 1080p', stock: 60, categoryId: categories[0].id },
    { name: 'Office Desk Standing', stock: 20, categoryId: categories[1].id },
    { name: 'Office Chair Ergonomic', stock: 15, categoryId: categories[1].id },
    { name: 'Bookshelf Wooden', stock: 25, categoryId: categories[1].id },
    { name: 'Notebook A4 100 pages', stock: 200, categoryId: categories[2].id },
    { name: 'Pen Blue Ballpoint', stock: 500, categoryId: categories[2].id },
    { name: 'Stapler Heavy Duty', stock: 80, categoryId: categories[2].id },
    { name: 'Printer Paper A4', stock: 150, categoryId: categories[2].id },
  ];

  for (const product of products) {
    await prisma.product.create({ data: product });
  }

  console.log('✅ Created products');

  // Create some initial stock logs
  await prisma.stockLog.createMany({
    data: [
      {
        productId: 1,
        action: 'ADD',
        quantity: 50,
        stockBefore: 0,
        stockAfter: 50
      },
      {
        productId: 2,
        action: 'ADD',
        quantity: 100,
        stockBefore: 0,
        stockAfter: 100
      }
    ]
  });

  console.log('✅ Created stock logs');
  console.log('🎉 Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
```

### 10. Package Configuration

**File:** `backend/package.json`

```json
{
  "name": "inventory-backend",
  "version": "1.0.0",
  "description": "Real-Time Inventory Control Center - Backend",
  "main": "dist/index.js",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "prisma:generate": "prisma generate",
    "prisma:migrate": "prisma migrate dev",
    "prisma:seed": "tsx prisma/seed.ts",
    "prisma:studio": "prisma studio",
    "test": "jest --coverage",
    "test:watch": "jest --watch",
    "lint": "eslint src/**/*.ts",
    "format": "prettier --write src/**/*.ts"
  },
  "dependencies": {
    "@prisma/client": "^5.20.0",
    "cors": "^2.8.5",
    "dotenv": "^16.4.5",
    "express": "^4.21.1",
    "express-validator": "^7.2.0",
    "helmet": "^8.0.0",
    "morgan": "^1.10.0"
  },
  "devDependencies": {
    "@types/cors": "^2.8.17",
    "@types/express": "^5.0.0",
    "@types/jest": "^29.5.14",
    "@types/morgan": "^1.9.9",
    "@types/node": "^22.9.0",
    "@types/supertest": "^6.0.2",
    "jest": "^29.7.0",
    "prisma": "^5.20.0",
    "supertest": "^7.0.0",
    "ts-jest": "^29.2.5",
    "tsx": "^4.19.2",
    "typescript": "^5.6.3"
  }
}
```

---

[Continue to Part 2: Frontend Implementation...]
