import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProfessionalRankEntity } from 'src/database/entities/professional-rank.entity';
import { ProfessionalRankController } from './professional-rank.controller';
import { ProfessionalRankService } from './professional-rank.service';

@Module({
  imports: [TypeOrmModule.forFeature([ProfessionalRankEntity])],
  controllers: [ProfessionalRankController],
  providers: [ProfessionalRankService],
})
export class ProfessionalRankModule {}
