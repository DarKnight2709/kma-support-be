import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as ExcelJS from 'exceljs';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { VisitingLecturerQueryBuilder } from 'src/shared/builder-pattern/VisitingLecturerQueryBuilder';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import {
  formatContractNumber,
  formatDate,
  numberToVietnameseWords,
  sanitizeFilename,
} from 'src/shared/utils/utils';
import { DataSource, Repository } from 'typeorm';
import { ExportVisitingLecturerAppendixDto } from '../visiting-lecturer.dto';

interface LecturerData {
  stt: number;
  lecturerName: string;
  courseName: string;
  className: string;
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
export class ExportVisitingLecturerAppendixService {
  private readonly SHEET_NAME_MAX_LENGTH = 31;

  private readonly COLUMN_WIDTHS = [
    5, 20, 25, 20, 10, 25, 12, 35, 8, 8, 10, 15, 15, 15,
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

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(StandardEntity)
    private readonly standardRepository: Repository<StandardEntity>,
  ) {}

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

    // Kiểm tra xem tất cả các quy chuẩn đã được duyệt chưa
    const standardsApprovedAll = await this.standardRepository.exists({
      where: {
        academicYearId: dto.academicYearId,
        semester: dto.semester,
        officeApproved: false,
      },
    });
    if (standardsApprovedAll) {
      throw new BadRequestException(
        'Không có phụ lục hợp đồng giảng viên mời nào hoặc phụ lục hợp đồng giảng viên mời chưa được duyệt toàn bộ.',
      );
    }

    try {
      const newQueryBuilder = new VisitingLecturerQueryBuilder(
        this.dataSource,
        {
          ...dto,
          facultyDepartmentId: dto.facultyDepartmentId
            ? dto.facultyDepartmentId
            : !isAdmin
              ? permission.scope
              : undefined,
          withContractNumber: true,
          isVisitingLecturerApproved: true,
        },
      );

      const builder = newQueryBuilder
        .selectDetailLecturer()
        .withStandards()
        .withMinOneStandard()
        .withTotalStandardHours()
        .withAllOfficeApprovedStandards()
        .withStartEndDate()
        .build();

      const res = await builder.getRawMany();

      if (!res || !res.length) {
        throw new NotFoundException(
          'Không có hồ sơ giảng viên mời hợp lệ để xuất',
        );
      }

      const transformedData = this.transformLecturerData(res);

      const workbook = this.createWorkbook(transformedData, dto);

      const buffer = await workbook.xlsx.writeBuffer();
      const filename = this.generateFilename(dto, {
        academicYearCode:
          res[0].firstVisitingStandards[0].academicYear?.yearCode ||
          res[0].secondVisitingStandards[0].academicYear?.yearCode,
        semester: dto.semester,
        educationalSystem: {
          educationLevels:
            res[0].firstVisitingStandards[0].educationalSystem
              ?.educationLevels ||
            res[0].secondVisitingStandards[0].educationalSystem
              ?.educationLevels,
          tuitions:
            res[0].firstVisitingStandards[0].educationalSystem?.tuitions ||
            res[0].secondVisitingStandards[0].educationalSystem?.tuitions,
        },
        facultyDepartment: {
          name:
            res[0].firstVisitingStandards[0].facultyDepartment?.name ||
            res[0].secondVisitingStandards[0].facultyDepartment?.name,
        },
        lecturerName: res[0].fullName,
      });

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

  private transformLecturerData(lecturer: any[]) {
    const result = new Map<
      string,
      { data: LecturerData[]; startDate: string; endDate: string }
    >();
    lecturer.forEach((item) => {
      const sheetName = item.fullName;

      if (!result.has(sheetName)) {
        result.set(sheetName, {
          data: [],
          startDate: item.startDate,
          endDate: item.endDate,
        });
      }

      // Gom cả firstVisitingStandards và secondVisitingStandards
      const allStandards = [
        ...(item.firstVisitingStandards || []),
        ...(item.secondVisitingStandards || []),
      ];

      const isSkipTax =
        Number(allStandards[0].educationalSystem?.money) *
          Number(item.totalStandardHours) <=
        2000000;

      allStandards.forEach((standard, index) => {
        const totalMoney =
          Number(standard.educationalSystem?.money) *
          Number(standard.standardHours);
        const taxAmount = isSkipTax ? 0 : totalMoney * 0.1;
        const netAmount = isSkipTax ? totalMoney : totalMoney - taxAmount || 0;

        const lecturerData: LecturerData = {
          stt: index + 1, // Số thứ tự
          lecturerName: item.fullName, // Họ và tên giảng viên
          courseName: standard.course.courseName, // Tên học phần
          className: this.extractClassCode(standard.className), // Tên lớp
          startDate: formatDate(standard.startDate), // Ngày bắt đầu
          endDate: formatDate(standard.endDate), // Ngày kết thúc
          currentAddress: item.currentAddress, // Địa chỉ hiện tại
          standardHours: standard.standardHours, // Số tiết quy chuẩn
          academicTitle: item.academicCredential?.name || '', // Học vị
          salaryCoefficient: item.salaryCoefficient, // Hệ số lương
          hourlyRate: standard.educationalSystem?.money || '0', // Mức thanh toán (Tiền mời giảng)
          totalMoney: totalMoney || 0, // Thành tiền
          taxAmount: taxAmount || 0, // Thuế TNCN 10% (Dưới 2tr thì không thuế)
          netAmount: netAmount || 0, // Còn lại
          contractNumber: formatContractNumber(
            standard.educationalSystem?.firstCharacter,
            standard.educationalSystem?.contractNumber,
            standard.educationalSystem?.lastCharacter,
          ), // Số hợp đồng
          liquidationNumber: formatContractNumber(
            standard.educationalSystem?.firstCharacter,
            standard.educationalSystem?.liquidationNumber,
            standard.educationalSystem?.lastCharacter,
          ), // Số thanh lý
        };

        result.get(sheetName)!.data.push(lecturerData);
      });
    });

    return result;
  }

  private createWorkbook(
    lecturerGroups: Map<
      string,
      { data: LecturerData[]; startDate: string; endDate: string }
    >,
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
    lecturerGroups: Map<
      string,
      { data: LecturerData[]; startDate: string; endDate: string }
    >,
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
    const allContracts = Array.from(lecturerGroups.values()).flatMap(
      (contract) => contract.data,
    );
    this.addTotalRow(summarySheet, lastRow + 1, allContracts);
  }

  private createLecturerSheets(
    workbook: ExcelJS.Workbook,
    lecturerGroups: Map<
      string,
      { data: LecturerData[]; startDate: string; endDate: string }
    >,
    dto: ExportVisitingLecturerAppendixDto,
  ): void {
    lecturerGroups.forEach((contracts, lecturerName) => {
      const sheetConfigs = [
        {
          suffix: '_1',
          title: `Hợp đồng số: ${contracts.data[0].contractNumber || '                 '} /HĐ-ĐT ${formatDate(contracts.startDate, 'text')}`,
        },
        {
          suffix: '_2',
          title: `Kèm theo biên bản nghiệm thu Hợp đồng số: ${contracts.data[0].liquidationNumber || '                 '}/HĐNT-ĐT ${formatDate(contracts.endDate, 'text')}`,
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
    contracts: { data: LecturerData[]; startDate: string; endDate: string },
    lecturerName: string,
    title: string,
    dto: ExportVisitingLecturerAppendixDto,
  ): void {
    this.setupIndividualHeader(sheet, title);

    const individualGroup = new Map([[lecturerName, contracts]]);
    const lastRow = this.addAllLecturerData(sheet, individualGroup, dto, true);

    this.addTotalRow(sheet, lastRow + 1, contracts.data);
    this.addNote(sheet, lastRow + 3, contracts.data);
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
    lecturerGroups: Map<
      string,
      { data: LecturerData[]; startDate: string; endDate: string }
    >,
    dto: ExportVisitingLecturerAppendixDto,
    isIndividualSheet: boolean,
  ): number {
    try {
      let currentRow = isIndividualSheet ? 9 : 10;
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
      throw new InternalServerErrorException(
        'Không thể thêm dữ liệu giảng viên vào worksheet',
      );
    }
  }

  private addContractRow(
    worksheet: ExcelJS.Worksheet,
    rowNum: number,
    contract: LecturerData,
    rowIndex: number,
    dto: ExportVisitingLecturerAppendixDto,
  ): void {
    const row = worksheet.getRow(rowNum);

    const values = [
      rowIndex,
      contract.lecturerName,
      contract.courseName,
      contract.className,
      contract.standardHours,
      `${contract.startDate} - ${contract.endDate}`,
      dto.semester,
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
    // Center alignment for specific columns
    [1, 5, 6, 7, 9, 10].forEach((col) => {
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
    contracts: LecturerData[],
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
      totalRow.getCell(12).value = totals.totalMoney;
      totalRow.getCell(13).value = totals.taxAmount;
      totalRow.getCell(14).value = totals.netAmount;

      this.styleTotalRow(totalRow);
    } catch (error) {
      console.error('Error adding total row:', error);
      throw new InternalServerErrorException('Không thể thêm dòng tổng cộng');
    }
  }

  private calculateTotals(contracts: LecturerData[]) {
    return contracts.reduce(
      (acc, contract) => ({
        hours: acc.hours + contract.standardHours,
        totalMoney: acc.totalMoney + contract.totalMoney,
        taxAmount: acc.taxAmount + contract.taxAmount,
        netAmount: acc.netAmount + contract.netAmount,
      }),
      { hours: 0, totalMoney: 0, taxAmount: 0, netAmount: 0 },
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
    contracts: LecturerData[],
  ): void {
    try {
      worksheet.mergeCells(`A${rowNumber}:N${rowNumber}`);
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
    standards: {
      academicYearCode?: string;
      semester?: string;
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
    try {
      const parts = ['phu-luc-hop-dong'];

      if (standards.academicYearCode) parts.push(standards.academicYearCode);

      if (dto.semester) {
        parts.push(sanitizeFilename(dto.semester));
      }

      if (standards.educationalSystem && dto.educationalSystemId) {
        const { educationLevels, tuitions } = standards.educationalSystem;
        const eduSystemPart = `${educationLevels}-${tuitions}`;
        if (eduSystemPart) parts.push(sanitizeFilename(eduSystemPart));
      }

      if (standards.facultyDepartment && dto.facultyDepartmentId) {
        if (standards.facultyDepartment.name)
          parts.push(sanitizeFilename(standards.facultyDepartment.name));
      }

      if (standards.lecturerName && dto.visitingLecturerId) {
        if (standards.lecturerName)
          parts.push(sanitizeFilename(standards.lecturerName));
      }

      return `${parts.join('-')}.xlsx`;
    } catch (error) {
      console.error('Error generating filename:', error);
      return 'phu-luc-hop-dong.xlsx';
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
}
