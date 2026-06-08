import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { QueryVisitingLecturerStatisticsDto } from './visiting-lecturer-statistics.dto';
import { VisitingLecturerStatisticsService } from './visiting-lecturer-statistics.service';

@ApiTags('Thống kê - Giảng viên mời')
@Controller('statistics/visiting-lecturers')
export class VisitingLecturerStatisticsController {
  constructor(private readonly service: VisitingLecturerStatisticsService) {}

  @Get()
  @ApiOperation({ summary: PERMISSIONS.STATISTICS.VISITING_LECTURER.description })
  @Permissions(PERMISSIONS.STATISTICS.VISITING_LECTURER.value)
  getStatistics(
    @Query() query: QueryVisitingLecturerStatisticsDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.service.getStatistics(query, permission, isAdmin);
  }
}
