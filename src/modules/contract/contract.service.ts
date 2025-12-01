import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import {
  ContractNumberEntity,
  ContractNumberType,
} from 'src/database/entities/contract-number.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { KyHoc } from 'src/shared/enums/semester.enum';
import { Repository } from 'typeorm';
import {
  ContractToApproveDto,
  ExpectedContractDto,
} from '../visiting-lecturer/visiting-lecturer.dto';
import {
  ContractNumberPreviewResponseDto,
  CreateContractNumberDto,
  LecturerContractInfoDto,
  PreviewContractNumberDto,
} from './contract.dto';

@Injectable()
export class ContractService {
  private readonly logger = new Logger(ContractService.name);

  constructor(
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepository: Repository<VisitingLecturerEntity>,
    @InjectRepository(LectureInvitationMoneyEntity)
    private readonly lectureInvitationMoneyRepository: Repository<LectureInvitationMoneyEntity>,
    @InjectRepository(ContractNumberEntity)
    private readonly contractNumberRepository: Repository<ContractNumberEntity>,
  ) {}

  async getContractToApprove(
    queryDto: ContractToApproveDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (
      queryDto.facultyDepartmentId &&
      !isAdmin &&
      !permission.scope.includes(queryDto.facultyDepartmentId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }

    try {
      const { page = 1, limit = 10, search, ...filters } = queryDto;
      const skip = (page - 1) * limit;

      // Build base query
      const baseQuery = this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment');

      // Apply base filters
      if (search) {
        baseQuery.andWhere('lecturer.full_name ILIKE :search', {
          search: `%${search}%`,
        });
      }
      if (filters.visitingLecturerId) {
        baseQuery.andWhere('lecturer.id = :visitingLecturerId', {
          visitingLecturerId: filters.visitingLecturerId,
        });
      }
      if (!isAdmin) {
        baseQuery.andWhere(
          'lecturer.faculty_department_id IN (:...facultyDepartmentIds)',
          {
            facultyDepartmentIds: filters.facultyDepartmentId
              ? [filters.facultyDepartmentId]
              : permission.scope,
          },
        );
      } else {
        if (filters.facultyDepartmentId) {
          baseQuery.andWhere(
            'lecturer.faculty_department_id = :facultyDepartmentId',
            {
              facultyDepartmentId: filters.facultyDepartmentId,
            },
          );
        }
      }

      // Build WHERE conditions cho visiting standards (sử dụng tên column database)
      const whereParams: any = {};
      const filterConditions: string[] = [];

      if (filters.academicYearId) {
        filterConditions.push('academic_year_id = :academicYearId');
        whereParams.academicYearId = filters.academicYearId;
      }
      if (filters.semester) {
        filterConditions.push('semester = :semester');
        whereParams.semester = filters.semester;
      }
      if (filters.educationalSystemId) {
        filterConditions.push('educational_system_id = :educationalSystemId');
        whereParams.educationalSystemId = filters.educationalSystemId;
      }

      const filterWhereClause =
        filterConditions.length > 0
          ? `AND ${filterConditions.join(' AND ')}`
          : '';

      // Build WHERE cho year total (không có semester)
      const yearFilterConditions: string[] = [];
      if (filters.academicYearId) {
        yearFilterConditions.push('academic_year_id = :academicYearId');
      }
      if (filters.educationalSystemId) {
        yearFilterConditions.push(
          'educational_system_id = :educationalSystemId',
        );
      }
      const yearFilterWhereClause =
        yearFilterConditions.length > 0
          ? `AND ${yearFilterConditions.join(' AND ')}`
          : '';

      // Điều kiện lecturer phải có ít nhất 1 visiting standard match filter
      baseQuery.andWhere(
        `(EXISTS (
          SELECT 1 FROM tbl_standards vs1 
          WHERE vs1.first_visiting_lecturer_id = lecturer.id 
          ${filterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ) OR EXISTS (
          SELECT 1 FROM tbl_standards vs2 
          WHERE vs2.second_visiting_lecturer_id = lecturer.id 
          ${filterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ))`,
        whereParams,
      );

      // Subquery để tính tổng số tiết theo filter
      // First lecturer: 70% nếu có second lecturer (visiting hoặc chính thức), làm tròn 2 chữ số, 100% nếu không
      // Second lecturer: tổng trừ đi phần 70% đã làm tròn của first lecturer
      const totalStandardHoursSubquery = `(
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN (vs1.second_visiting_lecturer_id IS NOT NULL OR vs1.second_lecturer_id IS NOT NULL) 
              THEN ROUND(CAST(vs1.standard_hours AS DECIMAL) * 0.7, 2)
              ELSE CAST(vs1.standard_hours AS DECIMAL)
            END
          )
          FROM tbl_standards vs1
          WHERE vs1.first_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CAST(vs2.standard_hours AS DECIMAL) - ROUND(CAST(vs2.standard_hours AS DECIMAL) * 0.7, 2)
          )
          FROM tbl_standards vs2
          WHERE vs2.second_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ), 0)
      )`;

      // Subquery để tính tổng số tiết cả năm
      // First lecturer: 70% nếu có second lecturer (visiting hoặc chính thức), làm tròn 2 chữ số, 100% nếu không
      // Second lecturer: tổng trừ đi phần 70% đã làm tròn của first lecturer
      const totalStandardHoursInYearSubquery = `(
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN (vs1.second_visiting_lecturer_id IS NOT NULL OR vs1.second_lecturer_id IS NOT NULL) 
              THEN ROUND(CAST(vs1.standard_hours AS DECIMAL) * 0.7, 2)
              ELSE CAST(vs1.standard_hours AS DECIMAL)
            END
          )
          FROM tbl_standards vs1
          WHERE vs1.first_visiting_lecturer_id = lecturer.id
          ${yearFilterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CAST(vs2.standard_hours AS DECIMAL) - ROUND(CAST(vs2.standard_hours AS DECIMAL) * 0.7, 2)
          )
          FROM tbl_standards vs2
          WHERE vs2.second_visiting_lecturer_id = lecturer.id
          ${yearFilterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ), 0)
      )`;

      const totalStandardHoursQuery = baseQuery.clone();

      // Add calculated fields
      baseQuery
        .addSelect(totalStandardHoursSubquery, 'total_standard_hours')
        .addSelect(
          totalStandardHoursInYearSubquery,
          'total_standard_hours_in_year',
        )
        .orderBy('total_standard_hours_in_year', 'DESC');

      // Clone query để count
      const countQuery = baseQuery.clone();
      const totalLecturers = await countQuery.getCount();

      // Get paginated IDs
      const paginatedResults = await baseQuery
        .skip(skip)
        .take(limit)
        .getRawAndEntities();

      if (paginatedResults.entities.length === 0) {
        return {
          data: [],
          meta: {
            total: 0,
            page,
            limit,
            totalPages: 0,
            totalStandardHoursAllLecturers: 0,
          },
        };
      }

      const allLecturersRaw = await totalStandardHoursQuery
        .select(totalStandardHoursSubquery, 'total_standard_hours')
        .getRawMany();

      const totalStandardHoursAllLecturers = allLecturersRaw.reduce(
        (sum, row) => sum + (Number(row.total_standard_hours) || 0),
        0,
      );

      const lecturerIds = paginatedResults.entities.map((l) => l.id);

      // Query để lấy chi tiết visiting standards với LEFT JOIN và WHERE
      // Với TypeORM QueryBuilder, sử dụng camelCase cho entity properties
      const firstStandardsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'firstStandards.academicYearId')
                  .replace('semester', 'firstStandards.semester')
                  .replace(
                    'educational_system_id',
                    'firstStandards.educationalSystemId',
                  )
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':semester', ':semester')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ')
          : '1=1';

      const secondStandardsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'secondStandards.academicYearId')
                  .replace('semester', 'secondStandards.semester')
                  .replace(
                    'educational_system_id',
                    'secondStandards.educationalSystemId',
                  )
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':semester', ':semester')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ')
          : '1=1';

      const lecturersWithStandards = await this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment')
        .leftJoinAndSelect(
          'lecturer.firstVisitingStandards',
          'firstStandards',
          firstStandardsCondition,
        )
        .leftJoinAndSelect('firstStandards.course', 'firstCourse')
        .leftJoinAndSelect('firstStandards.academicYear', 'firstAcademicYear')
        .leftJoinAndSelect(
          'firstStandards.educationalSystem',
          'firstEducationalSystem',
        )
        .leftJoinAndSelect(
          'lecturer.secondVisitingStandards',
          'secondStandards',
          secondStandardsCondition,
        )
        .leftJoinAndSelect('secondStandards.course', 'secondCourse')
        .leftJoinAndSelect('secondStandards.academicYear', 'secondAcademicYear')
        .leftJoinAndSelect(
          'secondStandards.educationalSystem',
          'secondEducationalSystem',
        )
        .leftJoinAndSelect('lecturer.academicCredential', 'academicCredential')
        .where('lecturer.id IN (:...lecturerIds)', { lecturerIds })
        .setParameters(whereParams)
        .getMany();

      // Query riêng để lấy LectureInvitationMoney
      const lectureInvitationMoneys =
        await this.lectureInvitationMoneyRepository
          .createQueryBuilder('money')
          .leftJoinAndSelect('money.educationalSystem', 'educationalSystem')
          .leftJoinAndSelect('money.academicCredential', 'academicCredential')
          .getMany();

      // Map với calculated fields và sort theo thứ tự ban đầu
      const lecturersMap = new Map(
        lecturersWithStandards.map((l) => [l.id, l]),
      );
      const calculatedFieldsMap = new Map(
        paginatedResults.raw.map((raw, idx) => [
          paginatedResults.entities[idx].id,
          {
            totalStandardHours: Number(raw.total_standard_hours) || 0,
            totalStandardHoursInYear:
              Number(raw.total_standard_hours_in_year) || 0,
          },
        ]),
      );

      const finalData = lecturerIds
        .map((id) => {
          const lecturer = lecturersMap.get(id);
          const calculatedFields = calculatedFieldsMap.get(id);

          if (!lecturer || !calculatedFields) return null;

          return this.mapContractToApprove(
            lecturer,
            calculatedFields,
            lectureInvitationMoneys,
          );
        })
        .filter((item) => item !== null);

      return {
        data: finalData,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: Math.ceil(totalLecturers / limit),
          totalStandardHoursAllLecturers,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy thống kê lớp theo giảng viên mời', error);
      throw new BadRequestException(
        'Lỗi không xác định khi lấy thống kê lớp theo giảng viên mời',
      );
    }
  }

  async getExpectedContract(
    queryDto: ExpectedContractDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (
      queryDto.facultyDepartmentId &&
      !isAdmin &&
      !permission.scope.includes(queryDto.facultyDepartmentId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }
    try {
      const { page = 1, limit = 10, search, ...filters } = queryDto;
      const skip = (page - 1) * limit;

      // Build base query
      const baseQuery = this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment');

      // Apply base filters
      if (search) {
        baseQuery.andWhere('lecturer.full_name ILIKE :search', {
          search: `%${search}%`,
        });
      }
      if (filters.visitingLecturerId) {
        baseQuery.andWhere('lecturer.id = :visitingLecturerId', {
          visitingLecturerId: filters.visitingLecturerId,
        });
      }

      if (!isAdmin) {
        baseQuery.andWhere(
          'lecturer.faculty_department_id IN (:...facultyDepartmentIds)',
          {
            facultyDepartmentIds: queryDto.facultyDepartmentId
              ? [queryDto.facultyDepartmentId]
              : permission.scope,
          },
        );
      } else {
        if (queryDto.facultyDepartmentId) {
          baseQuery.andWhere(
            'lecturer.faculty_department_id = :facultyDepartmentId',
            {
              facultyDepartmentId: queryDto.facultyDepartmentId,
            },
          );
        }
      }

      // Build WHERE conditions cho visiting standards (sử dụng tên column database)
      const whereParams: any = {};
      const filterConditions: string[] = [];

      if (filters.academicYearId) {
        filterConditions.push('academic_year_id = :academicYearId');
        whereParams.academicYearId = filters.academicYearId;
      }
      if (filters.semester) {
        filterConditions.push('semester = :semester');
        whereParams.semester = filters.semester;
      }
      if (filters.educationalSystemId) {
        filterConditions.push('educational_system_id = :educationalSystemId');
        whereParams.educationalSystemId = filters.educationalSystemId;
      }

      const filterWhereClause =
        filterConditions.length > 0
          ? `AND ${filterConditions.join(' AND ')}`
          : '';

      // Build WHERE cho year total (không có semester)
      const yearFilterConditions: string[] = [];
      if (filters.academicYearId) {
        yearFilterConditions.push('academic_year_id = :academicYearId');
      }
      if (filters.educationalSystemId) {
        yearFilterConditions.push(
          'educational_system_id = :educationalSystemId',
        );
      }
      const yearFilterWhereClause =
        yearFilterConditions.length > 0
          ? `AND ${yearFilterConditions.join(' AND ')}`
          : '';

      // Điều kiện lecturer phải có ít nhất 1 visiting standard match filter
      baseQuery.andWhere(
        `(EXISTS (
          SELECT 1 FROM tbl_standards vs1 
          WHERE vs1.first_visiting_lecturer_id = lecturer.id 
          ${filterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ) OR EXISTS (
          SELECT 1 FROM tbl_standards vs2 
          WHERE vs2.second_visiting_lecturer_id = lecturer.id 
          ${filterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ))`,
        whereParams,
      );

      // Subquery để tính tổng số tiết theo filter
      // First lecturer: 70% nếu có second lecturer (visiting hoặc chính thức), làm tròn 2 chữ số, 100% nếu không
      // Second lecturer: tổng trừ đi phần 70% đã làm tròn của first lecturer
      const totalStandardHoursSubquery = `(
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN (vs1.second_visiting_lecturer_id IS NOT NULL OR vs1.second_lecturer_id IS NOT NULL) 
              THEN ROUND(CAST(vs1.standard_hours AS DECIMAL) * 0.7, 2)
              ELSE CAST(vs1.standard_hours AS DECIMAL)
            END
          )
          FROM tbl_standards vs1
          WHERE vs1.first_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CAST(vs2.standard_hours AS DECIMAL) - ROUND(CAST(vs2.standard_hours AS DECIMAL) * 0.7, 2)
          )
          FROM tbl_standards vs2
          WHERE vs2.second_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ), 0)
      )`;

      // Subquery để tính tổng số tiết cả năm
      // First lecturer: 70% nếu có second lecturer (visiting hoặc chính thức), làm tròn 2 chữ số, 100% nếu không
      // Second lecturer: tổng trừ đi phần 70% đã làm tròn của first lecturer
      const totalStandardHoursInYearSubquery = `(
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN (vs1.second_visiting_lecturer_id IS NOT NULL OR vs1.second_lecturer_id IS NOT NULL) 
              THEN ROUND(CAST(vs1.standard_hours AS DECIMAL) * 0.7, 2)
              ELSE CAST(vs1.standard_hours AS DECIMAL)
            END
          )
          FROM tbl_standards vs1
          WHERE vs1.first_visiting_lecturer_id = lecturer.id
          ${yearFilterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CAST(vs2.standard_hours AS DECIMAL) - ROUND(CAST(vs2.standard_hours AS DECIMAL) * 0.7, 2)
          )
          FROM tbl_standards vs2
          WHERE vs2.second_visiting_lecturer_id = lecturer.id
          ${yearFilterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ), 0)
      )`;

      const totalStandardHoursQuery = baseQuery.clone();

      // Add calculated fields
      baseQuery
        .addSelect(totalStandardHoursSubquery, 'total_standard_hours')
        .addSelect(
          totalStandardHoursInYearSubquery,
          'total_standard_hours_in_year',
        )
        .orderBy('total_standard_hours_in_year', 'DESC');

      // Clone query để count
      const countQuery = baseQuery.clone();
      const totalLecturers = await countQuery.getCount();

      // Get paginated IDs
      const paginatedResults = await baseQuery
        .skip(skip)
        .take(limit)
        .getRawAndEntities();

      if (paginatedResults.entities.length === 0) {
        return {
          data: [],
          meta: {
            total: 0,
            page,
            limit,
            totalPages: 0,
            totalStandardHoursAllLecturers: 0,
          },
        };
      }

      const allLecturersRaw = await totalStandardHoursQuery
        .select(totalStandardHoursSubquery, 'total_standard_hours')
        .getRawMany();

      const totalStandardHoursAllLecturers = allLecturersRaw.reduce(
        (sum, row) => sum + (Number(row.total_standard_hours) || 0),
        0,
      );

      const lecturerIds = paginatedResults.entities.map((l) => l.id);

      // Query để lấy chi tiết visiting standards với LEFT JOIN và WHERE
      // Với TypeORM QueryBuilder, sử dụng camelCase cho entity properties
      const firstStandardsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'firstStandards.academicYearId')
                  .replace('semester', 'firstStandards.semester')
                  .replace(
                    'educational_system_id',
                    'firstStandards.educationalSystemId',
                  )
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':semester', ':semester')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ')
          : '1=1';

      const secondStandardsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'secondStandards.academicYearId')
                  .replace('semester', 'secondStandards.semester')
                  .replace(
                    'educational_system_id',
                    'secondStandards.educationalSystemId',
                  )
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':semester', ':semester')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ')
          : '1=1';

      const lecturersWithStandards = await this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment')
        .leftJoinAndSelect(
          'lecturer.firstVisitingStandards',
          'firstStandards',
          firstStandardsCondition,
        )
        .leftJoinAndSelect('firstStandards.course', 'firstCourse')
        .leftJoinAndSelect('firstStandards.academicYear', 'firstAcademicYear')
        .leftJoinAndSelect(
          'firstStandards.educationalSystem',
          'firstEducationalSystem',
        )
        .leftJoinAndSelect(
          'lecturer.secondVisitingStandards',
          'secondStandards',
          secondStandardsCondition,
        )
        .leftJoinAndSelect('secondStandards.course', 'secondCourse')
        .leftJoinAndSelect('secondStandards.academicYear', 'secondAcademicYear')
        .leftJoinAndSelect(
          'secondStandards.educationalSystem',
          'secondEducationalSystem',
        )
        .leftJoinAndSelect('lecturer.academicCredential', 'academicCredential')
        .where('lecturer.id IN (:...lecturerIds)', { lecturerIds })
        .setParameters(whereParams)
        .getMany();

      // Map với calculated fields và sort theo thứ tự ban đầu
      const lecturersMap = new Map(
        lecturersWithStandards.map((l) => [l.id, l]),
      );
      const calculatedFieldsMap = new Map(
        paginatedResults.raw.map((raw, idx) => [
          paginatedResults.entities[idx].id,
          {
            totalStandardHours: Number(raw.total_standard_hours) || 0,
            totalStandardHoursInYear:
              Number(raw.total_standard_hours_in_year) || 0,
          },
        ]),
      );

      const finalData = lecturerIds
        .map((id) => {
          const lecturer = lecturersMap.get(id);
          const calculatedFields = calculatedFieldsMap.get(id);

          if (!lecturer || !calculatedFields) return null;

          return this.mapExpectedContract(lecturer, calculatedFields);
        })
        .filter((item) => item !== null);

      return {
        data: finalData,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: Math.ceil(totalLecturers / limit),
          totalStandardHoursAllLecturers,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy thống kê lớp theo giảng viên mời', error);
      throw new BadRequestException(
        'Lỗi không xác định khi lấy thống kê lớp theo giảng viên mời',
      );
    }
  }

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
          throw new ForbiddenException(
            'Bạn không có quyền thực hiện hành động này',
          );
        }
      }
    }
    try {
      // Get all lecturer-educational system combinations
      const combinations =
        await this.getVisitingLecturerEducationalSystemCombinations(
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
      throw new BadRequestException(
        'Lỗi không xác định khi xem trước số hợp đồng',
      );
    }
  }

  async createContractNumbers(
    createDto: CreateContractNumberDto,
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
    } = createDto;
    if (facultyDepartmentIds && !isAdmin) {
      for (const facultyDepartmentId of facultyDepartmentIds) {
        if (!permission.scope.includes(facultyDepartmentId)) {
          throw new ForbiddenException(
            'Bạn không có quyền thực hiện hành động này',
          );
        }
      }
    }
    try {
      // Get all lecturer-educational system combinations
      const combinations =
        await this.getVisitingLecturerEducationalSystemCombinations(
          academicYearId,
          semester,
          permission,
          isAdmin,
          educationalSystemIds,
          facultyDepartmentIds,
        );

      if (combinations.length === 0) {
        throw new BadRequestException(
          'Không tìm thấy giảng viên mời nào phù hợp với điều kiện',
        );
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
        existingQuery = existingQuery.andWhere(
          'contract.educational_system_id IN (:...educationalSystemIds)',
          { educationalSystemIds },
        );
      }

      const existingContracts = await existingQuery.getMany();

      if (existingContracts.length > 0) {
        throw new BadRequestException(
          `Đã tồn tại ${existingContracts.length} số hợp đồng cho kỳ học và năm học này.`,
        );
      }

      // Sort combinations first, then assign contract numbers
      const sortedCombinations = this.sortCombinations(combinations);

      // Group by faculty, education level, and tuition
      const { groupedData, contractEntitiesData } =
        this.groupCombinationsByFacultyAndEducationForCreation(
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

  private mapContractToApprove(
    lecturer: VisitingLecturerEntity,
    calculatedFields: {
      totalStandardHours: number;
      totalStandardHoursInYear: number;
    },
    lectureInvitationMoneys: LectureInvitationMoneyEntity[],
  ) {
    const allStandards = [
      ...(lecturer.firstVisitingStandards || []),
      ...(lecturer.secondVisitingStandards || []),
    ];

    const startDate = Math.min(
      ...allStandards.map((std) =>
        std.startDate ? new Date(std.startDate).getTime() : 0,
      ),
    );
    const endDate = Math.max(
      ...allStandards.map((std) =>
        std.endDate ? new Date(std.endDate).getTime() : 0,
      ),
    );

    // Nhóm theo educationalSystem.id
    const groupedMap = new Map<string, any>();
    // Thông tin kì học và năm học
    let semester: KyHoc | null = null;
    let academicYear: AcademicYearEntity | null | undefined = null;

    // Tính giờ cho first visiting lecturer (70% làm tròn 2 chữ số nếu có second lecturer, 100% nếu không)
    for (const standard of lecturer.firstVisitingStandards || []) {
      if (!standard.educationalSystem) continue;

      semester = standard.semester;
      academicYear = standard.academicYear;
      const eduSysId = standard.educationalSystem.id;
      const hours = Number(standard.standardHours || 0);
      const adjustedHours =
        standard.secondVisitingLecturerId || standard.secondLecturerId
          ? Math.round(hours * 0.7 * 100) / 100 // Làm tròn đến 2 chữ số thập phân
          : hours;

      if (!groupedMap.has(eduSysId)) {
        groupedMap.set(eduSysId, {
          educationalSystemId: eduSysId,
          educationLevels: standard.educationalSystem.educationLevels,
          tuitions: standard.educationalSystem.tuitions,
          totalStandardHours: adjustedHours,
        });
      } else {
        const group = groupedMap.get(eduSysId)!;
        group.totalStandardHours += adjustedHours;
      }
    }

    // Tính giờ cho second visiting lecturer (tổng trừ đi phần 70% đã làm tròn của first lecturer)
    for (const standard of lecturer.secondVisitingStandards || []) {
      if (!standard.educationalSystem) continue;

      semester = standard.semester;
      academicYear = standard.academicYear;
      const eduSysId = standard.educationalSystem.id;
      const hours = Number(standard.standardHours || 0);
      // Second lecturer = Tổng - (First lecturer đã làm tròn)
      const firstLecturerHours = Math.round(hours * 0.7 * 100) / 100;
      const adjustedHours =
        Math.round((hours - firstLecturerHours) * 100) / 100;

      if (!groupedMap.has(eduSysId)) {
        groupedMap.set(eduSysId, {
          educationalSystemId: eduSysId,
          educationLevels: standard.educationalSystem.educationLevels,
          tuitions: standard.educationalSystem.tuitions,
          totalStandardHours: adjustedHours,
        });
      } else {
        const group = groupedMap.get(eduSysId)!;
        group.totalStandardHours += adjustedHours;
      }
    }

    // Thêm thông tin money vào mỗi educational system
    const educationalSystemsWithMoney = Array.from(groupedMap.values()).map(
      (eduSys) => {
        // Tìm money phù hợp với educationalSystemId và academicCredentialId
        const matchedMoney = lectureInvitationMoneys.find(
          (money) =>
            money.educationalSystemId === eduSys.educationalSystemId &&
            money.academicCredentialId === lecturer.academicCredential?.id,
        );

        return {
          ...eduSys,
          money: matchedMoney ? Number(matchedMoney.money) : null,
          totalMoney: matchedMoney
            ? Number(matchedMoney.money) * eduSys.totalStandardHours
            : null,
        };
      },
    );

    return {
      id: lecturer.id,
      fullName: lecturer.fullName,
      code: lecturer.code,
      email: lecturer.email,
      phone: lecturer.phone,
      semester: semester,
      academicYear: academicYear,
      position: lecturer.position,
      citizenId: lecturer.citizenId,
      citizenIdAddress: lecturer.citizenIdAddress,
      citizenIdIssueDate: lecturer.citizenIdIssueDate,
      citizenIdIssuePlace: lecturer.citizenIdIssuePlace,
      workPlace: lecturer.workPlace,
      salaryCoefficient: lecturer.salaryCoefficient,
      gender: lecturer.gender,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
      bankAccount: lecturer.bankAccount,
      bankName: lecturer.bankName,
      bankBranch: lecturer.bankBranch,
      taxCode: lecturer.taxCode,
      academyApproved: lecturer.academyApproved,
      educationalSystems: educationalSystemsWithMoney,
      academicCredential: lecturer?.academicCredential
        ? {
            id: lecturer.academicCredential.id,
            name: lecturer.academicCredential.name,
          }
        : null,
      facultyDepartment: lecturer?.facultyDepartment
        ? {
            id: lecturer.facultyDepartment.id,
            name: lecturer.facultyDepartment.name,
            code: lecturer.facultyDepartment.code,
          }
        : null,
      totalStandardHours: calculatedFields.totalStandardHours,
      totalStandardHoursInYear: calculatedFields.totalStandardHoursInYear,
    };
  }

  private mapExpectedContract(
    lecturer: VisitingLecturerEntity,
    calculatedFields: {
      totalStandardHours: number;
      totalStandardHoursInYear: number;
    },
  ) {
    // lấy thời gian bắt đầu môn học đầu tiên và thời gian kết thúc môn học cuối cùng\
    const visitingStandards = [
      ...lecturer.firstVisitingStandards,
      ...lecturer.secondVisitingStandards,
    ];
    const startDate = Math.min(
      ...visitingStandards.map((std) =>
        std.startDate ? new Date(std.startDate).getTime() : 0,
      ),
    );
    const endDate = Math.max(
      ...visitingStandards.map((std) =>
        std.endDate ? new Date(std.endDate).getTime() : 0,
      ),
    );

    return {
      id: lecturer.id,
      fullName: lecturer.fullName,
      code: lecturer.code,
      email: lecturer.email,
      phone: lecturer.phone,
      position: lecturer.position,
      citizenId: lecturer.citizenId,
      gender: lecturer.gender,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
      bankAccount: lecturer.bankAccount,
      bankName: lecturer.bankName,
      bankBranch: lecturer.bankBranch,
      taxCode: lecturer.taxCode,
      academyApproved: lecturer.academyApproved,
      academicCredential: lecturer?.academicCredential
        ? {
            id: lecturer.academicCredential.id,
            name: lecturer.academicCredential.name,
          }
        : null,
      facultyDepartment: lecturer?.facultyDepartment
        ? {
            id: lecturer.facultyDepartment.id,
            name: lecturer.facultyDepartment.name,
            code: lecturer.facultyDepartment.code,
          }
        : null,
      totalStandardHours: calculatedFields.totalStandardHours,
      totalStandardHoursInYear: calculatedFields.totalStandardHoursInYear,
    };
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
        previewLiquidationNumberFormatted:
          formatContractNumber(liquidationNumber),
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
    const formatContractNumber = (
      num: number,
      prefix?: string,
      suffix?: string,
    ): string => {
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
          ? formatContractNumber(
              existing.contractNumber,
              existing.firstCharacter,
              existing.lastCharacter,
            )
          : undefined,
        currentLiquidationNumber: existing
          ? formatContractNumber(
              existing.liquidationNumber,
              existing.firstCharacter,
              existing.lastCharacter,
            )
          : undefined,
        previewContractNumber: formatContractNumber(
          previewContractNumber,
          firstCharacter,
          lastCharacter,
        ),
        previewLiquidationNumber: formatContractNumber(
          previewLiquidationNumber,
          firstCharacter,
          lastCharacter,
        ),
      } as any);

      contractCounter++;
    }

    // Convert map to array (already sorted from input)
    return Array.from(groupMap.values());
  }

  /**
   * Get all unique combinations of visiting lecturer and educational system
   * for the given academic year, semester, and optional filters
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
    // Build query to get distinct combinations of lecturer and educational system
    let query = `
      SELECT DISTINCT
        lecturer.id as "lecturerId",
        lecturer.code as "lecturerCode",
        lecturer.full_name as "lecturerName",
        lecturer.faculty_department_id as "facultyDepartmentId",
        fd.code as "facultyDepartmentCode",
        fd.name as "facultyDepartmentName",
        COALESCE(firstStandards.educational_system_id, secondStandards.educational_system_id) as "educationalSystemId",
        COALESCE(firstEduSys.education_levels, secondEduSys.education_levels) as "educationLevels",
        COALESCE(firstEduSys.tuitions, secondEduSys.tuitions) as "tuitions"
      FROM tbl_visiting_lecturers lecturer
      LEFT JOIN tbl_faculty_departments fd ON fd.id = lecturer.faculty_department_id
      LEFT JOIN tbl_standards firstStandards ON firstStandards.first_visiting_lecturer_id = lecturer.id
        AND firstStandards.academic_year_id = $1
        AND firstStandards.semester = $2
      LEFT JOIN tbl_educational_systems firstEduSys ON firstEduSys.id = firstStandards.educational_system_id
      LEFT JOIN tbl_standards secondStandards ON secondStandards.second_visiting_lecturer_id = lecturer.id
        AND secondStandards.academic_year_id = $1
        AND secondStandards.semester = $2
      LEFT JOIN tbl_educational_systems secondEduSys ON secondEduSys.id = secondStandards.educational_system_id
      WHERE (firstStandards.id IS NOT NULL OR secondStandards.id IS NOT NULL)
    `;

    const params: any[] = [academicYearId, semester];
    let paramIndex = 3;

    if (educationalSystemIds && educationalSystemIds.length > 0) {
      query += ` AND (firstStandards.educational_system_id = ANY($${paramIndex}::uuid[]) OR secondStandards.educational_system_id = ANY($${paramIndex}::uuid[]))`;
      params.push(educationalSystemIds);
      paramIndex++;
    }

    if (!isAdmin) {
      query += ` AND lecturer.faculty_department_id = ANY($${paramIndex}::uuid[])`;
      params.push(
        facultyDepartmentIds
          ? facultyDepartmentIds.length > 0
            ? facultyDepartmentIds
            : permission.scope
          : permission.scope,
      );
      paramIndex++;
    } else {
      if (facultyDepartmentIds && facultyDepartmentIds.length > 0) {
        query += ` AND lecturer.faculty_department_id = ANY($${paramIndex}::uuid[])`;
        params.push(facultyDepartmentIds);
        paramIndex++;
      }
    }

    query += ` ORDER BY lecturer.code ASC, "educationalSystemId" ASC`;

    const results = await this.visitingLecturerRepository.query(query, params);

    // Filter out null educational system IDs
    return results.filter((r: any) => r.educationalSystemId != null);
  }
}
