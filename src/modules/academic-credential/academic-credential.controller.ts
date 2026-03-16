import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { IdDto } from '../../shared/dto/IdDto';
import { AcademicCredentialDto, AcademicCredentialQueryDto } from './academic-credential.dto';
import { AcademicCredentialService } from './academic-credential.service';

@ApiTags('Học hàm/học vị')
@Controller('academic-credentials')
export class AcademicCredentialController {
  constructor(private readonly academicCredentialService: AcademicCredentialService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_CREDENTIAL.CREATE.description })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.ACADEMIC_CREDENTIAL.CREATE.value)
  create(@Body() body: AcademicCredentialDto) {
    return this.academicCredentialService.create(body);
  }

  @Get()
  @SkipPermission()
  @Permissions(PERMISSIONS.ACADEMIC_CREDENTIAL.LIST.value, {
    relations: [
      PERMISSIONS.USER.LIST.value,
      PERMISSIONS.USER.CREATE.value,
      PERMISSIONS.USER.UPDATE.value,
      PERMISSIONS.VISITING_LECTURER.LIST.value,
      PERMISSIONS.VISITING_LECTURER.CREATE.value,
      PERMISSIONS.VISITING_LECTURER.UPDATE.value,
    ],
  })
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_CREDENTIAL.LIST.description })
  findAll(@Query() queryDto: AcademicCredentialQueryDto) {
    return this.academicCredentialService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_CREDENTIAL.UPDATE.description })
  @Permissions(PERMISSIONS.ACADEMIC_CREDENTIAL.UPDATE.value)
  update(@Param() params: IdDto, @Body() body: AcademicCredentialDto) {
    return this.academicCredentialService.update(params.id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_CREDENTIAL.DELETE.description })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.ACADEMIC_CREDENTIAL.DELETE.value)
  hardRemove(@Param() params: IdDto) {
    return this.academicCredentialService.hardRemove(params.id);
  }
}
