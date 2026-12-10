import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { MongooseModule } from '@nestjs/mongoose';
import { ApprovalsModule } from './approvals/approvals.module';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { createDepthLimitRule } from './common/utils/gql-depth-limit.util';
import { EventsModule } from './events/events.module';
import { GraphqlApiModule } from './graphql/graphql-api.module';
import { ReportsModule } from './reports/reports.module';
import { RequestsModule } from './requests/requests.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri:
          config.get<string>('MONGODB_URI') ||
          'mongodb://localhost:27017/approveflow?replicaSet=rs0&directConnection=true',
      }),
    }),
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
      path: '/graphql',
      sortSchema: true,
      playground: true,
      validationRules: [createDepthLimitRule(5)],
      context: ({ req }: { req: unknown }) => ({ req }),
      formatError: (formattedError, error) => {
        const original = (error as any)?.originalError;
        const response = original?.getResponse?.();
        const status = original?.getStatus?.();
        if (response && typeof response === 'object') {
          return {
            message: response.message || formattedError.message,
            extensions: {
              code: response.code || formattedError.extensions?.code || 'INTERNAL_SERVER_ERROR',
              status: status ?? 500,
              fields: response.fields ?? {},
            },
          };
        }
        return formattedError;
      },
    }),
    UsersModule,
    AuthModule,
    CategoriesModule,
    EventsModule,
    RequestsModule,
    ApprovalsModule,
    GraphqlApiModule,
    ReportsModule,
  ],
})
export class AppModule {}
