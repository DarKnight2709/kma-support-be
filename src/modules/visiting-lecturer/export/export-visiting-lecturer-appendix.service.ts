import {
  ForbiddenException,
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
import { StandardEntity } from 'src/database/entities/standard.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { DataSource, FindOptionsWhere, In, IsNull, Not } from 'typeorm';
import { ExportVisitingLecturerAppendixDto } from '../visiting-lecturer.dto';

interface LecturerContractData {
  stt: number;
  lecturerName: string;
  subject: string;
  className: string;
  hours: number;
  startDate: string;
  endDate: string;
  studentCount: number;
  location: string;
  standardHours: number;
  crowdCoefficient: number;
  overtimeCoefficient: number;
  payment: number;
  tax: number;
  total: number;
  academicTitle: string;
  salaryCoefficient: number;
  hourlyRate: number;
  contractNumber?: number;
  liquidationNumber?: number;
  contractFirstCharacter?: string;
  contractLastCharacter?: string;
  liquidationFirstCharacter?: string;
  liquidationLastCharacter?: string;
}

@Injectable()
export class ExportVisitingLecturerAppendixService {
  private readonly HOURLY_RATE = 100000;
  private readonly TAX_RATE = 0.1;
  private readonly SHEET_NAME_MAX_LENGTH = 31;
  private readonly FILENAME_MAX_LENGTH = 50;

  private readonly COLUMN_WIDTHS = [
    5, 20, 25, 20, 10, 20, 8, 35, 8, 8, 10, 15, 15, 15,
  ];
  private readonly HEADERS = [
    'STT',
    'Họ tên giảng viên',
    'Tên học phần',
    'Tên lớp',
    'Số tiết',
    'Thời gian thực hiện',
    'Học kỳ',
    'Địa chỉ',
    'Học vị',
    'HS lương',
    'Mức thanh toán',
    'Thành tiền',
    'Trừ thuế TNCN 10%',
    'Còn lại',
  ];

  constructor(private readonly dataSource: DataSource) {}

  async exportVisitingLecturerContract(
    dto: ExportVisitingLecturerAppendixDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<{ buffer: Buffer; filename: string }> {
    if (
      dto.facultyDepartmentId &&
      !isAdmin &&
      !permission.scope.includes(dto.facultyDepartmentId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền xuất phụ lục hợp đồng giảng viên mời ở khoa này',
      );
    }

    try {
      const standards = await this.getStandardsData(dto, permission, isAdmin);
      this.validateStandards(standards);

      const lecturerGroups = this.groupByLecturer(standards);
      const workbook = this.createWorkbook(lecturerGroups, dto);

      const buffer = await workbook.xlsx.writeBuffer();
      const filename = this.generateFilename(dto, standards);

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
    lecturerGroups: Map<string, LecturerContractData[]>,
    dto: ExportVisitingLecturerAppendixDto,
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
    lecturerGroups: Map<string, LecturerContractData[]>,
    dto: ExportVisitingLecturerAppendixDto,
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
    lecturerGroups: Map<string, LecturerContractData[]>,
    dto: ExportVisitingLecturerAppendixDto,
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
          title: `Hợp đồng số: ${contractNumberFormatted}/HĐ-ĐT ngày ${day || ''} tháng ${month || ''} năm ${year || ''}`,
        },
        {
          suffix: '_2',
          title: `Kèm theo biên bản nghiệm thu Hợp đồng số: ${liquidationNumberFormatted}/HĐNT-ĐT ngày ${day || ''} tháng ${month || ''} năm ${year || ''}`,
        },
      ];
      const sanitizedName = this.sanitizeSheetName(lecturerName);

      sheetConfigs.forEach(({ suffix, title }) => {
        const sheet = workbook.addWorksheet(`${sanitizedName}${suffix}`);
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
    contracts: LecturerContractData[],
    lecturerName: string,
    title: string,
    dto: ExportVisitingLecturerAppendixDto,
  ): void {
    this.setupIndividualHeader(sheet, title);

    const individualGroup = new Map([[lecturerName, contracts]]);
    const lastRow = this.addAllLecturerData(sheet, individualGroup, dto, true);

    this.addTotalRow(sheet, lastRow + 1, contracts);
    this.addNote(sheet, lastRow + 3, contracts);
  }

  private async getStandardsData(
    dto: ExportVisitingLecturerAppendixDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<StandardEntity[]> {
    try {
      const whereConditions = this.buildWhereConditions(
        dto,
        permission,
        isAdmin,
      );
      const standards = await this.fetchStandards(whereConditions);

      if (!standards?.length) return [];

      // Enrich với invitation money
      const enrichedStandards = await this.enrichWithInvitationMoney(
        standards,
        dto,
      );

      const result = await this.enrichWithContractNumbers(
        enrichedStandards,
        dto,
      );

      // Enrich với contract numbers
      return result;
    } catch (error) {
      console.error('Error getting standards data:', error);
      throw new InternalServerErrorException(
        'Không thể lấy dữ liệu từ database',
      );
    }
  }

  private async enrichWithContractNumbers(
    standards: StandardEntity[],
    dto: ExportVisitingLecturerAppendixDto,
  ): Promise<StandardEntity[]> {
    const contractNumbers = await this.fetchContractNumbers(
      dto.semester,
      dto.educationalSystemId,
      dto.academicYearId,
      dto.facultyDepartmentId,
    );

    const contractNumbersMap = new Map(
      contractNumbers.map((contract) => {
        return [contract.visitingLecturerId, contract];
      }),
    );
    return standards.map((standard) => {
      this.attachContractNumbers(
        standard.firstVisitingLecturer,
        contractNumbersMap,
      );
      this.attachContractNumbers(
        standard.secondVisitingLecturer,
        contractNumbersMap,
      );
      return standard;
    });
  }

  private async fetchContractNumbers(
    semester: string,
    educationalSystemId: string | undefined,
    academicYearId: string,
    facultyDepartmentId?: string,
  ): Promise<ContractNumberEntity[]> {
    const whereConditions: any = {
      semester,
      academicYearId,
    };

    if (educationalSystemId) {
      whereConditions.educationalSystemId = educationalSystemId;
    }

    if (facultyDepartmentId) {
      whereConditions.facultyDepartmentId = facultyDepartmentId;
    }

    whereConditions.type = ContractNumberType.INVITATION;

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

  private buildWhereConditions(
    dto: ExportVisitingLecturerAppendixDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): FindOptionsWhere<StandardEntity>[] {
    const semesterValue = dto.semester;
    const baseConditions = {
      isOfficialStandard: true,
      semester: semesterValue,
      academicYearId: dto.academicYearId,
    };

    const firstLecturerCondition: FindOptionsWhere<StandardEntity> = {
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

    const secondLecturerCondition: FindOptionsWhere<StandardEntity> = {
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

    if (!isAdmin) {
      firstLecturerCondition.facultyDepartmentId = !dto.facultyDepartmentId
        ? In(permission.scope)
        : dto.facultyDepartmentId;
      secondLecturerCondition.facultyDepartmentId = !dto.facultyDepartmentId
        ? In(permission.scope)
        : dto.facultyDepartmentId;
    }
    return [firstLecturerCondition, secondLecturerCondition];
  }

  private async fetchStandards(
    whereConditions: FindOptionsWhere<StandardEntity>[],
  ): Promise<StandardEntity[]> {
    return this.dataSource.getRepository(StandardEntity).find({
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
        course: true,
      },
      select: this.getStandardSelectFields(),
    });
  }

  private getStandardSelectFields() {
    return {
      id: true,
      className: true,
      semester: true,
      actualHours: true,
      standardHours: true,
      crowdClassCoefficient: true,
      overtimeCoefficient: true,
      startDate: true,
      endDate: true,
      studentCount: true,
      isFirstVisitingLecturer: true,
      isSecondVisitingLecturer: true,
      firstVisitingLecturer: {
        id: true,
        fullName: true,
        salaryCoefficient: true,
        currentAddress: true,
        academicCredential: { id: true, name: true },
        facultyDepartment: { id: true, name: true },
      },
      secondVisitingLecturer: {
        id: true,
        fullName: true,
        salaryCoefficient: true,
        currentAddress: true,
        academicCredential: { id: true, name: true },
        facultyDepartment: { id: true, name: true },
      },
      academicYear: { id: true, yearCode: true },
      facultyDepartment: { id: true, name: true },
      course: { id: true, courseName: true, courseCode: true },
    };
  }

  private async enrichWithInvitationMoney(
    standards: StandardEntity[],
    dto: ExportVisitingLecturerAppendixDto,
  ): Promise<StandardEntity[]> {
    const credentialIds = this.extractCredentialIds(standards);
    const invitationMoneyRates = await this.fetchInvitationMoneyRates(
      dto.educationalSystemId,
      Array.from(credentialIds),
    );

    const ratesMap = new Map(
      invitationMoneyRates.map((rate) => [rate.academicCredentialId, rate]),
    );

    return standards.map((standard) => {
      const totalHours = parseFloat(String(standard.standardHours || 0)) || 0;
      // First lecturer: 70% làm tròn nếu có second lecturer, 100% nếu không
      const firstLecturerHours = standard.isSecondVisitingLecturer
        ? Math.round(totalHours * 0.7 * 100) / 100
        : totalHours;
      // Second lecturer: tổng trừ đi phần first đã làm tròn
      const secondLecturerHours = standard.isSecondVisitingLecturer
        ? Math.round((totalHours - firstLecturerHours) * 100) / 100
        : 0;

      this.attachInvitationMoneyAndHours(
        standard.firstVisitingLecturer,
        ratesMap,
        firstLecturerHours,
      );
      this.attachInvitationMoneyAndHours(
        standard.secondVisitingLecturer,
        ratesMap,
        secondLecturerHours,
      );
      return standard;
    });
  }

  private extractCredentialIds(standards: StandardEntity[]): Set<string> {
    const credentialIds = new Set<string>();

    standards.forEach((standard) => {
      const firstCredentialId =
        standard.firstVisitingLecturer?.academicCredential?.id;
      const secondCredentialId =
        standard.secondVisitingLecturer?.academicCredential?.id;

      if (firstCredentialId) credentialIds.add(firstCredentialId);
      if (secondCredentialId) credentialIds.add(secondCredentialId);
    });

    return credentialIds;
  }

  private async fetchInvitationMoneyRates(
    educationalSystemId: string | undefined,
    credentialIds: string[],
  ): Promise<LectureInvitationMoneyEntity[]> {
    return this.dataSource.getRepository(LectureInvitationMoneyEntity).find({
      where: {
        educationalSystemId,
        academicCredentialId: In(credentialIds),
      },
    });
  }

  private attachInvitationMoneyAndHours(
    lecturer: any,
    ratesMap: Map<string, LectureInvitationMoneyEntity>,
    calculatedHours: number,
  ): void {
    if (!lecturer?.academicCredential?.id) return;
    const rate = ratesMap.get(lecturer.academicCredential.id);
    if (rate) {
      lecturer.invitationMoney = rate;
      lecturer.calculatedStandardHours = calculatedHours;
    }
  }

  private validateStandards(standards: StandardEntity[]): void {
    if (!standards?.length) {
      throw new NotFoundException(
        'Không tìm thấy dữ liệu giảng viên mời phù hợp với điều kiện lọc',
      );
    }
  }

  private groupByLecturer(
    standards: StandardEntity[],
  ): Map<string, LecturerContractData[]> {
    try {
      const groups = new Map<string, LecturerContractData[]>();
      let globalIndex = 1;

      standards.forEach((standard) => {
        if (
          standard.isFirstVisitingLecturer &&
          standard.firstVisitingLecturer
        ) {
          this.addLecturerToGroup(
            groups,
            standard,
            standard.firstVisitingLecturer,
            globalIndex++,
          );
        }

        if (
          standard.isSecondVisitingLecturer &&
          standard.secondVisitingLecturer
        ) {
          this.addLecturerToGroup(
            groups,
            standard,
            standard.secondVisitingLecturer,
            globalIndex++,
          );
        }
      });

      return groups;
    } catch (error) {
      console.error('Error grouping by lecturer:', error);
      throw new InternalServerErrorException(
        'Không thể nhóm dữ liệu theo giảng viên',
      );
    }
  }

  private addLecturerToGroup(
    groups: Map<string, LecturerContractData[]>,
    standard: any,
    lecturer: any,
    stt: number,
  ): void {
    try {
      const lecturerName = lecturer.fullName;

      if (!groups.has(lecturerName)) {
        groups.set(lecturerName, []);
      }

      const contractData = this.createContractData(standard, lecturer, stt);
      groups.get(lecturerName)!.push(contractData);
    } catch (error) {
      console.error('Error adding to group:', error);
      throw new InternalServerErrorException(
        'Không thể xử lý dữ liệu giảng viên',
      );
    }
  }

  private createContractData(
    standard: any,
    lecturer: any,
    stt: number,
  ): LecturerContractData {
    const hourlyRate = lecturer.invitationMoney?.money || this.HOURLY_RATE;
    const standardHours = lecturer.calculatedStandardHours || 0;
    const salaryCoefficient = lecturer.salaryCoefficient || 1;

    const payment = standardHours * hourlyRate;
    const tax = payment * this.TAX_RATE;
    const total = payment - tax;

    return {
      stt,
      lecturerName: lecturer.fullName,
      subject: this.extractSubjectName(standard.className),
      className: standard.className,
      hours: standard.actualHours || 0,
      startDate: this.formatDate(standard.startDate),
      endDate: this.formatDate(standard.endDate),
      studentCount: standard.studentCount || 0,
      location: lecturer.currentAddress || '',
      standardHours,
      crowdCoefficient: parseFloat(standard.crowdClassCoefficient) || 1,
      overtimeCoefficient: parseFloat(standard.overtimeCoefficient) || 1,
      academicTitle: lecturer.academicCredential?.name || '',
      salaryCoefficient,
      hourlyRate,
      payment,
      tax,
      total,
      contractNumber: lecturer.contractNumber,
      liquidationNumber: lecturer.liquidationNumber,
      contractFirstCharacter: lecturer.contractFirstCharacter || '',
      contractLastCharacter: lecturer.contractLastCharacter || '',
      liquidationFirstCharacter: lecturer.liquidationFirstCharacter || '',
      liquidationLastCharacter: lecturer.liquidationLastCharacter || '',
    };
  }

  private setupSummaryHeader(worksheet: ExcelJS.Worksheet): void {
    this.addInstitutionHeader(worksheet, 1, 2);
    this.addAppendixTitle(worksheet, 4);
    this.addContractReferences(worksheet, 5, 6);
    this.addUnitLabel(worksheet, 8);
    this.addTableHeaders(worksheet, 9);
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
    this.mergeCellsAndStyle(worksheet, `A${row1}:N${row1}`, {
      value: 'Ban Cơ yếu Chính phủ',
      alignment: { horizontal: 'center', vertical: 'middle' },
      font: { bold: true, size: 16, name: 'Times New Roman' },
    });

    this.mergeCellsAndStyle(worksheet, `A${row2}:N${row2}`, {
      value: 'Học Viện Kỹ thuật Mật Mã',
      alignment: { horizontal: 'center', vertical: 'middle' },
      font: { bold: true, size: 16, name: 'Times New Roman' },
    });

    worksheet.addRow([]);
  }

  private addAppendixTitle(worksheet: ExcelJS.Worksheet, rowNum: number): void {
    this.mergeCellsAndStyle(worksheet, `A${rowNum}:N${rowNum}`, {
      value: 'Phụ lục',
      alignment: { horizontal: 'center', vertical: 'middle' },
      font: { bold: true, size: 20, name: 'Times New Roman' },
    });
  }

  private addContractReferences(
    worksheet: ExcelJS.Worksheet,
    row1: number,
    row2: number,
  ): void {
    this.mergeCellsAndStyle(worksheet, `A${row1}:N${row1}`, {
      value: 'Hợp đồng số:             /HĐ-ĐT',
      alignment: { horizontal: 'center', vertical: 'middle' },
      font: { bold: true, size: 16, name: 'Times New Roman' },
    });

    this.mergeCellsAndStyle(worksheet, `A${row2}:N${row2}`, {
      value: 'Kèm theo biên bản nghiệm thu Hợp đồng số:             /HĐNT-ĐT',
      alignment: { horizontal: 'center', vertical: 'middle' },
      font: { bold: true, size: 16, name: 'Times New Roman' },
    });

    worksheet.addRow([]);
  }

  private addCustomTitle(
    worksheet: ExcelJS.Worksheet,
    rowNum: number,
    title: string,
  ): void {
    this.mergeCellsAndStyle(worksheet, `A${rowNum}:N${rowNum}`, {
      value: title,
      alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
      font: { bold: true, size: 16, name: 'Times New Roman' },
    });

    worksheet.addRow([]);
  }

  private addUnitLabel(worksheet: ExcelJS.Worksheet, rowNum: number): void {
    worksheet.mergeCells(`A${rowNum}:I${rowNum}`);
    worksheet.mergeCells(`J${rowNum}:N${rowNum}`);

    const cell = worksheet.getCell(`J${rowNum}`);
    cell.value = 'Đơn vị tính: Đồng';
    cell.alignment = {
      horizontal: 'right',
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

  private addAllLecturerData(
    worksheet: ExcelJS.Worksheet,
    lecturerGroups: Map<string, LecturerContractData[]>,
    dto: ExportVisitingLecturerAppendixDto,
    isIndividualSheet: boolean,
  ): number {
    try {
      let currentRow = isIndividualSheet ? 9 : 10;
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
    contract: LecturerContractData,
    rowIndex: number,
    dto: ExportVisitingLecturerAppendixDto,
  ): void {
    const row = worksheet.getRow(rowNum);

    const values = [
      rowIndex,
      contract.lecturerName,
      this.extractSubjectName(contract.className),
      this.extractClassCode(contract.className),
      contract.standardHours,
      `${contract.startDate} - ${contract.endDate}`,
      dto.semester,
      contract.location,
      contract.academicTitle,
      contract.salaryCoefficient,
      contract.hourlyRate,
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
    [1, 5, 7, 9, 10].forEach((col) => {
      row.getCell(col).alignment = {
        horizontal: 'center',
        vertical: 'middle',
      };
    });

    // Number formatting for hours column (column 5)
    row.getCell(5).numFmt = '0.00';

    // Number formatting for currency columns
    [11, 12, 13, 14].forEach((col) => {
      const cell = row.getCell(col);
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    });

    // Apply borders and font to all cells
    for (let i = 1; i <= 14; i++) {
      const cell = row.getCell(i);
      this.applyBorders(cell);
      cell.font = { size: 11, name: 'Times New Roman' };
    }
  }

  private addTotalRow(
    worksheet: ExcelJS.Worksheet,
    rowNumber: number,
    contracts: LecturerContractData[],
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
      totalRow.getCell(12).value = totals.payment;
      totalRow.getCell(13).value = totals.tax;
      totalRow.getCell(14).value = totals.total;

      this.styleTotalRow(totalRow);
    } catch (error) {
      console.error('Error adding total row:', error);
      throw new InternalServerErrorException('Không thể thêm dòng tổng cộng');
    }
  }

  private calculateTotals(contracts: LecturerContractData[]) {
    return contracts.reduce(
      (acc, contract) => ({
        hours: acc.hours + contract.standardHours,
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
    totalRow.getCell(5).font = { bold: true };

    [12, 13, 14].forEach((col) => {
      const cell = totalRow.getCell(col);
      cell.numFmt = '#,##0';
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.font = { bold: true };
    });

    for (let i = 1; i <= 14; i++) {
      this.applyBorders(totalRow.getCell(i));
    }
  }

  private addNote(
    worksheet: ExcelJS.Worksheet,
    rowNumber: number,
    contracts: LecturerContractData[],
  ): void {
    try {
      worksheet.mergeCells(`A${rowNumber}:N${rowNumber}`);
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

  private applyBorders(cell: ExcelJS.Cell): void {
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
  }

  private generateFilename(
    dto: ExportVisitingLecturerAppendixDto,
    standards: StandardEntity[],
  ): string {
    try {
      const parts = ['phu-luc-hop-dong'];

      const academicYear = standards[0]?.academicYear?.yearCode;
      if (academicYear) parts.push(academicYear);

      if (dto.semester) {
        parts.push(this.sanitizeFilename(dto.semester));
      }

      if (dto.educationalSystemId) {
        const educationLevels =
          standards[0]?.educationalSystem?.educationLevels;
        const tuitions = standards[0]?.educationalSystem?.tuitions;
        const eduSystemPart = [educationLevels, tuitions]
          .filter(Boolean)
          .join('-');
        if (eduSystemPart) parts.push(this.sanitizeFilename(eduSystemPart));
      }

      if (dto.facultyDepartmentId) {
        const facultyName = this.getFacultyNameFromStandards(standards);
        if (facultyName) parts.push(this.sanitizeFilename(facultyName));
      }

      if (dto.visitingLecturerId) {
        const lecturerName = this.getLecturerNameFromStandards(standards);
        if (lecturerName) parts.push(this.sanitizeFilename(lecturerName));
      }

      return `${parts.join('-')}.xlsx`;
    } catch (error) {
      console.error('Error generating filename:', error);
      return 'phu-luc-hop-dong.xlsx';
    }
  }

  private getFacultyNameFromStandards(standards: StandardEntity[]): string {
    for (const standard of standards) {
      const name =
        standard.firstVisitingLecturer?.facultyDepartment?.name ||
        standard.secondVisitingLecturer?.facultyDepartment?.name;
      if (name) return name;
    }
    return '';
  }

  private getLecturerNameFromStandards(standards: StandardEntity[]): string {
    for (const standard of standards) {
      const name =
        standard.firstVisitingLecturer?.fullName ||
        standard.secondVisitingLecturer?.fullName;
      if (name) return name;
    }
    return '';
  }

  private sanitizeFilename(name: string): string {
    try {
      return name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .substring(0, this.FILENAME_MAX_LENGTH);
    } catch (error) {
      console.error('Error sanitizing filename:', error);
      return '';
    }
  }

  private sanitizeSheetName(name: string): string {
    try {
      return name
        .replace(/[\\/?*[\]]/g, '')
        .substring(0, this.SHEET_NAME_MAX_LENGTH);
    } catch (error) {
      console.error('Error sanitizing sheet name:', error);
      return 'Sheet';
    }
  }

  private extractSubjectName(className: string): string {
    if (!className) return '';
    try {
      const match = className.split('(')[0];
      return match ? match.trim() : className;
    } catch (error) {
      console.error('Error extracting subject name:', error);
      return '';
    }
  }

  private extractClassCode(className: string): string {
    if (!className) return '';
    try {
      const match = className.match(/\(([^)]+)\)/);
      return match ? match[1].trim() : '';
    } catch (error) {
      console.error('Error extracting class code:', error);
      return '';
    }
  }

  private formatDate(date: Date | null | undefined): string {
    if (!date) return '';
    try {
      const dateObj = new Date(date);
      return dateObj.toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch (error) {
      console.error('Error formatting date:', error);
      return '';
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

  /**
   * Format số hợp đồng với cấu trúc: {ký_tự_trước}{số_3_chữ_số}{ký_tự_sau}
   * VD: "ABC" + 5 + "XYZ" => "ABC005XYZ"
   */
  private formatContractNumber(
    firstCharacter: string | undefined,
    number: number | undefined,
    lastCharacter: string | undefined,
  ): string {
    if (!number) return '';

    const prefix = firstCharacter || '';
    const numStr = String(number).padStart(3, '0');
    const suffix = lastCharacter || '';

    return `${prefix}${numStr}${suffix}`;
  }
}
