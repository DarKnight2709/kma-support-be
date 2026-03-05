import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsProtected } from 'src/shared/decorators/protected.decorator';
import { IdDto } from 'src/shared/dto/IdDto';
import { SemesterDto, SemesterQueryDto } from './semester.dto';
import { SemesterService } from './semester.service';

@ApiTags('Kì học')
@Controller('semesters')
export class SemesterController {
  constructor(private readonly semesterService: SemesterService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo kì học mới' })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createSemesterDto: SemesterDto) {
    return this.semesterService.create(createSemesterDto);
  }

  @Get()
  @IsProtected()
  @ApiOperation({ summary: 'Lấy danh sách kì học' })
  findAll(@Query() queryDto: SemesterQueryDto) {
    return this.semesterService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật kì học' })
  update(@Param() params: IdDto, @Body() updateSemesterDto: SemesterDto) {
    return this.semesterService.update(params.id, updateSemesterDto);
  }

  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn kì học' })
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: IdDto) {
    return this.semesterService.hardRemove(params.id);
  }
}
