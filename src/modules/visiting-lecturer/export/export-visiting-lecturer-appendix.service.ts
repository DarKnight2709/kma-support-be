import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { KyHoc } from 'src/shared/enums/semester.enum';
import { DataSource, In, IsNull, Not } from 'typeorm';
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
}

@Injectable()
export class ExportVisitingLecturerAppendixService {
  private readonly HOURLY_RATE = 100000;
  private readonly TAX_RATE = 0.1;

  constructor(private dataSource: DataSource) { }

  private async getStandardsData(dto: ExportVisitingLecturerAppendixDto) {
    try {
      const whereConditions: any[] = [];
      const semesterValue = KyHoc[dto.semester] || dto.semester;
      const firstLecturerCondition: any = {
        isOfficialStandard: true,
        semester: semesterValue,
        academicYearId: dto.academicYearId,
        isFirstVisitingLecturer: true,
        firstVisitingLecturer: {
          id: Not(IsNull()),
        },
      };

      const secondLecturerCondition: any = {
        isOfficialStandard: true,
        semester: semesterValue,
        academicYearId: dto.academicYearId,
        isSecondVisitingLecturer: true,
        secondVisitingLecturer: {
          id: Not(IsNull()),
        },
      };

      if (dto.educationalSystemId) {
        firstLecturerCondition.educationalSystemId = dto.educationalSystemId;
        secondLecturerCondition.educationalSystemId = dto.educationalSystemId;
      }

      if (dto.facultyId) {
        firstLecturerCondition.firstVisitingLecturer.facultyDepartmentId =
          dto.facultyId;
        secondLecturerCondition.secondVisitingLecturer.facultyDepartmentId =
          dto.facultyId;
      }

      // Filter by visitingLecturerId instead of search
      if (dto.visitingLecturerId) {
        firstLecturerCondition.firstVisitingLecturer.id = dto.visitingLecturerId;
        secondLecturerCondition.secondVisitingLecturer.id = dto.visitingLecturerId;
      }

      whereConditions.push(firstLecturerCondition, secondLecturerCondition);

      const standards = await this.dataSource
        .getRepository(StandardEntity)
        .find({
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
          select: {
            id: true,
            className: true,
            semester: true,
            theoryHours: true,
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
              academicCredential: {
                id: true,
                name: true,
              },
              facultyDepartment: {
                id: true,
                name: true,
              },
            },
            secondVisitingLecturer: {
              id: true,
              fullName: true,
              salaryCoefficient: true,
              currentAddress: true,
              academicCredential: {
                id: true,
                name: true,
              },
              facultyDepartment: {
                id: true,
                name: true,
              },
            },
            academicYear: {
              id: true,
              yearCode: true,
            },
            facultyDepartment: {
              id: true,
              name: true,
            },
            course: {
              id: true,
              courseName: true,
              courseCode: true,
            },
          },
        });

      if (!standards || standards.length === 0) {
        return [];
      }

      const credentialIds = new Set<string>();
      standards.forEach((standard) => {
        if (standard.firstVisitingLecturer?.academicCredential?.id) {
          credentialIds.add(
            standard.firstVisitingLecturer.academicCredential.id,
          );
        }
        if (standard.secondVisitingLecturer?.academicCredential?.id) {
          credentialIds.add(
            standard.secondVisitingLecturer.academicCredential.id,
          );
        }
      });

      const invitationMoneyRates = await this.dataSource
        .getRepository(LectureInvitationMoneyEntity)
        .find({
          where: {
            educationalSystemId: dto.educationalSystemId,
            academicCredentialId: In(Array.from(credentialIds)),
          },
        });

      const ratesMap = new Map(
        invitationMoneyRates.map((rate) => [rate.academicCredentialId, rate]),
      );

      return standards.map((standard) => {
        if (standard.firstVisitingLecturer?.academicCredential?.id) {
          const rate = ratesMap.get(
            standard.firstVisitingLecturer.academicCredential.id,
          );
          if (rate) {
            standard.firstVisitingLecturer.invitationMoney = rate;
          }
        }

        if (standard.secondVisitingLecturer?.academicCredential?.id) {
          const rate = ratesMap.get(
            standard.secondVisitingLecturer.academicCredential.id,
          );
          if (rate) {
            standard.secondVisitingLecturer.invitationMoney = rate;
          }
        }

        return standard;
      });
    } catch (error) {
      console.error('Error getting standards data:', error);
      throw new InternalServerErrorException(
        'Không thể lấy dữ liệu từ database',
      );
    }
  }

  async exportVisitingLecturerContract(
    dto: ExportVisitingLecturerAppendixDto,
  ): Promise<{ buffer: Buffer; filename: string }> {
    try {
      const standards = await this.getStandardsData(dto);

      if (!standards || standards.length === 0) {
        throw new NotFoundException(
          'Không tìm thấy dữ liệu giảng viên mời phù hợp với điều kiện lọc',
        );
      }

      const lecturerGroups = this.groupByLecturer(standards);
      const workbook = new ExcelJS.Workbook();

      // Create summary worksheet with total row
      const summarySheet = workbook.addWorksheet('Tổng hợp');
      this.createSummaryHeaderAndFormat(summarySheet, dto);
      const summaryLastRow = this.addAllLecturerData(
        summarySheet,
        lecturerGroups,
        dto,
        false,
      );

      // Add total row to summary sheet
      const allContracts: LecturerContractData[] = [];
      lecturerGroups.forEach((contracts) => allContracts.push(...contracts));
      this.addTotalRow(summarySheet, summaryLastRow + 1, allContracts);

      // Create 2 identical worksheets for each lecturer
      lecturerGroups.forEach((contracts, lecturerName) => {
        const sanitizedName = this.sanitizeSheetName(lecturerName);

        // First worksheet - Phụ lục hợp đồng
        const lecturerSheet1 = workbook.addWorksheet(`${sanitizedName}_1`);
        this.createHeaderAndFormat(
          lecturerSheet1,
          dto,
          'Hợp đồng số:             /HĐ-ĐT ngày  tháng  năm ',
        );
        const individualGroup = new Map<string, LecturerContractData[]>();
        individualGroup.set(lecturerName, contracts);
        const lastRow1 = this.addAllLecturerData(
          lecturerSheet1,
          individualGroup,
          dto,
          true,
        );
        this.addTotalRow(lecturerSheet1, lastRow1 + 1, contracts);
        this.addNote(lecturerSheet1, lastRow1 + 3, contracts);

        // Second worksheet - Biên bản nghiệm thu
        const lecturerSheet2 = workbook.addWorksheet(`${sanitizedName}_2`);
        this.createHeaderAndFormat(
          lecturerSheet2,
          dto,
          'Kèm theo biên bản nghiệm thu Hợp đồng số:             /HĐNT-ĐT ngày  tháng  năm ',
        );
        const individualGroup2 = new Map<string, LecturerContractData[]>();
        individualGroup2.set(lecturerName, contracts);
        const lastRow2 = this.addAllLecturerData(
          lecturerSheet2,
          individualGroup2,
          dto,
          true,
        );
        this.addTotalRow(lecturerSheet2, lastRow2 + 1, contracts);
        this.addNote(lecturerSheet2, lastRow2 + 3, contracts);
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const filename = this.generateFilename(dto, standards);

      return {
        buffer: Buffer.from(buffer),
        filename,
      };
    } catch (error) {
      console.error('Error exporting visiting lecturer contract:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException(
        'Không thể tạo file export. Vui lòng thử lại sau.',
      );
    }
  }

  private generateFilename(
    dto: ExportVisitingLecturerAppendixDto,
    standards: any[],
  ): string {
    try {
      const parts = ['phu-luc-giang-day'];

      // Academic year
      const academicYear = standards[0]?.academicYear?.yearCode;
      if (academicYear) {
        parts.push(academicYear);
      }

      // Semester
      if (dto.semester) {
        parts.push(KyHoc[dto.semester].replace(/\s+/g, '-'));
      }

      // Faculty
      if (dto.facultyId) {
        const facultyName = this.getFacultyNameFromStandards(standards);
        if (facultyName) {
          const sanitizedFacultyName = this.sanitizeFilename(facultyName);
          parts.push(sanitizedFacultyName);
        }
      }

      // Lecturer name from visitingLecturerId
      if (dto.visitingLecturerId && standards.length > 0) {
        const lecturerName = this.getLecturerNameFromStandards(standards);
        if (lecturerName) {
          const sanitizedLecturerName = this.sanitizeFilename(lecturerName);
          parts.push(sanitizedLecturerName);
        }
      }

      return parts.join('-') + '.xlsx';
    } catch (error) {
      console.error('Error generating filename:', error);
      return `phu-luc-giang-day.xlsx`;
    }
  }

  private getFacultyNameFromStandards(standards: any[]): string {
    try {
      for (const standard of standards) {
        if (standard.firstVisitingLecturer?.facultyDepartment?.name) {
          return standard.firstVisitingLecturer.facultyDepartment.name;
        }
        if (standard.secondVisitingLecturer?.facultyDepartment?.name) {
          return standard.secondVisitingLecturer.facultyDepartment.name;
        }
      }
      return '';
    } catch (error) {
      console.error('Error getting faculty name:', error);
      return '';
    }
  }

  private getLecturerNameFromStandards(standards: any[]): string {
    try {
      for (const standard of standards) {
        if (standard.firstVisitingLecturer?.fullName) {
          return standard.firstVisitingLecturer.fullName;
        }
        if (standard.secondVisitingLecturer?.fullName) {
          return standard.secondVisitingLecturer.fullName;
        }
      }
      return '';
    } catch (error) {
      console.error('Error getting lecturer name:', error);
      return '';
    }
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
        .substring(0, 50);
    } catch (error) {
      console.error('Error sanitizing filename:', error);
      return '';
    }
  }

  private sanitizeSheetName(name: string): string {
    try {
      return name.replace(/[\\/?*[\]]/g, '').substring(0, 31);
    } catch (error) {
      console.error('Error sanitizing sheet name:', error);
      return 'Sheet';
    }
  }

  private groupByLecturer(
    standards: any[],
  ): Map<string, LecturerContractData[]> {
    try {
      const groups = new Map<string, LecturerContractData[]>();
      let globalIndex = 1;

      standards.forEach((standard) => {
        if (
          standard.isFirstVisitingLecturer &&
          standard.firstVisitingLecturer
        ) {
          this.addToGroup(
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
          this.addToGroup(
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

  private addToGroup(
    groups: Map<string, LecturerContractData[]>,
    standard: any,
    lecturer: any,
    stt: number,
  ) {
    try {
      const lecturerName = lecturer.fullName;

      if (!groups.has(lecturerName)) {
        groups.set(lecturerName, []);
      }

      const academicCredential = lecturer.academicCredential;
      const invitationMoney = lecturer.invitationMoney;
      const currentAddress = lecturer.currentAddress;

      const hourlyRate = invitationMoney?.money || this.HOURLY_RATE;
      const standardHours = parseFloat(standard.standardHours) || 0;
      const salaryCoefficient = lecturer.salaryCoefficient || 1;

      const payment = standardHours * hourlyRate;
      const tax = payment * this.TAX_RATE;
      const total = payment - tax;

      const contractData: LecturerContractData = {
        stt,
        lecturerName,
        subject: this.extractSubjectName(standard.className),
        className: standard.className,
        hours: standard.theoryHours || 0,
        startDate: this.formatDate(standard.startDate),
        endDate: this.formatDate(standard.endDate),
        studentCount: standard.studentCount || 0,
        location: currentAddress || '',
        standardHours,
        crowdCoefficient: parseFloat(standard.crowdClassCoefficient) || 1,
        overtimeCoefficient: parseFloat(standard.overtimeCoefficient) || 1,
        academicTitle: academicCredential?.name || '',
        salaryCoefficient,
        hourlyRate,
        payment,
        tax,
        total,
      };

      groups.get(lecturerName)!.push(contractData);
    } catch (error) {
      console.error('Error adding to group:', error);
      throw new InternalServerErrorException(
        'Không thể xử lý dữ liệu giảng viên',
      );
    }
  }

  private createSummaryHeaderAndFormat(
    worksheet: ExcelJS.Worksheet,
    dto: ExportVisitingLecturerAppendixDto,
  ) {
    try {
      worksheet.mergeCells('A1:N1');
      const cell1 = worksheet.getCell('A1');
      cell1.value = 'Ban Cơ yếu Chính phủ';
      cell1.alignment = { horizontal: 'center', vertical: 'middle' };
      cell1.font = { bold: true, size: 16, name: 'Times New Roman' };

      worksheet.mergeCells('A2:N2');
      const cell2 = worksheet.getCell('A2');
      cell2.value = 'Học Viện Kỹ thuật Mật Mã';
      cell2.alignment = { horizontal: 'center', vertical: 'middle' };
      cell2.font = { bold: true, size: 16, name: 'Times New Roman' };

      worksheet.addRow([]);

      worksheet.mergeCells('A4:N4');
      const cell4 = worksheet.getCell('A4');
      cell4.value = 'Phụ lục';
      cell4.alignment = { horizontal: 'center', vertical: 'middle' };
      cell4.font = { bold: true, size: 20, name: 'Times New Roman' };

      worksheet.mergeCells('A5:N5');
      const cell5 = worksheet.getCell('A5');
      cell5.value = 'Hợp đồng số:             /HĐ-ĐT';
      cell5.alignment = { horizontal: 'center', vertical: 'middle' };
      cell5.font = { bold: true, size: 16, name: 'Times New Roman' };

      worksheet.mergeCells('A6:N6');
      const cell6 = worksheet.getCell('A6');
      cell6.value =
        'Kèm theo biên bản nghiệm thu Hợp đồng số:             /HĐNT-ĐT';
      cell6.alignment = { horizontal: 'center', vertical: 'middle' };
      cell6.font = { bold: true, size: 16, name: 'Times New Roman' };

      worksheet.addRow([]);

      worksheet.mergeCells('A8:I8');
      worksheet.mergeCells('J8:N8');
      const cell8b = worksheet.getCell('J8');
      cell8b.value = 'Đơn vị tính: Đồng';
      cell8b.alignment = {
        horizontal: 'right',
        vertical: 'middle',
        wrapText: true,
      };
      cell8b.font = { italic: true, name: 'Times New Roman' };

      const headerRow = worksheet.getRow(9);
      const headers = [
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
        'Mức thành toán',
        'Thành tiền',
        'Trừ thuế TNCN 10%',
        'Còn lại',
      ];

      headers.forEach((header, index) => {
        const cell = headerRow.getCell(index + 1);
        cell.value = header;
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
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
      });

      worksheet.columns = [
        { width: 5 },
        { width: 20 },
        { width: 25 },
        { width: 20 },
        { width: 10 },
        { width: 20 },
        { width: 8 },
        { width: 35 },
        { width: 8 },
        { width: 8 },
        { width: 10 },
        { width: 15 },
        { width: 15 },
        { width: 15 },
      ];

      worksheet.getRow(9).height = 30;
    } catch (error) {
      console.error('Error creating summary header:', error);
      throw new InternalServerErrorException(
        'Không thể tạo header cho worksheet tổng hợp',
      );
    }
  }

  private createHeaderAndFormat(
    worksheet: ExcelJS.Worksheet,
    dto: ExportVisitingLecturerAppendixDto,
    title: string,
  ) {
    try {
      worksheet.mergeCells('A1:N1');
      const cell1 = worksheet.getCell('A1');
      cell1.value = 'Ban Cơ yếu Chính phủ';
      cell1.alignment = { horizontal: 'center', vertical: 'middle' };
      cell1.font = { bold: true, size: 16, name: 'Times New Roman' };

      worksheet.mergeCells('A2:N2');
      const cell2 = worksheet.getCell('A2');
      cell2.value = 'Học Viện Kỹ thuật Mật Mã';
      cell2.alignment = { horizontal: 'center', vertical: 'middle' };
      cell2.font = { bold: true, size: 16, name: 'Times New Roman' };

      worksheet.addRow([]);

      worksheet.mergeCells('A4:N4');
      const cell4 = worksheet.getCell('A4');
      cell4.value = 'Phụ lục';
      cell4.alignment = { horizontal: 'center', vertical: 'middle' };
      cell4.font = { bold: true, size: 20, name: 'Times New Roman' };

      worksheet.mergeCells('A5:N5');
      const cell5 = worksheet.getCell('A5');
      cell5.value = title;
      cell5.alignment = {
        horizontal: 'center',
        vertical: 'middle',
        wrapText: true,
      };
      cell5.font = { bold: true, size: 16, name: 'Times New Roman' };

      worksheet.addRow([]);

      worksheet.mergeCells('A7:I7');
      worksheet.mergeCells('J7:N7');
      const cell7b = worksheet.getCell('J7');
      cell7b.value = 'Đơn vị tính: Đồng';
      cell7b.alignment = {
        horizontal: 'right',
        vertical: 'middle',
        wrapText: true,
      };
      cell7b.font = { italic: true, name: 'Times New Roman' };

      const headerRow = worksheet.getRow(8);
      const headers = [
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
        'Mức thành toán',
        'Thành tiền',
        'Trừ thuế TNCN 10%',
        'Còn lại',
      ];

      headers.forEach((header, index) => {
        const cell = headerRow.getCell(index + 1);
        cell.value = header;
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
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
      });

      worksheet.columns = [
        { width: 5 },
        { width: 20 },
        { width: 25 },
        { width: 20 },
        { width: 10 },
        { width: 20 },
        { width: 8 },
        { width: 35 },
        { width: 8 },
        { width: 8 },
        { width: 10 },
        { width: 15 },
        { width: 15 },
        { width: 15 },
      ];

      worksheet.getRow(8).height = 30;
    } catch (error) {
      console.error('Error creating header:', error);
      throw new InternalServerErrorException(
        'Không thể tạo header cho worksheet',
      );
    }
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
          const row = worksheet.getRow(currentRow);

          row.getCell(1).value = rowIndex++;
          row.getCell(2).value = contract.lecturerName;
          row.getCell(3).value = this.extractSubjectName(contract.className);
          row.getCell(4).value = this.extractClassCode(contract.className);
          row.getCell(5).value = contract.standardHours;
          row.getCell(6).value = `${contract.startDate} - ${contract.endDate}`;
          row.getCell(7).value = KyHoc[dto.semester] || dto.semester;
          row.getCell(8).value = contract.location;
          row.getCell(9).value = contract.academicTitle;
          row.getCell(10).value = contract.salaryCoefficient;
          row.getCell(11).value = contract.hourlyRate;
          row.getCell(12).value = contract.payment;
          row.getCell(13).value = contract.tax;
          row.getCell(14).value = contract.total;

          [1, 5, 7, 9, 10].forEach((col) => {
            row.getCell(col).alignment = {
              horizontal: 'center',
              vertical: 'middle',
            };
          });

          [11, 12, 13, 14].forEach((col) => {
            const cell = row.getCell(col);
            cell.numFmt = '#,##0';
            cell.alignment = { horizontal: 'right', vertical: 'middle' };
          });

          for (let i = 1; i <= 14; i++) {
            const cell = row.getCell(i);
            cell.border = {
              top: { style: 'thin' },
              left: { style: 'thin' },
              bottom: { style: 'thin' },
              right: { style: 'thin' },
            };
            cell.font = { size: 11, name: 'Times New Roman' };
          }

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

  private addTotalRow(
    worksheet: ExcelJS.Worksheet,
    rowNumber: number,
    contracts: LecturerContractData[],
  ) {
    try {
      const totalRow = worksheet.getRow(rowNumber);

      worksheet.mergeCells(`A${rowNumber}:B${rowNumber}`);
      const totalCell = totalRow.getCell(1);
      totalCell.value = 'Tổng cộng';
      totalCell.alignment = { horizontal: 'center', vertical: 'middle' };
      totalCell.font = { bold: true, name: 'Times New Roman' };

      const totalHours = contracts.reduce((sum, c) => sum + c.standardHours, 0);
      const totalPayment = contracts.reduce((sum, c) => sum + c.payment, 0);
      const totalTax = contracts.reduce((sum, c) => sum + c.tax, 0);
      const totalRemaining = contracts.reduce((sum, c) => sum + c.total, 0);

      totalRow.getCell(5).value = totalHours;
      totalRow.getCell(12).value = totalPayment;
      totalRow.getCell(13).value = totalTax;
      totalRow.getCell(14).value = totalRemaining;

      totalRow.getCell(5).numFmt = '0.00';
      totalRow.getCell(5).alignment = {
        horizontal: 'center',
        vertical: 'middle',
      };
      totalRow.getCell(5).font = { bold: true };

      [12, 13, 14].forEach((col) => {
        const cell = totalRow.getCell(col);
        cell.numFmt = '#,##0.00';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        cell.font = { bold: true };
      });

      for (let i = 1; i <= 14; i++) {
        const cell = totalRow.getCell(i);
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
      }
    } catch (error) {
      console.error('Error adding total row:', error);
      throw new InternalServerErrorException('Không thể thêm dòng tổng cộng');
    }
  }

  private addNote(
    worksheet: ExcelJS.Worksheet,
    rowNumber: number,
    contracts: LecturerContractData[],
  ) {
    try {
      const noteRow = worksheet.getRow(rowNumber);
      worksheet.mergeCells(`A${rowNumber}:N${rowNumber}`);
      const noteCell = noteRow.getCell(1);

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

      function readGroup(n: number): string {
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
      }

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
      const dateObj = typeof date === 'string' ? new Date(date) : date;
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
}