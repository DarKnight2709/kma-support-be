import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreateProfessionalRankDto,
  ProfessionalRankQueryDto,
  QueryProfessionalRankDto,
  UpdateProfessionalRankDto,
} from './professional-rank.dto';
import { ProfessionalRankService } from './professional-rank.service';

@Controller('professional-rank')
export class ProfessionalRankController {
  constructor(
    private readonly professionalRankService: ProfessionalRankService,
  ) {}

  @Post()
  create(@Body() createProfessionalRankDto: CreateProfessionalRankDto) {
    return this.professionalRankService.create(createProfessionalRankDto);
  }

  @Get()
  findAll(@Query() query: QueryProfessionalRankDto) {
    return this.professionalRankService.findAll(query);
  }

  @Patch(':id')
  update(
    @Param() params: ProfessionalRankQueryDto,
    @Body() updateProfessionalRankDto: UpdateProfessionalRankDto,
  ) {
    return this.professionalRankService.update(
      params.id,
      updateProfessionalRankDto,
    );
  }

  @Delete(':id')
  remove(@Param() params: ProfessionalRankQueryDto) {
    return this.professionalRankService.remove(params.id);
  }
}
