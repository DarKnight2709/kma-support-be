import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContractEntity } from 'src/database/entities/contract.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { VisitingLecturerStatisticsController } from './visiting-lecturer/visiting-lecturer-statistics.controller';
import { VisitingLecturerStatisticsService } from './visiting-lecturer/visiting-lecturer-statistics.service';

@Module({
  imports: [TypeOrmModule.forFeature([ContractEntity, StandardEntity, ProjectEntity, VisitingLecturerEntity])],
  controllers: [VisitingLecturerStatisticsController],
  providers: [VisitingLecturerStatisticsService],
})
export class StatisticsModule {}
