import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsMongoId,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { RequisitesDto } from './requisites.dto';

export class CreateRequestDto {
  @ApiProperty({ example: 'Закупка ноутбуков для команды разработки' })
  @IsString({ message: 'Заголовок должен быть строкой' })
  @IsNotEmpty({ message: 'Заголовок обязателен' })
  @MinLength(3, { message: 'Заголовок должен содержать минимум 3 символа' })
  @MaxLength(200, { message: 'Заголовок не должен превышать 200 символов' })
  title: string;

  @ApiProperty({ example: '65f0c0a0a0a0a0a0a0a0a0a0' })
  @IsMongoId({ message: 'Укажите корректный идентификатор категории' })
  categoryId: string;

  @ApiProperty({ example: 'Просим согласовать закупку 5 рабочих станций...' })
  @IsString({ message: 'Текст заявки должен быть строкой' })
  @IsNotEmpty({ message: 'Текст заявки обязателен' })
  @MinLength(10, { message: 'Текст заявки должен содержать минимум 10 символов' })
  @MaxLength(10000, { message: 'Текст заявки не должен превышать 10000 символов' })
  content: string;

  @ApiProperty({ type: RequisitesDto })
  @ValidateNested()
  @Type(() => RequisitesDto)
  requisites: RequisitesDto;
}
