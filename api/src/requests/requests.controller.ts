import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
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
import { CreateRequestDto } from './dto/create-request.dto';
import { CreateVersionDto } from './dto/create-version.dto';
import { ListRequestsDto } from './dto/list-requests.dto';
import { SubmitRequestDto } from './dto/submit-request.dto';
import { UpdateRequestDto } from './dto/update-request.dto';
import { RequestsService } from './requests.service';

@ApiTags('Requests')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('requests')
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  @Post()
  @Roles(Role.Author)
  @ApiOperation({ summary: 'Создать черновик заявки с версией 1 и реквизитами' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateRequestDto) {
    return this.requestsService.create(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Список заявок с фильтрацией и пагинацией' })
  findAll(@CurrentUser() user: AuthUser, @Query() query: ListRequestsDto) {
    return this.requestsService.findList(user, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Карточка заявки с историей версий и решений' })
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.requestsService.findDetailById(user, id);
  }

  @Patch(':id')
  @Roles(Role.Author)
  @ApiOperation({ summary: 'Обновить черновик заявки (только в статусе draft)' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateRequestDto,
  ) {
    return this.requestsService.updateDraft(user, id, dto);
  }

  @Post(':id/versions')
  @Roles(Role.Author)
  @ApiOperation({ summary: 'Создать новую версию после возврата (returned)' })
  createVersion(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CreateVersionDto,
  ) {
    return this.requestsService.createVersion(user, id, dto);
  }

  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.Author)
  @ApiOperation({ summary: 'Отправить заявку на согласование (активация Этапа 1)' })
  submit(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: SubmitRequestDto,
  ) {
    return this.requestsService.submit(user, id, dto);
  }
}
