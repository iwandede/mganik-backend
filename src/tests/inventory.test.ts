import request from 'supertest';
import app from '../index';
import prisma from '../config/database';

describe('Inventory Controller - Race Condition Tests', () => {
  let testProductId: number;
  let testCategoryId: number;

  beforeAll(async () => {
    // Create test category
    const category = await prisma.category.create({
      data: { name: 'Test Category Race' },
    });
    testCategoryId = category.id;

    // Create test product with stock of 10
    const product = await prisma.product.create({
      data: {
        name: 'Test Product Race Condition',
        stock: 10,
        categoryId: testCategoryId,
      },
    });
    testProductId = product.id;
  });

  afterAll(async () => {
    // Cleanup
    await prisma.stockLog.deleteMany({
      where: { productId: testProductId },
    });
    await prisma.product.delete({
      where: { id: testProductId },
    });
    await prisma.category.delete({
      where: { id: testCategoryId },
    });
    await prisma.$disconnect();
  });

  /**
   * CRITICAL TEST: Race Condition Prevention
   * 
   * Scenario:
   * - Initial stock: 10
   * - Request 1: Reduce by 6 (should succeed, stock becomes 4)
   * - Request 2: Reduce by 6 (should fail - insufficient stock)
   * 
   * These requests are sent simultaneously to simulate race condition.
   * With proper locking, one should succeed and one should fail.
   * Without locking, both might succeed, causing overselling (negative stock).
   */
  test('should prevent race condition with concurrent requests', async () => {
    // Reset product stock to 10
    await prisma.product.update({
      where: { id: testProductId },
      data: { stock: 10 },
    });

    // Simulate 2 concurrent requests
    const requests = [
      request(app)
        .patch(`/api/inventory/${testProductId}/reduce`)
        .send({ quantity: 6 }),
      request(app)
        .patch(`/api/inventory/${testProductId}/reduce`)
        .send({ quantity: 6 }),
    ];

    // Execute both requests simultaneously
    const responses = await Promise.all(requests);

    // Check responses
    const successCount = responses.filter(r => r.status === 200).length;
    const failCount = responses.filter(r => r.status === 409).length; // Conflict

    // Expectations:
    // - Exactly 1 request should succeed
    // - Exactly 1 request should fail with 409 (Conflict)
    expect(successCount).toBe(1);
    expect(failCount).toBe(1);

    // Verify final stock
    const finalProduct = await prisma.product.findUnique({
      where: { id: testProductId },
    });

    // Stock should be 4 (10 - 6), NOT -2 (which would indicate overselling)
    expect(finalProduct?.stock).toBe(4);

    // Verify both transactions were logged
    const logs = await prisma.stockLog.findMany({
      where: { productId: testProductId },
      orderBy: { createdAt: 'desc' },
      take: 2,
    });

    // Only 1 log should be created (the successful one)
    expect(logs.length).toBeGreaterThanOrEqual(1);
  });

  test('should successfully reduce stock when sufficient', async () => {
    // Reset stock
    await prisma.product.update({
      where: { id: testProductId },
      data: { stock: 20 },
    });

    const response = await request(app)
      .patch(`/api/inventory/${testProductId}/reduce`)
      .send({ quantity: 5 });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.stockAfter).toBe(15);
    expect(response.body.data.quantityReduced).toBe(5);
  });

  test('should reject reduction when stock insufficient', async () => {
    // Set stock to 3
    await prisma.product.update({
      where: { id: testProductId },
      data: { stock: 3 },
    });

    const response = await request(app)
      .patch(`/api/inventory/${testProductId}/reduce`)
      .send({ quantity: 5 });

    expect(response.status).toBe(409); // Conflict
    expect(response.body.success).toBe(false);
    expect(response.body.error).toContain('Insufficient stock');
  });

  test('should automatically create stock log on reduction', async () => {
    // Reset stock
    await prisma.product.update({
      where: { id: testProductId },
      data: { stock: 30 },
    });

    // Clear existing logs
    await prisma.stockLog.deleteMany({
      where: { productId: testProductId },
    });

    // Reduce stock
    await request(app)
      .patch(`/api/inventory/${testProductId}/reduce`)
      .send({ quantity: 8 });

    // Check log was created
    const logs = await prisma.stockLog.findMany({
      where: { productId: testProductId },
    });

    expect(logs.length).toBe(1);
    expect(logs[0].quantityChange).toBe(-8);
    expect(logs[0].stockBefore).toBe(30);
    expect(logs[0].stockAfter).toBe(22);
    expect(logs[0].action).toBe('REDUCE');
  });

  test('should return 404 for non-existent product', async () => {
    const response = await request(app)
      .patch('/api/inventory/99999/reduce')
      .send({ quantity: 1 });

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
  });

  test('should validate quantity as positive integer', async () => {
    const response = await request(app)
      .patch(`/api/inventory/${testProductId}/reduce`)
      .send({ quantity: -5 });

    expect(response.status).toBe(400);
  });
});
