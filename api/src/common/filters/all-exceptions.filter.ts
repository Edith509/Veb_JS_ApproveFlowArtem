import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';

interface UnifiedErrorBody {
  error: {
    code: string;
    message: string;
    fields: Record<string, string>;
  };
}

function defaultCodeForStatus(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'BAD_REQUEST';
    case HttpStatus.UNAUTHORIZED:
      return 'UNAUTHORIZED';
    case HttpStatus.FORBIDDEN:
      return 'FORBIDDEN';
    case HttpStatus.NOT_FOUND:
      return 'NOT_FOUND';
    case HttpStatus.CONFLICT:
      return 'CONFLICT';
    case HttpStatus.UNPROCESSABLE_ENTITY:
      return 'UNPROCESSABLE_ENTITY';
    case HttpStatus.SERVICE_UNAVAILABLE:
      return 'SERVICE_UNAVAILABLE';
    default:
      return 'INTERNAL_SERVER_ERROR';
  }
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType<string>() !== 'http') {
      throw exception;
    }

    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'Внутренняя ошибка сервера';
    let fields: Record<string, string> = {};

    const errAny = exception as Record<string, any> | null;
    const mongoCode = errAny?.code ?? errAny?.cause?.code;

    if (mongoCode === 11000) {
      status = HttpStatus.CONFLICT;
      code = 'DUPLICATE_KEY';
      message = 'Запись с таким уникальным значением уже существует';
      const keyPattern = errAny?.keyPattern ?? errAny?.cause?.keyPattern ?? {};
      const keyValue = errAny?.keyValue ?? errAny?.cause?.keyValue ?? {};
      const keys = Object.keys(keyPattern).length > 0 ? Object.keys(keyPattern) : Object.keys(keyValue);
      for (const k of keys) {
        fields[k] = 'Значение уже используется';
      }
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const resBody = exception.getResponse();

      if (typeof resBody === 'string') {
        code = defaultCodeForStatus(status);
        message = resBody;
      } else if (resBody && typeof resBody === 'object') {
        const obj = resBody as Record<string, any>;
        code = typeof obj.code === 'string' ? obj.code : defaultCodeForStatus(status);
        if (typeof obj.message === 'string') {
          message = obj.message;
        } else if (Array.isArray(obj.message)) {
          message = obj.message.join('; ');
        } else {
          message = exception.message;
        }
        if (obj.fields && typeof obj.fields === 'object' && !Array.isArray(obj.fields)) {
          fields = obj.fields;
        }
      }
    } else if (errAny?.name === 'CastError') {
      status = HttpStatus.BAD_REQUEST;
      code = 'INVALID_ID';
      message = 'Некорректный идентификатор ресурса';
      if (typeof errAny.path === 'string') {
        fields[errAny.path] = 'Некорректный формат идентификатора';
      }
    } else if (errAny?.name === 'ValidationError' && errAny?.errors) {
      status = HttpStatus.BAD_REQUEST;
      code = 'VALIDATION_ERROR';
      message = 'Ошибка валидации данных';
      for (const [k, v] of Object.entries<any>(errAny.errors)) {
        fields[k] = v?.message || 'Некорректное значение';
      }
    } else {
      this.logger.error('Unhandled exception', errAny?.stack || String(exception));
    }

    const body: UnifiedErrorBody = {
      error: {
        code,
        message,
        fields,
      },
    };

    if (!response.headersSent) {
      response.status(status).json(body);
    }
  }
}
