import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { IdDto } from '../../shared/dto/IdDto';
import {
  CreateProfessionalRankDto,
  QueryProfessionalRankDto,
  UpdateProfessionalRankDto,
} from './professional-rank.dto';
import { ProfessionalRankService } from './professional-rank.service';

@ApiTags('Hạng chức danh nghề nghiệp')
@Controller('professional-rank')
export class ProfessionalRankController {
  constructor(private readonly professionalRankService: ProfessionalRankService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.PROFESSIONAL_RANK.CREATE.description })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.PROFESSIONAL_RANK.CREATE.value)
  create(@Body() createProfessionalRankDto: CreateProfessionalRankDto) {
    return this.professionalRankService.create(createProfessionalRankDto);
  }

  @Get()
  @ApiOperation({ summary: PERMISSIONS.PROFESSIONAL_RANK.LIST.description })
  @Permissions(PERMISSIONS.PROFESSIONAL_RANK.LIST.value, {
    relations: [
      PERMISSIONS.USER.CREATE.value,
      PERMISSIONS.USER.UPDATE.value,
      PERMISSIONS.VISITING_LECTURER.CREATE.value,
      PERMISSIONS.VISITING_LECTURER.UPDATE.value,
    ],
  })
  findAll(@Query() query: QueryProfessionalRankDto) {
    return this.professionalRankService.findAll(query);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.PROFESSIONAL_RANK.UPDATE.description })
  @Permissions(PERMISSIONS.PROFESSIONAL_RANK.UPDATE.value)
  update(@Param() params: IdDto, @Body() updateProfessionalRankDto: UpdateProfessionalRankDto) {
    return this.professionalRankService.update(params.id, updateProfessionalRankDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.PROFESSIONAL_RANK.DELETE.description })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.PROFESSIONAL_RANK.DELETE.value)
  remove(@Param() params: IdDto) {
    return this.professionalRankService.remove(params.id);
  }
}
