import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { IdDto } from '../../shared/dto/IdDto';
import { CreateCourseDto, QueryCourseDto, UpdateCourseDto } from './course.dto';
import { CourseService } from './course.service';

@ApiTags('Học phần')
@Controller('courses')
export class CourseController {
  constructor(private readonly courseService: CourseService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.COURSE.CREATE.description })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.COURSE.CREATE.value)
  create(
    @Body() createCourseDto: CreateCourseDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.courseService.create(createCourseDto, permission, isAdmin);
  }

  @Get()
  @ApiOperation({ summary: PERMISSIONS.COURSE.LIST.description })
  @Permissions(PERMISSIONS.COURSE.LIST.value, {
    relations: [PERMISSIONS.TIMETABLE.LIST.value],
  })
  findAll(
    @Query() queryDto: QueryCourseDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.courseService.findAll(queryDto, permission, isAdmin);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.COURSE.UPDATE.description })
  @Permissions(PERMISSIONS.COURSE.UPDATE.value)
  update(
    @Param() params: IdDto,
    @Body() updateCourseDto: UpdateCourseDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.courseService.update(params.id, updateCourseDto, permission, isAdmin);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.COURSE.DELETE.description })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.COURSE.DELETE.value)
  hardRemove(
    @Param() params: IdDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.courseService.hardRemove(params.id, permission, isAdmin);
  }
}
