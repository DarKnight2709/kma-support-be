import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentPermission,
  CurrentPermissionType,
} from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { IsProtected } from 'src/shared/decorators/protected.decorator';
import {
  CreateFacultyDepartmentDto,
  FacultyDepartmentParamDto,
  QueryFacultyDepartmentDto,
  UpdateFacultyDepartmentDto,
} from './faculty-department.dto';
import { FacultyDepartmentService } from './faculty-department.service';

@ApiTags('Khoa/Phòng ban')
@Controller('faculty-departments')
export class FacultyDepartmentController {
  constructor(
    private readonly facultyDepartmentService: FacultyDepartmentService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Tạo khoa/phòng ban mới' })
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() createFacultyDepartmentDto: CreateFacultyDepartmentDto,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.facultyDepartmentService.create(
      createFacultyDepartmentDto,
      isAdmin,
    );
  }

  @Get()
  @IsProtected()
  @ApiOperation({ summary: 'Lấy danh sách khoa/phòng ban' })
  findAll(
    @Query() queryDto: QueryFacultyDepartmentDto,
    @CurrentPermission() permission: CurrentPermissionType,
  ) {
    return this.facultyDepartmentService.findAll(queryDto, permission);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật khoa/phòng ban' })
  update(
    @Param() params: FacultyDepartmentParamDto,
    @Body() updateFacultyDepartmentDto: UpdateFacultyDepartmentDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.facultyDepartmentService.update(
      params.id,
      updateFacultyDepartmentDto,
      permission,
      isAdmin,
    );
  }
}
