import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { IdDto } from '../../shared/dto/IdDto';
import {
    CreateEducationalSystemDto,
    QueryEducationalSystemDto,
    UpdateEducationalSystemDto,
} from './educational-system.dto';
import { EducationalSystemService } from './educational-system.service';

@ApiTags('Hệ đào tạo')
@Controller('educational-systems')
export class EducationalSystemController {
  constructor(private readonly educationalSystemService: EducationalSystemService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.EDUCATIONAL_SYSTEM.CREATE.description })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.EDUCATIONAL_SYSTEM.CREATE.value)
  create(@Body() createEducationalSystemDto: CreateEducationalSystemDto) {
    return this.educationalSystemService.create(createEducationalSystemDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.EDUCATIONAL_SYSTEM.LIST.description })
  @Permissions(PERMISSIONS.EDUCATIONAL_SYSTEM.LIST.value)
  findAll(@Query() queryDto: QueryEducationalSystemDto) {
    return this.educationalSystemService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.EDUCATIONAL_SYSTEM.UPDATE.description })
  @Permissions(PERMISSIONS.EDUCATIONAL_SYSTEM.UPDATE.value)
  update(@Param() params: IdDto, @Body() updateEducationalSystemDto: UpdateEducationalSystemDto) {
    return this.educationalSystemService.update(params.id, updateEducationalSystemDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.EDUCATIONAL_SYSTEM.DELETE.description })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.EDUCATIONAL_SYSTEM.DELETE.value)
  hardRemove(@Param() params: IdDto) {
    return this.educationalSystemService.hardRemove(params.id);
  }
}
