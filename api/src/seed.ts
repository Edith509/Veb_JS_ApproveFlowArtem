import 'reflect-metadata';
import * as bcrypt from 'bcrypt';
import * as dotenv from 'dotenv';
import mongoose from 'mongoose';
import * as path from 'node:path';
import { CategorySchema } from './categories/schemas/category.schema';
import { Role } from './common/enums/role.enum';
import { UserSchema } from './users/schemas/user.schema';

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb://localhost:27017/approveflow?replicaSet=rs0&directConnection=true';

const SEED_USERS = [
  {
    email: 'admin@approveflow.local',
    password: 'AdminPass123!',
    fullName: 'Администратор Системы',
    role: Role.Admin,
    reviewerStage: null,
  },
  {
    email: 'reviewer1@approveflow.local',
    password: 'Reviewer1Pass!',
    fullName: 'Елена Смирнова (Этап 1)',
    role: Role.Reviewer,
    reviewerStage: 1,
  },
  {
    email: 'reviewer2@approveflow.local',
    password: 'Reviewer2Pass!',
    fullName: 'Дмитрий Волков (Этап 2)',
    role: Role.Reviewer,
    reviewerStage: 2,
  },
  {
    email: 'author@approveflow.local',
    password: 'AuthorPass123!',
    fullName: 'Губарев Артём Евгеньевич',
    role: Role.Author,
    reviewerStage: null,
  },
];

const SEED_CATEGORIES = [
  {
    name: 'ИТ-оборудование и лицензии',
    code: 'IT_HARDWARE',
    description: 'Закупка ноутбуков, серверов, периферии и ПО',
    isActive: true,
  },
  {
    name: 'Хозяйственные нужды и офис',
    code: 'OFFICE_SUPPLIES',
    description: 'Канцелярия, мебель и обслуживание рабочих мест',
    isActive: true,
  },
  {
    name: 'Командировки и обучение',
    code: 'BUSINESS_TRIP',
    description: 'Оплата билетов, гостиниц и профильных конференций',
    isActive: true,
  },
  {
    name: 'Договоры с подрядчиками',
    code: 'CONTRACT_LEGAL',
    description: 'Согласование коммерческих и юридических условий',
    isActive: true,
  },
];

async function runSeed() {
  await mongoose.connect(MONGODB_URI);
  console.log('[seed] Connected to MongoDB:', MONGODB_URI);

  const UserModel = mongoose.model('User', UserSchema, 'users');
  const CategoryModel = mongoose.model('Category', CategorySchema, 'categories');

  for (const item of SEED_USERS) {
    if (Buffer.byteLength(item.password, 'utf8') > 72) {
      throw new Error(`Password for ${item.email} exceeds 72 UTF-8 bytes`);
    }
    const existing = await UserModel.findOne({ email: item.email });
    if (!existing) {
      const passwordHash = await bcrypt.hash(item.password, 12);
      await UserModel.create({
        email: item.email,
        passwordHash,
        fullName: item.fullName,
        role: item.role,
        reviewerStage: item.reviewerStage,
      });
      console.log(`[seed] Created user: ${item.email} (${item.role})`);
    } else {
      console.log(`[seed] User already exists: ${item.email} (${existing.role})`);
    }
  }

  for (const cat of SEED_CATEGORIES) {
    const existing = await CategoryModel.findOne({ code: cat.code });
    if (!existing) {
      await CategoryModel.create(cat);
      console.log(`[seed] Created category: ${cat.code} (${cat.name})`);
    } else {
      console.log(`[seed] Category already exists: ${cat.code}`);
    }
  }

  await mongoose.disconnect();
  console.log('[seed] Done.');
}

runSeed().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
