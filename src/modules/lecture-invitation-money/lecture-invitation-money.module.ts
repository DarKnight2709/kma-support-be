import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProfessionalRankEntity } from 'src/database/entities/professional-rank.entity';
import { LectureInvitationMoneyController } from './lecture-invitation-money.controller';
import { LectureInvitationMoneyService } from './lecture-invitation-money.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      LectureInvitationMoneyEntity,
      AcademicCredentialsEntity,
      EducationalSystemEntity,
      ProfessionalRankEntity,
    ]),
  ],
  controllers: [LectureInvitationMoneyController],
  providers: [LectureInvitationMoneyService],
  exports: [LectureInvitationMoneyService],
})
export class LectureInvitationMoneyModule {}
