import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ScientificResearchTypesEntity } from 'src/database/entities/scientific-research-types.entity';
import { ScientificResearchEntity } from 'src/database/entities/scientific-research.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { ScientificResearchController } from './scientific-research.controller';
import { ScientificResearchService } from './scientific-research.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ScientificResearchEntity,
      ScientificResearchTypesEntity,
      UserEntity,
      AcademicYearEntity,
      FacultyDepartmentEntity,
      VisitingLecturerEntity,
    ]),
  ],
  controllers: [ScientificResearchController],
  providers: [ScientificResearchService],
  exports: [ScientificResearchService],
})
export class ScientificResearchModule {}
