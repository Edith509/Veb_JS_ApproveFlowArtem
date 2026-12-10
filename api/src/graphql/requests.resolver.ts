import { BadRequestException, UseGuards } from '@nestjs/common';
import { Args, ID, Int, Query, Resolver } from '@nestjs/graphql';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestStatus } from '../common/enums/request-status.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser } from '../common/interfaces/auth-user.interface';
import { RequestsService } from '../requests/requests.service';
import { PaginatedRequestsGql, RequestDetailGql } from './types/request.gql-types';

const MAX_GQL_LIMIT = 50;

@Resolver()
@UseGuards(JwtAuthGuard)
export class RequestsResolver {
  constructor(private readonly requestsService: RequestsService) {}

  @Query(() => PaginatedRequestsGql, {
    name: 'myRequests',
    description: 'Список доступных пользователю заявок с фильтрацией и пагинацией (макс. 50)',
  })
  async myRequests(
    @CurrentUser() user: AuthUser,
    @Args('status', { type: () => RequestStatus, nullable: true }) status?: RequestStatus,
    @Args('page', { type: () => Int, nullable: true, defaultValue: 1 }) page = 1,
    @Args('limit', { type: () => Int, nullable: true, defaultValue: 10 }) limit = 10,
  ): Promise<PaginatedRequestsGql> {
    if (page < 1) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'page должно быть >= 1',
        fields: { page: 'Должно быть >= 1' },
      });
    }
    if (limit < 1 || limit > MAX_GQL_LIMIT) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: `limit должен быть в диапазоне от 1 до ${MAX_GQL_LIMIT}`,
        fields: { limit: `От 1 до ${MAX_GQL_LIMIT}` },
      });
    }

    return this.requestsService.findList(user, {
      status,
      page,
      limit,
    });
  }

  @Query(() => RequestDetailGql, {
    name: 'request',
    description: 'Карточка заявки с историей версий и решений согласования',
  })
  async request(
    @CurrentUser() user: AuthUser,
    @Args('id', { type: () => ID }) id: string,
  ): Promise<RequestDetailGql> {
    return this.requestsService.findDetailById(user, id);
  }
}
