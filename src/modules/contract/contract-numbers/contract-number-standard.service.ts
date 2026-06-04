import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { extractSemesterIds } from 'src/shared/utils/extractSemesterIds';
import { DataSource, In, Repository } from 'typeorm';
import { CreateContractNumberDto, PreviewContractNumberDto } from '../contract.dto';

type StandardNumberingContract = ContractEntity & {
  previewContractNumber?: string;
  previewLiquidationNumber?: string;
  originalContractNumber?: string;
  originalLiquidationNumber?: string;
};

@Injectable()
export class ContractNumberService {
  private readonly logger = new Logger(ContractNumberService.name);

  constructor(
    @InjectRepository(ContractEntity)
    private readonly contractRepository: Repository<ContractEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async previewContractNumbers(
    queryDto: PreviewContractNumberDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const contracts = await this.getContractsForNumbering(queryDto, permission, isAdmin);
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

  async createContractNumbers(createDto: CreateContractNumberDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const contracts = await this.getContractsForNumbering(createDto, permission, isAdmin);

    if (contracts.length === 0) {
      throw new BadRequestException('Không tìm thấy hợp đồng nào phù hợp với điều kiện');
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
          message: `Đã tạo thành công ${data.length} số hợp đồng`,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi tạo số hợp đồng', error);
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('Lỗi không xác định khi tạo số hợp đồng');
    }
  }

  private async getContractsForNumbering(
    dto: PreviewContractNumberDto | CreateContractNumberDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<ContractEntity[]> {
    const { semesterId, educationalSystemIds, facultyDepartmentIds } = dto;

    if (facultyDepartmentIds && !isAdmin) {
      for (const facultyDepartmentId of facultyDepartmentIds) {
        if (!permission.scope.includes(facultyDepartmentId)) {
          throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
        }
      }
    }

    const { semesterIds } = await extractSemesterIds(semesterId, this.dataSource);
    const facultyDepartmentFilter = !isAdmin
      ? facultyDepartmentIds && facultyDepartmentIds.length > 0
        ? facultyDepartmentIds
        : permission.scope
      : facultyDepartmentIds;

    if (!isAdmin && (!facultyDepartmentFilter || facultyDepartmentFilter.length === 0)) {
      return [];
    }

    const contracts = await this.contractRepository.find({
      where: {
        type: ContractType.INVITATION,
        semesterId: In(semesterIds),
        ...(educationalSystemIds && educationalSystemIds.length > 0
          ? { educationalSystemId: In(educationalSystemIds) }
          : {}),
        ...(facultyDepartmentFilter && facultyDepartmentFilter.length > 0
          ? { facultyDepartmentId: In(facultyDepartmentFilter) }
          : {}),
      },
      relations: {
        educationalSystem: true,
        facultyDepartment: true,
        approvalWorkflowInstance: true,
      },
    });

    return this.sortContracts(contracts);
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
  ): StandardNumberingContract[] {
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
