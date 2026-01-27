import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ContractNumberEntity, ContractNumberType } from 'src/database/entities/contract-number.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { VisitingLecturerQueryBuilder } from 'src/shared/builder-pattern/VisitingLecturerQueryBuilder';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { KyHoc } from 'src/shared/enums/semester.enum';
import { DataSource, IsNull, Not, Repository } from 'typeorm';
import {
  ContractNumberPreviewResponseDto,
  CreateContractNumberDto,
  LecturerContractInfoDto,
  PreviewContractNumberDto,
} from '../contract.dto';

@Injectable()
export class ContractNumberService {
  private readonly logger = new Logger(ContractNumberService.name);
  constructor(
    @InjectRepository(ContractNumberEntity)
    private readonly contractNumberRepository: Repository<ContractNumberEntity>,
    @InjectRepository(StandardEntity)
    private readonly standardRepository: Repository<StandardEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async previewContractNumbers(
    queryDto: PreviewContractNumberDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const {
      startNumber,
      firstCharacter,
      lastCharacter,
      academicYearId,
      semester,
      educationalSystemIds,
      facultyDepartmentIds,
    } = queryDto;

    if (facultyDepartmentIds && !isAdmin) {
      for (const facultyDepartmentId of facultyDepartmentIds) {
        if (!permission.scope.includes(facultyDepartmentId)) {
          throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
        }
      }
    }

    // Kiểm tra xem tất cả các quy chuẩn chính thức đã được duyệt hết chưa
    const standardsApprovedAll = await this.standardRepository.find({
      where: [
        {
          academicYearId: academicYearId,
          semester: semester,
          officeApproved: false,
          isOfficialStandard: true,
          firstVisitingLecturerId: Not(IsNull()),
        },
        {
          academicYearId: academicYearId,
          semester: semester,
          officeApproved: false,
          isOfficialStandard: true,
          secondVisitingLecturerId: Not(IsNull()),
        },
      ],
    });
    if (standardsApprovedAll.length > 0) {
      throw new BadRequestException('Không thể xem trước số hợp đồng khi hợp đồng chưa duyệt toàn bộ.');
    }

    try {
      // Get all lecturer-educational system combinations
      const combinations = await this.getVisitingLecturerEducationalSystemCombinations(
        academicYearId,
        semester,
        permission,
        isAdmin,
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
      const sortedCombinations = this.sortCombinations(combinations);

      // Get existing contract numbers from database
      const existingContractNumbers = await this.getExistingContractNumbers(
        sortedCombinations,
        academicYearId,
        semester,
      );

      // Group by faculty, education level, and tuition with sequential numbers
      const groupedData = this.groupCombinationsByFacultyAndEducation(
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
      this.logger.error('Lỗi khi xem trước số hợp đồng', error);
      throw new BadRequestException('Lỗi không xác định khi xem trước số hợp đồng');
    }
  }

  async createContractNumbers(createDto: CreateContractNumberDto, permission: CurrentPermissionType, isAdmin: boolean) {
    const {
      startNumber,
      firstCharacter,
      lastCharacter,
      academicYearId,
      semester,
      educationalSystemIds,
      facultyDepartmentIds,
    } = createDto;
    if (facultyDepartmentIds && !isAdmin) {
      for (const facultyDepartmentId of facultyDepartmentIds) {
        if (!permission.scope.includes(facultyDepartmentId)) {
          throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
        }
      }
    }

    // Kiểm tra xem tất cả các quy chuẩn chính thức đã được duyệt hết chưa
    const standardsApprovedAll = await this.standardRepository.find({
      where: [
        {
          academicYearId: academicYearId,
          semester: semester,
          officeApproved: false,
          isOfficialStandard: true,
          firstVisitingLecturerId: Not(IsNull()),
        },
        {
          academicYearId: academicYearId,
          semester: semester,
          officeApproved: false,
          isOfficialStandard: true,
          secondVisitingLecturerId: Not(IsNull()),
        },
      ],
    });
    if (standardsApprovedAll.length > 0) {
      throw new BadRequestException('Không thể xem trước số hợp đồng khi hợp đồng chưa duyệt toàn bộ.');
    }

    // Get all lecturer-educational system combinations
    const combinations = await this.getVisitingLecturerEducationalSystemCombinations(
      academicYearId,
      semester,
      permission,
      isAdmin,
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
      .andWhere('contract.semester = :semester', { semester })
      .andWhere('contract.type = :type', {
        type: ContractNumberType.INVITATION,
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
      throw new BadRequestException(`Đã tồn tại ${existingContracts.length} số hợp đồng cho kỳ học và năm học này.`);
    }

    try {
      // Sort combinations first, then assign contract numbers
      const sortedCombinations = this.sortCombinations(combinations);

      // Group by faculty, education level, and tuition
      const { groupedData, contractEntitiesData } = this.groupCombinationsByFacultyAndEducationForCreation(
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
          semester,
          academicYearId,
          educationalSystemId: entityData.educationalSystemId,
        });

        contractNumbersToCreate.push(contractEntity);
      }

      // Save all contract numbers
      await this.contractNumberRepository.save(contractNumbersToCreate);

      return {
        data: groupedData,
        meta: {
          total: contractNumbersToCreate.length,
          message: `Đã tạo thành công ${contractNumbersToCreate.length} số hợp đồng`,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi tạo số hợp đồng', error);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException('Lỗi không xác định khi tạo số hợp đồng');
    }
  }

  /**
   * Get existing contract numbers from database
   */
  private async getExistingContractNumbers(
    combinations: Array<{
      lecturerId: string;
      educationalSystemId: string;
    }>,
    academicYearId: string,
    semester: string,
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
      .andWhere('contract.semester = :semester', { semester })
      .andWhere('contract.type = :type', {
        type: ContractNumberType.INVITATION,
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

  /**
   * Sort combinations by faculty code, education levels, and tuitions
   */
  private sortCombinations(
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

  /**
   * Group combinations by faculty, education level, and tuition for creation
   * Returns both grouped data and entity metadata for efficient creation
   */
  private groupCombinationsByFacultyAndEducationForCreation(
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
    groupedData: ContractNumberPreviewResponseDto[];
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
        lecturers: LecturerContractInfoDto[];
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

  /**
   * Group combinations by faculty, education level, and tuition
   */
  private groupCombinationsByFacultyAndEducation(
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
  ): ContractNumberPreviewResponseDto[] {
    // Create a map for grouping
    const groupMap = new Map<
      string,
      {
        facultyDepartmentCode: string;
        facultyDepartmentName: string;
        educationLevels: string;
        tuitions: string;
        lecturers: LecturerContractInfoDto[];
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

  /**
   * Get all unique combinations of visiting lecturer and educational system
   * for the given academic year, semester, and optional filters
   * Using VisitingLecturerQueryBuilder for optimized query
   */
  private async getVisitingLecturerEducationalSystemCombinations(
    academicYearId: string,
    semester: string,
    permission: CurrentPermissionType,
    isAdmin: boolean,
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
    // Determine faculty department filter based on admin status and permissions
    const facultyDepartmentFilter = !isAdmin
      ? facultyDepartmentIds && facultyDepartmentIds.length > 0
        ? facultyDepartmentIds
        : permission.scope
      : facultyDepartmentIds;

    // Use VisitingLecturerQueryBuilder to get lecturer-educational system combinations
    const builder = new VisitingLecturerQueryBuilder(this.dataSource, {
      academicYearId,
      semester: semester as KyHoc,
      facultyDepartmentId: facultyDepartmentFilter,
      isStandardPublished: true,
    });

    // Add filters to get only lecturers with at least one standard
    builder.withMinOneStandard().withStandardsGroupByEducationalSystem().withAllOfficeApprovedStandards();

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
}
