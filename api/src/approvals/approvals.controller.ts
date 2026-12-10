import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AuthUser } from '../common/interfaces/auth-user.interface';
import { ApprovalsService } from './approvals.service';
import { ApprovalActionDto } from './dto/approval-action.dto';
import { ListApprovalsDto } from './dto/list-approvals.dto';
import { ReturnApprovalDto } from './dto/return-approval.dto';

@ApiTags('Approvals')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Reviewer)
@Controller('approvals')
export class ApprovalsController {
  constructor(private readonly approvalsService: ApprovalsService) {}

  @Get()
  @ApiOperation({ summary: 'Очередь согласования текущего проверяющего' })
  list(@CurrentUser() user: AuthUser, @Query() query: ListApprovalsDto) {
    return this.approvalsService.listQueue(user, query);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Одобрить текущий этап (Этап 1 -> Этап 2, Этап 2 -> approved)' })
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ApprovalActionDto,
  ) {
    return this.approvalsService.approve(user, id, dto);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Отклонить заявку (заявка -> rejected)' })
  reject(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ApprovalActionDto,
  ) {
    return this.approvalsService.reject(user, id, dto);
  }

  @Post(':id/return')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Вернуть заявку автору на доработку (обязательно поле reason)' })
  returnForRevision(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReturnApprovalDto,
  ) {
    return this.approvalsService.returnForRevision(user, id, dto);
  }
}
