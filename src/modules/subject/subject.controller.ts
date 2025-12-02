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
  CreateSubjectDto,
  QuerySubjectDto,
  SubjectParamDto,
  UpdateSubjectDto,
} from './subject.dto';
import { SubjectService } from './subject.service';

@ApiTags('Bộ môn')
@Controller('subjects')
export class SubjectController {
  constructor(private readonly subjectService: SubjectService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo bộ môn mới' })
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() createSubjectDto: CreateSubjectDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.subjectService.create(createSubjectDto, permission, isAdmin);
  }

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách bộ môn' })
  findAll(
    @Query() queryDto: QuerySubjectDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.subjectService.findAll(queryDto, permission, isAdmin);
  }

  // @Get('deleted')
  // @ApiOperation({ summary: 'Lấy danh sách bộ môn đã xóa mềm' })
  // getDeletedRecords(@Query() queryDto: QuerySubjectDeletedDto) {
  //   return this.subjectService.getDeletedRecords(queryDto);
  // }

  // @Get(':id')
  // @ApiOperation({ summary: 'Lấy thông tin chi tiết bộ môn' })
  // findOne(@Param() params: SubjectParamDto) {
  //   return this.subjectService.findOne(params.id);
  // }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật bộ môn' })
  update(
    @Param() params: SubjectParamDto,
    @Body() updateSubjectDto: UpdateSubjectDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.subjectService.update(
      params.id,
      updateSubjectDto,
      permission,
      isAdmin,
    );
  }

  // @Delete(':id/soft')
  // @ApiOperation({ summary: 'Xóa mềm bộ môn' })
  // @HttpCode(HttpStatus.OK)
  // softDelete(@Param() params: SubjectParamDto) {
  //   return this.subjectService.softRemove(params.id);
  // }

  // @Delete(':id/hard')
  // @ApiOperation({ summary: 'Xóa vĩnh viễn bộ môn' })
  // @HttpCode(HttpStatus.OK)
  // hardRemove(@Param() params: SubjectParamDto) {
  //   return this.subjectService.hardRemove(params.id);
  // }

  // @Patch(':id/restore')
  // @ApiOperation({ summary: 'Khôi phục bộ môn đã xóa mềm' })
  // @HttpCode(HttpStatus.OK)
  // restore(@Param() params: SubjectParamDto) {
  //   return this.subjectService.restore(params.id);
  // }
}
