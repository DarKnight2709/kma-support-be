import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { RaDeCoiThiChamThiEntity, RaDeCoiThiChamThiType } from 'src/database/entities/ra-de-coi-thi-cham-thi.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { ApprovalStatus } from 'src/shared/enums/approval-status';
import { normalizeLecturerName } from 'src/shared/utils/utils';
import { DataSource, FindOptionsWhere, ILike, In, LessThanOrEqual, Repository } from 'typeorm';
import * as XLSX from 'xlsx';
import {
  CreateRaDeCoiThiChamThiDto,
  RaDeCoiThiChamThiApprovalQueryDto,
  RaDeCoiThiChamThiQueryDto,
  RDCTCTBatchApprovalActionDto,
  UpdateRaDeCoiThiChamThiDto,
  UploadRaDeCoiThiChamThiFormDto,
} from './ra-de-coi-thi-cham-thi.dto';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';

interface ParsedRow {
  lecturerName: string;
  facultyDepartmentName: string | null;
  courseName: string | null;
  className: string | null;
  targetGroup: string | null;
  numberOfExams: number | null;
  numberOfSessions: number | null;
  gradingCount1: number | null;
  gradingCount2: number | null;
  totalGradingCount: number | null;
  standardHoursQC: number;
}

@Injectable()
export class RaDeCoiThiChamThiService {
  constructor(
    @InjectRepository(RaDeCoiThiChamThiEntity)
    private readonly repository: Repository<RaDeCoiThiChamThiEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
    @InjectRepository(SemesterEntity)
    private readonly semesterRepository: Repository<SemesterEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(query: RaDeCoiThiChamThiQueryDto) {
    const { page, limit, ...filters } = query;
    const skip = (page - 1) * limit;

    const where: FindOptionsWhere<RaDeCoiThiChamThiEntity> = {
      type: filters.type || undefined,
      lecturerName: filters.lecturerName ? ILike(`%${filters.lecturerName}%`) : undefined,
      academicYearId: filters.academicYearId || undefined,
      semesterId: filters.semesterId || undefined,
      facultyDepartmentId: filters.facultyDepartmentId || undefined,
      courseName: filters.courseName ? ILike(`%${filters.courseName}%`) : undefined,
      className: filters.className ? ILike(`%${filters.className}%`) : undefined,
    };

    const [data, total] = await this.repository.findAndCount({
      where,
      relations: {
        lecturer: true,
        facultyDepartment: true,
        academicYear: true,
        semester: true,
      },
      select: {
        id: true,
        type: true,
        lecturerName: true,
        facultyDepartmentName: true,
        courseName: true,
        className: true,
        targetGroup: true,
        numberOfExams: true,
        numberOfSessions: true,
        gradingCount1: true,
        gradingCount2: true,
        totalGradingCount: true,
        standardHoursQC: true,
        lecturerId: true,
        facultyDepartmentId: true,
        academicYearId: true,
        semesterId: true,
        notes: true,
        approval: true,
        approvalStatus: true,
        createdAt: true,
        lecturer: {
          id: true,
          fullName: true,
          code: true,
        },
        facultyDepartment: {
          id: true,
          name: true,
          code: true,
        },
        academicYear: {
          id: true,
          yearCode: true,
        },
        semester: {
          id: true,
          name: true,
        },
      },
      skip,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async create(dto: CreateRaDeCoiThiChamThiDto) {
    const entity = this.repository.create(dto);

    if (dto.lecturerId) {
      const user = await this.userRepository.findOne({ where: { id: dto.lecturerId } });
      if (!user) throw new NotFoundException('Giảng viên không tồn tại');
    }

    if (dto.academicYearId) {
      const ay = await this.academicYearRepository.findOne({ where: { id: dto.academicYearId } });
      if (!ay) throw new NotFoundException('Năm học không tồn tại');
    }

    if (dto.semesterId) {
      const sem = await this.semesterRepository.findOne({ where: { id: dto.semesterId } });
      if (!sem) throw new NotFoundException('Kì học không tồn tại');
    }

    return await this.repository.save(entity);
  }

  async update(id: string, dto: UpdateRaDeCoiThiChamThiDto) {
    const entity = await this.repository.findOne({ where: { id } });
    if (!entity) throw new NotFoundException('Không tìm thấy bản ghi');

    if (dto.lecturerId) {
      const user = await this.userRepository.findOne({ where: { id: dto.lecturerId } });
      if (!user) throw new NotFoundException('Giảng viên không tồn tại');
    }

    Object.assign(entity, dto);
    return await this.repository.save(entity);
  }

  async remove(id: string) {
    const entity = await this.repository.findOne({ where: { id } });
    if (!entity) throw new NotFoundException('Không tìm thấy bản ghi');
    await this.repository.delete(id);
    return { message: 'Xóa thành công' };
  }

  async uploadExcel(fileBuffer: Buffer, formDto: UploadRaDeCoiThiChamThiFormDto) {
    const academicYear = await this.academicYearRepository.findOne({
      where: { id: formDto.academicYearId },
    });
    if (!academicYear) throw new NotFoundException('Năm học không tồn tại');

    const semester = await this.semesterRepository.findOne({
      where: { id: formDto.semesterId },
    });
    if (!semester) throw new NotFoundException('Kì học không tồn tại');

    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(fileBuffer, { type: 'buffer' });
    } catch {
      throw new BadRequestException('Không thể đọc file Excel');
    }

    const results = {
      success: 0,
      errors: [] as Array<{ sheet: string; row: number; error: string }>,
    };

    const sheetTypeMap: Record<string, RaDeCoiThiChamThiType> = {
      'Ra đề': RaDeCoiThiChamThiType.RA_DE,
      'Coi thi': RaDeCoiThiChamThiType.COI_THI,
      'Chấm thi': RaDeCoiThiChamThiType.CHAM_THI,
    };

    const [allUsers, allDepartments] = await Promise.all([
      this.userRepository.find({
        select: { id: true, fullName: true, facultyDepartmentId: true },
      }),
      this.facultyDepartmentRepository.find({
        select: { id: true, name: true, code: true },
      }),
    ]);

    const userMap = new Map(allUsers.map((u) => [normalizeLecturerName(u.fullName), u]));
    const departmentByNameMap = new Map<string, FacultyDepartmentEntity>();
    for (const dept of allDepartments) {
      departmentByNameMap.set(dept.name.toUpperCase(), dept);
      if (dept.code) {
        departmentByNameMap.set(dept.code.toUpperCase(), dept);
      }
    }

    await this.dataSource.transaction(async (manager) => {
      for (const sheetName of workbook.SheetNames) {
        const type = this.resolveSheetType(sheetName, sheetTypeMap);
        if (!type) continue;

        const rawData = XLSX.utils.sheet_to_json<any[]>(workbook.Sheets[sheetName], {
          header: 1,
          defval: null,
        });

        const rows = rawData.filter((row) =>
          row.some((cell: any) => cell !== null && cell !== undefined && cell !== ''),
        );

        const headerRowIndex = this.findHeaderRow(rows);
        if (headerRowIndex === -1) {
          results.errors.push({ sheet: sheetName, row: 0, error: 'Không tìm thấy header' });
          continue;
        }

        const parsedRows = this.parseSheet(rows, headerRowIndex, type, sheetName, results);

        const entitiesToSave: RaDeCoiThiChamThiEntity[] = [];

        for (const parsed of parsedRows) {
          const entity = manager.create(RaDeCoiThiChamThiEntity, {
            type,
            lecturerName: parsed.lecturerName,
            facultyDepartmentName: parsed.facultyDepartmentName,
            courseName: parsed.courseName,
            className: parsed.className,
            targetGroup: parsed.targetGroup,
            numberOfExams: parsed.numberOfExams,
            numberOfSessions: parsed.numberOfSessions,
            gradingCount1: parsed.gradingCount1,
            gradingCount2: parsed.gradingCount2,
            totalGradingCount: parsed.totalGradingCount,
            standardHoursQC: parsed.standardHoursQC,
            academicYearId: academicYear.id,
            semesterId: semester.id,
          });

          const normalizedName = normalizeLecturerName(parsed.lecturerName);
          const matchedUser = userMap.get(normalizedName);
          if (matchedUser) {
            entity.lecturerId = matchedUser.id;
            if (!entity.facultyDepartmentId && matchedUser.facultyDepartmentId) {
              entity.facultyDepartmentId = matchedUser.facultyDepartmentId;
            }
          }

          if (!entity.facultyDepartmentId && parsed.facultyDepartmentName) {
            const dept = departmentByNameMap.get(parsed.facultyDepartmentName.toUpperCase());
            if (dept) {
              entity.facultyDepartmentId = dept.id;
            }
          }

          entitiesToSave.push(entity);
        }

        if (entitiesToSave.length > 0) {
          await manager.save(RaDeCoiThiChamThiEntity, entitiesToSave);
          results.success += entitiesToSave.length;
        }
      }
    });

    return results;
  }

  async findAllForApproval(query: RaDeCoiThiChamThiApprovalQueryDto) {
    const { page, limit, maxApproval, ...filters } = query;
    const skip = (page - 1) * limit;

    const where: FindOptionsWhere<RaDeCoiThiChamThiEntity> = {
      type: filters.type || undefined,
      lecturerName: filters.lecturerName ? ILike(`%${filters.lecturerName}%`) : undefined,
      academicYearId: filters.academicYearId || undefined,
      semesterId: filters.semesterId || undefined,
      facultyDepartmentId: filters.facultyDepartmentId || undefined,
    };

    if (maxApproval !== undefined && maxApproval !== null) {
      where.approval = LessThanOrEqual(maxApproval);
    }

    const [data, total] = await this.repository.findAndCount({
      where,
      relations: { lecturer: true, facultyDepartment: true, academicYear: true, semester: true },
      select: {
        id: true,
        type: true,
        lecturerName: true,
        facultyDepartmentName: true,
        courseName: true,
        className: true,
        targetGroup: true,
        numberOfExams: true,
        numberOfSessions: true,
        gradingCount1: true,
        gradingCount2: true,
        totalGradingCount: true,
        standardHoursQC: true,
        lecturerId: true,
        facultyDepartmentId: true,
        academicYearId: true,
        semesterId: true,
        notes: true,
        createdAt: true,
        approval: true,
        approvalStatus: true,
        lecturer: { id: true, fullName: true, code: true },
        facultyDepartment: { id: true, name: true, code: true },
        academicYear: { id: true, yearCode: true },
        semester: { id: true, name: true },
      },
      skip,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async batchFacultyApprove(dto: RDCTCTBatchApprovalActionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    if (!dto.data?.length) {
      throw new BadRequestException('Danh sách không được để trống');
    }

    const ids = [...new Set(dto.data.map((s) => s.id))];

    if (ids.length !== dto.data.length) {
      throw new BadRequestException('Danh sách ID bị trùng lặp');
    }

    return await this.dataSource.transaction(async (manager) => {
      // 1. Lấy danh sách entity hợp lệ để duyệt + permission
      const entities = await manager.find(this.repository.target, {
        where: {
          id: In(ids),
          approval: LessThanOrEqual(0),
          ...(isAdmin ? {} : { facultyDepartmentId: In(permission.scope) }),
        },
      });

      if (entities.length === 0) {
        throw new NotFoundException('Không tìm thấy bản ghi hợp lệ để duyệt');
      }

      // 2. Check ID không tồn tại / sai trạng thái / không có quyền
      const foundIds = new Set(entities.map((e) => e.id));
      const notFoundIds = ids.filter((id) => !foundIds.has(id));

      if (notFoundIds.length > 0) {
        throw new BadRequestException('Một số bản ghi không tồn tại, không hợp lệ hoặc không có quyền thao tác');
      }

      // 3. Map DTO
      const dtoMap = new Map(dto.data.map((s) => [s.id, s]));

      // 4. Update
      const entitiesToUpdate: RaDeCoiThiChamThiEntity[] = [];

      for (const entity of entities) {
        const item = dtoMap.get(entity.id)!;

        if (item.isApprove === undefined) {
          throw new BadRequestException('Trạng thái duyệt không được để trống');
        }

        entity.approval = item.isApprove ? 1 : 0;
        entity.approvalStatus = item.isApprove ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;

        if (!item.isApprove) {
          entity.notes = item.notes || entity.notes;
        }

        entitiesToUpdate.push(entity);
      }

      if (entitiesToUpdate.length > 0) {
        await manager.save(this.repository.target, entitiesToUpdate);
      }

      return {
        updated: entitiesToUpdate.length,
        message: 'Khoa đã xử lý duyệt thành công',
      };
    });
  }

  async batchKhaoThiApprove(dto: RDCTCTBatchApprovalActionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    if (!dto.data?.length) {
      throw new BadRequestException('Danh sách không được để trống');
    }

    const ids = [...new Set(dto.data.map((s) => s.id))];

    if (ids.length !== dto.data.length) {
      throw new BadRequestException('Danh sách ID bị trùng lặp');
    }

    return await this.dataSource.transaction(async (manager) => {
      // 1. Lấy entity đã được khoa duyệt + permission
      const entities = await manager.find(this.repository.target, {
        where: {
          id: In(ids),
          approval: 1,
          ...(isAdmin ? {} : { facultyDepartmentId: In(permission.scope) }),
        },
      });

      if (entities.length === 0) {
        throw new NotFoundException('Không tìm thấy bản ghi hợp lệ hoặc khoa chưa duyệt trước đó');
      }

      // 2. Check ID lỗi (bao gồm cả không có quyền)
      const foundIds = new Set(entities.map((e) => e.id));
      const notFoundIds = ids.filter((id) => !foundIds.has(id));

      if (notFoundIds.length > 0) {
        throw new BadRequestException(
          'Một số bản ghi không tồn tại, chưa được khoa duyệt hoặc không có quyền thao tác',
        );
      }

      // 3. Map DTO
      const dtoMap = new Map(dto.data.map((s) => [s.id, s]));

      // 4. Update
      const entitiesToUpdate: RaDeCoiThiChamThiEntity[] = [];

      for (const entity of entities) {
        const item = dtoMap.get(entity.id)!;

        if (item.isApprove === undefined) {
          throw new BadRequestException('Trạng thái duyệt không được để trống');
        }

        entity.approval = item.isApprove ? 2 : 0;
        entity.approvalStatus = item.isApprove ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;

        if (!item.isApprove) {
          entity.notes = item.notes || entity.notes;
        }

        entitiesToUpdate.push(entity);
      }

      if (entitiesToUpdate.length > 0) {
        await manager.save(this.repository.target, entitiesToUpdate);
      }

      return {
        updated: entitiesToUpdate.length,
        message: 'Khảo thí đã xử lý duyệt thành công',
      };
    });
  }

  private resolveSheetType(
    sheetName: string,
    sheetTypeMap: Record<string, RaDeCoiThiChamThiType>,
  ): RaDeCoiThiChamThiType | null {
    const directMatch = sheetTypeMap[sheetName];
    if (directMatch) return directMatch;

    const normalized = sheetName.toLowerCase().trim();
    if (normalized.includes('ra đề') || normalized.includes('ra de')) {
      return RaDeCoiThiChamThiType.RA_DE;
    }
    if (normalized.includes('coi thi')) {
      return RaDeCoiThiChamThiType.COI_THI;
    }
    if (normalized.includes('chấm thi') || normalized.includes('cham thi')) {
      return RaDeCoiThiChamThiType.CHAM_THI;
    }
    return null;
  }

  private findHeaderRow(rows: any[][]): number {
    return rows.findIndex((row) =>
      row.some((cell: any) => {
        if (!cell) return false;
        const s = String(cell).toLowerCase().trim();
        return s === 'stt' || s.includes('họ và tên') || s.includes('ho va ten');
      }),
    );
  }

  private normalizeHeaderText(text: string): string {
    return text.toLowerCase().trim().replace(/\s+/g, ' ');
  }

  private parseSheet(
    rows: any[][],
    headerRowIndex: number,
    type: RaDeCoiThiChamThiType,
    sheetName: string,
    results: { errors: Array<{ sheet: string; row: number; error: string }> },
  ): ParsedRow[] {
    const headerRow = rows[headerRowIndex];
    const colMap = this.mapColumnsForSheet(headerRow, type);
    const parsed: ParsedRow[] = [];

    const col = (key: string): number => colMap[key] ?? -1;
    const cellAt = (row: any[], key: string): any => {
      const idx = col(key);
      return idx >= 0 ? row[idx] : null;
    };

    for (let i = headerRowIndex + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.every((cell: any) => !cell && cell !== 0)) continue;

      try {
        const lecturerName = this.cellToString(cellAt(row, 'lecturerName'));
        if (!lecturerName) continue;

        const item: ParsedRow = {
          lecturerName,
          facultyDepartmentName: this.cellToString(cellAt(row, 'facultyDepartmentName')),
          courseName: this.cellToString(cellAt(row, 'courseName')),
          className: this.cellToString(cellAt(row, 'className')),
          targetGroup: this.cellToString(cellAt(row, 'targetGroup')),
          numberOfExams: null,
          numberOfSessions: null,
          gradingCount1: null,
          gradingCount2: null,
          totalGradingCount: null,
          standardHoursQC: this.cellToNumber(cellAt(row, 'standardHoursQC')) ?? 0,
        };

        if (type === RaDeCoiThiChamThiType.RA_DE && col('numberOfExams') >= 0) {
          item.numberOfExams = this.cellToNumber(cellAt(row, 'numberOfExams'));
        } else if (type === RaDeCoiThiChamThiType.COI_THI && col('numberOfSessions') >= 0) {
          item.numberOfSessions = this.cellToNumber(cellAt(row, 'numberOfSessions'));
        } else if (type === RaDeCoiThiChamThiType.CHAM_THI) {
          if (col('gradingCount1') >= 0) item.gradingCount1 = this.cellToNumber(cellAt(row, 'gradingCount1'));
          if (col('gradingCount2') >= 0) item.gradingCount2 = this.cellToNumber(cellAt(row, 'gradingCount2'));
          if (col('totalGradingCount') >= 0)
            item.totalGradingCount = this.cellToNumber(cellAt(row, 'totalGradingCount'));
        }

        parsed.push(item);
      } catch (error: any) {
        results.errors.push({ sheet: sheetName, row: i + 1, error: error.message });
      }
    }

    return parsed;
  }

  // ============== APPROVAL METHODS ==============

  private mapColumnsForSheet(headerRow: any[], type: RaDeCoiThiChamThiType): Record<string, number | undefined> {
    const colMap: Record<string, number | undefined> = {};

    for (let i = 0; i < headerRow.length; i++) {
      const text = this.normalizeHeaderText(String(headerRow[i] ?? ''));

      if (text === 'stt') continue;
      if (text.includes('họ và tên') || text.includes('ho va ten') || text === 'họ tên') {
        colMap.lecturerName = i;
      } else if (text === 'khoa') {
        colMap.facultyDepartmentName = i;
      } else if (text.includes('tên học phần') || text.includes('ten hoc phan')) {
        colMap.courseName = i;
      } else if (text.includes('lớp học phần') || text.includes('lop hoc phan')) {
        colMap.className = i;
      } else if (text.includes('đối tượng') || text.includes('doi tuong')) {
        colMap.targetGroup = i;
      } else if (text.includes('số tiết') || text.includes('tiết qc') || text.includes('so tiet')) {
        colMap.standardHoursQC = i;
      }

      if (type === RaDeCoiThiChamThiType.RA_DE) {
        if (text.includes('số đề') || text.includes('so de')) colMap.numberOfExams = i;
      } else if (type === RaDeCoiThiChamThiType.COI_THI) {
        if (text.includes('số ca') || text.includes('so ca')) colMap.numberOfSessions = i;
      } else if (type === RaDeCoiThiChamThiType.CHAM_THI) {
        if (text.includes('chấm 1') || text.includes('cham 1')) colMap.gradingCount1 = i;
        else if (text.includes('chấm 2') || text.includes('cham 2')) colMap.gradingCount2 = i;
        else if (text.includes('tổng số bài') || text.includes('tong so bai')) colMap.totalGradingCount = i;
      }
    }

    if (colMap.lecturerName === undefined) {
      throw new BadRequestException(`Không tìm thấy cột "Họ và tên" trong sheet`);
    }

    return colMap;
  }

  private cellToString(cell: any): string | null {
    if (cell === null || cell === undefined || cell === '') return null;
    return String(cell).trim();
  }

  private cellToNumber(cell: any): number | null {
    if (cell === null || cell === undefined || cell === '') return null;
    const num = Number(cell);
    return isNaN(num) ? null : num;
  }
}
