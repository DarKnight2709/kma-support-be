import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { ContractNumberEntity } from 'src/database/entities/contract-number.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { SharedModule } from 'src/shared/shared.module';
import { ExportProjectAppendixService } from './export/export-project-appendix.service';
import { SupportingAppendixExportProjectService } from './export/supporting-appendix-export-project.service';
import { ProjectController } from './project.controller';
import { ProjectContractFormService } from './project-contract-form.service';
import { ProjectService } from './project.service';
import { ProjectWordParserService } from './word-parser.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProjectEntity,
      AcademicYearEntity,
      FacultyDepartmentEntity,
      UserEntity,
      VisitingLecturerEntity,
      EducationalSystemEntity,
      ContractNumberEntity,
      LectureInvitationMoneyEntity,
    ]),
    SharedModule,
  ],
  controllers: [ProjectController],
  providers: [
    ProjectService,
    ProjectWordParserService,
    ExportProjectAppendixService,
    SupportingAppendixExportProjectService,
    ProjectContractFormService,
  ],
  exports: [ProjectService],
})
export class ProjectModule {}
