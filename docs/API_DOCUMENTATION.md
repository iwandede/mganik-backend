# 📡 API Documentation

Base URL: `http://localhost:3001/api`

## Table of Contents
- [Health Check](#health-check)
- [Get Inventory Report](#get-inventory-report)
- [Reduce Stock](#reduce-stock)
- [Get Single Product](#get-single-product)
- [Create Product](#create-product)
- [Error Responses](#error-responses)

---

## Health Check

Check if the API server is running.

### Request
```http
GET /health
```

### Response
```json
{
  "status": "OK",
  "timestamp": "2025-02-14T10:30:00.000Z",
  "uptime": 123.456
}
```

### Example using cURL
```bash
curl http://localhost:3001/health
```

---

## Get Inventory Report

Retrieve all products with their categories. Uses optimized JOIN query.

### Request
```http
GET /api/inventory/report
```

### Response (Success - 200)
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "Laptop Dell XPS 13",
      "stock": 15,
      "category": {
        "id": 1,
        "name": "Electronics"
      }
    },
    {
      "id": 2,
      "name": "iPhone 15 Pro",
      "stock": 25,
      "category": {
        "id": 1,
        "name": "Electronics"
      }
    },
    {
      "id": 3,
      "name": "Office Chair",
      "stock": 30,
      "category": {
        "id": 2,
        "name": "Furniture"
      }
    }
  ],
  "meta": {
    "total": 3,
    "timestamp": "2025-02-14T10:30:00.000Z"
  }
}
```

### Query Optimization
- Uses Prisma `include` for JOIN operation
- Single database query instead of N+1 queries
- Ordered by category name, then product name

### Example using cURL
```bash
curl http://localhost:3001/api/inventory/report
```

### Example using JavaScript (fetch)
```javascript
const response = await fetch('http://localhost:3001/api/inventory/report');
const data = await response.json();

console.log(`Total products: ${data.meta.total}`);
data.data.forEach(product => {
  console.log(`${product.name}: ${product.stock} units`);
});
```

---

## Reduce Stock

Reduce stock for a specific product. Implements race condition prevention.

### Request
```http
PATCH /api/inventory/:id/reduce
Content-Type: application/json

{
  "quantity": 5
}
```

### Parameters
| Parameter | Type | Location | Required | Description |
|-----------|------|----------|----------|-------------|
| id | integer | path | Yes | Product ID |
| quantity | integer | body | Yes | Quantity to reduce (must be > 0) |

### Response (Success - 200)
```json
{
  "success": true,
  "message": "Stock reduced successfully",
  "data": {
    "productId": 1,
    "productName": "Laptop Dell XPS 13",
    "stockBefore": 15,
    "stockAfter": 10,
    "quantityReduced": 5,
    "timestamp": "2025-02-14T10:30:00.000Z"
  }
}
```

### Response (Error - 409 Conflict: Insufficient Stock)
```json
{
  "success": false,
  "error": "Insufficient stock. Available: 3, Requested: 5"
}
```

### Response (Error - 404 Not Found)
```json
{
  "success": false,
  "error": "Product with ID 999 not found"
}
```

### Response (Error - 400 Bad Request: Validation)
```json
{
  "success": false,
  "error": "Validation error: Quantity must be a positive integer"
}
```

### Race Condition Prevention
This endpoint uses **pessimistic locking** (SELECT FOR UPDATE) to prevent race conditions:

```
Scenario: Initial stock = 10, two simultaneous requests to reduce 6 units

Request 1: Acquires lock → Reduces 6 → Stock = 4 → Success ✅
Request 2: Waits for lock → Sees stock = 4 → Insufficient stock → Fails ✅

Result: Stock = 4 (correct), NOT -2 (overselling prevented)
```

### Automatic Stock Logging
Every successful reduction automatically creates an entry in `stock_logs` table:
```json
{
  "id": 123,
  "productId": 1,
  "quantityChange": -5,
  "stockBefore": 15,
  "stockAfter": 10,
  "action": "REDUCE",
  "notes": "Stock reduced by 5 units",
  "createdAt": "2025-02-14T10:30:00.000Z"
}
```

### Example using cURL
```bash
curl -X PATCH http://localhost:3001/api/inventory/1/reduce \
  -H "Content-Type: application/json" \
  -d '{"quantity": 5}'
```

### Example using JavaScript (fetch)
```javascript
const reduceStock = async (productId, quantity) => {
  const response = await fetch(
    `http://localhost:3001/api/inventory/${productId}/reduce`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ quantity }),
    }
  );

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error);
  }

  return await response.json();
};

// Usage
try {
  const result = await reduceStock(1, 5);
  console.log(`Stock reduced from ${result.data.stockBefore} to ${result.data.stockAfter}`);
} catch (error) {
  console.error('Failed to reduce stock:', error.message);
}
```

### Example using Axios
```javascript
import axios from 'axios';

const reduceStock = async (productId, quantity) => {
  try {
    const response = await axios.patch(
      `http://localhost:3001/api/inventory/${productId}/reduce`,
      { quantity }
    );
    return response.data;
  } catch (error) {
    if (error.response?.status === 409) {
      console.error('Insufficient stock');
    } else if (error.response?.status === 404) {
      console.error('Product not found');
    } else {
      console.error('Unknown error:', error.response?.data?.error);
    }
    throw error;
  }
};
```

---

## Get Single Product

Retrieve detailed information about a specific product, including recent stock logs.

### Request
```http
GET /api/inventory/:id
```

### Parameters
| Parameter | Type | Location | Required | Description |
|-----------|------|----------|----------|-------------|
| id | integer | path | Yes | Product ID |

### Response (Success - 200)
```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "Laptop Dell XPS 13",
    "stock": 10,
    "categoryId": 1,
    "createdAt": "2025-02-01T00:00:00.000Z",
    "updatedAt": "2025-02-14T10:30:00.000Z",
    "category": {
      "id": 1,
      "name": "Electronics",
      "createdAt": "2025-02-01T00:00:00.000Z",
      "updatedAt": "2025-02-01T00:00:00.000Z"
    },
    "stockLogs": [
      {
        "id": 123,
        "productId": 1,
        "quantityChange": -5,
        "stockBefore": 15,
        "stockAfter": 10,
        "action": "REDUCE",
        "notes": "Stock reduced by 5 units",
        "createdAt": "2025-02-14T10:30:00.000Z"
      },
      {
        "id": 122,
        "productId": 1,
        "quantityChange": -3,
        "stockBefore": 18,
        "stockAfter": 15,
        "action": "REDUCE",
        "notes": "Stock reduced by 3 units",
        "createdAt": "2025-02-14T09:15:00.000Z"
      }
    ]
  }
}
```

### Response (Error - 404 Not Found)
```json
{
  "success": false,
  "error": "Product with ID 999 not found"
}
```

### Example using cURL
```bash
curl http://localhost:3001/api/inventory/1
```

---

## Create Product

Create a new product (primarily for testing purposes).

### Request
```http
POST /api/inventory
Content-Type: application/json

{
  "name": "New Product",
  "stock": 50,
  "categoryId": 1
}
```

### Parameters
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| name | string | Yes | Product name |
| stock | integer | Yes | Initial stock quantity (≥ 0) |
| categoryId | integer | Yes | Category ID (must exist) |

### Response (Success - 201)
```json
{
  "success": true,
  "data": {
    "id": 10,
    "name": "New Product",
    "stock": 50,
    "categoryId": 1,
    "createdAt": "2025-02-14T10:30:00.000Z",
    "updatedAt": "2025-02-14T10:30:00.000Z",
    "category": {
      "id": 1,
      "name": "Electronics"
    }
  }
}
```

### Example using cURL
```bash
curl -X POST http://localhost:3001/api/inventory \
  -H "Content-Type: application/json" \
  -d '{
    "name": "New Product",
    "stock": 50,
    "categoryId": 1
  }'
```

---

## Error Responses

All error responses follow this format:

```json
{
  "success": false,
  "error": "Error message here",
  "details": "Optional additional details (only in development)"
}
```

### Common HTTP Status Codes

| Status Code | Meaning | Common Causes |
|-------------|---------|---------------|
| 200 | OK | Request successful |
| 201 | Created | Resource created successfully |
| 400 | Bad Request | Invalid input, validation failed |
| 404 | Not Found | Resource doesn't exist |
| 409 | Conflict | Insufficient stock, concurrent update |
| 500 | Internal Server Error | Server-side error |

### Error Examples

**Validation Error (400)**:
```json
{
  "success": false,
  "error": "Validation error: Quantity must be a positive integer"
}
```

**Not Found (404)**:
```json
{
  "success": false,
  "error": "Product with ID 999 not found"
}
```

**Conflict (409)**:
```json
{
  "success": false,
  "error": "Insufficient stock. Available: 3, Requested: 5"
}
```

**Server Error (500)**:
```json
{
  "success": false,
  "error": "Internal server error",
  "details": "Database connection failed" // Only in development
}
```

---

## Rate Limiting

Currently, there is no rate limiting implemented. For production use, consider adding:

```javascript
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.'
});

app.use('/api/', limiter);
```

---

## CORS Configuration

Current CORS configuration allows requests from `http://localhost:3000`.

To allow additional origins, update `backend/.env`:
```env
CORS_ORIGIN=http://localhost:3000,http://example.com
```

---

## Testing the API

### Using Postman

1. Import the following collection:
```json
{
  "info": {
    "name": "Inventory Control API",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  "item": [
    {
      "name": "Get Inventory Report",
      "request": {
        "method": "GET",
        "url": "http://localhost:3001/api/inventory/report"
      }
    },
    {
      "name": "Reduce Stock",
      "request": {
        "method": "PATCH",
        "url": "http://localhost:3001/api/inventory/1/reduce",
        "header": [
          {
            "key": "Content-Type",
            "value": "application/json"
          }
        ],
        "body": {
          "mode": "raw",
          "raw": "{\"quantity\": 5}"
        }
      }
    }
  ]
}
```

### Using Thunder Client (VS Code)

1. Install Thunder Client extension
2. Create new request
3. Set method and URL
4. Add request body for POST/PATCH requests
5. Send request

---

## Authentication

**Note**: This implementation does NOT include authentication. For production use, add JWT or OAuth:

```javascript
import jwt from 'jsonwebtoken';

const authMiddleware = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// Apply to routes
router.patch('/:id/reduce', authMiddleware, reduceStock);
```

---

## WebSocket Support (Future Enhancement)

For real-time updates to all connected clients:

```javascript
import { Server } from 'socket.io';

const io = new Server(server, {
  cors: { origin: 'http://localhost:3000' }
});

io.on('connection', (socket) => {
  console.log('Client connected');
  
  // Emit stock update to all clients
  socket.on('stockUpdated', (data) => {
    io.emit('stockUpdated', data);
  });
});
```

---

## Additional Resources

- [Prisma Documentation](https://www.prisma.io/docs)
- [Express Documentation](https://expressjs.com/)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)

---

**Last Updated**: February 14, 2025
