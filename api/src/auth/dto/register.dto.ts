import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'author@example.com' })
  @IsEmail({}, { message: 'Укажите корректный email' })
  @MaxLength(254, { message: 'Email не должен превышать 254 символа' })
  email: string;

  @ApiProperty({ example: 'SecurePass123!', minLength: 10, maxLength: 72 })
  @IsString({ message: 'Пароль должен быть строкой' })
  @MinLength(10, { message: 'Пароль должен содержать минимум 10 символов' })
  password: string;

  @ApiProperty({ example: 'Иван Петров' })
  @IsString({ message: 'ФИО должно быть строкой' })
  @IsNotEmpty({ message: 'Укажите ФИО' })
  @MaxLength(120, { message: 'ФИО не должно превышать 120 символов' })
  fullName: string;
}
