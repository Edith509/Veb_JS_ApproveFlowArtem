import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { RequestStatus } from '../../common/enums/request-status.enum';

export class ListRequestsDto {
  @ApiPropertyOptional({ enum: RequestStatus })
  @IsOptional()
  @IsEnum(RequestStatus, { message: 'Некорректный статус заявки' })
  status?: RequestStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId({ message: 'Некорректный идентификатор категории' })
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page должно быть целым числом' })
  @Min(1, { message: 'page должно быть >= 1' })
  page?: number = 1;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit должно быть целым числом' })
  @Min(1, { message: 'limit должно быть >= 1' })
  @Max(50, { message: 'limit не может превышать 50' })
  limit?: number = 10;
}
