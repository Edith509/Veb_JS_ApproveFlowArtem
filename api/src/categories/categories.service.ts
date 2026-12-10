import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { parseObjectIdOrNotFound } from '../common/utils/object-id.util';
import { CategoriesCacheService } from './categories-cache.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { Category, CategoryDocument } from './schemas/category.schema';

export interface CategoryView {
  id: string;
  name: string;
  code: string;
  description: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

@Injectable()
export class CategoriesService {
  constructor(
    @InjectModel(Category.name) private readonly categoryModel: Model<CategoryDocument>,
    private readonly cache: CategoriesCacheService,
  ) {}

  private toView(doc: any): CategoryView {
    return {
      id: doc._id.toString(),
      name: doc.name,
      code: doc.code,
      description: doc.description ?? '',
      isActive: Boolean(doc.isActive),
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
    };
  }

  async findAll(includeInactive = false): Promise<CategoryView[]> {
    const cacheKey = includeInactive ? 'categories:all' : 'categories:active';
    const cached = this.cache.get<CategoryView[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const filter = includeInactive ? {} : { isActive: true };
    const docs = await this.categoryModel.find(filter).sort({ name: 1 }).lean();
    const result = docs.map((d) => this.toView(d));
    this.cache.set(cacheKey, result);
    return result;
  }

  async findByIdOrThrow(id: string): Promise<CategoryView> {
    const objectId = parseObjectIdOrNotFound(id, 'Категория не найдена');
    const cacheKey = `categories:id:${objectId.toString()}`;
    const cached = this.cache.get<CategoryView>(cacheKey);
    if (cached) {
      return cached;
    }

    const doc = await this.categoryModel.findById(objectId).lean();
    if (!doc) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Категория не найдена',
        fields: {},
      });
    }

    const view = this.toView(doc);
    this.cache.set(cacheKey, view);
    return view;
  }

  async create(dto: CreateCategoryDto): Promise<CategoryView> {
    const created = await this.categoryModel.create({
      name: dto.name.trim(),
      code: dto.code.trim().toUpperCase(),
      description: dto.description?.trim() ?? '',
      isActive: dto.isActive ?? true,
    });
    this.cache.invalidateAll();
    return this.toView(created);
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<CategoryView> {
    const objectId = parseObjectIdOrNotFound(id, 'Категория не найдена');
    const updateData: Record<string, unknown> = {};
    if (dto.name !== undefined) updateData.name = dto.name.trim();
    if (dto.code !== undefined) updateData.code = dto.code.trim().toUpperCase();
    if (dto.description !== undefined) updateData.description = dto.description.trim();
    if (dto.isActive !== undefined) updateData.isActive = dto.isActive;

    const updated = await this.categoryModel
      .findByIdAndUpdate(objectId, { $set: updateData }, { new: true, runValidators: true })
      .lean();

    if (!updated) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Категория не найдена',
        fields: {},
      });
    }

    this.cache.invalidateAll();
    return this.toView(updated);
  }

  async remove(id: string): Promise<{ deleted: true; id: string }> {
    const objectId = parseObjectIdOrNotFound(id, 'Категория не найдена');
    const deleted = await this.categoryModel.findByIdAndDelete(objectId).lean();
    if (!deleted) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Категория не найдена',
        fields: {},
      });
    }

    this.cache.invalidateAll();
    return { deleted: true, id: objectId.toString() };
  }
}
