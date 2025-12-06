import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsProtected } from 'src/shared/decorators/protected.decorator';
import {
  AcademicYearParamDto,
  CreateAcademicYearDto,
  QueryAcademicYearDto,
  UpdateAcademicYearDto,
} from './academic-years.dto';
import { AcademicYearsService } from './academic-years.service';

@ApiTags('Năm học')
@Controller('academic-years')
export class AcademicYearsController {
  constructor(private readonly academicYearsService: AcademicYearsService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo năm học mới' })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createAcademicYearDto: CreateAcademicYearDto) {
    return this.academicYearsService.create(createAcademicYearDto);
  }

  @Get()
  @IsProtected()
  @ApiOperation({ summary: 'Lấy danh sách năm học' })
  findAll(@Query() queryDto: QueryAcademicYearDto) {
    return this.academicYearsService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật năm học' })
  update(
    @Param() params: AcademicYearParamDto,
    @Body() updateAcademicYearDto: UpdateAcademicYearDto,
  ) {
    return this.academicYearsService.update(params.id, updateAcademicYearDto);
  }

  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn năm học' })
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: AcademicYearParamDto) {
    return this.academicYearsService.hardRemove(params.id);
  }
}
