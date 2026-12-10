import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CategoriesModule } from '../categories/categories.module';
import { EventsModule } from '../events/events.module';
import { UsersModule } from '../users/users.module';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';
import { Approval, ApprovalSchema } from './schemas/approval.schema';
import { RequestVersion, RequestVersionSchema } from './schemas/request-version.schema';
import { RequestEntity, RequestSchema } from './schemas/request.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: RequestEntity.name, schema: RequestSchema },
      { name: RequestVersion.name, schema: RequestVersionSchema },
      { name: Approval.name, schema: ApprovalSchema },
    ]),
    CategoriesModule,
    UsersModule,
    EventsModule,
  ],
  controllers: [RequestsController],
  providers: [RequestsService],
  exports: [RequestsService, MongooseModule],
})
export class RequestsModule {}
