import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { IdDto } from '../../shared/dto/IdDto';
import { CreateSubjectDto, QuerySubjectDto, UpdateSubjectDto } from './subject.dto';
import { SubjectService } from './subject.service';

@ApiTags('Bộ môn')
@Controller('subjects')
export class SubjectController {
  constructor(private readonly subjectService: SubjectService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.SUBJECT.CREATE.description })
  @Permissions(PERMISSIONS.SUBJECT.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() createSubjectDto: CreateSubjectDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.subjectService.create(createSubjectDto, permission, isAdmin);
  }

  @Get()
  @ApiOperation({ summary: PERMISSIONS.SUBJECT.LIST.description })
  @Permissions(PERMISSIONS.SUBJECT.LIST.value, {
    relations: [
      PERMISSIONS.USER.LIST.value,
      PERMISSIONS.USER.CREATE.value,
      PERMISSIONS.USER.UPDATE.value,
      PERMISSIONS.VISITING_LECTURER.LIST.value,
      PERMISSIONS.VISITING_LECTURER.CREATE.value,
      PERMISSIONS.VISITING_LECTURER.UPDATE.value,
    ],
  })
  findAll(
    @Query() queryDto: QuerySubjectDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.subjectService.findAll(queryDto, permission, isAdmin);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.SUBJECT.UPDATE.description })
  @Permissions(PERMISSIONS.SUBJECT.UPDATE.value)
  update(
    @Param() params: IdDto,
    @Body() updateSubjectDto: UpdateSubjectDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return this.subjectService.update(params.id, updateSubjectDto, permission, isAdmin);
  }
}
