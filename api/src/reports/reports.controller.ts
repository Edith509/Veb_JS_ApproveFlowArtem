import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ReportsService } from './reports.service';

@ApiTags('Reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Admin, Role.Reviewer)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('export.csv')
  @ApiOperation({
    summary: 'Потоковый экспорт заявок в CSV через курсор Mongoose и stream.pipeline',
  })
  async exportCsv(@Res() res: Response): Promise<void> {
    await this.reportsService.streamCsvExport(res);
  }

  @Get('approvals')
  @ApiOperation({
    summary: 'Агрегированный отчет по согласованиям через report-service (таймаут 3000ms)',
  })
  getApprovalsReport() {
    return this.reportsService.getApprovalsSummary();
  }
}
