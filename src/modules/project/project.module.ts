import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { SharedModule } from 'src/shared/shared.module';
import { ProjectController } from './project.controller';
import { ProjectService } from './project.service';
import { ProjectWordParserService } from './word-parser.service';

@Module({
  imports: [TypeOrmModule.forFeature([ProjectEntity, UserEntity, VisitingLecturerEntity]), SharedModule],
  controllers: [ProjectController],
  providers: [ProjectService, ProjectWordParserService],
  exports: [ProjectService],
})
export class ProjectModule {}
