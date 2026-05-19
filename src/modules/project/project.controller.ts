import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import {
  ProjectInfoLecturersQueryDto,
  ProjectQueryDto,
  ProjectUploadBodyDto,
  ProjectUploadDto,
  PublishProjectsDto,
  QueryProjectStatsWithPaginationDto,
  BatchUpdateProjectNotesDto,
  UpdateProjectDto,
  UpdateProjectNotesDto,
  UpdateProjectsByFilterDto,
} from './project.dto';
import { ProjectService } from './project.service';
import { WordFileValidator } from './word-file.validator';
import { ProjectWordParserService } from './word-parser.service';

@ApiTags('Đồ án')
@Controller('projects')
export class ProjectController {
  constructor(
    private readonly projectService: ProjectService,
    private readonly wordParserService: ProjectWordParserService,
  ) {}

  @Get()
  @ApiOperation({ summary: PERMISSIONS.PROJECT.LIST.description })
  @Permissions(PERMISSIONS.PROJECT.LIST.value)
  async findAll(@Query() query: ProjectQueryDto) {
    return await this.projectService.findAll(query);
  }

  @Get('info-instructors')
  @ApiOperation({ summary: PERMISSIONS.PROJECT.INFO_LECTURERS.description })
  @Permissions(PERMISSIONS.PROJECT.INFO_LECTURERS.value)
  async findAllWithPermission(
    @Query() query: ProjectInfoLecturersQueryDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.projectService.findAllWithPermission(query, permission, isAdmin);
  }

  @Post('upload-word')
  @ApiOperation({ summary: PERMISSIONS.PROJECT.UPLOAD_WORD.description })
  @Permissions(PERMISSIONS.PROJECT.UPLOAD_WORD.value)
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'File Word và thông tin đợt đồ án',
    schema: {
      type: 'object',
      required: [
        'file',
        'educationalSystemId',
        'projectBatchId',
        'academicYearId',
        'decisionNumber',
        'startDate',
        'endDate',
      ],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'File Word chứa danh sách đồ án',
        },
        educationalSystemId: {
          type: 'string',
          format: 'uuid',
          description: 'ID hệ đào tạo',
        },
        projectBatchId: {
          type: 'string',
          format: 'uuid',
          description: 'ID đợt đồ án',
        },
        academicYearId: {
          type: 'string',
          format: 'uuid',
          description: 'ID năm học',
        },
        facultyDepartmentId: {
          type: 'string',
          format: 'uuid',
          description: 'ID khoa/phòng ban',
        },
        decisionNumber: {
          type: 'string',
          description: 'Số quyết định',
        },
        startDate: {
          type: 'string',
          format: 'date-time',
          description: 'Ngày bắt đầu',
        },
        endDate: {
          type: 'string',
          format: 'date-time',
          description: 'Ngày kết thúc',
        },
        notes: {
          type: 'string',
          description: 'Ghi chú',
        },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      fileFilter: (req, file, callback) => {
        file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8').normalize('NFC');
        callback(null, true);
      },
    }),
  )
  async uploadWord(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 100 * 1024 * 1024 }), // 100MB
          new WordFileValidator(),
        ],
      }),
    )
    file: Express.Multer.File,
    @Body() body: ProjectUploadBodyDto,
  ) {
    const wordData = await this.wordParserService.parseWordFile(file.buffer);

    const uploadDto: ProjectUploadDto = {
      educationalSystemId: body.educationalSystemId,
      projectBatchId: body.projectBatchId,
      academicYearId: body.academicYearId,
      decisionNumber: body.decisionNumber,
      startDate: new Date(body.startDate),
      endDate: new Date(body.endDate),
      notes: body.notes || undefined,
      facultyDepartmentId: body.facultyDepartmentId,
      data: wordData,
    };

    return await this.projectService.uploadFromWord(uploadDto);
  }

  @Post('publish')
  @ApiOperation({ summary: PERMISSIONS.PROJECT.PUBLISH.description })
  @Permissions(PERMISSIONS.PROJECT.PUBLISH.value)
  @HttpCode(HttpStatus.OK)
  async publishProjects(@Body() dto: PublishProjectsDto) {
    return await this.projectService.publishProjects(dto);
  }

  @Put('update-by-filter')
  @ApiOperation({ summary: PERMISSIONS.PROJECT.UPDATE_BY_FILTER.description })
  @Permissions(PERMISSIONS.PROJECT.UPDATE_BY_FILTER.value)
  @HttpCode(HttpStatus.OK)
  async updateByFilter(@Body() dto: UpdateProjectsByFilterDto) {
    return await this.projectService.updateByFilter(dto);
  }

  @Put('notes')
  @ApiOperation({ summary: PERMISSIONS.PROJECT.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.PROJECT.UPDATE_NOTES.value)
  @ApiBody({ type: BatchUpdateProjectNotesDto })
  @HttpCode(HttpStatus.OK)
  async batchUpdateNotes(@Body() dto: BatchUpdateProjectNotesDto): Promise<ProjectEntity[]> {
    return await this.projectService.batchUpdateNotes(dto);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.PROJECT.UPDATE.description })
  @Permissions(PERMISSIONS.PROJECT.UPDATE.value)
  @ApiParam({ name: 'id', description: 'ID đồ án' })
  @HttpCode(HttpStatus.OK)
  async update(@Param('id') id: string, @Body() updateProjectDto: UpdateProjectDto): Promise<ProjectEntity> {
    return await this.projectService.update(id, updateProjectDto);
  }

  @Put(':id/notes')
  @ApiOperation({ summary: PERMISSIONS.PROJECT.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.PROJECT.UPDATE_NOTES.value)
  @ApiParam({ name: 'id', description: 'ID đồ án' })
  @HttpCode(HttpStatus.OK)
  async updateNotes(@Param('id') id: string, @Body() updateNotesDto: UpdateProjectNotesDto): Promise<ProjectEntity> {
    return await this.projectService.updateNotes(id, updateNotesDto);
  }

  @Post('published/batch-faculty-approve')
  @ApiOperation({ summary: PERMISSIONS.PROJECT.BATCH_FACULTY_APPROVE.description })
  @Permissions(PERMISSIONS.PROJECT.BATCH_FACULTY_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  @HttpCode(HttpStatus.OK)
  async batchFacultyApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.projectService.batchFacultyApprove(dto, permission, isAdmin);
  }

  @Post('published/batch-training-approve')
  @ApiOperation({ summary: PERMISSIONS.PROJECT.BATCH_TRAINING_APPROVE.description })
  @Permissions(PERMISSIONS.PROJECT.BATCH_TRAINING_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  @HttpCode(HttpStatus.OK)
  async batchTrainingApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @Query() query: ProjectInfoLecturersQueryDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.projectService.batchTrainingApprove(dto, query, permission, isAdmin);
  }

  @Get('statistics/by-instructor')
  @ApiOperation({ summary: PERMISSIONS.PROJECT.STATISTICS_BY_INSTRUCTOR.description })
  @Permissions(PERMISSIONS.PROJECT.STATISTICS_BY_INSTRUCTOR.value)
  getProjectStatsByInstructor(@Query() queryDto: QueryProjectStatsWithPaginationDto) {
    return this.projectService.getProjectStatsByInstructor(queryDto);
  }
}
