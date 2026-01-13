import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { ContractNumberEntity } from 'src/database/entities/contract-number.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { ContractFormService } from './contract-form.service';
import { ContractController } from './contract.controller';
import { ContractService } from './contract.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VisitingLecturerEntity,
      LectureInvitationMoneyEntity,
      ContractNumberEntity,
      EducationalSystemEntity,
      AcademicYearEntity,
      StandardEntity,
    ]),
    HttpModule,
  ],
  controllers: [ContractController],
  providers: [ContractService, ContractFormService],
})
export class ContractModule {}
