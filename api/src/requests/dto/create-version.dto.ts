import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { RequisitesDto } from './requisites.dto';

export class CreateVersionDto {
  @ApiProperty({ example: 'Доработанный текст заявки с учетом замечаний проверяющего...' })
  @IsString({ message: 'Текст новой версии должен быть строкой' })
  @IsNotEmpty({ message: 'Текст новой версии обязателен' })
  @MinLength(10, { message: 'Текст новой версии должен содержать минимум 10 символов' })
  @MaxLength(10000, { message: 'Текст новой версии не должен превышать 10000 символов' })
  content: string;

  @ApiPropertyOptional({ example: 'Уточненный заголовок заявки' })
  @IsOptional()
  @IsString({ message: 'Заголовок должен быть строкой' })
  @MinLength(3, { message: 'Заголовок должен содержать минимум 3 символа' })
  @MaxLength(200, { message: 'Заголовок не должен превышать 200 символов' })
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId({ message: 'Укажите корректный идентификатор категории' })
  categoryId?: string;

  @ApiPropertyOptional({ type: RequisitesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => RequisitesDto)
  requisites?: RequisitesDto;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'guardVersion должно быть целым числом' })
  @Min(1, { message: 'guardVersion должно быть >= 1' })
  guardVersion?: number;
}
