# 🎨 Visual Diagrams: Race Condition & Database Flow

## 📊 Race Condition Scenarios

### Scenario 1: WITHOUT Protection (Problem)

```
Initial State: Product Stock = 10

Timeline:
┌─────────────────────────────────────────────────────────────────┐
│                                                                 │
│  Time    User A                    User B                      │
│  ────────────────────────────────────────────────────────────  │
│   T0     │                         │                           │
│          │ READ stock = 10         │                           │
│   T1     ├────────────────────────>│                           │
│          │                         │ READ stock = 10           │
│   T2     │                         ├──────────────────────────>│
│          │                         │                           │
│   T3     │ REDUCE 5                │                           │
│          │ stock = 10 - 5 = 5      │                           │
│          │ WRITE stock = 5         │                           │
│   T4     ├────────────────────────>│                           │
│          │                         │                           │
│          │                         │ REDUCE 7                  │
│          │                         │ stock = 10 - 7 = 3        │
│          │                         │ WRITE stock = 3           │
│   T5     │                         ├──────────────────────────>│
│          │                         │                           │
│  Result  │     ❌ FINAL STOCK = 3 (WRONG!)                     │
│          │     Should be ERROR (10 - 5 - 7 = -2)               │
│          │                                                     │
└─────────────────────────────────────────────────────────────────┘

Problem: Both users saw stock=10, but User B's write overwrites User A's change!
```

### Scenario 2: WITH Optimistic Locking (Solution)

```
Initial State: Product Stock = 10

Timeline:
┌────────────────────────────────────────────────────────────────────┐
│                                                                    │
│  Time    User A                         User B                    │
│  ───────────────────────────────────────────────────────────────  │
│   T0     │                              │                         │
│          │ START TRANSACTION            │                         │
│          │ READ stock = 10              │                         │
│   T1     ├─────────────────────────────>│                         │
│          │                              │ START TRANSACTION       │
│          │                              │ READ stock = 10         │
│   T2     │                              ├────────────────────────>│
│          │                              │                         │
│   T3     │ UPDATE products              │                         │
│          │ SET stock = 5                │                         │
│          │ WHERE id=1 AND stock=10      │                         │
│          │ ✓ Affected rows = 1          │                         │
│   T4     ├─────────────────────────────>│                         │
│          │                              │                         │
│          │ CREATE stock_log             │                         │
│          │ COMMIT TRANSACTION           │                         │
│   T5     ├─────────────────────────────>│                         │
│          │                              │                         │
│          │                              │ UPDATE products         │
│          │                              │ SET stock = 3           │
│          │                              │ WHERE id=1 AND stock=10 │
│          │                              │ ❌ Affected rows = 0    │
│   T6     │                              ├────────────────────────>│
│          │                              │                         │
│          │                              │ ROLLBACK TRANSACTION    │
│          │                              │ Return 409 Conflict     │
│   T7     │                              ├────────────────────────>│
│          │                              │                         │
│          │                              │ User B sees error:      │
│          │                              │ "Stock changed, retry"  │
│          │                              │                         │
│          │                              │ Frontend refreshes data │
│          │                              │ New stock = 5           │
│   T8     │                              ├────────────────────────>│
│          │                              │                         │
│          │                              │ User decides to:        │
│          │                              │ - Retry with new value  │
│          │                              │ - Or cancel operation   │
│          │                              │                         │
│  Result  │  ✅ FINAL STOCK = 5 (CORRECT!)                        │
│          │  User B prevented from overselling                    │
│          │                                                        │
└────────────────────────────────────────────────────────────────────┘

Solution: WHERE clause checks if stock hasn't changed before updating!
```

---

## 🔄 Database Transaction Flow

### Optimistic Locking Transaction

```
┌──────────────────────────────────────────────────────────────────┐
│                    BEGIN TRANSACTION                             │
└────────────────────────┬─────────────────────────────────────────┘
                         │
                         ▼
          ┌──────────────────────────────┐
          │  SELECT * FROM products      │
          │  WHERE id = ?                │
          │                              │
          │  Result: {                   │
          │    id: 1,                    │
          │    name: "Laptop",           │
          │    stock: 50,                │
          │    version: 10               │
          │  }                           │
          └──────────────┬───────────────┘
                         │
                         ▼
          ┌──────────────────────────────┐
          │  Business Logic Validation   │
          │                              │
          │  if (stock < quantity) {     │
          │    throw Error              │
          │  }                          │
          │                              │
          │  newStock = stock - quantity │
          └──────────────┬───────────────┘
                         │
                         ▼
          ┌──────────────────────────────┐
          │  UPDATE products             │
          │  SET stock = 40              │
          │  WHERE id = 1                │
          │    AND stock = 50  ◄─────────┼── KEY: Version check!
          │                              │
          │  Check: affected_rows        │
          └──────────────┬───────────────┘
                         │
                ┌────────┴────────┐
                │                 │
        affected_rows = 1   affected_rows = 0
                │                 │
                ▼                 ▼
     ┌──────────────────┐  ┌──────────────────┐
     │  INSERT INTO     │  │  ROLLBACK        │
     │  stock_logs      │  │                  │
     │  (...)           │  │  Return 409      │
     │                  │  │  Conflict        │
     └────────┬─────────┘  └──────────────────┘
              │
              ▼
     ┌──────────────────┐
     │  COMMIT          │
     │                  │
     │  Return Success  │
     └──────────────────┘
```

---

## 📈 Query Optimization: N+1 Problem

### ❌ Bad: N+1 Queries

```
Request: GET /api/inventory/report

Step 1: SELECT * FROM products                           ← 1 query
        Result: [
          { id: 1, name: "Laptop", categoryId: 1 },
          { id: 2, name: "Mouse", categoryId: 1 },
          { id: 3, name: "Desk", categoryId: 2 },
          ...
        ]

Step 2: Loop through each product:
        
        For product 1:
        SELECT * FROM categories WHERE id = 1             ← query 2
        
        For product 2:
        SELECT * FROM categories WHERE id = 1             ← query 3
        
        For product 3:
        SELECT * FROM categories WHERE id = 2             ← query 4
        
        ...

Total Queries: 1 + N (where N = number of products)
If 100 products → 101 queries! 😱

Time: ~1010ms (10ms per query × 101 queries)
```

### ✅ Good: Single Query with JOIN

```
Request: GET /api/inventory/report

Step 1: SELECT 
          p.id, p.name, p.stock,
          c.id as category_id, c.name as category_name
        FROM products p
        LEFT JOIN categories c ON p.categoryId = c.id     ← 1 query!
        
        Result: [
          { 
            id: 1, 
            name: "Laptop", 
            stock: 50,
            category: { id: 1, name: "Electronics" }
          },
          { 
            id: 2, 
            name: "Mouse", 
            stock: 100,
            category: { id: 1, name: "Electronics" }
          },
          { 
            id: 3, 
            name: "Desk", 
            stock: 20,
            category: { id: 2, name: "Furniture" }
          },
          ...
        ]

Total Queries: 1
Time: ~10ms

Performance Gain: 100x faster! 🚀
```

---

## 🎯 Index Usage Visualization

### Without Index (Table Scan)

```
Query: SELECT * FROM products WHERE stock < 10

┌──────────────────────────────────────────────────────────────┐
│  products table (1,000,000 rows)                             │
├────┬──────────┬───────┬────────────┬────────────────────────┤
│ id │   name   │ stock │ categoryId │   Search Path          │
├────┼──────────┼───────┼────────────┼────────────────────────┤
│ 1  │ Laptop   │  50   │     1      │ ✓ Check (not match)    │
│ 2  │ Mouse    │  5    │     1      │ ✓ Check (MATCH!) ◄──┐  │
│ 3  │ Keyboard │  100  │     1      │ ✓ Check (not match) │  │
│ 4  │ Monitor  │  8    │     2      │ ✓ Check (MATCH!) ◄──┤  │
│ 5  │ Desk     │  20   │     2      │ ✓ Check (not match) │  │
│... │  ...     │  ...  │    ...     │ ...                 │  │
│999k│ Chair    │  3    │     3      │ ✓ Check (MATCH!) ◄──┤  │
│1M  │ Table    │  75   │     3      │ ✓ Check (not match) │  │
└────┴──────────┴───────┴────────────┴────────────────────────┘
                                                              │
Scanned: 1,000,000 rows ──────────────────────────────────────┘
Time: ~500ms
```

### With Index on 'stock' (B-Tree)

```
Query: SELECT * FROM products WHERE stock < 10

Index Structure (B-Tree on 'stock' column):
                    ┌─────────┐
                    │   50    │ ◄── Root node
                    └────┬────┘
                         │
         ┌───────────────┴───────────────┐
         │                               │
    ┌────┴────┐                    ┌─────┴────┐
    │   20    │                    │    80    │
    └────┬────┘                    └──────────┘
         │
    ┌────┴────┬────────────┐
    │         │            │
┌───┴──┐  ┌───┴──┐    ┌───┴──┐
│  3   │  │  5   │    │  8   │  ◄── Leaf nodes (matching rows)
│ 999k │  │  2   │    │  4   │
└──────┘  └──────┘    └──────┘
    │         │           │
    └─────────┴───────────┘
              │
    Direct access to 3 rows ◄─────────────┐
    Time: ~5ms (100x faster!)              │
                                           │
Scanned: ~10 index nodes + 3 data rows ────┘
```

---

## 💾 Connection Pooling

### Without Connection Pool

```
Request 1 ──> Open Connection ──> Query ──> Close ──> Response
Time: 50ms      (10ms)            (5ms)     (10ms)
                                            Total: 75ms

Request 2 ──> Open Connection ──> Query ──> Close ──> Response
Time: 50ms      (10ms)            (5ms)     (10ms)
                                            Total: 75ms

Request 3 ──> Open Connection ──> Query ──> Close ──> Response
Time: 50ms      (10ms)            (5ms)     (10ms)
                                            Total: 75ms

Problem: 
- High overhead from opening/closing connections
- Limited scalability
- Poor performance under load
```

### With Connection Pool

```
┌─────────────────────────────────────────────────────────────┐
│                    Connection Pool                          │
│  ┌──────┐  ┌──────┐  ┌──────┐  ┌──────┐  ┌──────┐         │
│  │ Conn │  │ Conn │  │ Conn │  │ Conn │  │ Conn │         │
│  │  1   │  │  2   │  │  3   │  │  4   │  │  5   │         │
│  └───▲──┘  └───▲──┘  └───▲──┘  └───▲──┘  └───▲──┘         │
│      │         │         │         │         │             │
└──────┼─────────┼─────────┼─────────┼─────────┼─────────────┘
       │         │         │         │         │
       │         │         │         │         │
   Request 1  Request 2  Request 3  Request 4  Request 5
   (5ms)      (5ms)      (5ms)      (5ms)      (5ms)

Benefits:
✅ Reuse existing connections
✅ No overhead from open/close
✅ Handle multiple concurrent requests
✅ 10-15x faster response times

Configuration:
- Pool size: 10 connections
- Idle timeout: 60s
- Max lifetime: 1800s
```

---

## 🔄 Frontend State Management Flow

### User Action Flow with Optimistic Updates

```
User clicks "Reduce Stock" button
          │
          ▼
┌──────────────────────────┐
│  Update UI Optimistically│  ◄── Show new stock immediately
│  stock: 50 → 40          │      (Optimistic update)
└────────────┬─────────────┘
             │
             ▼
┌──────────────────────────┐
│  Send API Request        │
│  PATCH /api/inventory/1  │
│  { quantity: 10 }        │
└────────────┬─────────────┘
             │
      ┌──────┴──────┐
      │             │
   Success       Error
      │             │
      ▼             ▼
┌─────────┐   ┌──────────────┐
│ Keep    │   │ Rollback UI  │  ◄── Restore old stock
│ Update  │   │ stock: 40→50 │
└─────────┘   │              │
              │ Show Error   │
              │ Message      │
              └──────┬───────┘
                     │
              ┌──────┴────────┐
              │               │
          409 Conflict    Other Error
              │               │
              ▼               ▼
      ┌──────────────┐  ┌──────────┐
      │ Fetch Fresh  │  │  Show    │
      │ Data from    │  │  Error   │
      │ Server       │  │  Alert   │
      └──────────────┘  └──────────┘
```

---

## 📊 Performance Comparison

### API Response Times

```
Scenario: Fetch 1000 products with categories

┌─────────────────────────────────────────────────────────────┐
│                                                             │
│  Without Optimization:                                      │
│  ┌──────────────────────────────────────────────────────┐  │
│  │████████████████████████████████████████████ 2,500ms │  │
│  └──────────────────────────────────────────────────────┘  │
│  - N+1 queries: 1001 queries                              │
│  - Full table scan                                        │
│  - No connection pool                                     │
│                                                             │
│  With Basic Optimization:                                  │
│  ┌─────────────────────────┐                               │
│  │████████████ 500ms      │                               │
│  └─────────────────────────┘                               │
│  - Single JOIN query                                       │
│  - Still full table scan                                  │
│  - No connection pool                                     │
│                                                             │
│  With Full Optimization:                                   │
│  ┌────┐                                                     │
│  │██ │ 50ms                                               │
│  └────┘                                                     │
│  - Single JOIN query                                       │
│  - Indexed queries                                        │
│  - Connection pooling                                     │
│  - Select only needed fields                              │
│                                                             │
│  Performance Gain: 50x faster! 🚀                          │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## 🎭 Frontend Rendering Optimization

### Without React.memo

```
Parent State Change (any state)
          │
          ▼
┌──────────────────────────┐
│  Parent Component        │
│  Re-renders              │
└────────────┬─────────────┘
             │
    ┌────────┴────────┐
    │                 │
    ▼                 ▼
┌─────────┐     ┌─────────┐
│ Child 1 │     │ Child 2 │
│ Re-render│     │ Re-render│  ◄── Unnecessary re-renders!
└─────────┘     └─────────┘
    │                 │
    ▼                 ▼
  ┌───┐             ┌───┐
  │Row│             │Row│
  │1-N│             │1-N│  ◄── All 1000 rows re-render
  └───┘             └───┘

Total re-renders: 2000+ components
Time: ~200ms
```

### With React.memo

```
Parent State Change (unrelated state)
          │
          ▼
┌──────────────────────────┐
│  Parent Component        │
│  Re-renders              │
└────────────┬─────────────┘
             │
    ┌────────┴────────┐
    │                 │
    ▼                 ▼
┌─────────┐     ┌─────────┐
│ Child 1 │     │ Child 2 │
│ ✓ Props │     │ ✓ Props │  ◄── Shallow comparison
│   same  │     │   same  │
│ Skip    │     │ Skip    │  ◄── No re-render!
└─────────┘     └─────────┘

Total re-renders: 1 component (parent only)
Time: ~10ms (20x faster!)
```

---

## 🛡️ Security: SQL Injection Prevention

### ❌ Vulnerable Code (DON'T USE!)

```javascript
const productId = req.params.id;

// DANGEROUS: String concatenation
const query = `SELECT * FROM products WHERE id = ${productId}`;
db.query(query);

Attack:
Request: GET /api/products/1; DROP TABLE products; --

Executed Query:
SELECT * FROM products WHERE id = 1; DROP TABLE products; --
                                      ^^^^^^^^^^^^^^^^^^^^^^^^
                                      Database destroyed! 💀
```

### ✅ Safe Code (USE THIS!)

```javascript
// SAFE: Parameterized query with Prisma
const product = await prisma.product.findUnique({
  where: { id: parseInt(productId) }  // ← Type-safe, auto-escaped
});

// Even if attack is attempted:
Request: GET /api/products/1; DROP TABLE products; --

Prisma handles it:
WHERE id = NaN  → Returns null (safe)
```

---

## 📝 Summary

### Key Concepts Visualized

1. **Race Condition** → Use WHERE clause in UPDATE
2. **N+1 Problem** → Use JOIN queries with eager loading
3. **Index Usage** → B-Tree for fast lookups
4. **Connection Pool** → Reuse connections for speed
5. **Optimistic Update** → Update UI first, rollback on error
6. **React.memo** → Skip re-renders when props unchanged

---

**Created by:** Claude AI  
**Last Updated:** February 14, 2026
