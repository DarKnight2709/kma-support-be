import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { IdDto } from '../../shared/dto/IdDto';
import { ClassroomAvailabilityQueryDto, ClassroomDto, QueryClassroomDto } from './classroom.dto';
import { ClassroomService } from './classroom.service';

@ApiTags('Phòng học')
@Controller('classrooms')
export class ClassroomController {
  constructor(private readonly classroomService: ClassroomService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.CLASSROOM.CREATE.description })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.CLASSROOM.CREATE.value)
  create(@Body() createClassroomDto: ClassroomDto) {
    return this.classroomService.create(createClassroomDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.CLASSROOM.LIST.description })
  @Permissions(PERMISSIONS.CLASSROOM.LIST.value)
  findAll(@Query() queryDto: QueryClassroomDto) {
    return this.classroomService.findAll(queryDto);
  }

  @Get('availability')
  @ApiOperation({ summary: PERMISSIONS.CLASSROOM.AVAILABILITY.description })
  @Permissions(PERMISSIONS.CLASSROOM.AVAILABILITY.value)
  async getClassroomAvailability(@Query() queryDto: ClassroomAvailabilityQueryDto) {
    return this.classroomService.getClassroomAvailability(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.CLASSROOM.UPDATE.description })
  @Permissions(PERMISSIONS.CLASSROOM.UPDATE.value)
  update(@Param() params: IdDto, @Body() updateClassroomDto: ClassroomDto) {
    return this.classroomService.update(params.id, updateClassroomDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.CLASSROOM.DELETE.description })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.CLASSROOM.DELETE.value)
  hardRemove(@Param() params: IdDto) {
    return this.classroomService.hardRemove(params.id);
  }
}
