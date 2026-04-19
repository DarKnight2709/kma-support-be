import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { IdDto } from 'src/shared/dto/IdDto';
import { FacultyDepartmentDto, QueryFacultyDepartmentDto } from './faculty-department.dto';
import { FacultyDepartmentService } from './faculty-department.service';

@ApiTags('Khoa/Phòng ban')
@Controller('faculty-departments')
export class FacultyDepartmentController {
  constructor(private readonly facultyDepartmentService: FacultyDepartmentService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.FACULTY_DEPARTMENT.CREATE.description })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.FACULTY_DEPARTMENT.CREATE.value)
  create(@Body() createFacultyDepartmentDto: FacultyDepartmentDto, @IsAdmin() isAdmin: boolean) {
    return this.facultyDepartmentService.create(createFacultyDepartmentDto, isAdmin);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.FACULTY_DEPARTMENT.LIST.description })
  @Permissions(PERMISSIONS.FACULTY_DEPARTMENT.LIST.value)
  findAll(@Query() queryDto: QueryFacultyDepartmentDto) {
    return this.facultyDepartmentService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.FACULTY_DEPARTMENT.UPDATE.description })
  @Permissions(PERMISSIONS.FACULTY_DEPARTMENT.UPDATE.value)
  update(
    @Param() params: IdDto,
    @Body() updateFacultyDepartmentDto: FacultyDepartmentDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.facultyDepartmentService.update(params.id, updateFacultyDepartmentDto, permission, isAdmin);
  }
}
