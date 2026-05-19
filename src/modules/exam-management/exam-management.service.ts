import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ExamManagementEntity, ExamManagementType } from 'src/database/entities/exam-management.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { ApprovalStatus } from 'src/shared/enums/approval-status';
import { paginate } from 'src/shared/utils/paginate';
import { normalizeLecturerName } from 'src/shared/utils/utils';
import { DataSource, FindOptionsWhere, ILike, In, IsNull, LessThanOrEqual, Repository } from 'typeorm';
import * as XLSX from 'xlsx';
import {
  ExamManagementDto,
  ExamManagementQueryDto,
  RaDeCoiThiChamThiApprovalQueryDto,
  UpdateExamManagementDto,
  UploadRaDeCoiThiChamThiFormDto,
} from './exam-management.dto';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { BatchUpdateNotesDto } from 'src/shared/dto/batch-update-notes.dto';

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
export class ExamManagementService {
  constructor(
    @InjectRepository(ExamManagementEntity)
    private readonly repository: Repository<ExamManagementEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
    @InjectRepository(SemesterEntity)
    private readonly semesterRepository: Repository<SemesterEntity>,
    private readonly dataSource: DataSource,
    private readonly approvalWorkflowService: ApprovalWorkflowService,
  ) {}

  async findAll(query: ExamManagementQueryDto) {
    const { ...filters } = query;

    const where: FindOptionsWhere<ExamManagementEntity> = {
      type: filters.type || undefined,
      lecturerName: filters.lecturerName ? ILike(`%${filters.lecturerName}%`) : undefined,
      academicYearId: filters.academicYearId || undefined,
      semesterId: filters.semesterId || undefined,
      facultyDepartmentId: filters.facultyDepartmentId || undefined,
      courseName: filters.courseName ? ILike(`%${filters.courseName}%`) : undefined,
      className: filters.className ? ILike(`%${filters.className}%`) : undefined,
    };

    return paginate(this.repository, query, {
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
      order: { createdAt: 'DESC' },
    });
  }

  async create(dto: ExamManagementDto) {
    await this.validateRelations([dto]);

    const entity = this.repository.create(dto);

    return await this.repository.save(entity);
  }

  async update(body: UpdateExamManagementDto) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách bản ghi không được trùng ID');
    await this.validateRelations(body.data);

    const entities = await this.repository.find({
      where: { id: In(ids) },
    });
    if (entities.length !== ids.length) {
      const foundIds = new Set(entities.map((entity) => entity.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều bản ghi không tồn tại: ${missingIds.join(', ')}`);
    }

    const entityMap = new Map(entities.map((entity) => [entity.id, entity]));
    const updatedEntities = body.data.map((item) => {
      const entity = entityMap.get(item.id)!;
      Object.assign(entity, item);
      return entity;
    });

    await this.dataSource.transaction(async (manager) => {
      await manager.save(ExamManagementEntity, updatedEntities);
    });

    return this.repository.find({
      where: { id: In(ids) },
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
        createdAt: true,
        lecturer: { id: true, fullName: true, code: true },
        facultyDepartment: { id: true, name: true, code: true },
        academicYear: { id: true, yearCode: true },
        semester: { id: true, name: true },
      },
      order: { createdAt: 'DESC' },
    });
  }

  async remove(ids: string[]) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    const entities = await this.repository.find({
      where: { id: In(ids) },
      select: { id: true },
    });
    if (entities.length !== ids.length) {
      const foundIds = new Set(entities.map((entity) => entity.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều bản ghi không tồn tại: ${missingIds.join(', ')}`);
    }

    const result = await this.repository.delete({ id: In(ids) });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Không tìm thấy bản ghi');
    }

    return ids;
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

    const sheetTypeMap: Record<string, ExamManagementType> = {
      'Ra đề': ExamManagementType.RA_DE,
      'Coi thi': ExamManagementType.COI_THI,
      'Chấm thi': ExamManagementType.CHAM_THI,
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

        const entitiesToSave: ExamManagementEntity[] = [];

        for (const parsed of parsedRows) {
          const entity = manager.create(ExamManagementEntity, {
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
          await manager.save(ExamManagementEntity, entitiesToSave);
          results.success += entitiesToSave.length;
        }
      }
    });

    return results;
  }

  async findAllForApproval(query: RaDeCoiThiChamThiApprovalQueryDto) {
    const { maxApproval, ...filters } = query;

    const where: FindOptionsWhere<ExamManagementEntity> = {
      type: filters.type || undefined,
      lecturerName: filters.lecturerName ? ILike(`%${filters.lecturerName}%`) : undefined,
      academicYearId: filters.academicYearId || undefined,
      semesterId: filters.semesterId || undefined,
      facultyDepartmentId: filters.facultyDepartmentId || undefined,
    };

    const approvalWhere =
      maxApproval !== undefined && maxApproval !== null
        ? [
            { ...where, approvalWorkflowInstance: { id: IsNull() } },
            { ...where, approvalWorkflowInstance: { currentLevel: LessThanOrEqual(maxApproval) } },
          ]
        : [where];

    return paginate(this.repository, query, {
      where: approvalWhere,
      relations: {
        approvalWorkflowInstance: true,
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
        createdAt: true,
        approvalWorkflowInstance: { id: true, resourceType: true, currentLevel: true, approvalStatus: true, status: true },
        lecturer: { id: true, fullName: true, code: true },
        facultyDepartment: { id: true, name: true, code: true },
        academicYear: { id: true, yearCode: true },
        semester: { id: true, name: true },
      },
      order: { createdAt: 'DESC' },
    });
  }

  async batchFacultyApprove(dto: BatchApprovalTransitionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    return await this.dataSource.transaction(async (manager) => {
      const result = await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.ExamManagement,
        stepCode: ApprovalStepCode.Faculty,
        items: dto.items,
        entityTarget: this.repository.target,
        where: {
          ...(isAdmin ? {} : { facultyDepartmentId: In(permission.scope) }),
        },
        emptyMessage: 'Không tìm thấy bản ghi hợp lệ để duyệt',
        invalidMessage: 'Một số bản ghi không tồn tại, không hợp lệ hoặc không có quyền thao tác',
      });

      return {
        updated: result.updated,
        message: 'Khoa đã xử lý duyệt thành công',
      };
    });
  }

  async batchKhaoThiApprove(dto: BatchApprovalTransitionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    return await this.dataSource.transaction(async (manager) => {
      const result = await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.ExamManagement,
        stepCode: ApprovalStepCode.KhaoThi,
        items: dto.items,
        entityTarget: this.repository.target,
        where: {
          ...(isAdmin ? {} : { facultyDepartmentId: In(permission.scope) }),
        },
        emptyMessage: 'Không tìm thấy bản ghi hợp lệ hoặc khoa chưa duyệt trước đó',
        invalidMessage: 'Một số bản ghi không tồn tại, chưa được khoa duyệt hoặc không có quyền thao tác',
      });

      return {
        updated: result.updated,
        message: 'Khảo thí đã xử lý duyệt thành công',
      };
    });
  }

  async batchUpdateNotes(
    dto: BatchUpdateNotesDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<ExamManagementEntity[]> {
    const ids = dto.data.map((item) => item.id);
    const entities = await this.repository.find({
      where: {
        id: In(ids),
        ...(isAdmin ? {} : { facultyDepartmentId: In(permission.scope) }),
      },
      select: {
        id: true,
        notes: true,
      },
    });

    if (entities.length !== ids.length) {
      throw new NotFoundException('Một hoặc nhiều bản ghi không tồn tại hoặc không có quyền thao tác');
    }

    const notesById = new Map(dto.data.map((item) => [item.id, item.notes ?? '']));
    for (const entity of entities) {
      entity.notes = notesById.get(entity.id) ?? '';
    }

    return await this.repository.save(entities);
  }

  private async validateRelations(items: ExamManagementDto[]) {
    const lecturerIds = [...new Set(items.map((item) => item.lecturerId).filter(Boolean))] as string[];
    const facultyDepartmentIds = [
      ...new Set(items.map((item) => item.facultyDepartmentId).filter(Boolean)),
    ] as string[];
    const academicYearIds = [...new Set(items.map((item) => item.academicYearId).filter(Boolean))] as string[];
    const semesterIds = [...new Set(items.map((item) => item.semesterId).filter(Boolean))] as string[];

    await Promise.all([
      this.assertExistingIds(this.userRepository, lecturerIds, 'Không tìm thấy giảng viên'),
      this.assertExistingIds(this.facultyDepartmentRepository, facultyDepartmentIds, 'Không tìm thấy khoa/phòng ban'),
      this.assertExistingIds(this.academicYearRepository, academicYearIds, 'Không tìm thấy năm học'),
      this.assertExistingIds(this.semesterRepository, semesterIds, 'Không tìm thấy kì học'),
    ]);
  }

  private async assertExistingIds<T extends { id: string }>(repository: Repository<T>, ids: string[], message: string) {
    if (!ids.length) return;

    const rows = await repository.find({ where: { id: In(ids) } as any, select: { id: true } as any });
    if (rows.length !== ids.length) {
      const foundIds = new Set(rows.map((row) => row.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`${message}: ${missingIds.join(', ')}`);
    }
  }

  private validateUniqueValues(values: string[], message: string) {
    if (new Set(values).size !== values.length) {
      throw new BadRequestException(message);
    }
  }

  private resolveSheetType(
    sheetName: string,
    sheetTypeMap: Record<string, ExamManagementType>,
  ): ExamManagementType | null {
    const directMatch = sheetTypeMap[sheetName];
    if (directMatch) return directMatch;

    const normalized = sheetName.toLowerCase().trim();
    if (normalized.includes('ra đề') || normalized.includes('ra de')) {
      return ExamManagementType.RA_DE;
    }
    if (normalized.includes('coi thi')) {
      return ExamManagementType.COI_THI;
    }
    if (normalized.includes('chấm thi') || normalized.includes('cham thi')) {
      return ExamManagementType.CHAM_THI;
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
    type: ExamManagementType,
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

        if (type === ExamManagementType.RA_DE && col('numberOfExams') >= 0) {
          item.numberOfExams = this.cellToNumber(cellAt(row, 'numberOfExams'));
        } else if (type === ExamManagementType.COI_THI && col('numberOfSessions') >= 0) {
          item.numberOfSessions = this.cellToNumber(cellAt(row, 'numberOfSessions'));
        } else if (type === ExamManagementType.CHAM_THI) {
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

  private mapColumnsForSheet(headerRow: any[], type: ExamManagementType): Record<string, number | undefined> {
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

      if (type === ExamManagementType.RA_DE) {
        if (text.includes('số đề') || text.includes('so de')) colMap.numberOfExams = i;
      } else if (type === ExamManagementType.COI_THI) {
        if (text.includes('số ca') || text.includes('so ca')) colMap.numberOfSessions = i;
      } else if (type === ExamManagementType.CHAM_THI) {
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
