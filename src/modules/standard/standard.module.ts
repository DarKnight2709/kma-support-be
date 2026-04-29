import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { SettingsModule } from '../settings/settings.module';
import { StandardController } from './standard.controller';
import { StandardService } from './standard.service';
import { StandardWordParserService } from './word-parser.service';
import { WorkloadCalculationService } from './workload-calculation.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StandardEntity,
      AcademicYearEntity,
      FacultyDepartmentEntity,
      UserEntity,
      VisitingLecturerEntity,
      EducationalSystemEntity,
    ]),
    SettingsModule,
  ],
  controllers: [StandardController],
  providers: [StandardService, StandardWordParserService, WorkloadCalculationService],
  exports: [StandardService],
})
export class StandardModule {}
