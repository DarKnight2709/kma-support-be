import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { Repository } from 'typeorm';
import {
  ContractToApproveDto,
  ExpectedContractDto,
} from '../visiting-lecturer/visiting-lecturer.dto';

@Injectable()
export class ContractService {
  private readonly logger = new Logger(ContractService.name);

  constructor(
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepository: Repository<VisitingLecturerEntity>,
    @InjectRepository(LectureInvitationMoneyEntity)
    private readonly lectureInvitationMoneyRepository: Repository<LectureInvitationMoneyEntity>,
  ) {}

  async getContractToApprove(queryDto: ContractToApproveDto) {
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
      if (filters.facultyDepartmentId) {
        baseQuery.andWhere(
          'lecturer.faculty_department_id = :facultyDepartmentId',
          {
            facultyDepartmentId: filters.facultyDepartmentId,
          },
        );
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
      // First lecturer: 70% nếu có second lecturer (visiting hoặc chính thức), 100% nếu không
      // Second lecturer: luôn 30%
      const totalStandardHoursSubquery = `(
        COALESCE((
          SELECT SUM(
            CAST(vs1.standard_hours AS DECIMAL) * 
            CASE 
              WHEN (vs1.second_visiting_lecturer_id IS NOT NULL OR vs1.second_lecturer_id IS NOT NULL) THEN 0.7 
              ELSE 1.0 
            END
          )
          FROM tbl_standards vs1
          WHERE vs1.first_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(CAST(vs2.standard_hours AS DECIMAL) * 0.3)
          FROM tbl_standards vs2
          WHERE vs2.second_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ), 0)
      )`;

      // Subquery để tính tổng số tiết cả năm
      // First lecturer: 70% nếu có second lecturer (visiting hoặc chính thức), 100% nếu không
      // Second lecturer: luôn 30%
      const totalStandardHoursInYearSubquery = `(
        COALESCE((
          SELECT SUM(
            CAST(vs1.standard_hours AS DECIMAL) * 
            CASE 
              WHEN (vs1.second_visiting_lecturer_id IS NOT NULL OR vs1.second_lecturer_id IS NOT NULL) THEN 0.7 
              ELSE 1.0 
            END
          )
          FROM tbl_standards vs1
          WHERE vs1.first_visiting_lecturer_id = lecturer.id
          ${yearFilterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(CAST(vs2.standard_hours AS DECIMAL) * 0.3)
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

  async getExpectedContract(queryDto: ExpectedContractDto) {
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
      if (filters.facultyDepartmentId) {
        baseQuery.andWhere(
          'lecturer.faculty_department_id = :facultyDepartmentId',
          {
            facultyDepartmentId: filters.facultyDepartmentId,
          },
        );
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
      // First lecturer: 70% nếu có second lecturer (visiting hoặc chính thức), 100% nếu không
      // Second lecturer: luôn 30%
      const totalStandardHoursSubquery = `(
        COALESCE((
          SELECT SUM(
            CAST(vs1.standard_hours AS DECIMAL) * 
            CASE 
              WHEN (vs1.second_visiting_lecturer_id IS NOT NULL OR vs1.second_lecturer_id IS NOT NULL) THEN 0.7 
              ELSE 1.0 
            END
          )
          FROM tbl_standards vs1
          WHERE vs1.first_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(CAST(vs2.standard_hours AS DECIMAL) * 0.3)
          FROM tbl_standards vs2
          WHERE vs2.second_visiting_lecturer_id = lecturer.id
          ${filterWhereClause.replace(/(\w+) =/g, 'vs2.$1 =')}
        ), 0)
      )`;

      // Subquery để tính tổng số tiết cả năm
      // First lecturer: 70% nếu có second lecturer (visiting hoặc chính thức), 100% nếu không
      // Second lecturer: luôn 30%
      const totalStandardHoursInYearSubquery = `(
        COALESCE((
          SELECT SUM(
            CAST(vs1.standard_hours AS DECIMAL) * 
            CASE 
              WHEN (vs1.second_visiting_lecturer_id IS NOT NULL OR vs1.second_lecturer_id IS NOT NULL) THEN 0.7 
              ELSE 1.0 
            END
          )
          FROM tbl_standards vs1
          WHERE vs1.first_visiting_lecturer_id = lecturer.id
          ${yearFilterWhereClause.replace(/(\w+) =/g, 'vs1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(CAST(vs2.standard_hours AS DECIMAL) * 0.3)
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

    // Tính giờ cho first visiting lecturer (70% nếu có second lecturer (visiting hoặc chính thức), 100% nếu không)
    for (const standard of lecturer.firstVisitingStandards || []) {
      if (!standard.educationalSystem) continue;

      const eduSysId = standard.educationalSystem.id;
      const hours = Number(standard.standardHours || 0);
      const adjustedHours =
        standard.secondVisitingLecturerId || standard.secondLecturerId
          ? hours * 0.7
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

    // Tính giờ cho second visiting lecturer (luôn 30%)
    for (const standard of lecturer.secondVisitingStandards || []) {
      if (!standard.educationalSystem) continue;

      const eduSysId = standard.educationalSystem.id;
      const hours = Number(standard.standardHours || 0);
      const adjustedHours = hours * 0.3;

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
}
