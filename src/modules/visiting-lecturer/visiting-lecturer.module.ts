import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ProfessionalRankEntity } from 'src/database/entities/professional-rank.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { SharedModule } from 'src/shared/shared.module';
import { ExportVisitingLecturerAppendixService } from './export/export-visiting-lecturer-appendix.service';
import { SupportingAppendixExportService } from './export/supporting-appendix-export.service';
import { VisitingLecturerController } from './visiting-lecturer.controller';
import { VisitingLecturerService } from './visiting-lecturer.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VisitingLecturerEntity,
      FacultyDepartmentEntity,
      SubjectEntity,
      AcademicCredentialsEntity,
      StandardEntity,
      AcademicYearEntity,
      EducationalSystemEntity,
      ProfessionalRankEntity,
    ]),
    SharedModule,
  ],
  controllers: [VisitingLecturerController],
  providers: [
    VisitingLecturerService,
    SupportingAppendixExportService,
    ExportVisitingLecturerAppendixService,
  ],
  exports: [
    VisitingLecturerService,
    SupportingAppendixExportService,
    ExportVisitingLecturerAppendixService,
  ],
})
export class VisitingLecturerModule {}
