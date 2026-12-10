import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class RequisitesDto {
  @ApiProperty({ example: 'ООО «Альфа Поставка»' })
  @IsString({ message: 'Организация должна быть строкой' })
  @IsNotEmpty({ message: 'Укажите название организации' })
  @MaxLength(200, { message: 'Название организации не должно превышать 200 символов' })
  organization: string;

  @ApiProperty({ example: '7707083893' })
  @IsString({ message: 'ИНН должен быть строкой' })
  @Matches(/^\d{10}(\d{2})?$/, { message: 'ИНН должен содержать 10 или 12 цифр' })
  inn: string;

  @ApiProperty({ example: 150000 })
  @Type(() => Number)
  @IsNumber({}, { message: 'Сумма должна быть числом' })
  @Min(0, { message: 'Сумма не может быть отрицательной' })
  @Max(1_000_000_000, { message: 'Сумма превышает допустимый лимит' })
  amount: number;

  @ApiProperty({ example: 'RUB', enum: ['RUB', 'USD', 'EUR', 'KZT'] })
  @IsString({ message: 'Валюта должна быть строкой' })
  @IsIn(['RUB', 'USD', 'EUR', 'KZT'], {
    message: 'Допустимые валюты: RUB, USD, EUR, KZT',
  })
  currency: string;

  @ApiPropertyOptional({ example: '40702810900000012345' })
  @IsOptional()
  @IsString({ message: 'Расчетный счет должен быть строкой' })
  @MaxLength(40, { message: 'Расчетный счет не должен превышать 40 символов' })
  accountNumber?: string;

  @ApiPropertyOptional({ example: 'Оплата по счету №42' })
  @IsOptional()
  @IsString({ message: 'Комментарий к реквизитам должен быть строкой' })
  @MaxLength(500, { message: 'Комментарий к реквизитам не должен превышать 500 символов' })
  comment?: string;
}
