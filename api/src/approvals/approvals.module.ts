import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { RequestsModule } from '../requests/requests.module';
import { ApprovalsController } from './approvals.controller';
import { ApprovalsService } from './approvals.service';

@Module({
  imports: [RequestsModule, EventsModule],
  controllers: [ApprovalsController],
  providers: [ApprovalsService],
})
export class ApprovalsModule {}
