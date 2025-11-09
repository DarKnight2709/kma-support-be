import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Res
} from '@nestjs/common';
import { ApiOperation, ApiTags, ApiParam } from '@nestjs/swagger';
import {
  ApprovalActionDto,
  CreateVisitingLecturerDto,
  QueryVisitingLecturerDto,
  RejectionActionDto,
  UpdateVisitingLecturerDto,
  VisitingLecturerParamDto,
  ExportVisitingLecturerAppendixDto
} from './visiting-lecturer.dto';
import { VisitingLecturerService } from './visiting-lecturer.service';
import { ExportVisitingLecturerAppendixService } from './export/export-visiting-lecturer-appendix.service';
import { Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { HttpException, NotFoundException } from '@nestjs/common';

@ApiTags('Giảng viên mời')
@Controller('visiting-lecturers')
export class VisitingLecturerController {
  constructor(
    private readonly visitingLecturerService: VisitingLecturerService,
    private readonly exportVisitingLecturerAppendixService: ExportVisitingLecturerAppendixService,
  ) { }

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
    @Body() approvalDto: ApprovalActionDto,
  ) {
    return this.visitingLecturerService.facultyApprove(params.id, approvalDto);
  }

  @Post(':id/training-approve')
  @ApiOperation({ summary: 'Đào tạo duyệt giảng viên mời' })
  @HttpCode(HttpStatus.OK)
  trainingApprove(
    @Param() params: VisitingLecturerParamDto,
    @Body() approvalDto: ApprovalActionDto,
  ) {
    return this.visitingLecturerService.trainingApprove(params.id, approvalDto);
  }

  @Post(':id/training-reject-faculty')
  @ApiOperation({ summary: 'Đào tạo bỏ duyệt của Khoa' })
  @HttpCode(HttpStatus.OK)
  trainingRejectFaculty(
    @Param() params: VisitingLecturerParamDto,
    @Body() rejectionDto: RejectionActionDto,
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
    @Body() approvalDto: ApprovalActionDto,
  ) {
    return this.visitingLecturerService.academyApprove(params.id, approvalDto);
  }

  @Post(':id/academy-reject-training')
  @ApiOperation({ summary: 'Học viện bỏ duyệt của Đào tạo' })
  @HttpCode(HttpStatus.OK)
  academyRejectTraining(
    @Param() params: VisitingLecturerParamDto,
    @Body() rejectionDto: RejectionActionDto,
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
    @Body() rejectionDto: RejectionActionDto,
  ) {
    return this.visitingLecturerService.academyReject(params.id, rejectionDto);
  }

  //export visiting lecturer appendix
  @Post('export-appendix')
  @ApiOperation({ summary: 'Export phụ lục hợp đồng giảng viên mời' })
  async exportAppendix(
    @Body() dto: ExportVisitingLecturerAppendixDto,
    @Res() res: Response,
  ) {
    try {
      const { buffer, filename } = await this.exportVisitingLecturerAppendixService.exportVisitingLecturerContract(dto);
      
      // Create export directory
      const exportDir = path.join(process.cwd(), 'export-appendix');
      if (!fs.existsSync(exportDir)) {
        fs.mkdirSync(exportDir, { recursive: true });
      }
      const filePath = path.join(exportDir, filename);

      // Write file
      await fs.promises.writeFile(filePath, buffer);
      console.log(`File saved to: ${filePath}`);

      // Set response headers - Fixed the quote issue here
      res.set({
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`, // Fixed extra quote
        'Content-Length': buffer.length,
      });

      // Send response
      res.send(buffer);
    } catch (error) {
      console.error('Export error:', error);
      throw new HttpException(
        'Không thể tạo file export. Vui lòng thử lại sau.',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

 
}
