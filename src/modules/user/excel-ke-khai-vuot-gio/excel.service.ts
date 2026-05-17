import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { ExamManagementEntity } from '../../../database/entities/exam-management.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { EducationLevels } from 'src/shared/enums/education-levels.enum';
import {
  buildProjectLecturerHoursMap,
  calcProjectHours,
  calcStandardHours,
  getTeachingAssignment,
  fetchStandardHoursRatio,
} from 'src/shared/queries/helpers';
import { TeachingRole } from 'src/shared/enums/teaching-assignment.enum';
import { DataSource, Not } from 'typeorm';
import { BlockDef, BlockGroupDef, DocumentDef, DocumentFooter, DocumentHeader, SectionRow } from './excel-block.types';
import { renderDocument } from './excel-document.renderer';
import { EXCEL_GLOBAL_BLOCKS_LAYOUT } from './excel-global-layout.config';
import { columnsA1, columnsA2, columnsB } from './require-columns-blocks.constant';

const EMPTY_ROWS_PER_SECTION = 2;

@Injectable()
export class ExcelService {
  constructor(private readonly dataSource: DataSource) {}

  /** Render a complete document (header + blocks + footer) into a buffer. */
  async createDocument(doc: DocumentDef): Promise<ExcelJS.Buffer> {
    if (doc.header.totalCols !== EXCEL_GLOBAL_BLOCKS_LAYOUT.totalCols) {
      throw new BadRequestException(
        `Tổng số cột của header (${doc.header.totalCols}) phải khớp với tổng số cột trong layout toàn cục (${EXCEL_GLOBAL_BLOCKS_LAYOUT.totalCols})`,
      );
    }
    if (doc.footer.totalCols !== EXCEL_GLOBAL_BLOCKS_LAYOUT.totalCols) {
      throw new BadRequestException(
        `Tổng số cột của footer (${doc.footer.totalCols}) phải khớp với tổng số cột trong layout toàn cục (${EXCEL_GLOBAL_BLOCKS_LAYOUT.totalCols})`,
      );
    }

    const wb = new ExcelJS.Workbook();
    wb.creator = 'ExcelService';
    wb.created = new Date();

    const sheet = wb.addWorksheet(doc.sheetName ?? 'Sheet1', {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
    });

    renderDocument(sheet, doc);

    return wb.xlsx.writeBuffer();
  }

  async createKeKhaiVuotGioDocument(userId: string, academicYearId: string): Promise<ExcelJS.Buffer> {
    if (!userId || !academicYearId) {
      throw new BadRequestException('userId và academicYearId là bắt buộc');
    }

    const [user, academicYear, semesters, teachingEducationalSystems, projectEducationalSystems, ratio, plhEntries] =
      await Promise.all([
        this.findUser(userId),
        this.findAcademicYear(academicYearId),
        this.findSemestersByAcademicYear(academicYearId),
        this.findEducationalSystems(false),
        this.findEducationalSystems(true),
        fetchStandardHoursRatio(this.dataSource),
        this.dataSource.getRepository(ProjectLecturerHoursEntity).find(),
      ]);

    const [standards, examWorks, projects] = await Promise.all([
      this.findStandards(userId, academicYearId),
      this.findExamWorks(userId, academicYearId),
      this.findProjects(userId, academicYearId),
    ]);

    const standardTuitions = this.uniqueEducationalSystemTuitions(teachingEducationalSystems);
    const projectTuitions = this.uniqueEducationalSystemTuitions(projectEducationalSystems);
    const studentCategories = this.getStudentCategories(teachingEducationalSystems);
    const plhMap = buildProjectLecturerHoursMap(plhEntries);

    const header = this.buildHeader(user, academicYear);
    const groups: BlockGroupDef[] = [
      {
        title: {
          label: 'GIẢNG DẠY VÀ ĐÁNH GIÁ HỌC PHẦN',
          annotation: '(không thống kê số giờ đã được thanh toán)',
        },
        blocks: [
          this.buildTeachingBlock(semesters, standardTuitions, standards, ratio, userId, studentCategories),
          this.buildExamWorkBlock(semesters, standardTuitions, examWorks, studentCategories),
        ],
        finalTotal: { colIndex: 6 },
      },
      {
        title: {
          label: 'HƯỚNG DẪN LUẬN ÁN, LUẬN VĂN, ĐỒ ÁN TỐT NGHIỆP',
        },
        blocks: [this.buildProjectBlock(projectTuitions, projects, plhMap, userId)],
        finalTotal: { colIndex: 6 },
      },
    ];
    const footer: DocumentFooter = { totalCols: EXCEL_GLOBAL_BLOCKS_LAYOUT.totalCols };

    return this.createDocument({
      header,
      groups,
      footer,
      sheetName: 'Ke_khai_vuot_gio',
      rowGap: 0,
    });
  }

  private async findUser(userId: string): Promise<UserEntity> {
    const user = await this.dataSource.getRepository(UserEntity).findOne({
      where: { id: userId },
      relations: { academicCredential: true, facultyDepartment: true },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy giảng viên');
    }

    return user;
  }

  private async findAcademicYear(academicYearId: string): Promise<AcademicYearEntity> {
    const academicYear = await this.dataSource.getRepository(AcademicYearEntity).findOne({
      where: { id: academicYearId },
    });

    if (!academicYear) {
      throw new NotFoundException('Không tìm thấy năm học');
    }

    return academicYear;
  }

  private findSemestersByAcademicYear(academicYearId: string): Promise<SemesterEntity[]> {
    return this.dataSource.getRepository(SemesterEntity).find({
      where: { academicYearId },
      order: { name: 'ASC' },
    });
  }

  private findEducationalSystems(isProject: boolean): Promise<EducationalSystemEntity[]> {
    return this.dataSource.getRepository(EducationalSystemEntity).find({
      where: {
        educationLevels: isProject ? EducationLevels.Project : Not(EducationLevels.Project),
      },
      order: {
        educationLevels: 'ASC',
        tuitions: 'ASC',
        studentCategory: 'ASC',
      },
    });
  }

  private findStandards(userId: string, academicYearId: string): Promise<StandardEntity[]> {
    return this.dataSource
      .getRepository(StandardEntity)
      .createQueryBuilder('standard')
      .leftJoinAndSelect('standard.course', 'course')
      .leftJoinAndSelect('standard.semester', 'semester')
      .leftJoinAndSelect('standard.educationalSystem', 'educationalSystem')
      .leftJoinAndSelect('standard.teachingAssignments', 'standardTeachingAssignment')
      .where('standard.academic_year_id = :academicYearId', { academicYearId })
      .andWhere('standardTeachingAssignment.lecturer_id = :userId', { userId })
      .orderBy('semester.name', 'ASC')
      .addOrderBy('course.courseName', 'ASC')
      .addOrderBy('standard.className', 'ASC')
      .getMany();
  }

  private findExamWorks(userId: string, academicYearId: string): Promise<ExamManagementEntity[]> {
    return this.dataSource.getRepository(ExamManagementEntity).find({
      where: { lecturerId: userId, academicYearId },
      relations: { semester: true },
      order: { courseName: 'ASC', className: 'ASC', type: 'ASC' },
    });
  }

  private findProjects(userId: string, academicYearId: string): Promise<ProjectEntity[]> {
    return this.dataSource
      .getRepository(ProjectEntity)
      .createQueryBuilder('project')
      .leftJoinAndSelect('project.projectBatch', 'projectBatch')
      .leftJoinAndSelect('project.educationalSystem', 'educationalSystem')
      .leftJoinAndSelect('project.teachingAssignments', 'projectTeachingAssignment')
      .where('project.academic_year_id = :academicYearId', { academicYearId })
      .andWhere('projectTeachingAssignment.lecturer_id = :userId', { userId })
      .orderBy('educationalSystem.educationLevels', 'ASC')
      .addOrderBy('educationalSystem.tuitions', 'ASC')
      .addOrderBy('project.studentName', 'ASC')
      .getMany();
  }

  private buildHeader(user: UserEntity, academicYear: AcademicYearEntity): DocumentHeader {
    return {
      leftTop: 'HỌC VIỆN KỸ THUẬT MẬT MÃ',
      leftSub: user.facultyDepartment?.name?.toUpperCase() || '',
      rightTop: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
      rightSub: 'Độc lập - Tự do - Hạnh phúc',
      dateLine: `Hà Nội, ngày ...... tháng ...... năm ${new Date().getFullYear()}`,
      title: 'KÊ KHAI',
      subtitle: `Khối lượng thực hiện nhiệm vụ đào tạo, khoa học và công nghệ năm học ${academicYear.yearCode}`,
      legalNote:
        '(Căn cứ theo QĐ 1267/QĐ-HVM ngày 04 tháng 12 năm 2025 về việc ban hành Quy định mức giờ chuẩn giảng dạy và nghiên cứu khoa học đối với nhà giáo và trợ lý nghiên cứu tại Học viện Kỹ thuật mật mã',
      personalFields: [
        { label: 'Họ và tên:', value: user.fullName || '' },
        { label: 'Ngày sinh:', value: this.formatDate(user.dateOfBirth) },
        { label: 'Học hàm, học vị:', value: user.academicCredential?.name || '', fullWidth: true },
        { label: 'Chức vụ hiện nay (Đảng, CQ, đoàn thể):', value: user.position || '', fullWidth: true },
        {
          label: 'Hệ số lương:',
          value: this.formatNumber(user.salaryCoefficient),
          fullWidth: true,
          highlightValue: true,
        },
        {
          label: 'Thu nhập (lương thực nhận, không tính phụ cấp học hàm, học vị):',
          value: this.formatNumber(user.salary),
          fullWidth: true,
          highlightValue: true,
        },
      ],
      totalCols: EXCEL_GLOBAL_BLOCKS_LAYOUT.totalCols,
    };
  }

  private buildTeachingBlock(
    semesters: SemesterEntity[],
    educationalSystems: EducationalSystemEntity[],
    standards: StandardEntity[],
    ratio: { numerator: number; denominator: number },
    userId: string,
    studentCategories: string[],
  ): BlockDef {
    return {
      title: {
        label: 'Giảng dạy',
        bulletLines: [
          { text: 'Ghi rõ đối tượng giảng dạy, coi chấm chi cho từng lớp:' },
          { text: `  - ${studentCategories.join('; ')}` },
        ],
      },
      columns: columnsA1(studentCategories),
      sections: this.buildSemesterEducationalSystemSections(
        semesters,
        educationalSystems,
        standards,
        (standard, index) => ({
          cells: [
            index,
            standard.className || '',
            Number(standard.course?.credits) || '',
            this.educationalSystemCategory(standard.educationalSystem),
            Number(standard.standardHours) || 0,
            calcStandardHours(standard, userId, ratio, 'USER'),
          ],
        }),
        (standard, educationalSystem) =>
          this.isSameEducationalSystemTuition(standard.educationalSystem, educationalSystem),
      ),
    };
  }

  private buildExamWorkBlock(
    semesters: SemesterEntity[],
    educationalSystems: EducationalSystemEntity[],
    examWorks: ExamManagementEntity[],
    studentCategories: string[],
  ): BlockDef {
    return {
      title: {
        label: 'Đánh giá kết thúc học phần',
        annotation: '(theo tổng hợp của phòng Khảo thí và đảm bảo chất lượng)',
      },
      columns: columnsA2(studentCategories),
      sections: this.buildSemesterEducationalSystemSections(
        semesters,
        educationalSystems,
        examWorks,
        (item, index) => ({
          cells: [
            index,
            item.courseName || '',
            item.type || '',
            item.className || '',
            item.targetGroup || '',
            item.totalGradingCount ?? '',
            Number(item.standardHoursQC) || 0,
          ],
        }),
        (item, educationalSystem) => this.matchesExamWorkEducationalSystem(item, educationalSystem),
      ),
    };
  }

  private buildProjectBlock(
    educationalSystems: EducationalSystemEntity[],
    projects: ProjectEntity[],
    plhMap: ReturnType<typeof buildProjectLecturerHoursMap>,
    userId: string,
  ): BlockDef {
    return {
      columns: columnsB,
      sections: educationalSystems.map((educationalSystem) => {
        const sectionProjects = projects.filter((project) =>
          this.isSameEducationalSystemTuition(project.educationalSystem, educationalSystem),
        );
        return {
          label: `Hướng dẫn cho sinh viên ${this.educationalSystemTuitionLabel(educationalSystem)}`,
          rows: this.ensureRows(
            sectionProjects.map((project, index) => ({
              cells: [
                index + 1,
                project.studentName || '',
                project.projectBatch?.name || '',
                project.decisionNumber || '',
                getTeachingAssignment(project, TeachingRole.ASSISTANT) ? 2 : 1,
                getTeachingAssignment(project, TeachingRole.MAIN)?.lecturerId === userId ? 'HD chính' : 'HD hai',
                calcProjectHours(project, userId, plhMap, 'USER'),
              ],
            })),
          ),
        };
      }),
    };
  }

  private buildSemesterEducationalSystemSections<
    T extends { semesterId?: string | null; educationalSystemId?: string | null },
  >(
    semesters: SemesterEntity[],
    educationalSystems: EducationalSystemEntity[],
    items: T[],
    mapRow: (item: T, index: number) => SectionRow,
    matchesEducationalSystem: (item: T, educationalSystem: EducationalSystemEntity) => boolean = (
      item,
      educationalSystem,
    ) => item.educationalSystemId === educationalSystem.id,
  ) {
    return semesters.flatMap((semester) =>
      educationalSystems.map((educationalSystem) => {
        const sectionItems = items.filter(
          (item) => item.semesterId === semester.id && matchesEducationalSystem(item, educationalSystem),
        );

        return {
          label: `${semester.name} - ${this.educationalSystemTuitionLabel(educationalSystem)}`,
          annotation: '(ghi rõ đối tượng cho từng lớp)',
          rows: this.ensureRows(sectionItems.map((item, index) => mapRow(item, index + 1))),
        };
      }),
    );
  }

  private ensureRows(rows: SectionRow[]): SectionRow[] {
    if (rows.length) return rows;
    return Array.from({ length: EMPTY_ROWS_PER_SECTION }, (_, index) => ({
      cells: [index + 1, '', '', '', '', '', 0],
    }));
  }

  private matchesExamWorkEducationalSystem(
    item: ExamManagementEntity,
    educationalSystem: EducationalSystemEntity,
  ): boolean {
    const target = this.normalizeText(item.targetGroup);
    if (!target) return false;

    const candidates = [educationalSystem.tuitions].map((value) => this.normalizeText(value));

    return candidates.some((candidate) => candidate && (candidate.includes(target) || target.includes(candidate)));
  }

  private getStudentCategories(educationalSystems: EducationalSystemEntity[]): string[] {
    const categories = educationalSystems
      .map((item) => item.studentCategory)
      .filter((item): item is string => Boolean(item));

    return [...new Set(categories)];
  }

  private uniqueEducationalSystemTuitions(educationalSystems: EducationalSystemEntity[]): EducationalSystemEntity[] {
    const map = new Map<string, EducationalSystemEntity>();
    for (const educationalSystem of educationalSystems) {
      const key = this.normalizeText(educationalSystem.tuitions);
      if (!map.has(key)) {
        map.set(key, educationalSystem);
      }
    }
    return Array.from(map.values());
  }

  private isSameEducationalSystemTuition(
    source: EducationalSystemEntity | null | undefined,
    target: EducationalSystemEntity,
  ): boolean {
    if (!source) return false;
    return this.normalizeText(source.tuitions) === this.normalizeText(target.tuitions);
  }

  private educationalSystemCategory(educationalSystem?: EducationalSystemEntity | null): string {
    return educationalSystem?.studentCategory || '';
  }

  private educationalSystemTuitionLabel(educationalSystem: EducationalSystemEntity): string {
    return educationalSystem.tuitions || '';
  }

  private normalizeText(value?: string | null): string {
    return (value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  private formatDate(value?: Date | null): string {
    if (!value) return '';
    const date = new Date(value);
    const day = `${date.getDate()}`.padStart(2, '0');
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    return `${day}/${month}/${date.getFullYear()}`;
  }

  private formatNumber(value?: string | number | null): string {
    const numberValue = Number(value);
    if (!Number.isFinite(numberValue) || numberValue === 0) return '';
    return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(numberValue);
  }
}
