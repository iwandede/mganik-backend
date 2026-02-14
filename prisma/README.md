# Prisma Migrations & Seeding Guide

## Overview

Folder ini berisi:

- **schema.prisma** - Definisi database schema
- **seed.ts** - Script untuk menambahkan sample data
- **migrations/** - Riwayat perubahan database

## Database Schema

### Tables:

1. **categories** - Kategori produk (Electronics, Furniture, Clothing, etc.)
2. **products** - Produk dengan referensi ke kategori
3. **stock_logs** - Log setiap perubahan stock untuk audit trail

## Cara Menggunakan

### 1. Generate Prisma Client

```bash
npm run prisma:generate
```

### 2. Jalankan Migrasi & Seed Otomatis

```bash
npm run prisma:migrate
```

Command ini akan:

- ✅ Jalankan semua migration files
- ✅ Secara otomatis menjalankan seed.ts
- ✅ Membuat sample data (jika belum ada)

### 3. Jalankan Seed Manual (jika diperlukan)

```bash
npm run prisma:seed
```

### 4. Lihat Data di Prisma Studio

```bash
npm run prisma:studio
```

Buka http://localhost:5555 di browser untuk melihat semua data secara visual

## Migration Files

### /migrations/20250214_init/

- Membuat schema database awal (tables, indexes, constraints)

### /migrations/20250214_seed_data/

- Menambahkan sample data:
  - 5 kategori
  - 20 produk dengan berbagai stock
  - Sample stock logs untuk history

## Sample Data

### Categories:

- Electronics (5 produk)
- Furniture (4 produk)
- Clothing (4 produk)
- Food & Beverages (3 produk)
- Sports & Outdoors (4 produk)

### Products:

- Total: 20 produk dengan stock yang bervariasi
- Setiap produk terhubung ke kategori

### Stock Logs:

- Sample transaction history untuk 4 produk

## Tips

### Reset Database & Seed Ulang

```bash
npm run prisma:migrate reset
```

⚠️ Ini akan menghapus semua data dan jalankan migrasi dari awal!

### Buat Migration Baru

```bash
npx prisma migrate dev --name nama_migration
```

### Lihat Status Migration

```bash
npx prisma migrate status
```

## Troubleshooting

### Seed tidak jalan otomatis?

Pastikan `.env` file sudah dikonfigurasi dengan `DATABASE_URL` yang benar.

### Seed gagal karena duplikasi data?

seed.ts sudah menggunakan `upsert` untuk kategori dan check `count()` untuk produk, jadi aman dijalankan berkali-kali.

### Perlu menghapus data tertentu?

Gunakan Prisma Studio:

```bash
npm run prisma:studio
```

Atau langsung di database SQL client favorit Anda.
