import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

export class SubmitRequestDto {
  @ApiPropertyOptional({
    example: 1,
    description: 'Текущий guardVersion заявки для оптимистичной блокировки',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'guardVersion должно быть целым числом' })
  @Min(1, { message: 'guardVersion должно быть >= 1' })
  guardVersion?: number;
}
