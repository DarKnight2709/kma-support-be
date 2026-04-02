import { ForbiddenException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { LecturerProjectsResult, VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import {
  formatContractNumber,
  formatDate,
  numberToVietnameseWords,
  round2,
  sanitizeFilename,
} from 'src/shared/utils/utils';
import { DataSource } from 'typeorm';
import { calucateTax } from 'src/shared/queries/helpers/money-lookup.helper';
import { TaxSettingDto } from '../../../settings/dto/tax-setting';
import { ExportAppendixProjectDto } from '../../contract.dto';
import { SettingsHelperService } from 'src/modules/settings/settings-helper.service';

interface LecturerData {
  stt: number;
  lecturerName: string;
  topicName: string;
  studentName: string;
  startDate: string; // dạng dd/MM/yyyy
  endDate: string; // dạng dd/MM/yyyy
  currentAddress: string;
  standardHours: number;
  academicTitle: string;
  salaryCoefficient: number;
  hourlyRate: number;
  totalMoney: number;
  taxAmount: number;
  netAmount: number;
  contractNumber: string;
  liquidationNumber: string;
}

@Injectable()
export class ExportAppendixProjectService {
  private readonly SHEET_NAME_MAX_LENGTH = 31;
  private readonly COLUMN_WIDTHS = [5, 20, 35, 20, 10, 25, 35, 8, 8, 12, 15, 15, 15];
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
    'Trừ thuế TNCN',
    'Còn lại',
  ];

  constructor(
    private readonly dataSource: DataSource,
    private readonly settingsHelperService: SettingsHelperService,
  ) {}

  async exportAppendixProject(
    dto: ExportAppendixProjectDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<{ buffer: Buffer; filename: string }> {
    if (dto.facultyDepartmentId && !isAdmin && !permission.scope.includes(dto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền xuất phụ lục hợp đồng đồ án ở khoa này');
    }

    try {
      const service = new VisitingLecturerQueryService(this.dataSource);
      const { data: projectsData } = await service.queryWithProjects(
        {
          ...dto,
          facultyDepartmentId: dto.facultyDepartmentId
            ? dto.facultyDepartmentId
            : !isAdmin
              ? permission.scope
              : undefined,
          isProjectPublished: true,
          isVisitingLecturerApproved: true,
        },
        {
          groupBy: 'educationalSystem',
          includeDetailFields: true,
          includeDetail: true,
          includeContractNumbers: true,
          includeStartEndDate: true,
          onlyOfficeApproved: true,
        },
      );

      const taxSettings = await this.settingsHelperService.getTaxSetting();

      const projects = this.transformLecturerData(projectsData, taxSettings);

      const workbook = this.createWorkbook(projects, dto);

      const buffer = await workbook.xlsx.writeBuffer();
      const firstProject = projectsData[0].firstVisitingProjects?.[0] || projectsData[0].secondVisitingProjects?.[0];
      const filename = this.generateFilename(dto, {
        academicYearCode: firstProject?.academicYear?.yearCode || '',
        projectBatchName: firstProject?.projectBatch?.name || '',
        educationalSystem: {
          educationLevels: firstProject?.educationalSystem?.educationLevels || '',
          tuitions: firstProject?.educationalSystem?.tuitions || '',
        },
        facultyDepartment: {
          name: firstProject?.facultyDepartment?.name || '',
        },
        lecturerName: projectsData[0].fullName,
      });

      return { buffer: Buffer.from(buffer), filename };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Không thể tạo file export. Vui lòng thử lại sau.');
    }
  }

  private transformLecturerData(lecturer: LecturerProjectsResult[], taxSettings: TaxSettingDto) {
    const result = new Map<string, { data: LecturerData[]; startDate: string; endDate: string }>();
    lecturer.forEach((item) => {
      const sheetName = item.fullName;

      if (!result.has(sheetName)) {
        result.set(sheetName, {
          data: [],
          startDate: item.startDate ? formatDate(item.startDate) : '',
          endDate: item.endDate ? formatDate(item.endDate) : '',
        });
      }

      // Gom cả firstVisitingStandards và secondVisitingStandards
      const allProjects = [...(item.firstVisitingProjects || []), ...(item.secondVisitingProjects || [])];

      allProjects.forEach((project, index) => {
        const gross = round2(project.educationalSystem.money * project.standardHours);
        const { net, tax } = calucateTax(gross, taxSettings, item.educationalSystem?.tax === 0);

        const lecturerData: LecturerData = {
          stt: index + 1, // Số thứ tự
          lecturerName: item.fullName, // Họ và tên giảng viên
          topicName: project.topicName, // Tên đồ án
          studentName: project.studentName, // Sinh viên thực hiện
          startDate: formatDate(project.startDate), // Ngày bắt đầu
          endDate: formatDate(project.endDate), // Ngày kết Ngày_kết_thúc
          currentAddress: item.currentAddress || '', // Địa chỉ hiện tại
          standardHours: project.standardHours, // Số tiết quy chuẩn
          academicTitle: item.academicCredential?.name || '', // Học vị
          salaryCoefficient: item.salaryCoefficient, // Hệ số lương
          hourlyRate: project.educationalSystem?.money || 0, // Mức thanh toán (Tiền mời giảng)
          totalMoney: gross, // Thành tiền
          taxAmount: tax, // Thuế TNCN (Dưới 2tr thì không thuế)
          netAmount: net, // Còn lại
          contractNumber: formatContractNumber(
            project.educationalSystem?.firstCharacter,
            project.educationalSystem?.contractNumber,
            project.educationalSystem?.lastCharacter,
          ), // Số hợp đồng
          liquidationNumber: formatContractNumber(
            project.educationalSystem?.firstCharacter,
            project.educationalSystem?.liquidationNumber,
            project.educationalSystem?.lastCharacter,
          ), // Số thanh lý
        };

        result.get(sheetName)!.data.push(lecturerData);
      });
    });

    return result;
  }

  private createWorkbook(
    lecturerGroups: Map<string, { data: LecturerData[]; startDate: string; endDate: string }>,
    dto: ExportAppendixProjectDto,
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
    lecturerGroups: Map<string, { data: LecturerData[]; startDate: string; endDate: string }>,
    dto: ExportAppendixProjectDto,
  ): void {
    const summarySheet = workbook.addWorksheet('Tổng hợp');
    this.setupSummaryHeader(summarySheet);

    const lastRow = this.addAllLecturerData(summarySheet, lecturerGroups, dto, false);
    const allContracts = Array.from(lecturerGroups.values()).flatMap((contract) => contract.data);
    this.addTotalRow(summarySheet, lastRow + 1, allContracts);
  }

  private createLecturerSheets(
    workbook: ExcelJS.Workbook,
    lecturerGroups: Map<string, { data: LecturerData[]; startDate: string; endDate: string }>,
    dto: ExportAppendixProjectDto,
  ): void {
    lecturerGroups.forEach((contracts, lecturerName) => {
      const sheetConfigs = [
        {
          suffix: '_1',
          title: `Hợp đồng số: ${contracts.data[0].contractNumber || '                 '}/HĐ-ĐT ${formatDate(contracts.startDate, 'text')}`,
        },
        {
          suffix: '_2',
          title: `Kèm theo biên bản nghiệm thu Hợp đồng số: ${contracts.data[0].liquidationNumber || '                 '}/HĐNT-ĐT ${formatDate(contracts.endDate, 'text')}`,
        },
      ];
      // Sheet name format: {tên} - {mã}
      const sheetName = lecturerName;

      sheetConfigs.forEach(({ suffix, title }) => {
        // Sanitize sheet name with suffix, ensuring total length <= 31
        const fullSheetName = `${sheetName}${suffix}`;
        const sanitizedName = this.sanitizeSheetName(fullSheetName);
        const sheet = workbook.addWorksheet(sanitizedName);
        this.setupIndividualLecturerSheet(sheet, contracts, lecturerName, title, dto);
      });
    });
  }

  private setupIndividualLecturerSheet(
    sheet: ExcelJS.Worksheet,
    contracts: { data: LecturerData[]; startDate: string; endDate: string },
    lecturerName: string,
    title: string,
    dto: ExportAppendixProjectDto,
  ): void {
    this.setupIndividualHeader(sheet, title);

    const individualGroup = new Map([[lecturerName, contracts]]);
    const lastRow = this.addAllLecturerData(sheet, individualGroup, dto, true);

    this.addTotalRow(sheet, lastRow + 1, contracts.data);
    this.addNote(sheet, lastRow + 3, contracts.data);
  }

  private sanitizeSheetName(name: string): string {
    // Remove invalid characters
    let sanitized = name.replace(/[:\\/?*[\]]/g, '_');

    // If name ends with _1 or _2, preserve the suffix
    const hasSuffix = sanitized.endsWith('_1') || sanitized.endsWith('_2');
    const suffix = hasSuffix ? sanitized.slice(-2) : '';
    const baseName = hasSuffix ? sanitized.slice(0, -2) : sanitized;

    // Truncate base name to fit within limit (reserving space for suffix)
    const maxBaseLength = hasSuffix ? this.SHEET_NAME_MAX_LENGTH - suffix.length : this.SHEET_NAME_MAX_LENGTH;

    if (baseName.length > maxBaseLength) {
      sanitized = baseName.substring(0, maxBaseLength - 3) + '...' + suffix;
    } else {
      sanitized = baseName + suffix;
    }

    return sanitized;
  }

  private generateFilename(
    dto: ExportAppendixProjectDto,
    projects: {
      academicYearCode?: string;
      projectBatchName?: string;
      educationalSystem?: {
        educationLevels: string;
        tuitions: string;
      };
      facultyDepartment?: {
        name: string;
      };
      lecturerName?: string;
    },
  ): string {
    const parts = ['phu-luc-hop-dong-do-an'];

    if (projects.academicYearCode) parts.push(projects.academicYearCode);

    if (projects.projectBatchName) {
      parts.push(sanitizeFilename(projects.projectBatchName));
    }

    if (projects.educationalSystem && dto.educationalSystemId) {
      const { educationLevels, tuitions } = projects.educationalSystem;
      const eduSystemPart = `${educationLevels}-${tuitions}`;
      if (eduSystemPart) parts.push(sanitizeFilename(eduSystemPart));
    }

    if (projects.facultyDepartment && dto.facultyDepartmentId) {
      if (projects.facultyDepartment.name) parts.push(sanitizeFilename(projects.facultyDepartment.name));
    }

    if (projects.lecturerName && dto.visitingLecturerId) {
      if (projects.lecturerName) parts.push(sanitizeFilename(projects.lecturerName));
    }

    return `${parts.join('-')}.xlsx`;
  }

  // Excel formatting methods
  private setupSummaryHeader(worksheet: ExcelJS.Worksheet): void {
    this.addInstitutionHeader(worksheet, 1, 2);
    this.addAppendixTitle(worksheet, 4);
    this.addUnitLabel(worksheet, 6);
    this.addTableHeaders(worksheet, 7);
  }

  private setupIndividualHeader(worksheet: ExcelJS.Worksheet, title: string): void {
    this.addInstitutionHeader(worksheet, 1, 2);
    this.addAppendixTitle(worksheet, 4);
    this.addCustomTitle(worksheet, 5, title);
    this.addUnitLabel(worksheet, 7);
    this.addTableHeaders(worksheet, 8);
  }

  private addInstitutionHeader(worksheet: ExcelJS.Worksheet, row1: number, row2: number): void {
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

  private addCustomTitle(worksheet: ExcelJS.Worksheet, rowNum: number, title: string): void {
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

  private mergeCellsAndStyle(worksheet: ExcelJS.Worksheet, range: string, style: any): void {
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
    lecturerGroups: Map<string, { data: LecturerData[]; startDate: string; endDate: string }>,
    dto: ExportAppendixProjectDto,
    isIndividualSheet: boolean,
  ): number {
    try {
      let currentRow = isIndividualSheet ? 9 : 8;
      let rowIndex = 1;

      lecturerGroups.forEach((contracts) => {
        contracts.data.forEach((contract) => {
          this.addContractRow(worksheet, currentRow, contract, rowIndex++, dto);
          currentRow++;
        });
      });

      return currentRow - 1;
    } catch (error) {
      console.error('Error adding lecturer data:', error);
      throw new InternalServerErrorException('Không thể thêm dữ liệu giảng viên vào worksheet');
    }
  }

  private addContractRow(
    worksheet: ExcelJS.Worksheet,
    rowNum: number,
    contract: LecturerData,
    rowIndex: number,
    _: ExportAppendixProjectDto,
  ): void {
    const row = worksheet.getRow(rowNum);

    const values = [
      rowIndex,
      contract.lecturerName,
      contract.topicName,
      contract.studentName,
      contract.standardHours,
      `${contract.startDate} - ${contract.endDate}`,
      contract.currentAddress,
      contract.academicTitle,
      contract.salaryCoefficient,
      contract.hourlyRate,
      contract.totalMoney,
      contract.taxAmount,
      contract.netAmount,
    ];

    values.forEach((value, index) => {
      row.getCell(index + 1).value = value;
    });

    this.styleDataRow(row);
  }

  private styleDataRow(row: ExcelJS.Row): void {
    // Apply borders and font to all cells
    for (let i = 1; i <= 13; i++) {
      const cell = row.getCell(i);
      this.applyBorders(cell);
      cell.font = { size: 11, name: 'Times New Roman' };
      cell.alignment = {
        wrapText: true,
        vertical: 'middle',
      };
    }

    // Center alignment for specific columns
    [1, 5, 6, 8, 9, 10].forEach((col) => {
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
  }

  private addTotalRow(worksheet: ExcelJS.Worksheet, rowNumber: number, contracts: LecturerData[]): void {
    try {
      const totalRow = worksheet.getRow(rowNumber);

      worksheet.mergeCells(`A${rowNumber}:B${rowNumber}`);
      const totalCell = totalRow.getCell(1);
      totalCell.value = 'Tổng cộng';
      totalCell.alignment = { horizontal: 'center', vertical: 'middle' };
      totalCell.font = { bold: true, name: 'Times New Roman' };

      const totals = this.calculateTotals(contracts);

      totalRow.getCell(5).value = totals.standardHours;
      totalRow.getCell(11).value = totals.totalMoney;
      totalRow.getCell(12).value = totals.taxAmount;
      totalRow.getCell(13).value = totals.netAmount;

      this.styleTotalRow(totalRow);
    } catch (error) {
      console.error('Error adding total row:', error);
      throw new InternalServerErrorException('Không thể thêm dòng tổng cộng');
    }
  }

  private calculateTotals(contracts: LecturerData[]) {
    return contracts.reduce(
      (acc, contract) => ({
        standardHours: acc.standardHours + contract.standardHours,
        totalMoney: acc.totalMoney + contract.totalMoney,
        taxAmount: acc.taxAmount + contract.taxAmount,
        netAmount: acc.netAmount + contract.netAmount,
      }),
      { standardHours: 0, totalMoney: 0, taxAmount: 0, netAmount: 0 },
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

  private addNote(worksheet: ExcelJS.Worksheet, rowNumber: number, contracts: LecturerData[]): void {
    try {
      worksheet.mergeCells(`A${rowNumber}:M${rowNumber}`);
      const noteCell = worksheet.getCell(`A${rowNumber}`);

      const totalRemaining = contracts.reduce((sum, c) => sum + c.netAmount, 0);
      const roundedTotal = Math.round(totalRemaining);
      const amountInWords = numberToVietnameseWords(roundedTotal);

      noteCell.value = `Bằng chữ: ${amountInWords}`;
      noteCell.alignment = { horizontal: 'left', vertical: 'middle' };
      noteCell.font = { italic: true, size: 10, name: 'Times New Roman' };
    } catch (error) {
      console.error('Error adding note:', error);
      throw new InternalServerErrorException('Không thể thêm ghi chú');
    }
  }
}
