import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ContractNumberEntity, ContractNumberType } from 'src/database/entities/contract-number.entity';
import { VisitingLecturerQueryBuilder } from 'src/shared/builder-pattern/VisitingLecturerQueryBuilder';
import { DataSource, Repository } from 'typeorm';
import {
  CreateProjectContractNumberDto,
  LecturerProjectContractInfoDto,
  PreviewProjectContractNumberDto,
  ProjectContractNumberPreviewResponseDto,
} from '../contract.dto';

@Injectable()
export class ContractNumberProjectService {
  private readonly logger = new Logger(ContractNumberProjectService.name);
  constructor(
    @InjectRepository(ContractNumberEntity)
    private readonly contractNumberRepository: Repository<ContractNumberEntity>,
    private readonly dataSource: DataSource,
  ) {}
  async previewProjectContractNumbers(queryDto: PreviewProjectContractNumberDto) {
    try {
      const {
        startNumber,
        firstCharacter,
        lastCharacter,
        academicYearId,
        projectBatch,
        educationalSystemIds,
        facultyDepartmentIds,
      } = queryDto;

      // Get all lecturer-educational system combinations
      const combinations = await this.getVisitingLecturerEducationalSystemCombinationsForProject(
        academicYearId,
        projectBatch,
        educationalSystemIds,
        facultyDepartmentIds,
      );

      if (combinations.length === 0) {
        return {
          data: [],
          meta: {
            total: 0,
          },
        };
      }

      // Sort combinations first, then assign contract numbers
      const sortedCombinations = this.sortProjectCombinations(combinations);

      // Get existing contract numbers from database
      const existingContractNumbers = await this.getExistingProjectContractNumbers(
        sortedCombinations,
        academicYearId,
        projectBatch,
      );

      // Group by faculty, education level, and tuition with sequential numbers
      const groupedData = this.groupProjectCombinationsByFacultyAndEducation(
        sortedCombinations,
        startNumber,
        existingContractNumbers,
        firstCharacter,
        lastCharacter,
      );

      return {
        data: groupedData,
        meta: {
          total: combinations.length,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi xem trước số hợp đồng đồ án', error);
      throw new BadRequestException('Lỗi không xác định khi xem trước số hợp đồng đồ án');
    }
  }

  async createProjectContractNumbers(createDto: CreateProjectContractNumberDto) {
    const {
      startNumber,
      firstCharacter,
      lastCharacter,
      academicYearId,
      projectBatch,
      educationalSystemIds,
      facultyDepartmentIds,
    } = createDto;

    // Get all lecturer-educational system combinations
    const combinations = await this.getVisitingLecturerEducationalSystemCombinationsForProject(
      academicYearId,
      projectBatch,
      educationalSystemIds,
      facultyDepartmentIds,
    );

    if (combinations.length === 0) {
      throw new BadRequestException('Không tìm thấy giảng viên mời nào phù hợp với điều kiện');
    }
    // Check if contract numbers already exist for these combinations
    const lecturerIds = [...new Set(combinations.map((c) => c.lecturerId))];
    let existingQuery = this.contractNumberRepository
      .createQueryBuilder('contract')
      .where('contract.academic_year_id = :academicYearId', {
        academicYearId,
      })
      .andWhere('contract.project_batch = :projectBatch', { projectBatch })
      .andWhere('contract.type = :type', {
        type: ContractNumberType.PROJECT,
      })
      .andWhere('contract.visiting_lecturer_id IN (:...lecturerIds)', {
        lecturerIds,
      });

    if (educationalSystemIds && educationalSystemIds.length > 0) {
      existingQuery = existingQuery.andWhere('contract.educational_system_id IN (:...educationalSystemIds)', {
        educationalSystemIds,
      });
    }

    const existingContracts = await existingQuery.getMany();

    if (existingContracts.length > 0) {
      throw new BadRequestException(`Đã tồn tại ${existingContracts.length} số hợp đồng cho đợt đồ án và năm học này.`);
    }
    try {
      // Sort combinations first, then assign contract numbers
      const sortedCombinations = this.sortProjectCombinations(combinations);

      // Group by faculty, education level, and tuition
      const { groupedData, contractEntitiesData } = this.groupProjectCombinationsByFacultyAndEducationForCreation(
        sortedCombinations,
        startNumber,
        firstCharacter,
        lastCharacter,
      );

      // Create contract numbers for all combinations
      const contractNumbersToCreate: ContractNumberEntity[] = [];

      for (const entityData of contractEntitiesData) {
        const contractEntity = this.contractNumberRepository.create({
          contractNumber: entityData.contractNumber,
          liquidationNumber: entityData.liquidationNumber,
          firstCharacter: firstCharacter || '',
          lastCharacter: lastCharacter || '',
          visitingLecturerId: entityData.lecturerId,
          projectBatch: projectBatch,
          academicYearId,
          educationalSystemId: entityData.educationalSystemId,
          type: ContractNumberType.PROJECT,
        });

        contractNumbersToCreate.push(contractEntity);
      }

      // Save all contract numbers
      await this.contractNumberRepository.save(contractNumbersToCreate);

      return {
        data: groupedData,
        meta: {
          total: contractNumbersToCreate.length,
          message: `Đã tạo thành công ${contractNumbersToCreate.length} số hợp đồng đồ án`,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi tạo số hợp đồng đồ án', error);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException('Lỗi không xác định khi tạo số hợp đồng đồ án');
    }
  }

  private sortProjectCombinations(
    combinations: Array<{
      lecturerId: string;
      lecturerCode: string;
      lecturerName: string;
      educationalSystemId: string;
      facultyDepartmentId: string;
      facultyDepartmentCode: string;
      facultyDepartmentName: string;
      educationLevels: string;
      tuitions: string;
    }>,
  ): Array<{
    lecturerId: string;
    lecturerCode: string;
    lecturerName: string;
    educationalSystemId: string;
    facultyDepartmentId: string;
    facultyDepartmentCode: string;
    facultyDepartmentName: string;
    educationLevels: string;
    tuitions: string;
  }> {
    return [...combinations].sort((a, b) => {
      // Sort by faculty code first
      if (a.facultyDepartmentCode !== b.facultyDepartmentCode) {
        return a.facultyDepartmentCode.localeCompare(b.facultyDepartmentCode);
      }
      // Then by education levels
      if (a.educationLevels !== b.educationLevels) {
        return a.educationLevels.localeCompare(b.educationLevels);
      }
      // Then by tuitions
      if (a.tuitions !== b.tuitions) {
        return a.tuitions.localeCompare(b.tuitions);
      }
      // Finally by lecturer code to ensure consistent ordering
      return a.lecturerCode.localeCompare(b.lecturerCode);
    });
  }

  private groupProjectCombinationsByFacultyAndEducationForCreation(
    combinations: Array<{
      lecturerId: string;
      lecturerCode: string;
      lecturerName: string;
      educationalSystemId: string;
      facultyDepartmentId: string;
      facultyDepartmentCode: string;
      facultyDepartmentName: string;
      educationLevels: string;
      tuitions: string;
    }>,
    startNumber: number,
    firstCharacter?: string,
    lastCharacter?: string,
  ): {
    groupedData: ProjectContractNumberPreviewResponseDto[];
    contractEntitiesData: Array<{
      lecturerId: string;
      educationalSystemId: string;
      contractNumber: number;
      liquidationNumber: number;
    }>;
  } {
    const groupMap = new Map<
      string,
      {
        facultyDepartmentCode: string;
        facultyDepartmentName: string;
        educationLevels: string;
        tuitions: string;
        lecturers: LecturerProjectContractInfoDto[];
      }
    >();

    const contractEntitiesData: Array<{
      lecturerId: string;
      educationalSystemId: string;
      contractNumber: number;
      liquidationNumber: number;
    }> = [];

    let contractCounter = 0;

    // Helper function to format contract number with characters
    const formatContractNumber = (num: number): string => {
      const prefix = firstCharacter || '';
      const suffix = lastCharacter || '';
      return `${prefix}${num}${suffix}`;
    };

    // Group combinations
    for (const combination of combinations) {
      const groupKey = `${combination.facultyDepartmentCode}|${combination.educationLevels}|${combination.tuitions}`;

      if (!groupMap.has(groupKey)) {
        groupMap.set(groupKey, {
          facultyDepartmentCode: combination.facultyDepartmentCode,
          facultyDepartmentName: combination.facultyDepartmentName,
          educationLevels: combination.educationLevels,
          tuitions: combination.tuitions,
          lecturers: [],
        });
      }

      const group = groupMap.get(groupKey)!;
      const contractNumber = startNumber + contractCounter;
      const liquidationNumber = startNumber + contractCounter;

      group.lecturers.push({
        lecturerCode: combination.lecturerCode,
        lecturerName: combination.lecturerName,
        previewContractNumber: contractNumber,
        previewLiquidationNumber: liquidationNumber,
        previewContractNumberFormatted: formatContractNumber(contractNumber),
        previewLiquidationNumberFormatted: formatContractNumber(liquidationNumber),
      } as any);

      // Store metadata for entity creation
      contractEntitiesData.push({
        lecturerId: combination.lecturerId,
        educationalSystemId: combination.educationalSystemId,
        contractNumber,
        liquidationNumber,
      });

      contractCounter++;
    }

    // Convert map to array (already sorted from input)
    const groupedData = Array.from(groupMap.values());

    return { groupedData, contractEntitiesData };
  }

  private groupProjectCombinationsByFacultyAndEducation(
    combinations: Array<{
      lecturerId: string;
      lecturerCode: string;
      lecturerName: string;
      educationalSystemId: string;
      facultyDepartmentId: string;
      facultyDepartmentCode: string;
      facultyDepartmentName: string;
      educationLevels: string;
      tuitions: string;
    }>,
    startNumber: number,
    existingContractNumbers: Map<
      string,
      {
        contractNumber: number;
        liquidationNumber: number;
        firstCharacter?: string;
        lastCharacter?: string;
      }
    >,
    firstCharacter?: string,
    lastCharacter?: string,
  ): ProjectContractNumberPreviewResponseDto[] {
    // Create a map for grouping
    const groupMap = new Map<
      string,
      {
        facultyDepartmentCode: string;
        facultyDepartmentName: string;
        educationLevels: string;
        tuitions: string;
        lecturers: LecturerProjectContractInfoDto[];
      }
    >();

    let contractCounter = 0;

    // Helper function to format contract number with characters
    const formatContractNumber = (num: number, prefix?: string, suffix?: string): string => {
      const pre = prefix || '';
      const suf = suffix || '';
      return `${pre}${num.toString().padStart(3, '0')}${suf}`;
    };

    // Group combinations
    for (const combination of combinations) {
      const groupKey = `${combination.facultyDepartmentCode}|${combination.educationLevels}|${combination.tuitions}`;

      if (!groupMap.has(groupKey)) {
        groupMap.set(groupKey, {
          facultyDepartmentCode: combination.facultyDepartmentCode,
          facultyDepartmentName: combination.facultyDepartmentName,
          educationLevels: combination.educationLevels,
          tuitions: combination.tuitions,
          lecturers: [],
        });
      }

      const group = groupMap.get(groupKey)!;
      const previewContractNumber = startNumber + contractCounter;
      const previewLiquidationNumber = startNumber + contractCounter;

      // Get existing contract number if available
      const existingKey = `${combination.lecturerId}|${combination.educationalSystemId}`;
      const existing = existingContractNumbers.get(existingKey);

      group.lecturers.push({
        lecturerCode: combination.lecturerCode,
        lecturerName: combination.lecturerName,
        currentContractNumber: existing
          ? formatContractNumber(existing.contractNumber, existing.firstCharacter, existing.lastCharacter)
          : undefined,
        currentLiquidationNumber: existing
          ? formatContractNumber(existing.liquidationNumber, existing.firstCharacter, existing.lastCharacter)
          : undefined,
        previewContractNumber: formatContractNumber(previewContractNumber, firstCharacter, lastCharacter),
        previewLiquidationNumber: formatContractNumber(previewLiquidationNumber, firstCharacter, lastCharacter),
      } as any);

      contractCounter++;
    }

    // Convert map to array (already sorted from input)
    return Array.from(groupMap.values());
  }

  private async getVisitingLecturerEducationalSystemCombinationsForProject(
    academicYearId: string,
    projectBatch: number,
    educationalSystemIds?: string[],
    facultyDepartmentIds?: string[],
  ): Promise<
    Array<{
      lecturerId: string;
      lecturerCode: string;
      lecturerName: string;
      educationalSystemId: string;
      facultyDepartmentId: string;
      facultyDepartmentCode: string;
      facultyDepartmentName: string;
      educationLevels: string;
      tuitions: string;
    }>
  > {
    // Use VisitingLecturerQueryBuilder to get lecturer-educational system combinations
    const builder = new VisitingLecturerQueryBuilder(this.dataSource, {
      academicYearId,
      projectBatch,
      facultyDepartmentId: facultyDepartmentIds,
      isPublished: true,
    });

    // Add filters to get only lecturers with at least one project
    builder.withMinOneProject().withProjectsGroupByEducationalSystem().withAllOfficeApprovedProjects();

    const queryBuilder = builder.build();
    const results = await queryBuilder.getRawMany();

    // Transform results to flat combination format
    const combinations: Array<{
      lecturerId: string;
      lecturerCode: string;
      lecturerName: string;
      educationalSystemId: string;
      facultyDepartmentId: string;
      facultyDepartmentCode: string;
      facultyDepartmentName: string;
      educationLevels: string;
      tuitions: string;
    }> = [];

    for (const result of results) {
      // Parse educationalSystems if it's a string, otherwise use as is
      const educationalSystems =
        typeof result.educationalSystems === 'string'
          ? JSON.parse(result.educationalSystems || '[]')
          : result.educationalSystems || [];

      // Filter by educationalSystemIds if provided
      const filteredEducationalSystems =
        educationalSystemIds && educationalSystemIds.length > 0
          ? educationalSystems.filter((es: any) => educationalSystemIds.includes(es.educationalSystemId))
          : educationalSystems;

      // Parse facultyDepartment if it's a string, otherwise use as is
      const facultyDepartment =
        typeof result.facultyDepartment === 'string'
          ? JSON.parse(result.facultyDepartment || '{}')
          : result.facultyDepartment || {};

      // Create combination for each educational system
      for (const eduSystem of filteredEducationalSystems) {
        if (eduSystem.educationalSystemId) {
          combinations.push({
            lecturerId: result.id,
            lecturerCode: result.code,
            lecturerName: result.fullName,
            educationalSystemId: eduSystem.educationalSystemId,
            facultyDepartmentId: result.facultyDepartmentId,
            facultyDepartmentCode: facultyDepartment.code || '',
            facultyDepartmentName: facultyDepartment.name || '',
            educationLevels: eduSystem.educationLevels,
            tuitions: eduSystem.tuitions,
          });
        }
      }
    }

    // Sort by lecturer code and educational system ID
    combinations.sort((a, b) => {
      const codeCompare = a.lecturerCode.localeCompare(b.lecturerCode);
      if (codeCompare !== 0) return codeCompare;
      return a.educationalSystemId.localeCompare(b.educationalSystemId);
    });

    return combinations;
  }

  private async getExistingProjectContractNumbers(
    combinations: Array<{
      lecturerId: string;
      educationalSystemId: string;
    }>,
    academicYearId: string,
    projectBatch: number,
  ): Promise<
    Map<
      string,
      {
        contractNumber: number;
        liquidationNumber: number;
        firstCharacter?: string;
        lastCharacter?: string;
      }
    >
  > {
    const lecturerIds = [...new Set(combinations.map((c) => c.lecturerId))];

    if (lecturerIds.length === 0) {
      return new Map();
    }

    // Query existing contract numbers
    const existingContracts = await this.contractNumberRepository
      .createQueryBuilder('contract')
      .where('contract.visiting_lecturer_id IN (:...lecturerIds)', {
        lecturerIds,
      })
      .andWhere('contract.academic_year_id = :academicYearId', {
        academicYearId,
      })
      .andWhere('contract.project_batch = :projectBatch', { projectBatch })
      .andWhere('contract.type = :type', {
        type: ContractNumberType.PROJECT,
      })
      .getMany();

    // Create a map for quick lookup
    const contractMap = new Map<
      string,
      {
        contractNumber: number;
        liquidationNumber: number;
        firstCharacter?: string;
        lastCharacter?: string;
      }
    >();

    for (const contract of existingContracts) {
      const key = `${contract.visitingLecturerId}|${contract.educationalSystemId}`;
      contractMap.set(key, {
        contractNumber: contract.contractNumber,
        liquidationNumber: contract.liquidationNumber,
        firstCharacter: contract.firstCharacter,
        lastCharacter: contract.lastCharacter,
      });
    }

    return contractMap;
  }
}
