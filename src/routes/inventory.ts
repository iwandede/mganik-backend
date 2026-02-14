import { Router } from "express";
import {
  createCategory,
  getCategories,
  reduceStock,
  getInventoryReport,
  getProduct,
  createProduct,
} from "../controllers/inventoryController";
import { reduceStockValidation } from "../middleware/validation";

const router = Router();

/**
 * @route   POST /api/inventory/categories
 * @desc    Create new category
 * @access  Public
 */
router.post("/categories", createCategory);

/**
 * @route   GET /api/inventory/categories
 * @desc    Get all categories
 * @access  Public
 */
router.get("/categories", getCategories);

/**
 * @route   PATCH /api/inventory/:id/reduce
 * @desc    Reduce product stock (with race condition prevention)
 * @access  Public (in production, add authentication)
 */
router.patch("/:id/reduce", reduceStockValidation, reduceStock);

/**
 * @route   GET /api/inventory/report
 * @desc    Get inventory report with optimized query
 * @access  Public
 */
router.get("/report", getInventoryReport);

/**
 * @route   GET /api/inventory/:id
 * @desc    Get single product details
 * @access  Public
 */
router.get("/:id", getProduct);

/**
 * @route   POST /api/inventory
 * @desc    Create new product (for testing purposes)
 * @access  Public
 */
router.post("/", createProduct);

export default router;
