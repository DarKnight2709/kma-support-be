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
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import {
  BatchUpdateProjectNotesDto,
  DeleteProjectsDto,
  ProjectInfoLecturersQueryDto,
  ProjectQueryDto,
  ProjectUploadBodyDto,
  ProjectUploadDto,
  PublishProjectsDto,
  QueryProjectStatsWithPaginationDto,
  UpdateProjectsDto,
  UpdateProjectsInfoLecturersDto,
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

  @Put()
  @ApiOperation({ summary: PERMISSIONS.PROJECT.UPDATE.description })
  @Permissions(PERMISSIONS.PROJECT.UPDATE.value)
  @HttpCode(HttpStatus.OK)
  async update(@Body() dto: UpdateProjectsDto) {
    return await this.projectService.update(dto);
  }

  @Put('official')
  @ApiOperation({ summary: PERMISSIONS.PROJECT.UPDATE_OFFICIAL.description })
  @Permissions(PERMISSIONS.PROJECT.UPDATE_OFFICIAL.value)
  @HttpCode(HttpStatus.OK)
  async updateOfficial(@Body() dto: UpdateProjectsInfoLecturersDto) {
    return await this.projectService.updateOfficial(dto);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.PROJECT.DELETE.description })
  @Permissions(PERMISSIONS.PROJECT.DELETE.value)
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Body() dto: DeleteProjectsDto) {
    await this.projectService.delete(dto);
  }

  @Put('notes')
  @ApiOperation({ summary: PERMISSIONS.PROJECT.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.PROJECT.UPDATE_NOTES.value)
  @ApiBody({ type: BatchUpdateProjectNotesDto })
  @HttpCode(HttpStatus.OK)
  async batchUpdateNotes(@Body() dto: BatchUpdateProjectNotesDto): Promise<ProjectEntity[]> {
    return await this.projectService.batchUpdateNotes(dto);
  }

  @Post('official/batch-faculty-approve')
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

  @Post('official/batch-training-approve')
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
