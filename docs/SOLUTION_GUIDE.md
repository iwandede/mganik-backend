# 🎯 SOLUTION GUIDE: Real-Time Inventory Control Center

## 📋 Daftar Isi
1. [Arsitektur Sistem](#arsitektur-sistem)
2. [Solusi Race Condition](#solusi-race-condition)
3. [Database Optimization](#database-optimization)
4. [Implementasi Backend](#implementasi-backend)
5. [Implementasi Frontend](#implementasi-frontend)
6. [Testing Strategy](#testing-strategy)
7. [Performance Considerations](#performance-considerations)

---

## 🏗️ Arsitektur Sistem

### Tech Stack
- **Backend**: Node.js + Express + TypeScript + Prisma ORM
- **Frontend**: Next.js + React + TypeScript + TailwindCSS
- **Database**: PostgreSQL (production) / SQLite (development)

### Database Schema

```prisma
model Product {
  id         Int         @id @default(autoincrement())
  name       String
  stock      Int
  categoryId Int
  category   Category    @relation(fields: [categoryId], references: [id])
  stockLogs  StockLog[]
  createdAt  DateTime    @default(now())
  updatedAt  DateTime    @updatedAt
}

model Category {
  id       Int       @id @default(autoincrement())
  name     String    @unique
  products Product[]
}

model StockLog {
  id          Int      @id @default(autoincrement())
  productId   Int
  product     Product  @relation(fields: [productId], references: [id])
  action      String   // "REDUCE" | "ADD" | "ADJUST"
  quantity    Int
  stockBefore Int
  stockAfter  Int
  createdAt   DateTime @default(now())
}
```

**Penjelasan Relasi:**
- `Product` memiliki relasi many-to-one dengan `Category`
- `Product` memiliki relasi one-to-many dengan `StockLog`
- Setiap perubahan stok akan tercatat di `StockLog`

---

## 🔒 Solusi Race Condition

### Masalah: Concurrent Stock Updates

Ketika 2+ user mengurangi stok secara bersamaan:

```
User A membaca stock = 10
User B membaca stock = 10
User A reduce 5 → stock = 5 ✓
User B reduce 7 → stock = 3 (HARUSNYA GAGAL!)
```

Hasil: Stok menjadi **-2** (overselling) ❌

### Solusi 1: Database Transaction dengan Locking (IMPLEMENTED)

#### Optimistic Locking
```typescript
// Menggunakan Prisma Transaction dengan WHERE condition
const result = await prisma.$transaction(async (tx) => {
  // 1. Ambil data terkini
  const product = await tx.product.findUnique({
    where: { id: productId }
  });

  if (!product) throw new Error('Product not found');
  
  // 2. Validasi stok
  if (product.stock < quantity) {
    throw new Error('Insufficient stock');
  }

  const newStock = product.stock - quantity;

  // 3. Update dengan WHERE condition (race-safe)
  const updated = await tx.product.updateMany({
    where: {
      id: productId,
      stock: product.stock  // ← KUNCI: Hanya update jika stock masih sama
    },
    data: { stock: newStock }
  });

  // 4. Cek apakah update berhasil
  if (updated.count === 0) {
    throw new Error('Stock changed by another user, please retry');
  }

  // 5. Catat log
  await tx.stockLog.create({
    data: {
      productId,
      action: 'REDUCE',
      quantity,
      stockBefore: product.stock,
      stockAfter: newStock
    }
  });

  return { success: true, newStock };
});
```

**Bagaimana ini mencegah race condition?**

1. **Atomic Operation**: Semua operasi dalam `$transaction` berjalan atomik
2. **Version Check**: `WHERE stock: product.stock` memastikan nilai belum berubah
3. **Retry Logic**: Jika `updated.count === 0`, artinya ada perubahan concurrent → client harus retry

#### Flow dengan Race Condition:

```
Time | User A                          | User B
-----|----------------------------------|----------------------------------
T1   | Read: stock = 10                |
T2   |                                 | Read: stock = 10
T3   | WHERE stock=10 SET stock=5      |
T4   | ✓ Success (stock → 5)           |
T5   |                                 | WHERE stock=10 SET stock=3
T6   |                                 | ✗ FAIL (count=0, stock sudah 5!)
T7   |                                 | Client retry dengan stock terbaru
```

### Solusi 2: Pessimistic Locking (Alternative)

Untuk database yang support `SELECT FOR UPDATE`:

```typescript
const result = await prisma.$transaction(async (tx) => {
  // Lock row sampai transaction selesai
  const product = await tx.$queryRaw<Product[]>`
    SELECT * FROM products 
    WHERE id = ${productId} 
    FOR UPDATE
  `;

  if (product[0].stock < quantity) {
    throw new Error('Insufficient stock');
  }

  // Update (row sudah ter-lock)
  await tx.product.update({
    where: { id: productId },
    data: { stock: product[0].stock - quantity }
  });
});
```

**Trade-offs:**
- ✅ Lebih aman (row di-lock)
- ❌ Slower (request lain harus wait)
- ❌ Risiko deadlock jika tidak hati-hati

**Kesimpulan:** Optimistic locking lebih cocok untuk inventory system dengan traffic tinggi.

---

## 🚀 Database Optimization

### 1. Indexing Strategy

```prisma
model Product {
  id         Int      @id @default(autoincrement())
  name       String
  stock      Int
  categoryId Int
  
  @@index([categoryId])           // ← Index untuk JOIN
  @@index([stock])                // ← Index untuk WHERE stock > 0
  @@index([categoryId, stock])    // ← Composite index untuk filtering
}

model StockLog {
  id        Int      @id @default(autoincrement())
  productId Int
  createdAt DateTime @default(now())
  
  @@index([productId])            // ← Index untuk JOIN
  @@index([createdAt])            // ← Index untuk ORDER BY
  @@index([productId, createdAt]) // ← Composite untuk history query
}
```

**Penjelasan:**
- Index pada `categoryId` mempercepat JOIN dengan Category
- Composite index `[categoryId, stock]` untuk query filtering
- Index pada `createdAt` untuk sorting logs

### 2. Query Optimization dengan Eager Loading

#### ❌ N+1 Query Problem

```typescript
// BAD: N+1 queries
const products = await prisma.product.findMany(); // 1 query

for (const product of products) {
  const category = await prisma.category.findUnique({
    where: { id: product.categoryId }
  }); // N queries (1 per product)
}
// Total: 1 + N queries
```

#### ✅ Eager Loading Solution

```typescript
// GOOD: 1 query dengan JOIN
const products = await prisma.product.findMany({
  include: {
    category: true  // ← LEFT JOIN categories
  }
});
// Total: 1 query
```

### 3. Select Only Required Fields

```typescript
// BAD: Fetch semua kolom
const products = await prisma.product.findMany();

// GOOD: Fetch hanya yang diperlukan
const products = await prisma.product.findMany({
  select: {
    id: true,
    name: true,
    stock: true,
    category: {
      select: {
        name: true  // ← Hanya ambil nama kategori
      }
    }
  }
});
```

**Performance Gain:**
- Mengurangi data transfer dari database
- Mempercepat serialization ke JSON
- Mengurangi memory usage

### 4. Pagination untuk Large Dataset

```typescript
// BAD: Load semua data
const products = await prisma.product.findMany();

// GOOD: Pagination
const products = await prisma.product.findMany({
  take: 50,      // Limit
  skip: page * 50,  // Offset
  orderBy: { id: 'asc' }
});
```

### 5. Connection Pooling

```typescript
// prisma/client configuration
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL
    }
  },
  // Connection pool settings
  log: ['query', 'error', 'warn'],
  errorFormat: 'minimal'
});

// Connection pool size via DATABASE_URL
// postgresql://user:pass@host:5432/db?connection_limit=10
```

**Best Practices:**
- Pool size = `(core_count * 2) + 1`
- Untuk server 4 cores: 9 connections
- Monitor idle connections

---

## 🔧 Implementasi Backend

### Controller Pattern

```typescript
// src/controllers/inventoryController.ts
export const reduceStock = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { quantity } = req.body;

    // Validasi input
    if (!quantity || quantity <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid quantity'
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      // Fetch current product
      const product = await tx.product.findUnique({
        where: { id: parseInt(id) },
        include: { category: true }
      });

      if (!product) {
        throw new Error('Product not found');
      }

      // Check stock availability
      if (product.stock < quantity) {
        throw new Error(
          `Insufficient stock. Available: ${product.stock}, Requested: ${quantity}`
        );
      }

      const newStock = product.stock - quantity;

      // Optimistic locking update
      const updated = await tx.product.updateMany({
        where: {
          id: parseInt(id),
          stock: product.stock  // Race condition protection
        },
        data: {
          stock: newStock,
          updatedAt: new Date()
        }
      });

      // Check if update was successful
      if (updated.count === 0) {
        throw new Error(
          'Stock was modified by another user. Please refresh and try again.'
        );
      }

      // Create stock log
      await tx.stockLog.create({
        data: {
          productId: parseInt(id),
          action: 'REDUCE',
          quantity,
          stockBefore: product.stock,
          stockAfter: newStock
        }
      });

      return {
        success: true,
        product: {
          ...product,
          stock: newStock
        }
      };
    }, {
      isolationLevel: 'ReadCommitted',  // Default, bisa diganti ke Serializable
      timeout: 10000  // 10 detik timeout
    });

    res.json(result);

  } catch (error: any) {
    // Handle different error types
    if (error.message.includes('Stock was modified')) {
      return res.status(409).json({  // 409 Conflict
        success: false,
        message: error.message,
        retryable: true
      });
    }

    if (error.message.includes('Insufficient stock')) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};
```

### Validation Middleware

```typescript
// src/middleware/validation.ts
import { body, param, validationResult } from 'express-validator';

export const validateReduceStock = [
  param('id').isInt().toInt(),
  body('quantity').isInt({ min: 1 }).toInt(),
  
  (req: Request, res: Response, next: NextFunction) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }
    next();
  }
];
```

### Error Handler Middleware

```typescript
// src/middleware/errorHandler.ts
export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  console.error('Error:', err);

  // Prisma errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2025') {
      return res.status(404).json({
        success: false,
        message: 'Record not found'
      });
    }
  }

  // Default error
  res.status(500).json({
    success: false,
    message: err.message || 'Internal server error'
  });
};
```

---

## 💻 Implementasi Frontend

### Custom Hook untuk Data Fetching

```typescript
// src/hooks/useInventory.ts
import { useState, useEffect, useCallback } from 'react';

export const useInventory = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);

  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      setSyncError(null);
      
      const response = await fetch('/api/inventory/report');
      const data = await response.json();
      
      if (!response.ok) throw new Error(data.message);
      
      setProducts(data.products);
    } catch (error: any) {
      setSyncError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-refresh setiap 30 detik
  useEffect(() => {
    fetchProducts();
    const interval = setInterval(fetchProducts, 30000);
    return () => clearInterval(interval);
  }, [fetchProducts]);

  const reduceStock = async (productId: number, quantity: number) => {
    try {
      const response = await fetch(`/api/inventory/${productId}/reduce`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity })
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 409) {
          // Race condition detected - retry
          setSyncError('Stock was updated by another user. Refreshing...');
          await fetchProducts();
          throw new Error(data.message);
        }
        throw new Error(data.message);
      }

      // Update local state optimistically
      setProducts(prev =>
        prev.map(p =>
          p.id === productId
            ? { ...p, stock: data.product.stock }
            : p
        )
      );

      return data;
    } catch (error: any) {
      throw error;
    }
  };

  return {
    products,
    loading,
    syncError,
    reduceStock,
    refresh: fetchProducts
  };
};
```

### Stock Sync Indicator Component

```typescript
// src/components/StockSyncIndicator.tsx
import React, { useEffect, useState } from 'react';

interface Props {
  error: string | null;
  onRetry: () => void;
}

export const StockSyncIndicator: React.FC<Props> = ({ error, onRetry }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (error) {
      setVisible(true);
      // Auto-hide after 5 seconds
      const timer = setTimeout(() => setVisible(false), 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  if (!error || !visible) return null;

  return (
    <div className="fixed top-4 right-4 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded shadow-lg max-w-md">
      <div className="flex items-start">
        <svg className="w-5 h-5 mr-2 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
        </svg>
        <div className="flex-1">
          <p className="font-bold">Stock Sync Error</p>
          <p className="text-sm">{error}</p>
          <button
            onClick={onRetry}
            className="mt-2 text-sm underline hover:no-underline"
          >
            Retry Now
          </button>
        </div>
        <button
          onClick={() => setVisible(false)}
          className="ml-4 text-red-700 hover:text-red-900"
        >
          ✕
        </button>
      </div>
    </div>
  );
};
```

### Efficient Rendering dengan React.memo

```typescript
// src/components/InventoryTable.tsx
import React from 'react';

interface Props {
  products: Product[];
  onReduce: (product: Product) => void;
}

export const InventoryTable: React.FC<Props> = React.memo(({ products, onReduce }) => {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              ID
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              Product Name
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              Stock
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              Category
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {products.map(product => (
            <ProductRow
              key={product.id}
              product={product}
              onReduce={() => onReduce(product)}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}, (prevProps, nextProps) => {
  // Custom comparison untuk prevent unnecessary re-renders
  return JSON.stringify(prevProps.products) === JSON.stringify(nextProps.products);
});

// Memoize individual row
const ProductRow: React.FC<{
  product: Product;
  onReduce: () => void;
}> = React.memo(({ product, onReduce }) => {
  return (
    <tr className={product.stock === 0 ? 'bg-red-50' : ''}>
      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
        {product.id}
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
        {product.name}
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
        <span className={`font-bold ${product.stock === 0 ? 'text-red-600' : 'text-green-600'}`}>
          {product.stock}
        </span>
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
        {product.category.name}
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-sm">
        <button
          onClick={onReduce}
          disabled={product.stock === 0}
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition"
        >
          Reduce Stock
        </button>
      </td>
    </tr>
  );
});
```

---

## 🧪 Testing Strategy

### Backend: Concurrent Request Test

```typescript
// src/tests/inventory.test.ts
import request from 'supertest';
import { app } from '../index';
import { prisma } from '../config/database';

describe('Inventory Controller - Race Condition Test', () => {
  beforeEach(async () => {
    // Reset database
    await prisma.stockLog.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();

    // Seed test data
    const category = await prisma.category.create({
      data: { name: 'Test Category' }
    });

    await prisma.product.create({
      data: {
        name: 'Test Product',
        stock: 100,
        categoryId: category.id
      }
    });
  });

  test('should handle concurrent stock reduction correctly', async () => {
    const productId = 1;
    const reduceAmount = 30;

    // Simulate 2 concurrent requests
    const promises = [
      request(app)
        .patch(`/api/inventory/${productId}/reduce`)
        .send({ quantity: reduceAmount }),
      request(app)
        .patch(`/api/inventory/${productId}/reduce`)
        .send({ quantity: reduceAmount })
    ];

    const results = await Promise.allSettled(promises);

    // One should succeed, one should fail or retry
    const successful = results.filter(r => r.status === 'fulfilled' && r.value.status === 200);
    const failed = results.filter(r => r.status === 'fulfilled' && r.value.status === 409);

    expect(successful.length).toBeGreaterThanOrEqual(1);
    expect(failed.length).toBeGreaterThanOrEqual(0);

    // Check final stock
    const product = await prisma.product.findUnique({
      where: { id: productId }
    });

    // Stock should be 70 (one reduction) or 40 (both reductions if retried)
    expect([70, 40]).toContain(product?.stock);

    // Check stock logs
    const logs = await prisma.stockLog.findMany({
      where: { productId }
    });

    expect(logs.length).toBeGreaterThanOrEqual(1);
  });

  test('should prevent overselling', async () => {
    const productId = 1;

    // Try to reduce more than available
    const response = await request(app)
      .patch(`/api/inventory/${productId}/reduce`)
      .send({ quantity: 150 });  // Stock is only 100

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toContain('Insufficient stock');

    // Stock should remain unchanged
    const product = await prisma.product.findUnique({
      where: { id: productId }
    });

    expect(product?.stock).toBe(100);
  });
});
```

### Frontend: Component Test

```typescript
// src/components/__tests__/ReduceStockModal.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ReduceStockModal } from '../ReduceStockModal';

describe('ReduceStockModal', () => {
  const mockProduct = {
    id: 1,
    name: 'Test Product',
    stock: 50,
    category: { id: 1, name: 'Test Category' }
  };

  const mockOnClose = jest.fn();
  const mockOnConfirm = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders modal with product info', () => {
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

  test('validates quantity input', async () => {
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

    // Test invalid quantity (more than available)
    fireEvent.change(input, { target: { value: '100' } });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(screen.getByText(/exceeds available stock/)).toBeInTheDocument();
    });

    expect(mockOnConfirm).not.toHaveBeenCalled();
  });

  test('calls onConfirm with valid quantity', async () => {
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
    });
  });
});
```

---

## ⚡ Performance Considerations

### 1. Database Connection Pooling

```env
# .env
DATABASE_URL="postgresql://user:password@localhost:5432/inventory?connection_limit=10&pool_timeout=20"
```

### 2. API Response Caching (Redis)

```typescript
import Redis from 'ioredis';

const redis = new Redis(process.env.REDIS_URL);

export const getCachedReport = async () => {
  const cached = await redis.get('inventory:report');
  
  if (cached) {
    return JSON.parse(cached);
  }

  const data = await prisma.product.findMany({
    include: { category: true }
  });

  // Cache for 1 minute
  await redis.setex('inventory:report', 60, JSON.stringify(data));

  return data;
};
```

### 3. Frontend Optimization

**Code Splitting:**
```typescript
// pages/index.tsx
import dynamic from 'next/dynamic';

const InventoryTable = dynamic(() => import('../components/InventoryTable'), {
  loading: () => <p>Loading...</p>
});
```

**Debouncing Search:**
```typescript
import { debounce } from 'lodash';

const debouncedSearch = debounce((query: string) => {
  fetchProducts(query);
}, 300);
```

### 4. Monitoring & Logging

```typescript
import winston from 'winston';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' })
  ]
});

// Log slow queries
prisma.$on('query', (e) => {
  if (e.duration > 1000) {  // > 1 second
    logger.warn('Slow query detected', {
      query: e.query,
      duration: e.duration
    });
  }
});
```

---

## 🎓 Key Takeaways

### Race Condition Prevention
1. ✅ Use database transactions
2. ✅ Implement optimistic locking with WHERE conditions
3. ✅ Handle 409 Conflict responses with retry logic
4. ✅ Show clear error messages to users

### Database Optimization
1. ✅ Add indexes on frequently queried columns
2. ✅ Use eager loading to prevent N+1 queries
3. ✅ Select only required fields
4. ✅ Implement pagination for large datasets
5. ✅ Configure connection pooling

### Frontend Best Practices
1. ✅ Use custom hooks for data fetching
2. ✅ Implement React.memo for expensive components
3. ✅ Show sync indicators for errors
4. ✅ Auto-refresh data periodically
5. ✅ Optimize with code splitting

### Testing
1. ✅ Test concurrent scenarios
2. ✅ Test edge cases (overselling, invalid input)
3. ✅ Test component interactions
4. ✅ Use proper test isolation

---

## 📚 Resources

- [Prisma Transactions](https://www.prisma.io/docs/concepts/components/prisma-client/transactions)
- [PostgreSQL Isolation Levels](https://www.postgresql.org/docs/current/transaction-iso.html)
- [React Performance Optimization](https://react.dev/learn/render-and-commit)
- [Database Indexing Strategies](https://use-the-index-luke.com/)

---

**Created by:** Claude AI  
**Date:** February 2026  
**Version:** 1.0.0
