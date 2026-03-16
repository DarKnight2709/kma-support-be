import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { ProjectBatchController } from './project-batch.controller';
import { ProjectBatchService } from './project-batch.service';

@Module({
  imports: [TypeOrmModule.forFeature([ProjectBatchEntity, AcademicYearEntity])],
  controllers: [ProjectBatchController],
  providers: [ProjectBatchService],
  exports: [ProjectBatchService],
})
export class ProjectBatchModule {}
