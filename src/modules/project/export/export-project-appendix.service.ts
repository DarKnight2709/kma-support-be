import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import {
  ContractNumberEntity,
  ContractNumberType,
} from 'src/database/entities/contract-number.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { EducationLevels } from 'src/shared/enums/education-levels.enum';
import { Tuitions } from 'src/shared/enums/tuitions.enum';
import { DataSource, In, IsNull, Not } from 'typeorm';
import { ExportProjectAppendixDto } from '../project.dto';

interface ProjectContractData {
  stt: number;
  lecturerName: string;
  lecturerCode: string;
  topicName: string;
  studentName: string;
  hours: number;
  startDate: string;
  endDate: string;
  location: string;
  academicTitle: string;
  salaryCoefficient: number;
  lectureInvitationMoney: number; // Mức thanh toán từ database
  payment: number; // Thành tiền
  tax: number;
  total: number;
  contractNumber?: number;
  liquidationNumber?: number;
  contractFirstCharacter?: string;
  contractLastCharacter?: string;
  liquidationFirstCharacter?: string;
  liquidationLastCharacter?: string;
  projectBatch: number;
  educationalLevel: string;
  educationalSystemId: string;
  academicCredentialId: string;
}

@Injectable()
export class ExportProjectAppendixService {
  private readonly TAX_RATE = 0.1;
  private readonly SHEET_NAME_MAX_LENGTH = 31;
  private readonly FILENAME_MAX_LENGTH = 50;

  // Column widths matching template: STT, Họ tên GV, Tên đồ án, Sinh viên thực hiện, Số tiết, Thời gian, Địa chỉ, Học vị, HS lương, Mức thanh toán, Thành tiền, Trừ thuế, Còn lại
  private readonly COLUMN_WIDTHS = [
    5, 20, 35, 20, 10, 20, 35, 8, 8, 12, 15, 15, 15,
  ];
  private readonly HEADERS = [
    'STT',
    'Họ tên giảng viên',
    'Tên đồ án',
    'Sinh viên thực hiện',
    'Số tiết',
    'Thời gian thực hiện',
    'Địa chỉ',
    'Học vị',
    'HS lương',
    'Mức thanh toán',
    'Thành tiền',
    'Trừ thuế TNCN 10%',
    'Còn lại',
  ];

  constructor(private readonly dataSource: DataSource) {}

  async exportProjectContract(
    dto: ExportProjectAppendixDto,
  ): Promise<{ buffer: Buffer; filename: string }> {
    try {
      const projects = await this.getProjectsData(dto);
      this.validateProjects(projects);

      // Fetch lecture invitation money rates
      const lectureInvitationMoneys =
        await this.fetchLectureInvitationMoneys(projects);

      const lecturerGroups = this.groupByLecturer(
        projects,
        lectureInvitationMoneys,
        dto.visitingLecturerId,
      );
      const workbook = this.createWorkbook(lecturerGroups, dto);

      const buffer = await workbook.xlsx.writeBuffer();
      const filename = this.generateFilename(dto, projects);

      return { buffer: Buffer.from(buffer), filename };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException(
        'Không thể tạo file export. Vui lòng thử lại sau.',
      );
    }
  }

  private createWorkbook(
    lecturerGroups: Map<string, ProjectContractData[]>,
    dto: ExportProjectAppendixDto,
  ): ExcelJS.Workbook {
    const workbook = new ExcelJS.Workbook();

    // Create summary sheet
    this.createSummarySheet(workbook, lecturerGroups, dto);

    // Create individual lecturer sheets
    this.createLecturerSheets(workbook, lecturerGroups, dto);

    return workbook;
  }

  private createSummarySheet(
    workbook: ExcelJS.Workbook,
    lecturerGroups: Map<string, ProjectContractData[]>,
    dto: ExportProjectAppendixDto,
  ): void {
    const summarySheet = workbook.addWorksheet('Tổng hợp');
    this.setupSummaryHeader(summarySheet);

    const lastRow = this.addAllLecturerData(
      summarySheet,
      lecturerGroups,
      dto,
      false,
    );
    const allContracts = Array.from(lecturerGroups.values()).flat();
    this.addTotalRow(summarySheet, lastRow + 1, allContracts);
  }

  private createLecturerSheets(
    workbook: ExcelJS.Workbook,
    lecturerGroups: Map<string, ProjectContractData[]>,
    dto: ExportProjectAppendixDto,
  ): void {
    lecturerGroups.forEach((contracts, lecturerName) => {
      const [day, month, year] = contracts[0].startDate.split('/');
      const contractNumberFormatted = this.formatContractNumber(
        contracts[0].contractFirstCharacter,
        contracts[0].contractNumber,
        contracts[0].contractLastCharacter,
      );
      const liquidationNumberFormatted = this.formatContractNumber(
        contracts[0].liquidationFirstCharacter,
        contracts[0].liquidationNumber,
        contracts[0].liquidationLastCharacter,
      );

      const sheetConfigs = [
        {
          suffix: '_1',
          title: `Hợp đồng số: ${contractNumberFormatted} ngày ${day || ''} tháng ${month || ''} năm ${year || ''}`,
        },
        {
          suffix: '_2',
          title: `Kèm theo biên bản nghiệm thu Hợp đồng số: ${liquidationNumberFormatted} ngày ${day || ''} tháng ${month || ''} năm ${year || ''}`,
        },
      ];
      // Sheet name format: {tên} - {mã}
      const lecturerCode = contracts[0].lecturerCode || '';
      const sheetName = lecturerCode
        ? `${lecturerName} - ${lecturerCode}`
        : lecturerName;

      sheetConfigs.forEach(({ suffix, title }) => {
        // Sanitize sheet name with suffix, ensuring total length <= 31
        const fullSheetName = `${sheetName}${suffix}`;
        const sanitizedName = this.sanitizeSheetName(fullSheetName);
        const sheet = workbook.addWorksheet(sanitizedName);
        this.setupIndividualLecturerSheet(
          sheet,
          contracts,
          lecturerName,
          title,
          dto,
        );
      });
    });
  }

  private setupIndividualLecturerSheet(
    sheet: ExcelJS.Worksheet,
    contracts: ProjectContractData[],
    lecturerName: string,
    title: string,
    dto: ExportProjectAppendixDto,
  ): void {
    this.setupIndividualHeader(sheet, title);

    const individualGroup = new Map([[lecturerName, contracts]]);
    const lastRow = this.addAllLecturerData(sheet, individualGroup, dto, true);

    this.addTotalRow(sheet, lastRow + 1, contracts);
    this.addNote(sheet, lastRow + 3, contracts);
  }

  private async getProjectsData(
    dto: ExportProjectAppendixDto,
  ): Promise<ProjectEntity[]> {
    try {
      const whereConditions = this.buildWhereConditions(dto);
      const projects = await this.fetchProjects(whereConditions);

      if (!projects?.length) return [];

      // Enrich với contract numbers
      const enrichedProjects = await this.enrichWithContractNumbers(
        projects,
        dto,
      );

      return enrichedProjects;
    } catch (error) {
      console.error('Error getting projects data:', error);
      throw new InternalServerErrorException(
        'Không thể lấy dữ liệu từ database',
      );
    }
  }

  private async enrichWithContractNumbers(
    projects: ProjectEntity[],
    dto: ExportProjectAppendixDto,
  ): Promise<ProjectEntity[]> {
    const contractNumbers = await this.fetchContractNumbers(
      dto.projectBatch,
      dto.educationalSystemId,
      dto.academicYearId,
      dto.facultyDepartmentId,
    );

    const contractNumbersMap = new Map(
      contractNumbers.map((contract) => {
        return [contract.visitingLecturerId, contract];
      }),
    );
    return projects.map((project) => {
      this.attachContractNumbers(
        project.firstVisitingLecturer,
        contractNumbersMap,
      );
      this.attachContractNumbers(
        project.secondVisitingLecturer,
        contractNumbersMap,
      );
      return project;
    });
  }

  private async fetchContractNumbers(
    projectBatch: number,
    educationalSystemId: string | undefined,
    academicYearId: string,
    facultyDepartmentId?: string,
  ): Promise<ContractNumberEntity[]> {
    const whereConditions: any = {
      projectBatch,
      academicYearId,
    };

    if (educationalSystemId) {
      whereConditions.educationalSystemId = educationalSystemId;
    }

    if (facultyDepartmentId) {
      whereConditions.facultyDepartmentId = facultyDepartmentId;
    }

    whereConditions.type = ContractNumberType.PROJECT;

    return this.dataSource.getRepository(ContractNumberEntity).find({
      where: whereConditions,
      select: [
        'id',
        'contractNumber',
        'liquidationNumber',
        'firstCharacter',
        'lastCharacter',
        'visitingLecturerId',
      ],
    });
  }

  private attachContractNumbers(
    lecturer: any,
    contractNumbersMap: Map<string, ContractNumberEntity>,
  ): void {
    if (!lecturer?.facultyDepartment?.id) return;

    const contractNumber = contractNumbersMap.get(lecturer.id);
    if (contractNumber) {
      lecturer.contractNumber = contractNumber.contractNumber;
      lecturer.liquidationNumber = contractNumber.liquidationNumber;
      lecturer.contractFirstCharacter = contractNumber.firstCharacter || '';
      lecturer.contractLastCharacter = contractNumber.lastCharacter || '';
      lecturer.liquidationFirstCharacter = contractNumber.firstCharacter || '';
      lecturer.liquidationLastCharacter = contractNumber.lastCharacter || '';
    }
  }

  private buildWhereConditions(dto: ExportProjectAppendixDto): any[] {
    const baseConditions = {
      isPublished: true,
      projectBatch: dto.projectBatch,
      academicYearId: dto.academicYearId,
    };

    const firstLecturerCondition = {
      ...baseConditions,
      isFirstVisitingLecturer: true,
      firstVisitingLecturer: { id: Not(IsNull()) },
      ...(dto.educationalSystemId && {
        educationalSystemId: dto.educationalSystemId,
      }),
      ...(dto.facultyDepartmentId && {
        firstVisitingLecturer: {
          facultyDepartmentId: dto.facultyDepartmentId,
          id: Not(IsNull()),
        },
      }),
      ...(dto.visitingLecturerId && {
        firstVisitingLecturer: {
          id: dto.visitingLecturerId,
        },
      }),
    };

    const secondLecturerCondition = {
      ...baseConditions,
      isSecondVisitingLecturer: true,
      secondVisitingLecturer: { id: Not(IsNull()) },
      ...(dto.educationalSystemId && {
        educationalSystemId: dto.educationalSystemId,
      }),
      ...(dto.facultyDepartmentId && {
        secondVisitingLecturer: {
          facultyDepartmentId: dto.facultyDepartmentId,
          id: Not(IsNull()),
        },
      }),
      ...(dto.visitingLecturerId && {
        secondVisitingLecturer: {
          id: dto.visitingLecturerId,
        },
      }),
    };

    return [firstLecturerCondition, secondLecturerCondition];
  }

  private async fetchProjects(
    whereConditions: any[],
  ): Promise<ProjectEntity[]> {
    return this.dataSource.getRepository(ProjectEntity).find({
      where: whereConditions,
      relations: {
        firstVisitingLecturer: {
          academicCredential: true,
          facultyDepartment: true,
        },
        secondVisitingLecturer: {
          academicCredential: true,
          facultyDepartment: true,
        },
        educationalSystem: true,
        academicYear: true,
        facultyDepartment: true,
      },
      select: this.getProjectSelectFields(),
    });
  }

  private getProjectSelectFields() {
    return {
      id: true,
      studentName: true,
      studentCode: true,
      topicName: true,
      projectBatch: true,
      startDate: true,
      endDate: true,
      isFirstVisitingLecturer: true,
      isSecondVisitingLecturer: true,
      firstLecturerId: true,
      secondLecturerId: true,
      firstVisitingLecturerId: true,
      secondVisitingLecturerId: true,
      firstVisitingLecturer: {
        id: true,
        fullName: true,
        code: true,
        salaryCoefficient: true,
        currentAddress: true,
        academicCredential: { id: true, name: true },
        facultyDepartment: { id: true, name: true },
      },
      secondVisitingLecturer: {
        id: true,
        fullName: true,
        code: true,
        salaryCoefficient: true,
        currentAddress: true,
        academicCredential: { id: true, name: true },
        facultyDepartment: { id: true, name: true },
      },
      educationalSystem: {
        id: true,
        educationLevels: true,
        tuitions: true,
      },
      academicYear: {
        id: true,
        yearCode: true,
      },
      facultyDepartment: {
        id: true,
        name: true,
      },
    };
  }

  private validateProjects(projects: ProjectEntity[]): void {
    if (!projects?.length) {
      throw new NotFoundException(
        'Không tìm thấy đồ án nào phù hợp với điều kiện',
      );
    }
  }

  /**
   * Fetch lecture invitation money rates for all projects
   */
  private async fetchLectureInvitationMoneys(
    projects: ProjectEntity[],
  ): Promise<LectureInvitationMoneyEntity[]> {
    // Extract unique educational system IDs and academic credential IDs
    const educationalSystemIds = new Set<string>();

    projects.forEach((project) => {
      if (project.educationalSystem?.id) {
        educationalSystemIds.add(project.educationalSystem.id);
      }
    });

    if (educationalSystemIds.size === 0) {
      return [];
    }

    return this.dataSource.getRepository(LectureInvitationMoneyEntity).find({
      where: {
        educationalSystemId: In(Array.from(educationalSystemIds)),
      },
    });
  }

  /**
   * Group projects by visiting lecturer
   */
  private groupByLecturer(
    projects: ProjectEntity[],
    lectureInvitationMoneys: LectureInvitationMoneyEntity[],
    visitingLecturerId?: string,
  ): Map<string, ProjectContractData[]> {
    const grouped = new Map<string, ProjectContractData[]>();
    let sttCounter = 1;

    const moneyMap = new Map<string, LectureInvitationMoneyEntity>();
    lectureInvitationMoneys.forEach((money) => {
      const key = money.educationalSystemId;
      moneyMap.set(key, money);
    });

    projects.forEach((project) => {
      // Process first visiting lecturer
      if (project.isFirstVisitingLecturer && project.firstVisitingLecturer) {
        const lecturer = project.firstVisitingLecturer;
        const lecturerName = lecturer.fullName;

        if (!grouped.has(lecturerName)) {
          grouped.set(lecturerName, []);
        }

        const contractData = this.mapProjectToContractData(
          project,
          lecturer,
          sttCounter++,
          true, // isFirst
          moneyMap,
        );
        grouped.get(lecturerName)!.push(contractData);
      }

      // Process second visiting lecturer
      if (project.isSecondVisitingLecturer && project.secondVisitingLecturer) {
        const lecturer = project.secondVisitingLecturer;
        const lecturerName = lecturer.fullName;

        if (!grouped.has(lecturerName)) {
          grouped.set(lecturerName, []);
        }

        const contractData = this.mapProjectToContractData(
          project,
          lecturer,
          sttCounter++,
          false, // isSecond
          moneyMap,
        );
        grouped.get(lecturerName)!.push(contractData);
      }
    });

    return grouped;
  }

  private mapProjectToContractData(
    project: ProjectEntity,
    lecturer: any,
    stt: number,
    isFirst: boolean,
    moneyMap: Map<string, LectureInvitationMoneyEntity>,
  ): ProjectContractData {
    // Calculate base hours based on educational system
    const baseHours = this.getProjectStandardHours(project.educationalSystem);

    // Check if project has 2 instructors
    const hasSecondInstructor =
      (project.firstLecturerId || project.firstVisitingLecturerId) &&
      (project.secondLecturerId || project.secondVisitingLecturerId);

    // Calculate this lecturer's hours with proper rounding
    // Quy tắc: GVHD 1 nhận 60%, làm tròn, sau đó GVHD 2 = tổng - phần đã làm tròn của GVHD 1
    let lecturerHours = baseHours;
    if (hasSecondInstructor) {
      // Tính 60% cho giảng viên 1 và làm tròn
      const firstHours = Math.round(baseHours * 0.6);
      // Giảng viên 2 = tổng - phần đã làm tròn của giảng viên 1
      const secondHours = baseHours - firstHours;
      lecturerHours = isFirst ? firstHours : secondHours;
    }

    // Get lecture invitation money from database based on educational system and academic credential
    const educationalSystemId = project.educationalSystem?.id || '';
    const moneyKey = educationalSystemId;
    const lectureInvitationMoneyEntity = moneyMap.get(moneyKey);
    const lectureInvitationMoney = lectureInvitationMoneyEntity
      ? Number(lectureInvitationMoneyEntity.money)
      : 0;

    // Calculate payment: Số tiết * Mức thanh toán
    const payment = lecturerHours * lectureInvitationMoney;
    const tax = payment * this.TAX_RATE;
    const total = payment - tax;

    return {
      stt,
      lecturerName: lecturer.fullName,
      lecturerCode: lecturer.code || '',
      topicName: project.topicName,
      studentName: project.studentName,
      hours: lecturerHours,
      startDate: this.formatDate(project.startDate),
      endDate: this.formatDate(project.endDate),
      location: lecturer.currentAddress || '',
      academicTitle: lecturer.academicCredential?.name || '',
      salaryCoefficient: lecturer.salaryCoefficient || 1,
      lectureInvitationMoney,
      payment,
      tax,
      total,
      contractNumber: lecturer.contractNumber,
      liquidationNumber: lecturer.liquidationNumber,
      contractFirstCharacter: lecturer.contractFirstCharacter,
      contractLastCharacter: lecturer.contractLastCharacter,
      liquidationFirstCharacter: lecturer.liquidationFirstCharacter,
      liquidationLastCharacter: lecturer.liquidationLastCharacter,
      projectBatch: project.projectBatch,
      educationalLevel: project.educationalSystem?.educationLevels || '',
      educationalSystemId,
      academicCredentialId: lecturer.academicCredential?.id || '',
    };
  }

  /**
   * Get project standard hours based on educational system
   * Đại học: 25 tiết, Cao học: 35 tiết
   */
  private getProjectStandardHours(educationalSystem: any): number {
    if (!educationalSystem) {
      return 25; // Default to Đại học
    }

    const level = educationalSystem.educationLevels;
    const tuitions = educationalSystem.tuitions;
    if (
      level === EducationLevels.Project &&
      tuitions === Tuitions.GraduateSchool
    ) {
      return 35;
    }

    return 25; // Default to Đại học
  }

  private formatDate(date: Date | string): string {
    if (!date) return '';
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }

  private formatContractNumber(
    firstChar: string | undefined,
    number: number | undefined,
    lastChar: string | undefined,
  ): string {
    if (!number) return '';
    const parts: string[] = [];
    if (firstChar) parts.push(firstChar);
    parts.push(String(number).padStart(3, '0'));
    if (lastChar) parts.push(lastChar);
    return parts.join('');
  }

  private sanitizeSheetName(name: string): string {
    // Remove invalid characters
    let sanitized = name.replace(/[:\\\\/?*[\]]/g, '_');

    // If name ends with _1 or _2, preserve the suffix
    const hasSuffix = sanitized.endsWith('_1') || sanitized.endsWith('_2');
    const suffix = hasSuffix ? sanitized.slice(-2) : '';
    const baseName = hasSuffix ? sanitized.slice(0, -2) : sanitized;

    // Truncate base name to fit within limit (reserving space for suffix)
    const maxBaseLength = hasSuffix
      ? this.SHEET_NAME_MAX_LENGTH - suffix.length
      : this.SHEET_NAME_MAX_LENGTH;

    if (baseName.length > maxBaseLength) {
      sanitized = baseName.substring(0, maxBaseLength - 3) + '...' + suffix;
    } else {
      sanitized = baseName + suffix;
    }

    return sanitized;
  }

  private generateFilename(
    dto: ExportProjectAppendixDto,
    projects: ProjectEntity[],
  ): string {
    const academicYear = projects[0]?.academicYear?.yearCode || 'unknown';
    const batch = dto.projectBatch;
    const timestamp = new Date().getTime();

    let filename = `PhuLuc_HopDong_DoAn_${academicYear}_Dot${batch}_${timestamp}.xlsx`;

    if (filename.length > this.FILENAME_MAX_LENGTH) {
      filename =
        filename.substring(0, this.FILENAME_MAX_LENGTH - 8) +
        `_${timestamp}.xlsx`;
    }

    return filename;
  }

  // Excel formatting methods
  private setupSummaryHeader(worksheet: ExcelJS.Worksheet): void {
    this.addInstitutionHeader(worksheet, 1, 2);
    this.addAppendixTitle(worksheet, 4);
    this.addUnitLabel(worksheet, 6);
    this.addTableHeaders(worksheet, 7);
  }

  private setupIndividualHeader(
    worksheet: ExcelJS.Worksheet,
    title: string,
  ): void {
    this.addInstitutionHeader(worksheet, 1, 2);
    this.addAppendixTitle(worksheet, 4);
    this.addCustomTitle(worksheet, 5, title);
    this.addUnitLabel(worksheet, 7);
    this.addTableHeaders(worksheet, 8);
  }

  private addInstitutionHeader(
    worksheet: ExcelJS.Worksheet,
    row1: number,
    row2: number,
  ): void {
    this.mergeCellsAndStyle(worksheet, `A${row1}:M${row1}`, {
      value: 'Ban Cơ yếu Chính phủ',
      alignment: { horizontal: 'center', vertical: 'middle' },
      font: { bold: true, size: 16, name: 'Times New Roman' },
    });

    this.mergeCellsAndStyle(worksheet, `A${row2}:M${row2}`, {
      value: 'Học Viện Kỹ thuật Mật Mã',
      alignment: { horizontal: 'center', vertical: 'middle' },
      font: { bold: true, size: 16, name: 'Times New Roman' },
    });

    worksheet.addRow([]);
  }

  private addAppendixTitle(worksheet: ExcelJS.Worksheet, rowNum: number): void {
    this.mergeCellsAndStyle(worksheet, `A${rowNum}:M${rowNum}`, {
      value: 'Phụ lục',
      alignment: { horizontal: 'center', vertical: 'middle' },
      font: { bold: true, size: 20, name: 'Times New Roman' },
    });
  }

  private addCustomTitle(
    worksheet: ExcelJS.Worksheet,
    rowNum: number,
    title: string,
  ): void {
    this.mergeCellsAndStyle(worksheet, `A${rowNum}:M${rowNum}`, {
      value: title,
      alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
      font: { bold: true, size: 16, name: 'Times New Roman' },
    });

    worksheet.addRow([]);
  }

  private addUnitLabel(worksheet: ExcelJS.Worksheet, rowNum: number): void {
    worksheet.mergeCells(`A${rowNum}:I${rowNum}`);
    worksheet.mergeCells(`J${rowNum}:M${rowNum}`);

    const cell = worksheet.getCell(`J${rowNum}`);
    cell.value = 'Đơn vị tính: Đồng';
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
    };
    cell.font = { italic: true, name: 'Times New Roman' };
  }

  private addTableHeaders(worksheet: ExcelJS.Worksheet, rowNum: number): void {
    const headerRow = worksheet.getRow(rowNum);

    this.HEADERS.forEach((header, index) => {
      const cell = headerRow.getCell(index + 1);
      this.styleHeaderCell(cell, header);
    });

    worksheet.columns = this.COLUMN_WIDTHS.map((width) => ({ width }));
    worksheet.getRow(rowNum).height = 30;
  }

  private styleHeaderCell(cell: ExcelJS.Cell, value: string): void {
    cell.value = value;
    cell.font = { bold: true, size: 11, name: 'Times New Roman' };
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFD9D9D9' },
    };
    this.applyBorders(cell);
  }

  private mergeCellsAndStyle(
    worksheet: ExcelJS.Worksheet,
    range: string,
    style: any,
  ): void {
    worksheet.mergeCells(range);
    const cell = worksheet.getCell(range.split(':')[0]);
    Object.assign(cell, style);
  }

  private applyBorders(cell: ExcelJS.Cell): void {
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
  }

  private addAllLecturerData(
    worksheet: ExcelJS.Worksheet,
    lecturerGroups: Map<string, ProjectContractData[]>,
    dto: ExportProjectAppendixDto,
    isIndividualSheet: boolean,
  ): number {
    try {
      let currentRow = isIndividualSheet ? 9 : 8;
      let rowIndex = 1;

      lecturerGroups.forEach((contracts) => {
        contracts.forEach((contract) => {
          this.addContractRow(worksheet, currentRow, contract, rowIndex++, dto);
          currentRow++;
        });
      });

      return currentRow - 1;
    } catch (error) {
      console.error('Error adding lecturer data:', error);
      throw new InternalServerErrorException(
        'Không thể thêm dữ liệu giảng viên vào worksheet',
      );
    }
  }

  private addContractRow(
    worksheet: ExcelJS.Worksheet,
    rowNum: number,
    contract: ProjectContractData,
    rowIndex: number,
    dto: ExportProjectAppendixDto,
  ): void {
    const row = worksheet.getRow(rowNum);

    const values = [
      rowIndex,
      contract.lecturerName,
      contract.topicName,
      contract.studentName,
      contract.hours,
      `${contract.startDate} - ${contract.endDate}`,
      contract.location,
      contract.academicTitle,
      contract.salaryCoefficient,
      contract.lectureInvitationMoney,
      contract.payment,
      contract.tax,
      contract.total,
    ];

    values.forEach((value, index) => {
      row.getCell(index + 1).value = value;
    });

    this.styleDataRow(row);
  }

  private styleDataRow(row: ExcelJS.Row): void {
    // Center alignment for specific columns
    [1, 5, 8, 9, 10].forEach((col) => {
      row.getCell(col).alignment = {
        horizontal: 'center',
        vertical: 'middle',
      };
    });

    // Number formatting for hours column (column 5)
    row.getCell(5).numFmt = '0.00';

    // Number formatting for currency columns
    [10, 11, 12, 13].forEach((col) => {
      const cell = row.getCell(col);
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    });

    // Apply borders and font to all cells
    for (let i = 1; i <= 13; i++) {
      const cell = row.getCell(i);
      this.applyBorders(cell);
      cell.font = { size: 11, name: 'Times New Roman' };
    }
  }

  private addTotalRow(
    worksheet: ExcelJS.Worksheet,
    rowNumber: number,
    contracts: ProjectContractData[],
  ): void {
    try {
      const totalRow = worksheet.getRow(rowNumber);

      worksheet.mergeCells(`A${rowNumber}:B${rowNumber}`);
      const totalCell = totalRow.getCell(1);
      totalCell.value = 'Tổng cộng';
      totalCell.alignment = { horizontal: 'center', vertical: 'middle' };
      totalCell.font = { bold: true, name: 'Times New Roman' };

      const totals = this.calculateTotals(contracts);

      totalRow.getCell(5).value = totals.hours;
      totalRow.getCell(11).value = totals.payment;
      totalRow.getCell(12).value = totals.tax;
      totalRow.getCell(13).value = totals.total;

      this.styleTotalRow(totalRow);
    } catch (error) {
      console.error('Error adding total row:', error);
      throw new InternalServerErrorException('Không thể thêm dòng tổng cộng');
    }
  }

  private calculateTotals(contracts: ProjectContractData[]) {
    return contracts.reduce(
      (acc, contract) => ({
        hours: acc.hours + contract.hours,
        payment: acc.payment + contract.payment,
        tax: acc.tax + contract.tax,
        total: acc.total + contract.total,
      }),
      { hours: 0, payment: 0, tax: 0, total: 0 },
    );
  }

  private styleTotalRow(totalRow: ExcelJS.Row): void {
    totalRow.getCell(5).numFmt = '0.00';
    totalRow.getCell(5).alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };
    totalRow.getCell(5).font = { bold: true, name: 'Times New Roman' };

    [11, 12, 13].forEach((col) => {
      const cell = totalRow.getCell(col);
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.font = { bold: true, name: 'Times New Roman' };
    });

    for (let i = 1; i <= 13; i++) {
      this.applyBorders(totalRow.getCell(i));
    }
  }

  private addNote(
    worksheet: ExcelJS.Worksheet,
    rowNumber: number,
    contracts: ProjectContractData[],
  ): void {
    try {
      worksheet.mergeCells(`A${rowNumber}:M${rowNumber}`);
      const noteCell = worksheet.getCell(`A${rowNumber}`);

      const totalRemaining = contracts.reduce((sum, c) => sum + c.total, 0);
      const roundedTotal = Math.round(totalRemaining);
      const amountInWords = this.numberToVietnameseWords(roundedTotal);

      noteCell.value = `Bằng chữ: ${amountInWords}`;
      noteCell.alignment = { horizontal: 'left', vertical: 'middle' };
      noteCell.font = { italic: true, size: 10, name: 'Times New Roman' };
    } catch (error) {
      console.error('Error adding note:', error);
      throw new InternalServerErrorException('Không thể thêm ghi chú');
    }
  }

  private numberToVietnameseWords(num: number): string {
    try {
      if (num === 0) return 'Không đồng';

      const units = [
        '',
        'một',
        'hai',
        'ba',
        'bốn',
        'năm',
        'sáu',
        'bảy',
        'tám',
        'chín',
      ];
      const tens = [
        '',
        'mười',
        'hai mươi',
        'ba mươi',
        'bốn mươi',
        'năm mươi',
        'sáu mươi',
        'bảy mươi',
        'tám mươi',
        'chín mươi',
      ];
      const scales = ['', 'nghìn', 'triệu', 'tỷ'];

      const readGroup = (n: number): string => {
        let result = '';
        const hundred = Math.floor(n / 100);
        const ten = Math.floor((n % 100) / 10);
        const unit = n % 10;

        if (hundred > 0) {
          result += units[hundred] + ' trăm';
          if (ten === 0 && unit > 0) result += ' lẻ';
        }

        if (ten > 1) {
          result += (result ? ' ' : '') + tens[ten];
          if (unit === 1) result += ' mốt';
          else if (unit === 5 && ten > 0) result += ' lăm';
          else if (unit > 0) result += ' ' + units[unit];
        } else if (ten === 1) {
          result += (result ? ' ' : '') + 'mười';
          if (unit === 5) result += ' lăm';
          else if (unit > 0) result += ' ' + units[unit];
        } else if (unit > 0) {
          result += (result ? ' ' : '') + units[unit];
        }

        return result.trim();
      };

      let result = '';
      let scaleIndex = 0;
      let absNum = Math.abs(Math.floor(num));

      while (absNum > 0) {
        const group = absNum % 1000;
        if (group > 0) {
          const groupText = readGroup(group);
          const scale = scales[scaleIndex] || '';
          result =
            groupText +
            (scale ? ' ' + scale : '') +
            (result ? ' ' + result : '');
        }
        absNum = Math.floor(absNum / 1000);
        scaleIndex++;
      }

      result = result.charAt(0).toUpperCase() + result.slice(1);
      return result + ' đồng';
    } catch (error) {
      console.error('Error converting number to Vietnamese words:', error);
      return 'Không xác định';
    }
  }
}
