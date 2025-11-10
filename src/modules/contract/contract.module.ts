import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { ContractController } from './contract.controller';
import { ContractService } from './contract.service';

@Module({
  imports: [TypeOrmModule.forFeature([VisitingLecturerEntity])],
  controllers: [ContractController],
  providers: [ContractService],
})
export class ContractModule {}
