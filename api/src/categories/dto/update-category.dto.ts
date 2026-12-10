import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class UpdateCategoryDto {
  @ApiPropertyOptional({ example: 'Закупка ИТ-оборудования' })
  @IsOptional()
  @IsString({ message: 'Название должно быть строкой' })
  @MaxLength(100, { message: 'Название не должно превышать 100 символов' })
  name?: string;

  @ApiPropertyOptional({ example: 'IT_HARDWARE' })
  @IsOptional()
  @IsString({ message: 'Код должен быть строкой' })
  @Matches(/^[A-Za-z0-9_-]{2,32}$/, {
    message: 'Код может содержать только латинские буквы, цифры, _ и - (2–32 символа)',
  })
  code?: string;

  @ApiPropertyOptional({ example: 'Обновленное описание' })
  @IsOptional()
  @IsString({ message: 'Описание должно быть строкой' })
  @MaxLength(500, { message: 'Описание не должно превышать 500 символов' })
  description?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean({ message: 'isActive должно быть булевым значением' })
  isActive?: boolean;
}
