import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { Model } from 'mongoose';
import { Role } from '../common/enums/role.enum';
import { AuthUser, JwtPayload } from '../common/interfaces/auth-user.interface';
import { User, UserDocument } from '../users/schemas/user.schema';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const BCRYPT_MAX_BYTES = 72;
const BCRYPT_SALT_ROUNDS = 12;

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly jwtService: JwtService,
  ) {}

  private assertBcryptPasswordLimit(password: string): void {
    const byteLength = Buffer.byteLength(password, 'utf8');
    if (byteLength > BCRYPT_MAX_BYTES) {
      throw new BadRequestException({
        code: 'PASSWORD_TOO_LONG',
        message: `Пароль превышает ограничение bcrypt в ${BCRYPT_MAX_BYTES} байта (UTF-8)`,
        fields: {
          password: `Максимум ${BCRYPT_MAX_BYTES} байт в UTF-8 (сейчас ${byteLength})`,
        },
      });
    }
  }

  private toAuthUser(user: UserDocument): AuthUser {
    return {
      id: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      reviewerStage: user.reviewerStage ?? null,
    };
  }

  private async issueToken(user: UserDocument) {
    const authUser = this.toAuthUser(user);
    const payload: JwtPayload = {
      sub: authUser.id,
      email: authUser.email,
      fullName: authUser.fullName,
      role: authUser.role,
      reviewerStage: authUser.reviewerStage,
    };
    const accessToken = await this.jwtService.signAsync(payload);
    return {
      accessToken,
      expiresInSeconds: 3600,
      user: authUser,
    };
  }

  async register(dto: RegisterDto) {
    if (dto.password.length < 10) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Пароль должен содержать минимум 10 символов',
        fields: { password: 'Минимум 10 символов' },
      });
    }
    this.assertBcryptPasswordLimit(dto.password);

    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.userModel.findOne({ email: normalizedEmail }).lean();
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'Пользователь с таким email уже зарегистрирован',
        fields: { email: 'Этот email уже занят' },
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);
    const created = await this.userModel.create({
      email: normalizedEmail,
      passwordHash,
      fullName: dto.fullName.trim(),
      role: Role.Author,
      reviewerStage: null,
    });

    return this.issueToken(created);
  }

  async login(dto: LoginDto) {
    const byteLength = Buffer.byteLength(dto.password, 'utf8');
    if (byteLength > BCRYPT_MAX_BYTES) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Неверный email или пароль',
        fields: {},
      });
    }

    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.userModel.findOne({ email: normalizedEmail });
    if (!user) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Неверный email или пароль',
        fields: {},
      });
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Неверный email или пароль',
        fields: {},
      });
    }

    return this.issueToken(user);
  }

  async getMe(userId: string): Promise<AuthUser> {
    const user = await this.userModel.findById(userId);
    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Пользователь не найден',
        fields: {},
      });
    }
    return this.toAuthUser(user);
  }
}
