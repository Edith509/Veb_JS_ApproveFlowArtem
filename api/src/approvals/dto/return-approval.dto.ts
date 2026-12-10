import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ReturnApprovalDto {
  @ApiProperty({ example: 'Не указан номер договора в реквизитах' })
  @IsString({ message: 'Причина возврата должна быть строкой' })
  @IsNotEmpty({ message: 'Причина возврата обязательна' })
  @MinLength(3, { message: 'Причина возврата должна содержать минимум 3 символа' })
  @MaxLength(1000, { message: 'Причина возврата не должна превышать 1000 символов' })
  reason: string;

  @ApiPropertyOptional({ example: 'Пожалуйста, дополните версию 2' })
  @IsOptional()
  @IsString({ message: 'Комментарий должен быть строкой' })
  @MaxLength(1000, { message: 'Комментарий не должен превышать 1000 символов' })
  comment?: string;

  @ApiPropertyOptional({
    example: 2,
    description: 'Текущий guardVersion заявки для оптимистичной блокировки',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'guardVersion должно быть целым числом' })
  @Min(1, { message: 'guardVersion должно быть >= 1' })
  guardVersion?: number;
}
