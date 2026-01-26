import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { AcademicCredentialController } from './academic-credential.controller';
import { AcademicCredentialService } from './academic-credential.service';

@Module({
  imports: [TypeOrmModule.forFeature([AcademicCredentialsEntity])],
  controllers: [AcademicCredentialController],
  providers: [AcademicCredentialService],
  exports: [AcademicCredentialService],
})
export class AcademicCredentialModule {}
