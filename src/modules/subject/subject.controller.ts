import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { CreateSubjectDto, QuerySubjectDto, UpdateSubjectDto } from './subject.dto';
import { SubjectService } from './subject.service';
import { IdDto } from '../../shared/dto/IdDto';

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

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật bộ môn' })
  update(
    @Param() params: IdDto,
    @Body() updateSubjectDto: UpdateSubjectDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.subjectService.update(params.id, updateSubjectDto, permission, isAdmin);
  }
}
