import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import {
  CreateManualAuditLogDto,
  GetAuditLogsQueryDto,
  GetAuditLogsResponseDto,
  GetAuditStatsQueryDto,
  GetAuditStatsResponseDto,
  ManageExcludedEntityDto,
} from './audit-log.dto';
import { AuditLogService } from './audit-log.service';

@ApiTags('Audit Log - Nhật ký audit')
@Controller('audit-logs')
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  @Get()
  @ApiOperation({ summary: PERMISSIONS.AUDIT_LOG.LIST.description })
  @Permissions(PERMISSIONS.AUDIT_LOG.LIST.value)
  async getAuditLogs(@Query() query: GetAuditLogsQueryDto): Promise<GetAuditLogsResponseDto> {
    const { fromDate, toDate, ...rest } = query;

    return this.auditLogService.getAuditLogs({
      ...rest,
      page: Number(query.page) || 1,
      limit: Number(query.limit) || 50,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
  }

  @Get('stats')
  @ApiOperation({ summary: PERMISSIONS.AUDIT_LOG.STATS.description })
  @Permissions(PERMISSIONS.AUDIT_LOG.STATS.value)
  async getAuditStats(@Query() query: GetAuditStatsQueryDto): Promise<GetAuditStatsResponseDto> {
    const { fromDate, toDate } = query;

    return this.auditLogService.getAuditStats({
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
  }

  @Get('excluded-entities')
  @ApiOperation({
    summary: PERMISSIONS.AUDIT_LOG.EXCLUDED_ENTITIES.description,
  })
  @Permissions(PERMISSIONS.AUDIT_LOG.EXCLUDED_ENTITIES.value)
  async getExcludedEntities() {
    return {
      excludedEntities: this.auditLogService.getExcludedEntities(),
      message: 'Các entities này sẽ không được ghi audit log',
    };
  }

  @Post('excluded-entities')
  @ApiOperation({ summary: PERMISSIONS.AUDIT_LOG.ADD_EXCLUDED_ENTITY.description })
  @Permissions(PERMISSIONS.AUDIT_LOG.ADD_EXCLUDED_ENTITY.value)
  async addExcludedEntity(@Body() dto: ManageExcludedEntityDto) {
    this.auditLogService.addExcludedEntity(dto.entityName);
    return {
      message: `Entity ${dto.entityName} đã được thêm vào danh sách loại trừ`,
      excludedEntities: this.auditLogService.getExcludedEntities(),
    };
  }

  @Delete('excluded-entities/:entityName')
  @ApiOperation({ summary: PERMISSIONS.AUDIT_LOG.REMOVE_EXCLUDED_ENTITY.description })
  @Permissions(PERMISSIONS.AUDIT_LOG.REMOVE_EXCLUDED_ENTITY.value)
  async removeExcludedEntity(@Param('entityName') entityName: string) {
    this.auditLogService.removeExcludedEntity(entityName);
    return {
      message: `Entity ${entityName} đã được xóa khỏi danh sách loại trừ`,
      excludedEntities: this.auditLogService.getExcludedEntities(),
    };
  }

  @Get('check-excluded/:entityName')
  @ApiOperation({ summary: PERMISSIONS.AUDIT_LOG.CHECK_EXCLUDED_ENTITY.description })
  @Permissions(PERMISSIONS.AUDIT_LOG.CHECK_EXCLUDED_ENTITY.value)
  async checkExcludedEntity(@Param('entityName') entityName: string) {
    const isExcluded = this.auditLogService.isEntityExcluded(entityName);
    return {
      entityName,
      isExcluded,
      message: isExcluded
        ? `Entity ${entityName} bị loại trừ khỏi audit log`
        : `Entity ${entityName} được ghi audit log`,
    };
  }

  @Post('manual')
  @ApiOperation({ summary: PERMISSIONS.AUDIT_LOG.CREATE_MANUAL_AUDIT_LOG.description })
  @Permissions(PERMISSIONS.AUDIT_LOG.CREATE_MANUAL_AUDIT_LOG.value)
  async createManualAuditLog(@Body() dto: CreateManualAuditLogDto) {
    return this.auditLogService.createManualAuditLog(dto);
  }

  @Get(':id')
  @ApiOperation({ summary: PERMISSIONS.AUDIT_LOG.DETAIL.description })
  @Permissions(PERMISSIONS.AUDIT_LOG.DETAIL.value)
  async getAuditLogById(@Param('id') id: string) {
    return this.auditLogService.getAuditLogById(id);
  }
}
