import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { SettingsModule } from '../settings/settings.module';
import { StandardApprovalService } from './services/standard-approval.service';
import { StandardBasicService } from './services/standard-basic.service';
import { StandardOfficialService } from './services/standard-official.service';
import { StandardQueryService } from './services/standard-query.service';
import { StandardUploadService } from './services/standard-upload.service';
import { StandardService } from './services/standard.service';
import { StandardWordParserService } from './services/word-parser.service';
import { WorkloadCalculationService } from './services/workload-calculation.service';
import { StandardController } from './standard.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StandardEntity,
      AcademicYearEntity,
      FacultyDepartmentEntity,
      UserEntity,
      VisitingLecturerEntity,
      EducationalSystemEntity,
      TeachingAssignmentsEntity,
    ]),
    SettingsModule,
  ],
  controllers: [StandardController],
  providers: [
    StandardService,
    StandardQueryService,
    StandardBasicService,
    StandardOfficialService,
    StandardUploadService,
    StandardWordParserService,
    WorkloadCalculationService,
    StandardApprovalService,
  ],
  exports: [StandardService, StandardApprovalService],
})
export class StandardModule {}
