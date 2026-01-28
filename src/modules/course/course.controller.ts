import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { CreateCourseDto, QueryCourseDto, UpdateCourseDto } from './course.dto';
import { CourseService } from './course.service';
import { IdDto } from '../../shared/dto/IdDto';

@ApiTags('Học phần')
@Controller('courses')
export class CourseController {
  constructor(private readonly courseService: CourseService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo học phần mới' })
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() createCourseDto: CreateCourseDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.courseService.create(createCourseDto, permission, isAdmin);
  }

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách học phần' })
  findAll(
    @Query() queryDto: QueryCourseDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.courseService.findAll(queryDto, permission, isAdmin);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật học phần' })
  update(
    @Param() params: IdDto,
    @Body() updateCourseDto: UpdateCourseDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.courseService.update(params.id, updateCourseDto, permission, isAdmin);
  }

  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn học phần' })
  @HttpCode(HttpStatus.OK)
  hardRemove(
    @Param() params: IdDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.courseService.hardRemove(params.id, permission, isAdmin);
  }
}
