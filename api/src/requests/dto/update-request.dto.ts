import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { RequisitesDto } from './requisites.dto';

export class UpdateRequestDto {
  @ApiPropertyOptional({ example: 'Обновленный заголовок заявки' })
  @IsOptional()
  @IsString({ message: 'Заголовок должен быть строкой' })
  @MinLength(3, { message: 'Заголовок должен содержать минимум 3 символа' })
  @MaxLength(200, { message: 'Заголовок не должен превышать 200 символов' })
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId({ message: 'Укажите корректный идентификатор категории' })
  categoryId?: string;

  @ApiPropertyOptional({ example: 'Обновленный текст черновика...' })
  @IsOptional()
  @IsString({ message: 'Текст заявки должен быть строкой' })
  @MinLength(10, { message: 'Текст заявки должен содержать минимум 10 символов' })
  @MaxLength(10000, { message: 'Текст заявки не должен превышать 10000 символов' })
  content?: string;

  @ApiPropertyOptional({ type: RequisitesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => RequisitesDto)
  requisites?: RequisitesDto;

  @ApiPropertyOptional({ example: 1, description: 'Ожидаемая версия guardVersion для оптимистичной блокировки' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'guardVersion должно быть целым числом' })
  @Min(1, { message: 'guardVersion должно быть >= 1' })
  guardVersion?: number;
}
