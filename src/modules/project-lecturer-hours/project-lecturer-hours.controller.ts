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
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateProjectLecturerHoursDto,
  ProjectLecturerHoursParamDto,
  UpdateProjectLecturerHoursDto,
} from './project-lecturer-hours.dto';
import { ProjectLecturerHoursService } from './project-lecturer-hours.service';

@ApiTags('Giờ giảng viên đồ án')
@Controller('project-lecturer-hours')
export class ProjectLecturerHoursController {
  constructor(
    private readonly projectLecturerHoursService: ProjectLecturerHoursService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lấy tất cả cấu hình giờ giảng viên đồ án' })
  @HttpCode(HttpStatus.OK)
  findAll() {
    return this.projectLecturerHoursService.findAll();
  }

  @Post()
  @ApiOperation({ summary: 'Tạo cấu hình giờ giảng viên đồ án mới' })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createDto: CreateProjectLecturerHoursDto) {
    return this.projectLecturerHoursService.create(createDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật cấu hình giờ giảng viên đồ án' })
  update(
    @Param() params: ProjectLecturerHoursParamDto,
    @Body() updateDto: UpdateProjectLecturerHoursDto,
  ) {
    return this.projectLecturerHoursService.update(params.id, updateDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa cấu hình giờ giảng viên đồ án' })
  @HttpCode(HttpStatus.OK)
  remove(@Param() params: ProjectLecturerHoursParamDto) {
    return this.projectLecturerHoursService.remove(params.id);
  }
}
