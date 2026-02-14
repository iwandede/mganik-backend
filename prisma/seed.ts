/// <reference types="node" />
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting database seeding...");

  try {
    // Create categories
    const categories = await Promise.all([
      prisma.category.upsert({
        where: { name: "Electronics" },
        update: {},
        create: { name: "Electronics" },
      }),
      prisma.category.upsert({
        where: { name: "Furniture" },
        update: {},
        create: { name: "Furniture" },
      }),
      prisma.category.upsert({
        where: { name: "Clothing" },
        update: {},
        create: { name: "Clothing" },
      }),
      prisma.category.upsert({
        where: { name: "Food & Beverages" },
        update: {},
        create: { name: "Food & Beverages" },
      }),
      prisma.category.upsert({
        where: { name: "Sports & Outdoors" },
        update: {},
        create: { name: "Sports & Outdoors" },
      }),
    ]);

    console.log(`✅ Categories created/verified: ${categories.length}`);

    // Create products
    const products = [
      // Electronics
      { name: "Laptop Dell XPS 13", stock: 15, categoryId: categories[0].id },
      { name: "iPhone 15 Pro", stock: 25, categoryId: categories[0].id },
      { name: 'Samsung 4K TV 55"', stock: 8, categoryId: categories[0].id },
      { name: "AirPods Pro", stock: 42, categoryId: categories[0].id },
      { name: "MacBook Air M2", stock: 12, categoryId: categories[0].id },

      // Furniture
      {
        name: "Office Chair Executive",
        stock: 30,
        categoryId: categories[1].id,
      },
      {
        name: "Standing Desk Adjustable",
        stock: 12,
        categoryId: categories[1].id,
      },
      { name: "Coffee Table Wood", stock: 18, categoryId: categories[1].id },
      { name: "Bookshelf 5-Tier", stock: 25, categoryId: categories[1].id },

      // Clothing
      {
        name: "T-Shirt Cotton Premium",
        stock: 100,
        categoryId: categories[2].id,
      },
      { name: "Jeans Slim Fit Blue", stock: 50, categoryId: categories[2].id },
      { name: "Formal Shirt White", stock: 35, categoryId: categories[2].id },
      { name: "Winter Jacket", stock: 20, categoryId: categories[2].id },

      // Food & Beverages
      { name: "Coffee Beans 1kg", stock: 40, categoryId: categories[3].id },
      { name: "Green Tea Box 25pcs", stock: 60, categoryId: categories[3].id },
      { name: "Honey Pure Organic", stock: 28, categoryId: categories[3].id },

      // Sports & Outdoors
      { name: "Running Shoes Nike", stock: 55, categoryId: categories[4].id },
      { name: "Yoga Mat", stock: 75, categoryId: categories[4].id },
      {
        name: "Bicycle Mountain Bike",
        stock: 10,
        categoryId: categories[4].id,
      },
      {
        name: "Tent Camping 4-Person",
        stock: 15,
        categoryId: categories[4].id,
      },
    ];

    // Count existing products
    const existingProductCount = await prisma.product.count();

    if (existingProductCount === 0) {
      // Only create if no products exist
      for (const product of products) {
        await prisma.product.create({
          data: product,
        });
      }
      console.log(`✅ Products created: ${products.length}`);
    } else {
      console.log(
        `ℹ️  Products already exist (${existingProductCount}), skipping creation`,
      );
    }

    console.log("🎉 Seeding completed successfully!");
  } catch (error) {
    console.error("❌ Error during seeding:", error);
    throw error;
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
