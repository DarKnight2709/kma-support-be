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
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { ExportVisitingLecturerAppendixService } from './export/export-visiting-lecturer-appendix.service';
import { SupportingAppendixExportService } from './export/supporting-appendix-export.service';
import {
  ApprovalActionVisitingLecturerDto,
  CreateVisitingLecturerDto,
  ExportVisitingLecturerAppendixDto,
  QuerySupportingAppendixExportDto,
  QueryVisitingLecturerDto,
  QueryVisitingLecturerStatsWithPaginationDto,
  RejectionActionVisitingLecturerDto,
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

  ) { }

   //export visiting lecturer appendix
  @Get('export-appendix')
  @ApiOperation({ summary: 'Export phụ lục hợp đồng giảng viên mời' })
  async exportAppendix(
    @Query() dto: ExportVisitingLecturerAppendixDto,
    @Res() res: Response,
  ) {
    try {

      const { buffer, filename } =
        await this.exportVisitingLecturerAppendixService.exportVisitingLecturerContract(
          dto,
        );

      // Set response headers
      res.set({
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
        'Content-Length': buffer.length,
      });

      // Send response
      res.send(buffer);
    } catch (error) {
      console.error('Export error:', error);
      throw new HttpException(
        'Không thể tạo file export. Vui lòng thử lại sau.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post()
  @ApiOperation({ summary: 'Tạo giảng viên mời mới' })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createVisitingLecturerDto: CreateVisitingLecturerDto) {
    return this.visitingLecturerService.create(createVisitingLecturerDto);
  }

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách giảng viên mời' })
  findAll(@Query() queryDto: QueryVisitingLecturerDto) {
    return this.visitingLecturerService.findAll(queryDto);
  }

  @Get('supporting-appendix-export')
  @ApiOperation({
    summary: 'Xuất Supporting Appendix - Phụ lục minh chứng giảng viên mời',
  })
  async exportSupportingAppendix(
    @Query() queryDto: QuerySupportingAppendixExportDto,
    @Res() res: Response,
  ) {
    try {
      const { stream, filename, metadata } =
        await this.supportingAppendixExportService.exportSupportingAppendix(
          queryDto,
        );

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(filename)}"`,
      );
      res.setHeader('X-Total-Files', metadata.totalFiles.toString());
      res.setHeader('X-Total-Lecturers', metadata.totalLecturers.toString());
      res.setHeader('X-File-Size', metadata.size.toString());

      stream.pipe(res);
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
  ) {
    return this.visitingLecturerService.getClassStatsByVisitingLecturer(
      queryDto,
    );
  }

  // @Get('deleted')
  // @ApiOperation({ summary: 'Lấy danh sách giảng viên mời đã xóa mềm' })
  // getDeletedRecords(@Query() queryDto: QueryVisitingLecturerDeletedDto) {
  //   return this.visitingLecturerService.getDeletedRecords(queryDto);
  // }

  @Get(':id')
  @ApiOperation({ summary: 'Lấy thông tin chi tiết giảng viên mời' })
  findOne(@Param() params: VisitingLecturerParamDto) {
    return this.visitingLecturerService.findOne(params.id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật giảng viên mời' })
  update(
    @Param() params: VisitingLecturerParamDto,
    @Body() updateVisitingLecturerDto: UpdateVisitingLecturerDto,
  ) {
    return this.visitingLecturerService.update(
      params.id,
      updateVisitingLecturerDto,
    );
  }

  // @Delete(':id/soft')
  // @ApiOperation({ summary: 'Xóa mềm giảng viên mời' })
  // @HttpCode(HttpStatus.OK)
  // softDelete(@Param() params: VisitingLecturerParamDto) {
  //   return this.visitingLecturerService.softRemove(params.id);
  // }

  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn giảng viên mời' })
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: VisitingLecturerParamDto) {
    return this.visitingLecturerService.hardRemove(params.id);
  }

  // @Patch(':id/restore')
  // @ApiOperation({ summary: 'Khôi phục giảng viên mời đã xóa mềm' })
  // @HttpCode(HttpStatus.OK)
  // restore(@Param() params: VisitingLecturerParamDto) {
  //   return this.visitingLecturerService.restore(params.id);
  // }

  // === APPROVAL ENDPOINTS ===

  @Post(':id/faculty-approve')
  @ApiOperation({ summary: 'Khoa duyệt giảng viên mời' })
  @HttpCode(HttpStatus.OK)
  facultyApprove(
    @Param() params: VisitingLecturerParamDto,
    @Body() approvalDto: ApprovalActionVisitingLecturerDto,
  ) {
    return this.visitingLecturerService.facultyApprove(params.id, approvalDto);
  }

  @Post(':id/training-approve')
  @ApiOperation({ summary: 'Đào tạo duyệt giảng viên mời' })
  @HttpCode(HttpStatus.OK)
  trainingApprove(
    @Param() params: VisitingLecturerParamDto,
    @Body() approvalDto: ApprovalActionVisitingLecturerDto,
  ) {
    return this.visitingLecturerService.trainingApprove(params.id, approvalDto);
  }

  @Post(':id/training-reject-faculty')
  @ApiOperation({ summary: 'Đào tạo bỏ duyệt của Khoa' })
  @HttpCode(HttpStatus.OK)
  trainingRejectFaculty(
    @Param() params: VisitingLecturerParamDto,
    @Body() rejectionDto: RejectionActionVisitingLecturerDto,
  ) {
    return this.visitingLecturerService.trainingRejectFaculty(
      params.id,
      rejectionDto,
    );
  }

  @Post(':id/academy-approve')
  @ApiOperation({ summary: 'Học viện duyệt giảng viên mời' })
  @HttpCode(HttpStatus.OK)
  academyApprove(
    @Param() params: VisitingLecturerParamDto,
    @Body() approvalDto: ApprovalActionVisitingLecturerDto,
  ) {
    return this.visitingLecturerService.academyApprove(params.id, approvalDto);
  }

  @Post(':id/academy-reject-training')
  @ApiOperation({ summary: 'Học viện bỏ duyệt của Đào tạo' })
  @HttpCode(HttpStatus.OK)
  academyRejectTraining(
    @Param() params: VisitingLecturerParamDto,
    @Body() rejectionDto: RejectionActionVisitingLecturerDto,
  ) {
    return this.visitingLecturerService.academyRejectTraining(
      params.id,
      rejectionDto,
    );
  }

  @Post(':id/academy-reject')
  @ApiOperation({ summary: 'Học viện bỏ duyệt giảng viên mời' })
  @HttpCode(HttpStatus.OK)
  academyReject(
    @Param() params: VisitingLecturerParamDto,
    @Body() rejectionDto: RejectionActionVisitingLecturerDto,
  ) {
    return this.visitingLecturerService.academyReject(params.id, rejectionDto);
  }

 
}
