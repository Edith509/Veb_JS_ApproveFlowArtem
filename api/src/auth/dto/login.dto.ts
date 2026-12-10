import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'author@approveflow.local' })
  @IsEmail({}, { message: 'Укажите корректный email' })
  email: string;

  @ApiProperty({ example: 'AuthorPass123!' })
  @IsString({ message: 'Пароль должен быть строкой' })
  @IsNotEmpty({ message: 'Укажите пароль' })
  password: string;
}
