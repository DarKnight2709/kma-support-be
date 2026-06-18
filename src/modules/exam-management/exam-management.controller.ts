import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  MaxFileSizeValidator,
  ParseFilePipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ExcelFileValidator } from 'src/modules/timetable/excel-file.validator';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { BatchUpdateNotesDto } from 'src/shared/dto/batch-update-notes.dto';
import {
  BatchDeleteExamManagementDto,
  ExamManagementDto,
  ExamManagementQueryDto,
  ExamManagementResponseDto,
  PaginatedExamManagementResponseDto,
  RaDeCoiThiChamThiApprovalQueryDto,
  UpdateExamManagementDto,
  UploadRaDeCoiThiChamThiFormDto,
} from './exam-management.dto';
import { ExamManagementService } from './exam-management.service';

@ApiTags('Ra đề/Coi thi/Chấm thi')
@Controller('exam-management')
export class ExamManagementController {
  constructor(private readonly service: ExamManagementService) {}

  @Get()
  @ApiOperation({ summary: PERMISSIONS.EXAM_MANAGEMENT.LIST.description })
  @ApiOkResponse({
    description: 'Lấy danh sách ra đề/coi thi/chấm thi thành công',
    type: PaginatedExamManagementResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @Permissions(PERMISSIONS.EXAM_MANAGEMENT.LIST.value)
  async findAll(@Query() query: ExamManagementQueryDto) {
    return await this.service.findAll(query);
  }

  @Get('approval')
  @ApiOperation({ summary: 'Lấy danh sách để duyệt ra đề/coi thi/chấm thi' })
  @Permissions(PERMISSIONS.EXAM_MANAGEMENT.BATCH_FACULTY_APPROVE.value)
  async findAllForApproval(@Query() query: RaDeCoiThiChamThiApprovalQueryDto) {
    return await this.service.findAllForApproval(query);
  }

  @Post()
  @ApiOperation({ summary: PERMISSIONS.EXAM_MANAGEMENT.CREATE.description })
  @ApiBody({ type: ExamManagementDto })
  @ApiCreatedResponse({ description: 'Tạo bản ghi thành công', type: ExamManagementResponseDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy dữ liệu liên kết' })
  @Permissions(PERMISSIONS.EXAM_MANAGEMENT.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: ExamManagementDto) {
    return await this.service.create(dto);
  }

  @Public()
  @Post('upload-excel')
  @ApiOperation({ summary: PERMISSIONS.EXAM_MANAGEMENT.UPLOAD_EXCEL.description })
  @Permissions(PERMISSIONS.EXAM_MANAGEMENT.UPLOAD_EXCEL.value)
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'File Excel chứa dữ liệu ra đề/coi thi/chấm thi (3 sheet: Ra đề, Coi thi, Chấm thi)',
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        academicYearId: { type: 'string', format: 'uuid', description: 'ID năm học' },
        semesterId: { type: 'string', format: 'uuid', description: 'ID kì học' },
      },
      required: ['file', 'academicYearId', 'semesterId'],
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      fileFilter: (_, file, callback) => {
        file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8').normalize('NFC');
        callback(null, true);
      },
    }),
  )
  async uploadExcel(
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 100 * 1024 * 1024 }), new ExcelFileValidator()],
      }),
    )
    file: Express.Multer.File,
    @Body() formDto: UploadRaDeCoiThiChamThiFormDto,
  ) {
    return await this.service.uploadExcel(file.buffer, formDto);
  }

  @Post('batch-faculty-approve')
  @ApiOperation({ summary: PERMISSIONS.EXAM_MANAGEMENT.BATCH_FACULTY_APPROVE.description })
  @Permissions(PERMISSIONS.EXAM_MANAGEMENT.BATCH_FACULTY_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  @HttpCode(HttpStatus.OK)
  async batchFacultyApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.service.batchFacultyApprove(dto, permission, isAdmin);
  }

  @Post('batch-khao-thi-approve')
  @ApiOperation({ summary: PERMISSIONS.EXAM_MANAGEMENT.BATCH_KHAO_THI_APPROVE.description })
  @Permissions(PERMISSIONS.EXAM_MANAGEMENT.BATCH_KHAO_THI_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  @HttpCode(HttpStatus.OK)
  async batchKhaoThiApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.service.batchKhaoThiApprove(dto, permission, isAdmin);
  }

  @Put('notes')
  @ApiOperation({ summary: PERMISSIONS.EXAM_MANAGEMENT.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.EXAM_MANAGEMENT.UPDATE_NOTES.value)
  @ApiBody({ type: BatchUpdateNotesDto })
  @HttpCode(HttpStatus.OK)
  async batchUpdateNotes(
    @Body() dto: BatchUpdateNotesDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.service.batchUpdateNotes(dto, permission, isAdmin);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.EXAM_MANAGEMENT.UPDATE.description })
  @Permissions(PERMISSIONS.EXAM_MANAGEMENT.UPDATE.value)
  @ApiBody({ type: UpdateExamManagementDto })
  @ApiOkResponse({ description: 'Cập nhật danh sách bản ghi thành công', type: [ExamManagementResponseDto] })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy bản ghi hoặc dữ liệu liên kết' })
  @HttpCode(HttpStatus.OK)
  async update(@Body() body: UpdateExamManagementDto) {
    return await this.service.update(body);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.EXAM_MANAGEMENT.DELETE.description })
  @Permissions(PERMISSIONS.EXAM_MANAGEMENT.DELETE.value)
  @ApiBody({ type: BatchDeleteExamManagementDto })
  @ApiOkResponse({
    description: 'Xóa danh sách bản ghi thành công',
    schema: { type: 'array', items: { type: 'string', format: 'uuid' } },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều bản ghi' })
  @HttpCode(HttpStatus.OK)
  async remove(@Body() body: BatchDeleteExamManagementDto) {
    return await this.service.remove(body.ids);
  }
}
