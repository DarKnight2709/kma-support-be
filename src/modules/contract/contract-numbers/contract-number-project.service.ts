import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ApprovalWorkflowInstanceEntity } from 'src/database/entities/approval-workflow-instance.entity';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { ApprovalResourceType } from 'src/shared/approval/approval-workflow.types';
import {
  approvalWorkflowInstanceSelection,
  educationalSystemSelection,
  facultyDepartmentSelection,
} from 'src/shared/constants/relation-selection';
import { In, Repository } from 'typeorm';
import { CreateProjectContractNumberDto, PreviewProjectContractNumberDto } from '../contract.dto';

type ProjectNumberingContract = ContractEntity & {
  previewContractNumber?: string;
  previewLiquidationNumber?: string;
  originalContractNumber?: string;
  originalLiquidationNumber?: string;
};

@Injectable()
export class ContractNumberProjectService {
  private readonly logger = new Logger(ContractNumberProjectService.name);

  constructor(
    @InjectRepository(ContractEntity)
    private readonly contractRepository: Repository<ContractEntity>,
    @InjectRepository(ApprovalWorkflowInstanceEntity)
    private readonly approvalWorkflowInstanceRepo: Repository<ApprovalWorkflowInstanceEntity>,
  ) {}

  async previewProjectContractNumbers(queryDto: PreviewProjectContractNumberDto) {
    const contracts = await this.getContractsForNumbering(queryDto);
    const data = this.withPreviewNumbers(
      contracts,
      queryDto.startNumber,
      queryDto.firstCharacter,
      queryDto.lastCharacter,
    );

    return {
      data,
      meta: { total: data.length },
    };
  }

  async createProjectContractNumbers(createDto: CreateProjectContractNumberDto) {
    const contracts = await this.getContractsForNumbering(createDto);

    if (contracts.length === 0) {
      throw new BadRequestException('Không tìm thấy hợp đồng đồ án nào phù hợp với điều kiện');
    }

    try {
      const data = this.withPreviewNumbers(
        contracts,
        createDto.startNumber,
        createDto.firstCharacter,
        createDto.lastCharacter,
      );
      const savedData = data.map((contract) => ({
        ...contract,
        contractNumber: contract.previewContractNumber || '',
        liquidationNumber: contract.previewLiquidationNumber || '',
      }));

      await this.contractRepository.save(
        savedData.map((contract) => ({
          id: contract.id,
          contractNumber: contract.contractNumber,
          liquidationNumber: contract.liquidationNumber,
        })),
      );

      return {
        data: savedData,
        meta: {
          total: data.length,
          message: `Đã tạo thành công ${data.length} số hợp đồng đồ án`,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi tạo số hợp đồng đồ án', error);
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('Lỗi không xác định khi tạo số hợp đồng đồ án');
    }
  }

  private async getContractsForNumbering(
    dto: PreviewProjectContractNumberDto | CreateProjectContractNumberDto,
  ): Promise<ContractEntity[]> {
    const { projectBatchId, educationalSystemIds, facultyDepartmentIds } = dto;

    const contracts = await this.contractRepository.find({
      where: {
        type: ContractType.PROJECT,
        projectBatchId,
        isSaved: false,
        ...(educationalSystemIds && educationalSystemIds.length > 0
          ? { educationalSystemId: In(educationalSystemIds) }
          : {}),
        ...(facultyDepartmentIds && facultyDepartmentIds.length > 0
          ? { facultyDepartmentId: In(facultyDepartmentIds) }
          : {}),
      },
      select: {
        id: true,
        contractNumber: true,
        liquidationNumber: true,
        visitingLecturerId: true,
        educationalSystem: educationalSystemSelection,
        facultyDepartment: facultyDepartmentSelection,
        lecturer: true,
      },
      relations: {
        educationalSystem: true,
        facultyDepartment: true,
        projectBatch: true,
        approvalWorkflowInstance: true,
      },
    });

    const visitingLecturerIds = contracts.map((c) => c.visitingLecturerId);

    const approvalWorkflowInstances = await this.approvalWorkflowInstanceRepo.find({
      where: {
        resourceType: ApprovalResourceType.VisitingLecturer,
        resourceId: In(visitingLecturerIds),
      },
      select: {
        ...approvalWorkflowInstanceSelection,
        resourceId: true,
      },
    });

    const approvalWorkflowInstanceMap = approvalWorkflowInstances.reduce((map, instance) => {
      map.set(instance.resourceId, {
        ...instance,
        fullyApproved: instance.fullyApproved,
      } as ApprovalWorkflowInstanceEntity);
      return map;
    }, new Map<string, ApprovalWorkflowInstanceEntity | null>());

    return this.sortContracts(
      contracts.map((contract) => ({
        ...contract,
        lecturer: {
          id: contract.lecturer.id,
          fullName: contract.lecturer.fullName,
          code: contract.lecturer.code,
          approvalWorkflowInstance: approvalWorkflowInstanceMap.get(contract.visitingLecturerId) || null,
        } as VisitingLecturerEntity,
      })),
    );
  }

  private sortContracts(contracts: ContractEntity[]): ContractEntity[] {
    return [...contracts].sort((a, b) => {
      const facultyCodeA = a.facultyDepartment?.code || '';
      const facultyCodeB = b.facultyDepartment?.code || '';
      if (facultyCodeA !== facultyCodeB) return facultyCodeA.localeCompare(facultyCodeB);

      const educationA = a.educationalSystem?.educationLevels || '';
      const educationB = b.educationalSystem?.educationLevels || '';
      if (educationA !== educationB) return educationA.localeCompare(educationB);

      const tuitionA = a.educationalSystem?.tuitions || '';
      const tuitionB = b.educationalSystem?.tuitions || '';
      if (tuitionA !== tuitionB) return tuitionA.localeCompare(tuitionB);

      return (a.lecturer?.code || '').localeCompare(b.lecturer?.code || '');
    });
  }

  private withPreviewNumbers(
    contracts: ContractEntity[],
    startNumber: number,
    firstCharacter?: string,
    lastCharacter?: string,
  ): ProjectNumberingContract[] {
    return contracts.map((contract, index) => {
      const previewNumber = this.formatContractNumber(startNumber + index, firstCharacter, lastCharacter);

      return {
        ...contract,
        originalContractNumber: contract.contractNumber || '',
        originalLiquidationNumber: contract.liquidationNumber || '',
        previewContractNumber: previewNumber,
        previewLiquidationNumber: previewNumber,
      };
    });
  }

  private formatContractNumber(number: number, firstCharacter?: string, lastCharacter?: string): string {
    return `${firstCharacter || ''}${String(number).padStart(3, '0')}${lastCharacter || ''}`;
  }
}
