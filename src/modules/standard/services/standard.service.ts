import { Injectable } from '@nestjs/common';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { StandardType } from 'src/shared/enums/standard-type';
import { FindOptionsWhere } from 'typeorm';
import {
  BatchDeleteStandardsDto,
  BatchUpdateOfficialStandardsDto,
  BatchUpdateStandardNotesDto,
  PublishOfficialStandardsDto,
  StandardInfoLecturersQueryDto,
  StandardQueryDto,
  StandardUploadDto,
  UpdateStandardDto,
  UpdateStandardsDto,
} from '../standard.dto';
import { StandardBasicService } from './standard-basic.service';
import { StandardOfficialService } from './standard-official.service';
import { StandardQueryService } from './standard-query.service';
import { StandardUploadService } from './standard-upload.service';

@Injectable()
export class StandardService {
  constructor(
    private readonly standardQueryService: StandardQueryService,
    private readonly standardBasicService: StandardBasicService,
    private readonly standardOfficialService: StandardOfficialService,
    private readonly standardUploadService: StandardUploadService,
  ) {}

  async findAll(
    query: StandardQueryDto,
    whereConditions: FindOptionsWhere<StandardEntity> | null = null,
    type: StandardType,
  ) {
    return await this.standardQueryService.findAll(query, whereConditions, type);
  }

  async findAllWithPermission(
    query: StandardInfoLecturersQueryDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    return await this.standardQueryService.findAllWithPermission(query, permission, isAdmin);
  }

  async findOne(id: string, type: StandardType): Promise<StandardEntity> {
    return await this.standardQueryService.findOne(id, type);
  }

  async batchDelete(filters: BatchDeleteStandardsDto, type: StandardType): Promise<void> {
    return await this.standardBasicService.batchDelete(filters, type);
  }

  async update(id: string, updateStandardDto: UpdateStandardDto, type: StandardType): Promise<StandardEntity> {
    return await this.standardBasicService.update(id, updateStandardDto, type);
  }

  async batchUpdateNotes(dto: BatchUpdateStandardNotesDto, type: StandardType) {
    return await this.standardBasicService.batchUpdateNotes(dto, type);
  }

  async batchUpdate(dto: UpdateStandardsDto, type: StandardType) {
    return await this.standardBasicService.batchUpdate(dto, type);
  }

  async remove(id: string, type: StandardType): Promise<void> {
    return await this.standardBasicService.remove(id, type);
  }

  async batchUpdateOfficialStandards(dto: BatchUpdateOfficialStandardsDto, type: StandardType) {
    return await this.standardOfficialService.batchUpdateOfficialStandards(dto, type);
  }

  async uploadFromWord(uploadDto: StandardUploadDto) {
    return await this.standardUploadService.uploadFromWord(uploadDto);
  }

  async publishOfficialStandards(dto: PublishOfficialStandardsDto, type: StandardType) {
    return await this.standardOfficialService.publishOfficialStandards(dto, type);
  }
}
