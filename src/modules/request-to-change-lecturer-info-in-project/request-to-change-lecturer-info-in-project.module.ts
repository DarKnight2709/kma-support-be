import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { RequestToChangeLecturerInfoInProjectEntity } from 'src/database/entities/request-to-change-lecturer-info-in-project.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { RequestToChangeLecturerInfoInProjectController } from './request-to-change-lecturer-info-in-project.controller';
import { RequestToChangeLecturerInfoInProjectService } from './request-to-change-lecturer-info-in-project.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RequestToChangeLecturerInfoInProjectEntity,
      ProjectEntity,
      UserEntity,
      VisitingLecturerEntity,
    ]),
  ],
  controllers: [RequestToChangeLecturerInfoInProjectController],
  providers: [RequestToChangeLecturerInfoInProjectService],
  exports: [RequestToChangeLecturerInfoInProjectService],
})
export class RequestToChangeLecturerInfoInProjectModule {}
