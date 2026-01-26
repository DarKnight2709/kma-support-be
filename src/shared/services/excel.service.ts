import { Injectable, Logger } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { ExportContractsDto } from '../../modules/visiting-lecturer/visiting-lecturer.dto';
import { cleanBankNameAndBranch, formatContractNumber, formatDate, numberToVietnameseWords } from '../utils/utils';
import { TaxService } from './tax.service';
import { ExportContractDataType } from '../types/ExportContractDataType';
import * as archiver from 'archiver';
import { ExportProjectContractsDto } from '../../modules/project/project.dto';

@Injectable()
export class ExcelService {
  private readonly logger = new Logger(ExcelService.name);

  constructor(private readonly taxService: TaxService) {}

  async createTransferSummaryExcel(
    contractsData: ExportContractDataType[],
    filters: ExportContractsDto | ExportProjectContractsDto,
    isAfterTax: boolean,
    yearCode: string,
  ): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Thống kê chuyển khoản' + (isAfterTax ? ' sau thuế' : ' trước thuế'));

    // Set column widths
    worksheet.columns = [
      { width: 5 }, // STT
      { width: 15 }, // Số HĐ
      { width: 25 }, // Đơn vị thụ hưởng
      { width: 15 }, // Số điện thoại
      { width: 15 }, // Mã số thuế
      { width: 20 }, // Số tài khoản
      { width: 50 }, // Tại ngân hàng
      { width: 15 }, // Số tiền
    ];

    // Header rows
    worksheet.mergeCells('A1:H1');
    worksheet.getCell('A1').value = 'BAN CƠ YẾU CHÍNH PHỦ';
    worksheet.getCell('A1').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };
    worksheet.getCell('A1').font = { bold: true };

    worksheet.mergeCells('A2:H2');
    worksheet.getCell('A2').value = 'HỌC VIỆN KỸ THUẬT MẬT MÃ';
    worksheet.getCell('A2').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };
    worksheet.getCell('A2').font = { bold: true };

    worksheet.mergeCells('A4:H4');
    worksheet.getCell('A4').value = 'BẢNG KÊ CHI TIẾT THÔNG TIN CHUYỂN KHOẢN';
    worksheet.getCell('A4').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };
    worksheet.getCell('A4').font = { bold: true, size: 14 };

    worksheet.mergeCells('A6:H6');

    worksheet.getCell('A6').value =
      filters instanceof ExportContractsDto
        ? `Nội dung: ${filters.semester || ''} năm học ${yearCode}`
        : `Nội dung: Đợt ${filters.projectBatch || ''} năm học ${yearCode}`;
    worksheet.getCell('A6').font = { bold: true };

    // Table headers
    const headerRow = worksheet.getRow(7);
    headerRow.values = [
      'STT',
      'Số HĐ',
      'Đơn vị thụ hưởng',
      'Số điện thoại',
      'Mã số thuế',
      'Số tài khoản',
      'Tại ngân hàng',
      'Số tiền (VNĐ)',
    ];
    headerRow.font = { bold: true };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle' };
    headerRow.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    // Data rows
    let rowIndex = 8;
    let totalAmount = 0;
    let stt = 1;

    const taxSetting = await this.taxService.getTaxSetting();

    for (const contractData of contractsData) {
      for (const eduSystem of contractData.educationalSystems || []) {
        const totalMoney = eduSystem.totalMoney || 0;
        const { netAmount } = await this.taxService.calculateTax(totalMoney, taxSetting);
        const amount = isAfterTax ? netAmount : totalMoney;

        // Format số hợp đồng với ký tự đầu/cuối
        const contractNumberFormatted = formatContractNumber(
          eduSystem.firstCharacter,
          eduSystem.contractNumber,
          eduSystem.lastCharacter,
        );
        const contractNumberDisplay = eduSystem.contractNumber ? `${contractNumberFormatted}/HĐ-ĐT` : '/HĐ-ĐT';

        const row = worksheet.getRow(rowIndex);
        row.values = [
          stt,
          contractNumberDisplay,
          contractData.fullName,
          contractData.phone || '',
          contractData.taxCode || '',
          contractData.bankAccount || '',
          cleanBankNameAndBranch(contractData.bankName, contractData.bankBranch),
          amount,
        ];

        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' },
          };
        });

        // Format currency
        row.getCell(8).numFmt = '#,##0';

        totalAmount += amount;
        rowIndex++;
        stt++;
      }
    }

    // Total row
    const totalRow = worksheet.getRow(rowIndex);
    totalRow.values = ['', '', '', '', '', '', 'Tổng cộng:', totalAmount];
    totalRow.font = { bold: true };
    totalRow.getCell(8).numFmt = '#,##0';
    totalRow.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    // Note row
    rowIndex++;
    worksheet.mergeCells(`A${rowIndex}:H${rowIndex}`);

    worksheet.getCell(`A${rowIndex}`).value = isAfterTax
      ? 'Ghi chú: Số tiền chuyển khoản là số tiền sau thuế'
      : 'Ghi chú: Số tiền chuyển khoản là số tiền trước thuế';
    worksheet.getCell(`A${rowIndex}`).font = { italic: true };

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async createTaxSummaryExcel(contractsData: ExportContractDataType[]): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Bảng kê tổng hợp thuế');

    // Set column widths
    worksheet.columns = [
      { width: 5 }, // STT
      { width: 15 }, // Số HĐ
      { width: 20 }, // Người thực hiện
      { width: 30 }, // Nội dung chi tiêu
      { width: 15 }, // Số CCCD
      { width: 12 }, // Ngày cấp
      { width: 35 }, // Nơi cấp
      { width: 40 }, // Địa chỉ CCCD
      { width: 15 }, // Số điện thoại
      { width: 15 }, // Mã số thuế
      { width: 15 }, // Số tiền
      { width: 15 }, // Trừ thuế
      { width: 15 }, // Còn lại
    ];

    // Header rows
    worksheet.mergeCells('A1:M1');
    worksheet.getCell('A1').value = 'BAN CƠ YẾU CHÍNH PHỦ';
    worksheet.getCell('A1').font = { bold: true };
    worksheet.getCell('A1').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };

    worksheet.mergeCells('A2:M2');
    worksheet.getCell('A2').value = 'HỌC VIỆN KỸ THUẬT MẬT MÃ';
    worksheet.getCell('A2').font = { bold: true };
    worksheet.getCell('A2').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };

    worksheet.mergeCells('A4:M4');
    worksheet.getCell('A4').value = 'BẢNG KÊ TỔNG HỢP THUẾ';
    worksheet.getCell('A4').alignment = {
      horizontal: 'center',
      vertical: 'middle',
    };
    worksheet.getCell('A4').font = { bold: true, size: 14 };

    // worksheet.mergeCells('A5:M5');
    // worksheet.getCell('A5').value = 'Hợp đồng hướng dẫn đồ án tốt nghiệp';
    // worksheet.getCell('A5').alignment = {
    //   horizontal: 'center',
    //   vertical: 'middle',
    // };
    // worksheet.getCell('A5').font = { italic: true };

    // Table headers
    const headerRow = worksheet.getRow(7);
    headerRow.values = [
      'STT',
      'Số HĐ',
      'Người thực hiện',
      'Nội dung chi tiêu',
      'Số CCCD',
      'Ngày cấp',
      'Nơi cấp',
      'Địa chỉ CCCD',
      'Số điện thoại',
      'Mã số thuế',
      'Số tiền',
      'Trừ thuế',
      'Còn lại',
    ];
    headerRow.font = { bold: true };
    headerRow.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
    };
    headerRow.height = 30;
    headerRow.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    // Data rows
    let rowIndex = 8;
    let totalAmount = 0;
    let totalTax = 0;
    let totalNet = 0;
    let stt = 1;

    const taxSetting = await this.taxService.getTaxSetting();

    for (const contractData of contractsData) {
      for (const eduSystem of contractData.educationalSystems || []) {
        const totalMoney = eduSystem.totalMoney || 0;
        const { taxAmount, netAmount } = await this.taxService.calculateTax(totalMoney, taxSetting);

        // Format số hợp đồng với ký tự đầu/cuối
        const contractNumberFormatted = formatContractNumber(
          eduSystem.firstCharacter,
          eduSystem.contractNumber,
          eduSystem.lastCharacter,
        );
        const contractNumberDisplay = eduSystem.contractNumber ? `${contractNumberFormatted}/HĐ-ĐT` : '/HĐ-ĐT';

        const row = worksheet.getRow(rowIndex);
        row.values = [
          stt,
          contractNumberDisplay,
          contractData.fullName,
          'Hợp đồng giao khoán công việc',
          contractData.citizenId || '',
          formatDate(contractData.citizenIdIssueDate),
          contractData.citizenIdIssuePlace || '',
          contractData.citizenIdAddress || '',
          contractData.phone || '',
          contractData.taxCode || '',
          totalMoney,
          taxAmount,
          netAmount,
        ];

        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' },
          };
        });

        // Format currency
        row.getCell(11).numFmt = '#,##0';
        row.getCell(12).numFmt = '#,##0';
        row.getCell(13).numFmt = '#,##0';

        totalAmount += totalMoney;
        totalTax += taxAmount;
        totalNet += netAmount;
        rowIndex++;
        stt++;
      }
    }

    // Total row
    const totalRow = worksheet.getRow(rowIndex);
    totalRow.values = [
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      'Tổng cộng:',
      { formula: `SUM(K8:K${rowIndex - 1})` },
      { formula: `SUM(L8:L${rowIndex - 1})` },
      { formula: `SUM(M8:M${rowIndex - 1})` },
    ];
    totalRow.font = { bold: true };
    totalRow.getCell(11).numFmt = '#,##0';
    totalRow.getCell(12).numFmt = '#,##0';
    totalRow.getCell(13).numFmt = '#,##0';
    totalRow.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    // Total in words row
    rowIndex++;
    worksheet.mergeCells(`A${rowIndex}:M${rowIndex}`);
    const totalInWords = numberToVietnameseWords(totalAmount);
    worksheet.getCell(`A${rowIndex}`).value =
      `Bằng chữ: ${totalInWords.charAt(0).toUpperCase() + totalInWords.slice(1)} chẵn.`;
    worksheet.getCell(`A${rowIndex}`).font = { italic: true };

    // Empty row
    rowIndex += 2;

    // Date and signature rows
    worksheet.mergeCells(`I${rowIndex}:M${rowIndex}`);
    worksheet.getCell(`I${rowIndex}`).value = 'Ngày ... tháng ... năm 2025';
    worksheet.getCell(`I${rowIndex}`).alignment = { horizontal: 'center' };
    worksheet.getCell(`I${rowIndex}`).font = { italic: true };

    rowIndex += 2;
    worksheet.mergeCells(`D${rowIndex}:F${rowIndex}`);
    worksheet.getCell(`D${rowIndex}`).value = 'Người lập bảng';
    worksheet.getCell(`D${rowIndex}`).alignment = { horizontal: 'center' };
    worksheet.getCell(`D${rowIndex}`).font = { bold: true };

    worksheet.mergeCells(`I${rowIndex}:M${rowIndex}`);
    worksheet.getCell(`I${rowIndex}`).value = 'Trưởng phòng Đào tạo';
    worksheet.getCell(`I${rowIndex}`).alignment = { horizontal: 'center' };
    worksheet.getCell(`I${rowIndex}`).font = { bold: true };

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async createAllSummaryExcel(
    archive: archiver.Archiver,
    contractsData: ExportContractDataType[],
    filters: ExportContractsDto | ExportProjectContractsDto,
    yearCode: string,
  ) {
    try {
      // 1. File thống kê chuyển khoản trước thuế
      const beforeTaxExcelBuffer = await this.createTransferSummaryExcel(contractsData, filters, false, yearCode);
      archive.append(beforeTaxExcelBuffer, {
        name: 'Thongke_chuyenkhoan_truocthue.xlsx',
      });
      this.logger.log('✅ Đã thêm file Excel thống kê chuyển khoản trước thuế');

      // 2. File thống kê chuyển khoản sau thuế
      const afterTaxExcelBuffer = await this.createTransferSummaryExcel(contractsData, filters, true, yearCode);
      archive.append(afterTaxExcelBuffer, {
        name: 'Thongke_chuyenkhoan_sauthue.xlsx',
      });
      this.logger.log('✅ Đã thêm file Excel thống kê chuyển khoản sau thuế');

      // 3. File bảng kê tổng hợp thuế
      const taxSummaryExcelBuffer = await this.createTaxSummaryExcel(contractsData);
      archive.append(taxSummaryExcelBuffer, {
        name: 'BangKeTongHopThue.xlsx',
      });
      this.logger.log('✅ Đã thêm file Excel bảng kê tổng hợp thuế');
    } catch (excelError) {
      this.logger.error('Lỗi khi tạo file Excel:', excelError);
    }
  }
}
