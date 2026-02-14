import { Request, Response } from "express";
import prisma from "../config/database";
import { AppError, asyncHandler } from "../middleware/errorHandler";
import {
  ReduceStockRequest,
  ReduceStockResponse,
  InventoryReportResponse,
  StockAction,
} from "../types";

/**
 * CREATE CATEGORY
 */
export const createCategory = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { name } = req.body;

    // Check if category already exists
    const existingCategory = await prisma.category.findUnique({
      where: { name },
    });

    if (existingCategory) {
      throw new AppError(`Category with name "${name}" already exists`, 409);
    }

    const category = await prisma.category.create({
      data: { name },
    });

    res.status(201).json({
      success: true,
      data: category,
    });
  },
);

/**
 * GET ALL CATEGORIES
 */
export const getCategories = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const categories = await prisma.category.findMany({
      include: {
        _count: {
          select: { products: true },
        },
      },
      orderBy: { name: "asc" },
    });

    res.status(200).json({
      success: true,
      data: categories,
    });
  },
);

export const reduceStock = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const productId = parseInt(req.params.id);
    const { quantity }: ReduceStockRequest = req.body;

    // Use Prisma Transaction with Interactive Mode for SELECT FOR UPDATE
    const result = await prisma.$transaction(async (tx: typeof prisma) => {
      // CRITICAL: Lock the row with SELECT FOR UPDATE (Pessimistic Locking)
      // This prevents other transactions from modifying this row until commit
      const product = await tx.$queryRaw<
        Array<{ id: number; name: string; stock: number }>
      >`
        SELECT id, name, stock 
        FROM products 
        WHERE id = ${productId} 
        FOR UPDATE
      `;

      if (!product || product.length === 0) {
        throw new AppError(`Product with ID ${productId} not found`, 404);
      }

      const currentProduct = product[0];
      const stockBefore = currentProduct.stock;
      const stockAfter = stockBefore - quantity;

      // Check for overselling (negative stock)
      if (stockAfter < 0) {
        throw new AppError(
          `Insufficient stock. Available: ${stockBefore}, Requested: ${quantity}`,
          409, // Conflict status code
        );
      }

      // Update the stock
      const updatedProduct = await tx.product.update({
        where: { id: productId },
        data: { stock: stockAfter },
        select: {
          id: true,
          name: true,
          stock: true,
        },
      });

      // Automatically create StockLog entry
      await tx.stockLog.create({
        data: {
          productId: productId,
          quantityChange: -quantity, // Negative for reduction
          stockBefore: stockBefore,
          stockAfter: stockAfter,
          action: StockAction.REDUCE,
          notes: `Stock reduced by ${quantity} units`,
        },
      });

      return {
        product: updatedProduct,
        stockBefore,
        quantityReduced: quantity,
      };
    });

    const response: ReduceStockResponse = {
      success: true,
      message: "Stock reduced successfully",
      data: {
        productId: result.product.id,
        productName: result.product.name,
        stockBefore: result.stockBefore,
        stockAfter: result.product.stock,
        quantityReduced: result.quantityReduced,
        timestamp: new Date(),
      },
    };

    res.status(200).json(response);
  },
);

export const getInventoryReport = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    // Efficient query with JOIN and field selection
    const products = await prisma.product.findMany({
      select: {
        id: true,
        name: true,
        stock: true,
        category: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
    });

    const response: InventoryReportResponse = {
      success: true,
      data: products,
      meta: {
        total: products.length,
        timestamp: new Date(),
      },
    };

    res.status(200).json(response);
  },
);

/**
 * GET SINGLE PRODUCT (for detailed view)
 */
export const getProduct = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const productId = parseInt(req.params.id);

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        category: true,
        stockLogs: {
          take: 10,
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!product) {
      throw new AppError(`Product with ID ${productId} not found`, 404);
    }

    res.status(200).json({
      success: true,
      data: product,
    });
  },
);

/**
 * CREATE PRODUCT (for testing)
 */
export const createProduct = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { name, stock, categoryId } = req.body;

    // Validate that category exists
    const category = await prisma.category.findUnique({
      where: { id: categoryId },
    });

    if (!category) {
      throw new AppError(`Category with ID ${categoryId} not found`, 404);
    }

    const product = await prisma.product.create({
      data: {
        name,
        stock,
        categoryId,
      },
      include: {
        category: true,
      },
    });

    res.status(201).json({
      success: true,
      data: product,
    });
  },
);
