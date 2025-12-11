import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScientificResearchTypesEntity } from 'src/database/entities/scientific-research-types.entity';
import { ScientificResearchTypesController } from './scientific-research-types.controller';
import { ScientificResearchTypesService } from './scientific-research-types.service';

@Module({
  imports: [TypeOrmModule.forFeature([ScientificResearchTypesEntity])],
  controllers: [ScientificResearchTypesController],
  providers: [ScientificResearchTypesService],
  exports: [ScientificResearchTypesService],
})
export class ScientificResearchTypesModule {}
