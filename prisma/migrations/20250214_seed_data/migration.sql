-- Seed Categories
INSERT INTO "categories" ("name", "createdAt", "updatedAt") VALUES
  ('Electronics', now(), now()),
  ('Furniture', now(), now()),
  ('Clothing', now(), now()),
  ('Food & Beverages', now(), now()),
  ('Sports & Outdoors', now(), now());

-- Seed Products
INSERT INTO "products" ("name", "stock", "categoryId", "createdAt", "updatedAt") VALUES
  -- Electronics
  ('Laptop Dell XPS 13', 15, 1, now(), now()),
  ('iPhone 15 Pro', 25, 1, now(), now()),
  ('Samsung 4K TV 55"', 8, 1, now(), now()),
  ('AirPods Pro', 42, 1, now(), now()),
  ('MacBook Air M2', 12, 1, now(), now()),
  
  -- Furniture
  ('Office Chair Executive', 30, 2, now(), now()),
  ('Standing Desk Adjustable', 12, 2, now(), now()),
  ('Coffee Table Wood', 18, 2, now(), now()),
  ('Bookshelf 5-Tier', 25, 2, now(), now()),
  
  -- Clothing
  ('T-Shirt Cotton Premium', 100, 3, now(), now()),
  ('Jeans Slim Fit Blue', 50, 3, now(), now()),
  ('Formal Shirt White', 35, 3, now(), now()),
  ('Winter Jacket', 20, 3, now(), now()),
  
  -- Food & Beverages
  ('Coffee Beans 1kg', 40, 4, now(), now()),
  ('Green Tea Box 25pcs', 60, 4, now(), now()),
  ('Honey Pure Organic', 28, 4, now(), now()),
  
  -- Sports & Outdoors
  ('Running Shoes Nike', 55, 5, now(), now()),
  ('Yoga Mat', 75, 5, now(), now()),
  ('Bicycle Mountain Bike', 10, 5, now(), now()),
  ('Tent Camping 4-Person', 15, 5, now(), now());

-- Seed Stock Logs (sample transaction history)
INSERT INTO "stock_logs" ("productId", "quantityChange", "stockBefore", "stockAfter", "action", "notes", "createdAt") VALUES
  (1, -2, 17, 15, 'REDUCE', 'Customer purchase', now() - interval '2 days'),
  (2, 5, 20, 25, 'ADD', 'Stock replenishment', now() - interval '1 day'),
  (3, -1, 9, 8, 'REDUCE', 'Customer purchase', now() - interval '12 hours'),
  (4, -3, 45, 42, 'REDUCE', 'Bulk order', now() - interval '6 hours');
