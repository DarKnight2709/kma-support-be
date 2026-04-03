import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import * as archiver from 'archiver';
import { LecturerProjectsResult, LecturerStandardsResult } from 'src/shared/queries/visiting-lecturer-query';
import { ExportContractsDto, ExportProjectContractsDto } from './contract.dto';
import {
  cleanBankNameAndBranch,
  formatContractNumber,
  formatDate,
  numberToVietnameseWords,
} from 'src/shared/utils/utils';
import * as path from 'path';
import * as fs from 'fs';
import * as XlsxTemplate from 'xlsx-template';

type ExportContractDataType = LecturerStandardsResult | LecturerProjectsResult;

type ThongKeChuyenKhoanTruocSauThueItem = {
  stt: number;
  soHopDong: string;
  hoVaTen: string;
  soDienThoai: string;
  maSoThue: string;
  soTaiKhoan: string;
  taiNganHang: string;
  soTien: number;
};

type ThongKeChuyenKhoanTruocSauThueData = {
  noiDung: string;
  giangVien: ThongKeChuyenKhoanTruocSauThueItem[];
  ghiChu: string;
  tongTien: number;
};

type BangKeTongHopThueItem = {
  stt: number;
  soHopDong: string;
  hoVaTen: string;
  noiDungChiTieu: string;
  soCCCD: string;
  ngayCapCCCD: string;
  noiCapCCCD: string;
  diaChiCCCD: string;
  soDienThoai: string;
  maSoThue: string;
  soTien: number;
  tienThue: number;
  tienConLai: number;
};

type BangKeTongHopThueData = {
  giangVien: BangKeTongHopThueItem[];
  soTienBangChu: string;
  tongTien: number;
  tongTienThue: number;
  tongTienConLai: number;
};

@Injectable()
export class ExcelService {
  private readonly logger = new Logger(ExcelService.name);
  private readonly templatesFolderPath = path.join('./templates');
  private readonly bangKeHopDongThuePath = path.join(this.templatesFolderPath, 'bang_ke_tong_hop_thue.xlsx');
  private readonly thongKeChuyenKhoanTruocThuePath = path.join(
    this.templatesFolderPath,
    'thong_ke_chuyen_khoan_truoc_thue.xlsx',
  );
  private readonly thongKeChuyenKhoanSauThuePath = path.join(
    this.templatesFolderPath,
    'thong_ke_chuyen_khoan_sau_thue.xlsx',
  );

  // Excel thống kê chuyển khoản trước/sau thuế
  async createTransferSummaryExcel(
    contractsData: LecturerStandardsResult[] | LecturerProjectsResult[],
    filters: ExportContractsDto | ExportProjectContractsDto,
    isAfterTax: boolean,
    yearCode: string,
    semesterName?: string,
    projectBatch?: string,
  ): Promise<Buffer> {
    const filePath = isAfterTax ? this.thongKeChuyenKhoanSauThuePath : this.thongKeChuyenKhoanTruocThuePath;
    // Kiểm tra template có tồn tại không
    if (!fs.existsSync(filePath)) {
      this.logger.error(`Template thống kê chuyển khoản trước/sau thuế không tồn tại tại đường dẫn: ${filePath}`);
      throw new BadRequestException('Template thống kê chuyển khoản trước/sau thuế không tồn tại');
    }
    const data = fs.readFileSync(filePath);
    const template = new XlsxTemplate(data);

    const giangVien: ThongKeChuyenKhoanTruocSauThueItem[] = [];

    let stt: number = 1;
    for (const contractData of contractsData) {
      const eduSystem = contractData.educationalSystem;
      if (!eduSystem) continue;

      const gross = eduSystem.gross || 0;
      const net = eduSystem.net || 0;

      // Format số hợp đồng với ký tự đầu/cuối
      const contractNumberFormatted = formatContractNumber(
        eduSystem.firstCharacter,
        eduSystem.contractNumber,
        eduSystem.lastCharacter,
      );
      const contractNumberDisplay = eduSystem.contractNumber
        ? `${contractNumberFormatted.length > 0 ? contractNumberFormatted : '            '}/HĐ-ĐT`
        : '            /HĐ-ĐT';

      giangVien.push({
        stt: stt++,
        soHopDong: contractNumberDisplay,
        hoVaTen: contractData.fullName,
        soDienThoai: contractData.phone || '',
        maSoThue: contractData.taxCode || '',
        soTaiKhoan: contractData.bankAccount || '',
        taiNganHang: cleanBankNameAndBranch(contractData.bankName, contractData.bankBranch),
        soTien: isAfterTax ? net : gross,
      });
    }

    const sheetName = isAfterTax ? 'TK chuyển khoản sau thuế' : 'TK chuyển khoản trước thuế';
    const noiDung =
      filters instanceof ExportContractsDto
        ? `Nội dung: ${semesterName || '             '} năm học ${yearCode || '             '}`
        : `Nội dung: ${projectBatch || '             '} năm học ${yearCode || '             '}`;
    const ghiChu = isAfterTax
      ? 'Số tiền chuyển khoản là số tiền sau thuế'
      : 'Số tiền chuyển khoản là số tiền trước thuế';
    const tongTien = giangVien.reduce((acc, item) => acc + item.soTien, 0);

    const templateData: ThongKeChuyenKhoanTruocSauThueData = {
      noiDung,
      giangVien,
      ghiChu,
      tongTien,
    };

    template.substitute(sheetName, templateData);

    const buffer = template.generate({ type: 'nodebuffer' });
    return Buffer.from(buffer);
  }

  // Excel bảng kê tổng hợp thuế
  async createTaxSummaryExcel(contractsData: ExportContractDataType[]): Promise<Buffer> {
    if (!fs.existsSync(this.bangKeHopDongThuePath)) {
      this.logger.error(`Template bảng kê tổng hợp thuế không tồn tại tại đường dẫn: ${this.bangKeHopDongThuePath}`);
      throw new BadRequestException('Template bảng kê tổng hợp thuế không tồn tại');
    }
    const data = fs.readFileSync(this.bangKeHopDongThuePath);
    const template = new XlsxTemplate(data);

    const giangVien: BangKeTongHopThueItem[] = [];

    let stt: number = 1;
    for (const contractData of contractsData) {
      const eduSystem = contractData.educationalSystem;
      if (!eduSystem) continue;

      const gross = eduSystem.gross || 0;
      const tax = eduSystem.tax || 0;
      const net = eduSystem.net || 0;

      // Format số hợp đồng với ký tự đầu/cuối
      const contractNumberFormatted = formatContractNumber(
        eduSystem.firstCharacter,
        eduSystem.contractNumber,
        eduSystem.lastCharacter,
      );
      const contractNumberDisplay = eduSystem.contractNumber
        ? `${contractNumberFormatted.length > 0 ? contractNumberFormatted : '            '}/HĐ-ĐT`
        : '            /HĐ-ĐT';

      giangVien.push({
        stt: stt++,
        soHopDong: contractNumberDisplay,
        hoVaTen: contractData.fullName,
        noiDungChiTieu: 'Hợp đồng giao khoán công việc',
        soCCCD: contractData.citizenId || '',
        ngayCapCCCD: formatDate(contractData.citizenIdIssueDate),
        noiCapCCCD: contractData.citizenIdIssuePlace || '',
        diaChiCCCD: contractData.citizenIdAddress || '',
        soDienThoai: contractData.phone || '',
        maSoThue: contractData.taxCode || '',
        soTien: gross,
        tienThue: tax,
        tienConLai: net,
      });
    }

    const tongTien = giangVien.reduce((acc, item) => acc + item.soTien, 0);
    const tongTienThue = giangVien.reduce((acc, item) => acc + item.tienThue, 0);
    const tongTienConLai = giangVien.reduce((acc, item) => acc + item.tienConLai, 0);

    const totalInWords = numberToVietnameseWords(tongTien);
    const soTienBangChu = `${totalInWords.charAt(0).toUpperCase() + totalInWords.slice(1)} chẵn.`;

    const templateData: BangKeTongHopThueData = {
      giangVien,
      soTienBangChu,
      tongTien,
      tongTienThue,
      tongTienConLai,
    };

    template.substitute('Bảng kê tổng hợp thuế', templateData);

    const buffer = template.generate({ type: 'nodebuffer' });
    return Buffer.from(buffer);
  }

  async createAllSummaryExcel(
    archive: archiver.Archiver,
    contractsData: LecturerStandardsResult[] | LecturerProjectsResult[],
    filters: ExportContractsDto | ExportProjectContractsDto,
    yearCode: string,
    semesterName?: string,
    projectBatch?: string,
  ) {
    try {
      // 1. File thống kê chuyển khoản trước thuế
      const beforeTaxExcelBuffer = await this.createTransferSummaryExcel(
        contractsData,
        filters,
        false,
        yearCode,
        semesterName,
        projectBatch,
      );
      archive.append(beforeTaxExcelBuffer, {
        name: 'Thongke_chuyenkhoan_truocthue.xlsx',
      });
      this.logger.log('✅ Đã thêm file Excel thống kê chuyển khoản trước thuế');

      // 2. File thống kê chuyển khoản sau thuế
      const afterTaxExcelBuffer = await this.createTransferSummaryExcel(
        contractsData,
        filters,
        true,
        yearCode,
        semesterName,
        projectBatch,
      );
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
