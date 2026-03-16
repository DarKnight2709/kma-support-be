import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { IdDto } from 'src/shared/dto/IdDto';
import { SemesterDto, SemesterQueryDto } from './semester.dto';
import { SemesterService } from './semester.service';

@ApiTags('Kì học')
@Controller('semesters')
export class SemesterController {
  constructor(private readonly semesterService: SemesterService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.SEMESTER.CREATE.description })
  @Permissions(PERMISSIONS.SEMESTER.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createSemesterDto: SemesterDto) {
    return this.semesterService.create(createSemesterDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.SEMESTER.LIST.description })
  @Permissions(PERMISSIONS.SEMESTER.LIST.value)
  findAll(@Query() queryDto: SemesterQueryDto) {
    return this.semesterService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.SEMESTER.UPDATE.description })
  @Permissions(PERMISSIONS.SEMESTER.UPDATE.value)
  update(@Param() params: IdDto, @Body() updateSemesterDto: SemesterDto) {
    return this.semesterService.update(params.id, updateSemesterDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.SEMESTER.DELETE.description })
  @Permissions(PERMISSIONS.SEMESTER.DELETE.value)
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: IdDto) {
    return this.semesterService.hardRemove(params.id);
  }
}
