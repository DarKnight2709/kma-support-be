import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Readable } from 'node:stream';
import {
  CurrentPermission,
  CurrentPermissionType,
} from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { IsProtected } from 'src/shared/decorators/protected.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import { ExportVisitingLecturerAppendixService } from './export/export-visiting-lecturer-appendix.service';
import { SupportingAppendixExportService } from './export/supporting-appendix-export.service';
import {
  CreateVisitingLecturerDto,
  ExportVisitingLecturerAppendixDto,
  PreviewVisitingLecturerCodeDto,
  QuerySupportingAppendixExportDto,
  QueryVisitingLecturerDto,
  QueryVisitingLecturerStatisticsDto,
  QueryVisitingLecturerStatsWithPaginationDto,
  UpdateVisitingLecturerDto,
  VisitingLecturerParamDto,
} from './visiting-lecturer.dto';
import { VisitingLecturerService } from './visiting-lecturer.service';

@ApiTags('Giảng viên mời')
@Controller('visiting-lecturers')
export class VisitingLecturerController {
  constructor(
    private readonly visitingLecturerService: VisitingLecturerService,
    private readonly exportVisitingLecturerAppendixService: ExportVisitingLecturerAppendixService,
    private readonly supportingAppendixExportService: SupportingAppendixExportService,
  ) {}

  //export visiting lecturer appendix
  @Get('export-appendix')
  @ApiOperation({ summary: 'Export phụ lục hợp đồng giảng viên mời' })
  async exportAppendix(
    @Query() dto: ExportVisitingLecturerAppendixDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    const { buffer, filename } =
      await this.exportVisitingLecturerAppendixService.exportVisitingLecturerContract(
        dto,
        permission,
        isAdmin,
      );

    const stream = Readable.from(buffer);

    // Set response headers
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
      'Content-Length': buffer.length,
    });

    // Send response
    stream.pipe(res);
  }

  @Post()
  @ApiOperation({ summary: 'Tạo giảng viên mời mới' })
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() createVisitingLecturerDto: CreateVisitingLecturerDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.create(
      createVisitingLecturerDto,
      permission,
      isAdmin,
    );
  }

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách giảng viên mời' })
  findAll(
    @Query() queryDto: QueryVisitingLecturerDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.findAll(queryDto, permission, isAdmin);
  }

  @Get('supporting-appendix-export')
  @ApiOperation({
    summary: 'Xuất Supporting Appendix - Phụ lục minh chứng giảng viên mời',
  })
  async exportSupportingAppendix(
    @Query() queryDto: QuerySupportingAppendixExportDto,
    @Res() res: Response,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    try {
      const { archive, filename, metadata } =
        await this.supportingAppendixExportService.exportSupportingAppendix(
          queryDto,
          permission,
          isAdmin,
        );

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(filename)}"`,
      );
      res.setHeader('X-Total-Files', metadata.totalFiles.toString());
      res.setHeader('X-Total-Lecturers', metadata.totalLecturers.toString());
      res.setHeader('X-File-Size', metadata.size.toString());

      archive.pipe(res);
      archive.finalize();
    } catch (error: any) {
      throw new HttpException(
        error?.message || 'Không thể xuất phụ lục minh chứng giảng viên mời',
        error?.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('class-stats')
  @ApiOperation({
    summary: 'Thống kê lớp mời theo giảng viên mời (có phân trang)',
    description:
      'Trả về danh sách giảng viên mời và các lớp họ đang giảng dạy với thông tin hệ đào tạo',
  })
  getClassStatsByVisitingLecturer(
    @Query() queryDto: QueryVisitingLecturerStatsWithPaginationDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.getClassStatsByVisitingLecturerRefactored(
      queryDto,
      permission,
      isAdmin,
    );
  }

  @Get('preview-visiting-lecturer-code')
  @IsProtected()
  @ApiOperation({ summary: 'Xem trước mã giảng viên mời' })
  async previewVisitingLecturerCode(
    @Query() queryDto: PreviewVisitingLecturerCodeDto,
  ) {
    return await this.visitingLecturerService.generateVisitingLecturerCode(
      queryDto.facultyDepartmentId,
    );
  }

  @Get('statistics')
  @ApiOperation({
    summary: 'Thống kê giảng viên mời',
    description: `API thống kê giảng viên mời với nhiều loại thống kê khác nhau (không phân trang):
    - BY_FACULTY_DEPARTMENT: Thống kê theo khoa/phòng ban (nhóm giảng viên theo khoa)
    - BY_EDUCATIONAL_SYSTEM: Thống kê theo hệ đào tạo (sử dụng VisitingLecturerQueryBuilder)
    - BY_VISITING_LECTURER: Thống kê chi tiết theo từng giảng viên mời
    - BY_ACADEMIC_CREDENTIAL: Thống kê theo học hàm/học vị
    - BY_SEMESTER: Thống kê theo kỳ học (cho standards - lặp qua các kỳ HK1, HK2, HK3)
    - BY_PROJECT_BATCH: Thống kê theo đợt đồ án (cho projects)
    - SUMMARY: Thống kê tổng quan (tổng giảng viên, giờ chuẩn, đồ án)`,
  })
  getStatistics(
    @Query() queryDto: QueryVisitingLecturerStatisticsDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.getStatistics(
      queryDto,
      permission,
      isAdmin,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Lấy thông tin chi tiết giảng viên mời' })
  findOne(
    @Param() params: VisitingLecturerParamDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.findOneWithPermission(
      params.id,
      permission,
      isAdmin,
    );
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật giảng viên mời' })
  update(
    @Param() params: VisitingLecturerParamDto,
    @Body() updateVisitingLecturerDto: UpdateVisitingLecturerDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    console.log(updateVisitingLecturerDto.salaryCoefficient);
    return this.visitingLecturerService.update(
      params.id,
      updateVisitingLecturerDto,
      permission,
      isAdmin,
    );
  }

  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn giảng viên mời' })
  @HttpCode(HttpStatus.OK)
  hardRemove(
    @Param() params: VisitingLecturerParamDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.visitingLecturerService.hardRemove(
      params.id,
      permission,
      isAdmin,
    );
  }

  // === APPROVAL ENDPOINTS ===

  @Post('batch-faculty-approve')
  @ApiOperation({
    summary: 'Duyệt batch giảng viên mời của khoa',
  })
  @ApiBody({ type: BatchApprovalActionDto })
  async batchFacultyApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.visitingLecturerService.batchFacultyApprove(
      dto,
      permission,
      isAdmin,
    );
  }

  @Post('batch-training-approve')
  @ApiOperation({
    summary: 'Duyệt batch giảng viên mời của đào tạo',
  })
  @ApiBody({ type: BatchApprovalActionDto })
  async batchTrainingApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.visitingLecturerService.batchTrainingApprove(
      dto,
      permission,
      isAdmin,
    );
  }

  @Post('batch-academy-approve')
  @ApiOperation({
    summary: 'Duyệt batch giảng viên mời của học viện',
  })
  @ApiBody({ type: BatchApprovalActionDto })
  async batchAcademyApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.visitingLecturerService.batchAcademyApprove(
      dto,
      permission,
      isAdmin,
    );
  }
}
