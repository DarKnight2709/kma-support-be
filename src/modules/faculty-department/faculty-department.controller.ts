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
  @ApiOperation({ summary: 'Lấy danh sách khoa/phòng ban' })
  findAll(
    @Query() queryDto: QueryFacultyDepartmentDto,
    @CurrentPermission() permission: CurrentPermissionType,
  ) {
    return this.facultyDepartmentService.findAll(queryDto, permission);
  }

  // @Get('deleted')
  // @ApiOperation({ summary: 'Lấy danh sách khoa/phòng ban đã xóa mềm' })
  // getDeletedRecords(@Query() queryDto: QueryFacultyDepartmentDeletedDto) {
  //   return this.facultyDepartmentService.getDeletedRecords(queryDto);
  // }

  // @Get(':id')
  // @ApiOperation({ summary: 'Lấy thông tin chi tiết khoa/phòng ban' })
  // findOne(@Param() params: FacultyDepartmentParamDto) {
  //   return this.facultyDepartmentService.findOne(params.id);
  // }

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

  // @Delete(':id/soft')
  // @ApiOperation({ summary: 'Xóa mềm khoa/phòng ban' })
  // @HttpCode(HttpStatus.OK)
  // softDelete(@Param() params: FacultyDepartmentParamDto) {
  //   return this.facultyDepartmentService.softRemove(params.id);
  // }

  // @Delete(':id/hard')
  // @ApiOperation({ summary: 'Xóa vĩnh viễn khoa/phòng ban' })
  // @HttpCode(HttpStatus.OK)
  // hardRemove(
  //   @Param() params: FacultyDepartmentParamDto,
  //   @CurrentPermission() permission: CurrentPermissionType,
  //   @IsAdmin() isAdmin: boolean,
  // ) {
  //   return this.facultyDepartmentService.hardRemove(
  //     params.id,
  //     permission,
  //     isAdmin,
  //   );
  // }

  // @Patch(':id/restore')
  // @ApiOperation({ summary: 'Khôi phục khoa/phòng ban đã xóa mềm' })
  // @HttpCode(HttpStatus.OK)
  // restore(@Param() params: FacultyDepartmentParamDto) {
  //   return this.facultyDepartmentService.restore(params.id);
  // }

  // @Post('merge-faculties')
  // @ApiOperation({
  //   summary: 'Gộp các khoa lại với nhau (chỉ khoa mới được gộp)',
  // })
  // @HttpCode(HttpStatus.OK)
  // mergeFaculties(@Body() mergeFacultiesDto: MergeFacultiesDto) {
  //   return this.facultyDepartmentService.mergeFaculties(mergeFacultiesDto);
  // }
}
