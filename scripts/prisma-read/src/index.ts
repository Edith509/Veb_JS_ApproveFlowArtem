import * as dotenv from 'dotenv';
import mongoose, { Schema } from 'mongoose';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import { PrismaClient } from '@prisma/client';

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb://localhost:27017/approveflow?replicaSet=rs0&directConnection=true';

process.env.MONGODB_URI = MONGODB_URI;

interface NormalizedCategory {
  id: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
}

const CategoryMongooseSchema = new Schema(
  {
    name: { type: String, required: true },
    code: { type: String, required: true },
    description: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { collection: 'categories', timestamps: true },
);

async function main() {
  const prisma = new PrismaClient();

  try {
    console.log('[prisma-read] Read-only comparison of collection `categories`');
    console.log(`[prisma-read] MongoDB URI: ${MONGODB_URI}\n`);

    // 1. Read-only query via Prisma
    const prismaStart = performance.now();
    const prismaRows = await prisma.category.findMany({
      orderBy: { code: 'asc' },
    });
    const prismaMs = performance.now() - prismaStart;

    const normalizedPrisma: NormalizedCategory[] = prismaRows.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      description: c.description ?? '',
      isActive: Boolean(c.isActive),
    }));

    // 2. Read-only query via Mongoose
    await mongoose.connect(MONGODB_URI);
    const CategoryModel =
      mongoose.models.CategoryReadOnly ||
      mongoose.model('CategoryReadOnly', CategoryMongooseSchema, 'categories');

    const mongooseStart = performance.now();
    const mongooseRows = await CategoryModel.find({}).sort({ code: 1 }).lean();
    const mongooseMs = performance.now() - mongooseStart;

    const normalizedMongoose: NormalizedCategory[] = mongooseRows.map((c: any) => ({
      id: c._id.toString(),
      code: c.code,
      name: c.name,
      description: c.description ?? '',
      isActive: Boolean(c.isActive),
    }));

    // 3. Compare results
    console.log(`Prisma count:   ${normalizedPrisma.length} (${prismaMs.toFixed(2)} ms)`);
    console.log(`Mongoose count: ${normalizedMongoose.length} (${mongooseMs.toFixed(2)} ms)\n`);

    const diffs: string[] = [];
    if (normalizedPrisma.length !== normalizedMongoose.length) {
      diffs.push(
        `Count mismatch: Prisma=${normalizedPrisma.length} vs Mongoose=${normalizedMongoose.length}`,
      );
    }

    const mongooseById = new Map(normalizedMongoose.map((c) => [c.id, c]));
    for (const p of normalizedPrisma) {
      const m = mongooseById.get(p.id);
      if (!m) {
        diffs.push(`Missing in Mongoose: id=${p.id} (${p.code})`);
        continue;
      }
      if (
        p.code !== m.code ||
        p.name !== m.name ||
        p.description !== m.description ||
        p.isActive !== m.isActive
      ) {
        diffs.push(
          `Field mismatch for id=${p.id}: Prisma=${JSON.stringify(p)} vs Mongoose=${JSON.stringify(m)}`,
        );
      }
    }

    console.table(
      normalizedPrisma.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        isActive: p.isActive,
      })),
    );

    if (diffs.length === 0) {
      console.log('\n[prisma-read] RESULT: EXACT MATCH between Prisma and Mongoose.');
    } else {
      console.error('\n[prisma-read] RESULT: DIFFERENCES FOUND:');
      for (const d of diffs) {
        console.error(' -', d);
      }
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

main().catch((err) => {
  console.error('[prisma-read] Error:', err);
  process.exit(1);
});
