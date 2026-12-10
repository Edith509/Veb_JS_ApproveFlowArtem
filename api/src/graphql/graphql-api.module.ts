import { Module } from '@nestjs/common';
import { RequestsModule } from '../requests/requests.module';
import { RequestsResolver } from './requests.resolver';

@Module({
  imports: [RequestsModule],
  providers: [RequestsResolver],
})
export class GraphqlApiModule {}
