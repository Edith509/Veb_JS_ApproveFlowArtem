import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class ApprovalActionDto {
  @ApiPropertyOptional({ example: 'Согласовано без замечаний' })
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
