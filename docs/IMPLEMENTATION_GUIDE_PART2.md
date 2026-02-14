# 🚀 COMPLETE IMPLEMENTATION GUIDE - PART 2

## 💻 FRONTEND IMPLEMENTATION

### 1. TypeScript Types

**File:** `frontend/src/types/index.ts`

```typescript
export interface Category {
  id: number;
  name: string;
}

export interface Product {
  id: number;
  name: string;
  stock: number;
  category: Category;
  updatedAt?: string;
}

export interface StockLog {
  id: number;
  productId: number;
  action: string;
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  createdAt: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
}

export interface InventoryReportResponse {
  success: boolean;
  products: Product[];
  total: number;
}

export interface ReduceStockResponse {
  success: boolean;
  product: Product;
  message?: string;
}
```

### 2. API Service Layer

**File:** `frontend/src/services/api.ts`

```typescript
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryable: boolean = false
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const api = {
  /**
   * Fetch inventory report
   */
  async getInventoryReport(): Promise<InventoryReportResponse> {
    const response = await fetch(`${API_BASE_URL}/api/inventory/report`);
    
    if (!response.ok) {
      throw new ApiError(
        'Failed to fetch inventory report',
        response.status
      );
    }

    return response.json();
  },

  /**
   * Get product by ID
   */
  async getProductById(id: number): Promise<Product> {
    const response = await fetch(`${API_BASE_URL}/api/inventory/${id}`);
    
    if (!response.ok) {
      throw new ApiError(
        `Product with ID ${id} not found`,
        response.status
      );
    }

    const data = await response.json();
    return data.product;
  },

  /**
   * Reduce product stock
   */
  async reduceStock(
    productId: number,
    quantity: number
  ): Promise<ReduceStockResponse> {
    const response = await fetch(
      `${API_BASE_URL}/api/inventory/${productId}/reduce`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ quantity }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new ApiError(
        data.message || 'Failed to reduce stock',
        response.status,
        response.status === 409  // Conflict is retryable
      );
    }

    return data;
  },
};

export { ApiError };
```

### 3. Custom Hook for Inventory Management

**File:** `frontend/src/hooks/useInventory.ts`

```typescript
import { useState, useEffect, useCallback } from 'react';
import { Product } from '../types';
import { api, ApiError } from '../services/api';

interface UseInventoryReturn {
  products: Product[];
  loading: boolean;
  error: string | null;
  syncError: string | null;
  reduceStock: (productId: number, quantity: number) => Promise<void>;
  refresh: () => Promise<void>;
}

export const useInventory = (): UseInventoryReturn => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  /**
   * Fetch products from API
   */
  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setSyncError(null);

      const data = await api.getInventoryReport();
      setProducts(data.products);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      setError(errorMessage);
      console.error('Failed to fetch products:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Reduce stock with optimistic update
   */
  const reduceStock = async (productId: number, quantity: number) => {
    const originalProducts = [...products];

    try {
      // Optimistic update
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? { ...p, stock: p.stock - quantity }
            : p
        )
      );

      // API call
      const response = await api.reduceStock(productId, quantity);

      // Update with server response
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? response.product
            : p
        )
      );

      setSyncError(null);
    } catch (err) {
      // Rollback on error
      setProducts(originalProducts);

      if (err instanceof ApiError) {
        if (err.retryable) {
          // Race condition detected - refresh data
          setSyncError(
            'Stock was updated by another user. Data refreshed automatically.'
          );
          await fetchProducts();
        } else {
          setSyncError(err.message);
        }
      } else {
        setSyncError('Failed to reduce stock. Please try again.');
      }

      throw err;
    }
  };

  // Initial fetch and auto-refresh
  useEffect(() => {
    fetchProducts();

    // Auto-refresh every 30 seconds
    const interval = setInterval(fetchProducts, 30000);

    return () => clearInterval(interval);
  }, [fetchProducts]);

  return {
    products,
    loading,
    error,
    syncError,
    reduceStock,
    refresh: fetchProducts,
  };
};
```

### 4. Inventory Table Component

**File:** `frontend/src/components/InventoryTable.tsx`

```typescript
import React from 'react';
import { Product } from '../types';

interface Props {
  products: Product[];
  onReduceClick: (product: Product) => void;
  loading?: boolean;
}

export const InventoryTable: React.FC<Props> = React.memo(
  ({ products, onReduceClick, loading = false }) => {
    if (loading) {
      return (
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      );
    }

    if (products.length === 0) {
      return (
        <div className="text-center py-12 text-gray-500">
          No products found
        </div>
      );
    }

    return (
      <div className="overflow-x-auto shadow-md rounded-lg">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                ID
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Product Name
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Stock
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Category
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {products.map((product) => (
              <ProductRow
                key={product.id}
                product={product}
                onReduceClick={() => onReduceClick(product)}
              />
            ))}
          </tbody>
        </table>
      </div>
    );
  },
  (prevProps, nextProps) => {
    // Custom comparison to prevent unnecessary re-renders
    return (
      JSON.stringify(prevProps.products) === JSON.stringify(nextProps.products) &&
      prevProps.loading === nextProps.loading
    );
  }
);

InventoryTable.displayName = 'InventoryTable';

/**
 * Individual product row (memoized)
 */
interface ProductRowProps {
  product: Product;
  onReduceClick: () => void;
}

const ProductRow: React.FC<ProductRowProps> = React.memo(
  ({ product, onReduceClick }) => {
    const isLowStock = product.stock < 10;
    const isOutOfStock = product.stock === 0;

    return (
      <tr
        className={`
          ${isOutOfStock ? 'bg-red-50' : ''}
          ${isLowStock && !isOutOfStock ? 'bg-yellow-50' : ''}
          hover:bg-gray-50 transition-colors
        `}
      >
        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
          {product.id}
        </td>
        <td className="px-6 py-4 whitespace-nowrap">
          <div className="text-sm font-medium text-gray-900">
            {product.name}
          </div>
        </td>
        <td className="px-6 py-4 whitespace-nowrap">
          <span
            className={`
              inline-flex px-3 py-1 text-sm font-semibold rounded-full
              ${isOutOfStock ? 'bg-red-100 text-red-800' : ''}
              ${isLowStock && !isOutOfStock ? 'bg-yellow-100 text-yellow-800' : ''}
              ${!isLowStock && !isOutOfStock ? 'bg-green-100 text-green-800' : ''}
            `}
          >
            {product.stock}
          </span>
          {isLowStock && !isOutOfStock && (
            <span className="ml-2 text-xs text-yellow-600">⚠️ Low</span>
          )}
          {isOutOfStock && (
            <span className="ml-2 text-xs text-red-600">❌ Out</span>
          )}
        </td>
        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
            {product.category.name}
          </span>
        </td>
        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
          <button
            onClick={onReduceClick}
            disabled={isOutOfStock}
            className={`
              px-4 py-2 rounded-md font-medium transition-all
              ${
                isOutOfStock
                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700 active:scale-95'
              }
            `}
          >
            Reduce Stock
          </button>
        </td>
      </tr>
    );
  }
);

ProductRow.displayName = 'ProductRow';
```

### 5. Reduce Stock Modal Component

**File:** `frontend/src/components/ReduceStockModal.tsx`

```typescript
import React, { useState, useEffect } from 'react';
import { Product } from '../types';

interface Props {
  isOpen: boolean;
  product: Product | null;
  onClose: () => void;
  onConfirm: (quantity: number) => Promise<void>;
}

export const ReduceStockModal: React.FC<Props> = ({
  isOpen,
  product,
  onClose,
  onConfirm,
}) => {
  const [quantity, setQuantity] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setQuantity('');
      setError('');
      setLoading(false);
    }
  }, [isOpen]);

  if (!isOpen || !product) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const qty = parseInt(quantity);

    // Validation
    if (isNaN(qty) || qty <= 0) {
      setError('Please enter a valid quantity');
      return;
    }

    if (qty > product.stock) {
      setError(
        `Quantity (${qty}) exceeds available stock (${product.stock})`
      );
      return;
    }

    try {
      setLoading(true);
      await onConfirm(qty);
      onClose();
    } catch (err) {
      // Error is handled by parent component
      console.error('Failed to reduce stock:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black bg-opacity-50 transition-opacity"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full p-6">
          {/* Header */}
          <div className="mb-4">
            <h3 className="text-lg font-semibold text-gray-900">
              Reduce Stock
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              {product.name}
            </p>
          </div>

          {/* Body */}
          <form onSubmit={handleSubmit}>
            <div className="mb-4">
              <label
                htmlFor="quantity"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Quantity to Reduce
              </label>
              <input
                type="number"
                id="quantity"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="Enter quantity"
                min="1"
                max={product.stock}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                autoFocus
                disabled={loading}
              />
              <p className="text-xs text-gray-500 mt-1">
                Available: <span className="font-semibold">{product.stock}</span>
              </p>
            </div>

            {/* Error message */}
            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md">
                <p className="text-sm text-red-600">{error}</p>
              </div>
            )}

            {/* Footer */}
            <div className="flex justify-end space-x-3">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center"
              >
                {loading ? (
                  <>
                    <svg
                      className="animate-spin -ml-1 mr-2 h-4 w-4 text-white"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                    Processing...
                  </>
                ) : (
                  'Confirm'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
```

### 6. Stock Sync Indicator Component

**File:** `frontend/src/components/StockSyncIndicator.tsx`

```typescript
import React, { useEffect, useState } from 'react';

interface Props {
  error: string | null;
  onRetry?: () => void;
}

export const StockSyncIndicator: React.FC<Props> = ({ error, onRetry }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (error) {
      setVisible(true);
      // Auto-hide after 5 seconds
      const timer = setTimeout(() => setVisible(false), 5000);
      return () => clearTimeout(timer);
    } else {
      setVisible(false);
    }
  }, [error]);

  if (!error || !visible) return null;

  return (
    <div className="fixed top-4 right-4 z-50 animate-slide-in">
      <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 rounded-r-lg shadow-lg max-w-md">
        <div className="flex items-start">
          {/* Icon */}
          <svg
            className="w-5 h-5 mr-3 flex-shrink-0"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
              clipRule="evenodd"
            />
          </svg>

          {/* Content */}
          <div className="flex-1">
            <p className="font-bold text-sm">Stock Sync Error</p>
            <p className="text-sm mt-1">{error}</p>
            {onRetry && (
              <button
                onClick={onRetry}
                className="mt-2 text-sm font-medium underline hover:no-underline"
              >
                Retry Now
              </button>
            )}
          </div>

          {/* Close button */}
          <button
            onClick={() => setVisible(false)}
            className="ml-4 text-red-700 hover:text-red-900 flex-shrink-0"
          >
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};
```

### 7. Main Page Component

**File:** `frontend/src/pages/index.tsx`

```typescript
import React, { useState } from 'react';
import Head from 'next/head';
import { InventoryTable } from '../components/InventoryTable';
import { ReduceStockModal } from '../components/ReduceStockModal';
import { StockSyncIndicator } from '../components/StockSyncIndicator';
import { useInventory } from '../hooks/useInventory';
import { Product } from '../types';

export default function Home() {
  const {
    products,
    loading,
    error,
    syncError,
    reduceStock,
    refresh,
  } = useInventory();

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const handleReduceClick = (product: Product) => {
    setSelectedProduct(product);
    setModalOpen(true);
  };

  const handleConfirmReduce = async (quantity: number) => {
    if (!selectedProduct) return;
    await reduceStock(selectedProduct.id, quantity);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setSelectedProduct(null);
  };

  return (
    <>
      <Head>
        <title>Inventory Control Center</title>
        <meta name="description" content="Real-time inventory management" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <div className="min-h-screen bg-gray-100">
        {/* Header */}
        <header className="bg-white shadow-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div className="flex justify-between items-center">
              <h1 className="text-2xl font-bold text-gray-900">
                📦 Inventory Control Center
              </h1>
              <button
                onClick={refresh}
                disabled={loading}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 flex items-center"
              >
                <svg
                  className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
                Refresh
              </button>
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            <div className="bg-white p-6 rounded-lg shadow">
              <p className="text-sm text-gray-500">Total Products</p>
              <p className="text-3xl font-bold text-gray-900">
                {products.length}
              </p>
            </div>
            <div className="bg-white p-6 rounded-lg shadow">
              <p className="text-sm text-gray-500">Low Stock Items</p>
              <p className="text-3xl font-bold text-yellow-600">
                {products.filter((p) => p.stock < 10 && p.stock > 0).length}
              </p>
            </div>
            <div className="bg-white p-6 rounded-lg shadow">
              <p className="text-sm text-gray-500">Out of Stock</p>
              <p className="text-3xl font-bold text-red-600">
                {products.filter((p) => p.stock === 0).length}
              </p>
            </div>
          </div>

          {/* Error display */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
              <p className="text-red-600">{error}</p>
            </div>
          )}

          {/* Table */}
          <div className="bg-white rounded-lg shadow">
            <InventoryTable
              products={products}
              onReduceClick={handleReduceClick}
              loading={loading}
            />
          </div>
        </main>

        {/* Modal */}
        <ReduceStockModal
          isOpen={modalOpen}
          product={selectedProduct}
          onClose={handleCloseModal}
          onConfirm={handleConfirmReduce}
        />

        {/* Sync indicator */}
        <StockSyncIndicator error={syncError} onRetry={refresh} />
      </div>
    </>
  );
}
```

### 8. App Configuration

**File:** `frontend/src/pages/_app.tsx`

```typescript
import '../styles/globals.css';
import type { AppProps } from 'next/app';

export default function App({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />;
}
```

**File:** `frontend/src/styles/globals.css`

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer utilities {
  .animate-slide-in {
    animation: slideIn 0.3s ease-out;
  }
}

@keyframes slideIn {
  from {
    transform: translateX(100%);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}
```

### 9. Package Configuration

**File:** `frontend/package.json`

```json
{
  "name": "inventory-frontend",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "test": "jest --watch",
    "test:ci": "jest --ci"
  },
  "dependencies": {
    "next": "^14.2.16",
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.6.3",
    "@testing-library/react": "^16.0.1",
    "@types/node": "^22.9.0",
    "@types/react": "^18.3.12",
    "@types/react-dom": "^18.3.1",
    "autoprefixer": "^10.4.20",
    "eslint": "^8.57.1",
    "eslint-config-next": "^14.2.16",
    "jest": "^29.7.0",
    "jest-environment-jsdom": "^29.7.0",
    "postcss": "^8.4.49",
    "tailwindcss": "^3.4.15",
    "typescript": "^5.6.3"
  }
}
```

---

[Continue to Part 3: Testing & Deployment...]
