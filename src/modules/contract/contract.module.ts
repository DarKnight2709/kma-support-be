import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { ContractNumberEntity } from 'src/database/entities/contract-number.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { StandardContractService } from './base/standard-contract.service';
import { ContractFormService } from './contract-form.service';
import { ContractNumberProjectService } from './contract-numbers/contract-number-project.service';
import { ContractNumberService } from './contract-numbers/contract-number.service';
import { ContractController } from './contract.controller';
import { ExportAppendixProjectService } from './export/project/export-appendix-project.service';
import { ExportContractProjectService } from './export/project/export-contract-project.service';
import { ExportSupportingAppendixProjectService } from './export/project/export-supporting-appendix-project.service';
import { ExportAppendixService } from './export/visiting-lecturer/export-appendix.service';
import { ExportContractService } from './export/visiting-lecturer/export-contract.service';
import { ExportSupportingAppendixService } from './export/visiting-lecturer/export-supporting-appendix.service';
import { ApproveContractsService } from './approve-contracts/approve-contracts.service';
import { ApproveContractsProjectsService } from './approve-contracts/approve-contracts-projects.service';
import { ProjectContractService } from './base/project-contract.service';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { SettingsModule } from 'src/modules/settings/settings.module';
import { DocxtemplateService } from 'src/modules/contract/docxtemplate.service';
import { ExcelService } from 'src/modules/contract/export/base-service/excel.service';
import { ContractEntity } from 'src/database/entities/contract.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VisitingLecturerEntity,
      LectureInvitationMoneyEntity,
      ContractNumberEntity,
      EducationalSystemEntity,
      AcademicYearEntity,
      ProjectBatchEntity,
      StandardEntity,
      SemesterEntity,
      ContractEntity,
      ProjectEntity,
      ProjectLecturerHoursEntity,
    ]),
    HttpModule,
    SettingsModule,
  ],
  controllers: [ContractController],
  providers: [
    StandardContractService,
    ContractFormService,
    ExportContractService,
    ExportContractProjectService,
    ExportAppendixService,
    ExportSupportingAppendixService,
    ExportAppendixProjectService,
    ExportSupportingAppendixProjectService,
    ContractNumberService,
    ContractNumberProjectService,
    ApproveContractsService,
    ApproveContractsProjectsService,
    ProjectContractService,
    ExcelService,
    DocxtemplateService,
  ],
})
export class ContractModule {}
