import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ScientificResearchTypesEntity } from 'src/database/entities/scientific-research-types.entity';
import { ScientificResearchEntity } from 'src/database/entities/scientific-research.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { ScientificResearchHoursService } from 'src/shared/queries/scientific-research-query/scientific-research-hours.service';
import { ScientificResearchTypeController } from './controllers/scientific-research-type.controller';
import { ScientificResearchController } from './controllers/scientific-research.controller';
import { ScientificResearchStatsService } from './scientific-research-stats.service';
import { DynamicFieldValidatorService } from './services/dynamic-field-validator.service';
import { ScientificResearchTypeService } from './services/scientific-research-type.service';
import { ScientificResearchService } from './services/scientific-research.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ScientificResearchEntity,
      ScientificResearchTypesEntity,
      UserEntity,
      AcademicYearEntity,
      FacultyDepartmentEntity,
    ]),
  ],
  controllers: [ScientificResearchController, ScientificResearchTypeController],
  providers: [
    ScientificResearchService,
    ScientificResearchTypeService,
    DynamicFieldValidatorService,
    ScientificResearchHoursService,
    ScientificResearchStatsService,
  ],
  exports: [ScientificResearchService, ScientificResearchTypeService, ScientificResearchStatsService],
})
export class ScientificResearchModule {}
