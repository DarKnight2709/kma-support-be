import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CreateProjectLecturerHoursDto, UpdateProjectLecturerHoursDto } from './project-lecturer-hours.dto';
import { ProjectLecturerHoursService } from './project-lecturer-hours.service';
import { IdDto } from '../../shared/dto/IdDto';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';

@ApiTags('Giờ giảng viên đồ án')
@Controller('project-lecturer-hours')
export class ProjectLecturerHoursController {
  constructor(private readonly projectLecturerHoursService: ProjectLecturerHoursService) {}

  @Get()
  @ApiOperation({ summary: PERMISSIONS.PROJECT_LECTURER_HOURS.LIST.description })
  @Permissions(PERMISSIONS.PROJECT_LECTURER_HOURS.LIST.value)
  @HttpCode(HttpStatus.OK)
  findAll() {
    return this.projectLecturerHoursService.findAll();
  }

  @Post()
  @ApiOperation({ summary: PERMISSIONS.PROJECT_LECTURER_HOURS.CREATE.description })
  @Permissions(PERMISSIONS.PROJECT_LECTURER_HOURS.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createDto: CreateProjectLecturerHoursDto) {
    return this.projectLecturerHoursService.create(createDto);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_LECTURER_HOURS.UPDATE.description })
  @Permissions(PERMISSIONS.PROJECT_LECTURER_HOURS.UPDATE.value)
  update(@Param() params: IdDto, @Body() updateDto: UpdateProjectLecturerHoursDto) {
    return this.projectLecturerHoursService.update(params.id, updateDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.PROJECT_LECTURER_HOURS.DELETE.description })
  @Permissions(PERMISSIONS.PROJECT_LECTURER_HOURS.DELETE.value)
  @HttpCode(HttpStatus.OK)
  remove(@Param() params: IdDto) {
    return this.projectLecturerHoursService.remove(params.id);
  }
}
