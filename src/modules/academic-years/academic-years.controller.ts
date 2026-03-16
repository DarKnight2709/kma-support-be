import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { IdDto } from '../../shared/dto/IdDto';
import { AcademicYearDto, AcademicYearQueryDto } from './academic-years.dto';
import { AcademicYearsService } from './academic-years.service';

@ApiTags('Năm học')
@Controller('academic-years')
export class AcademicYearsController {
  constructor(private readonly academicYearsService: AcademicYearsService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_YEAR.CREATE.description })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.ACADEMIC_YEAR.CREATE.value)
  create(@Body() createAcademicYearDto: AcademicYearDto) {
    return this.academicYearsService.create(createAcademicYearDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_YEAR.LIST.description })
  @Permissions(PERMISSIONS.ACADEMIC_YEAR.LIST.value)
  findAll(@Query() queryDto: AcademicYearQueryDto) {
    return this.academicYearsService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_YEAR.UPDATE.description })
  @Permissions(PERMISSIONS.ACADEMIC_YEAR.UPDATE.value)
  update(@Param() params: IdDto, @Body() updateAcademicYearDto: AcademicYearDto) {
    return this.academicYearsService.update(params.id, updateAcademicYearDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.ACADEMIC_YEAR.DELETE.description })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.ACADEMIC_YEAR.DELETE.value)
  remove(@Param() params: IdDto) {
    return this.academicYearsService.remove(params.id);
  }
}
