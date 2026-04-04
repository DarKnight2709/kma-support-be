import { Injectable, Logger } from '@nestjs/common';
import * as archiver from 'archiver';
import { LecturerProjectsResult, LecturerStandardsResult } from 'src/shared/queries/visiting-lecturer-query';
import { ExportContractsDto, ExportProjectContractsDto } from '../../contract.dto';
import { cleanBankNameAndBranch, formatContractDisplay, formatDate } from 'src/shared/utils/utils';
import * as path from 'path';
import { BaseXlsxService } from '../base-service/base-excel-export.service';

type ExportContractDataType = LecturerStandardsResult | LecturerProjectsResult;

// ─── Types cho từng template ──────────────────────────────────────────────────

type ThongKeChuyenKhoanItem = {
  stt: number;
  soHopDong: string;
  hoVaTen: string;
  soDienThoai: string;
  maSoThue: string;
  soTaiKhoan: string;
  taiNganHang: string;
  soTien: number;
};

type ThongKeChuyenKhoanData = {
  noiDung: string;
  giangVien: ThongKeChuyenKhoanItem[];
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

// ─────────────────────────────────────────────────────────────────────────────

@Injectable()
export class ExcelService extends BaseXlsxService {
  readonly logger = new Logger(ExcelService.name);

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

  // ─── Excel thống kê chuyển khoản trước/sau thuế ──────────────────────────────
  async createTransferSummaryExcel({
    contractsData,
    filters,
    yearCode,
    projectBatch,
    isAfterTax,
    semesterName,
  }: {
    contractsData: LecturerStandardsResult[] | LecturerProjectsResult[];
    filters: ExportContractsDto | ExportProjectContractsDto;
    yearCode: string;
    semesterName?: string;
    projectBatch?: string;
    isAfterTax?: boolean;
  }): Promise<Buffer> {
    const templatePath = isAfterTax ? this.thongKeChuyenKhoanSauThuePath : this.thongKeChuyenKhoanTruocThuePath;
    const templateLabel = 'Template thống kê chuyển khoản trước/sau thuế';

    let stt = 1;
    const giangVien: ThongKeChuyenKhoanItem[] = [];

    for (const contractData of contractsData) {
      const eduSystem = contractData.educationalSystem;
      if (!eduSystem) continue;

      giangVien.push({
        stt: stt++,
        soHopDong: formatContractDisplay(eduSystem.firstCharacter, eduSystem.contractNumber, eduSystem.lastCharacter),
        hoVaTen: contractData.fullName,
        soDienThoai: contractData.phone || '',
        maSoThue: contractData.taxCode || '',
        soTaiKhoan: contractData.bankAccount || '',
        taiNganHang: cleanBankNameAndBranch(contractData.bankName, contractData.bankBranch),
        soTien: isAfterTax ? eduSystem.net || 0 : eduSystem.gross || 0,
      });
    }

    const noiDung =
      filters instanceof ExportContractsDto
        ? `Nội dung: ${semesterName || '             '} năm học ${yearCode || '             '}`
        : `Nội dung: ${projectBatch || '             '} năm học ${yearCode || '             '}`;

    const sheetName = isAfterTax ? 'TK chuyển khoản sau thuế' : 'TK chuyển khoản trước thuế';
    const templateData: ThongKeChuyenKhoanData = {
      noiDung,
      giangVien,
      ghiChu: isAfterTax ? 'Số tiền chuyển khoản là số tiền sau thuế' : 'Số tiền chuyển khoản là số tiền trước thuế',
      tongTien: giangVien.reduce((acc, item) => acc + item.soTien, 0),
    };

    return this.buildSingleSheetBuffer(templatePath, sheetName, templateData, templateLabel);
  }

  // ─── Excel bảng kê tổng hợp thuế ─────────────────────────────────────────────
  async createTaxSummaryExcel(contractsData: ExportContractDataType[]): Promise<Buffer> {
    let stt = 1;
    const giangVien: BangKeTongHopThueItem[] = [];

    for (const contractData of contractsData) {
      const eduSystem = contractData.educationalSystem;
      if (!eduSystem) continue;

      giangVien.push({
        stt: stt++,
        soHopDong: formatContractDisplay(eduSystem.firstCharacter, eduSystem.contractNumber, eduSystem.lastCharacter),
        hoVaTen: contractData.fullName,
        noiDungChiTieu: 'Hợp đồng giao khoán công việc',
        soCCCD: contractData.citizenId || '',
        ngayCapCCCD: formatDate(contractData.citizenIdIssueDate),
        noiCapCCCD: contractData.citizenIdIssuePlace || '',
        diaChiCCCD: contractData.citizenIdAddress || '',
        soDienThoai: contractData.phone || '',
        maSoThue: contractData.taxCode || '',
        soTien: eduSystem.gross || 0,
        tienThue: eduSystem.tax || 0,
        tienConLai: eduSystem.net || 0,
      });
    }

    const tongTien = giangVien.reduce((acc, item) => acc + item.soTien, 0);
    const templateData: BangKeTongHopThueData = {
      giangVien,
      soTienBangChu: this.formatMoneyInWords(tongTien),
      tongTien,
      tongTienThue: giangVien.reduce((acc, item) => acc + item.tienThue, 0),
      tongTienConLai: giangVien.reduce((acc, item) => acc + item.tienConLai, 0),
    };

    return this.buildSingleSheetBuffer(
      this.bangKeHopDongThuePath,
      'Bảng kê tổng hợp thuế',
      templateData,
      'Template bảng kê tổng hợp thuế',
    );
  }

  // ─── Tạo cả 3 file Excel rồi append vào archive ZIP ──────────────────────────
  async createAllSummaryExcel(
    archive: archiver.Archiver,
    contractsData: LecturerStandardsResult[] | LecturerProjectsResult[],
    filters: ExportContractsDto | ExportProjectContractsDto,
    yearCode: string,
    semesterName?: string,
    projectBatch?: string,
  ): Promise<void> {
    const sharedArgs = { contractsData, filters, yearCode, semesterName, projectBatch } as const;

    try {
      const beforeTax = await this.createTransferSummaryExcel({ ...sharedArgs, isAfterTax: true });
      archive.append(beforeTax, { name: 'Thongke_chuyenkhoan_truocthue.xlsx' });
      this.logger.log('✅ Đã thêm file Excel thống kê chuyển khoản trước thuế');

      const afterTax = await this.createTransferSummaryExcel({ ...sharedArgs, isAfterTax: false });
      archive.append(afterTax, { name: 'Thongke_chuyenkhoan_sauthue.xlsx' });
      this.logger.log('✅ Đã thêm file Excel thống kê chuyển khoản sau thuế');

      const taxSummary = await this.createTaxSummaryExcel(contractsData);
      archive.append(taxSummary, { name: 'BangKeTongHopThue.xlsx' });
      this.logger.log('✅ Đã thêm file Excel bảng kê tổng hợp thuế');
    } catch (error) {
      this.logger.error('Lỗi khi tạo file Excel:', error);
    }
  }
}
