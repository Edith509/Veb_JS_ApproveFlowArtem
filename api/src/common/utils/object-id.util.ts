import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';

export function parseObjectIdOrNotFound(id: string, message = 'Ресурс не найден'): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new NotFoundException({
      code: 'NOT_FOUND',
      message,
      fields: {},
    });
  }
  return new Types.ObjectId(id);
}
