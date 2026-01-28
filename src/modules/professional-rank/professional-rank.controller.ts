import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  CreateProfessionalRankDto,
  QueryProfessionalRankDto,
  UpdateProfessionalRankDto,
} from './professional-rank.dto';
import { ProfessionalRankService } from './professional-rank.service';
import { IdDto } from '../../shared/dto/IdDto';

@Controller('professional-rank')
export class ProfessionalRankController {
  constructor(private readonly professionalRankService: ProfessionalRankService) {}

  @Post()
  create(@Body() createProfessionalRankDto: CreateProfessionalRankDto) {
    return this.professionalRankService.create(createProfessionalRankDto);
  }

  @Get()
  findAll(@Query() query: QueryProfessionalRankDto) {
    return this.professionalRankService.findAll(query);
  }

  @Patch(':id')
  update(@Param() params: IdDto, @Body() updateProfessionalRankDto: UpdateProfessionalRankDto) {
    return this.professionalRankService.update(params.id, updateProfessionalRankDto);
  }

  @Delete(':id')
  remove(@Param() params: IdDto) {
    return this.professionalRankService.remove(params.id);
  }
}
