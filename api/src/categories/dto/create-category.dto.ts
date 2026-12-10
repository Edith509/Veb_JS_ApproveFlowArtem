import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({ example: 'Закупка оборудования' })
  @IsString({ message: 'Название должно быть строкой' })
  @IsNotEmpty({ message: 'Название категории обязательно' })
  @MaxLength(100, { message: 'Название не должно превышать 100 символов' })
  name: string;

  @ApiProperty({ example: 'IT_HARDWARE' })
  @IsString({ message: 'Код должен быть строкой' })
  @IsNotEmpty({ message: 'Код категории обязателен' })
  @Matches(/^[A-Za-z0-9_-]{2,32}$/, {
    message: 'Код может содержать только латинские буквы, цифры, _ и - (2–32 символа)',
  })
  code: string;

  @ApiPropertyOptional({ example: 'Заявки на покупку техники и лицензий' })
  @IsOptional()
  @IsString({ message: 'Описание должно быть строкой' })
  @MaxLength(500, { message: 'Описание не должно превышать 500 символов' })
  description?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean({ message: 'isActive должно быть булевым значением' })
  isActive?: boolean;
}
