import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

function flattenValidationErrors(
  errors: ValidationError[],
  prefix = '',
  acc: Record<string, string> = {},
): Record<string, string> {
  for (const err of errors) {
    const fieldPath = prefix ? `${prefix}.${err.property}` : err.property;
    if (err.constraints) {
      const firstMessage = Object.values(err.constraints)[0];
      acc[fieldPath] = firstMessage;
    }
    if (err.children && err.children.length > 0) {
      flattenValidationErrors(err.children, fieldPath, acc);
    }
  }
  return acc;
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.setGlobalPrefix('api/v1');

  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors: ValidationError[]) => {
        const fields = flattenValidationErrors(errors);
        return new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'Ошибка валидации входных данных',
          fields,
        });
      },
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('ApproveFlow API')
    .setDescription('Система последовательного согласования заявок')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = Number(process.env.API_PORT || 3001);
  await app.listen(port);
  console.log(`[api] REST running on http://localhost:${port}/api/v1`);
  console.log(`[api] GraphQL running on http://localhost:${port}/graphql`);
  console.log(`[api] Swagger UI running on http://localhost:${port}/api/docs`);
}

bootstrap();
