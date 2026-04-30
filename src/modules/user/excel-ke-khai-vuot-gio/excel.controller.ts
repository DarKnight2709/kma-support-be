import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { ExcelService } from './excel.service';
import { BlockDef, BlockGroupDef, ColumnDef, DocumentFooter, DocumentHeader } from './excel-block.types';
import { Public } from 'src/shared/decorators/public.decorator';
import { ExportKeKhaiVuotGioQueryDto } from './excel-ke-khai-vuot-gio.dto';

@ApiTags('Excel')
@Controller('excel')
export class ExcelController {
  constructor(private readonly excelService: ExcelService) {}

  @Public()
  @Get('ke-khai-vuot-gio')
  @ApiOperation({ summary: 'Xuất file kê khai vượt giờ theo giảng viên và năm học' })
  async exportKeKhaiVuotGio(@Query() query: ExportKeKhaiVuotGioQueryDto, @Res() res: Response): Promise<void> {
    const buffer = await this.excelService.createKeKhaiVuotGioDocument(query.userId, query.academicYearId);
    const excelBuffer = Buffer.from(buffer as ArrayBuffer);

    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="ke-khai-vuot-gio.xlsx"',
      'Content-Length': excelBuffer.byteLength.toString(),
    });
    res.send(excelBuffer);
  }

  /**
   * GET /excel-ke-khai-vuot-gio/demo
   * Returns an .xlsx file that matches the layout shown in the design image.
   */
  @Public()
  @Get('demo')
  async downloadDemo(@Res() res: Response): Promise<void> {
    const columnsA1: ColumnDef[] = [
      { label: 'TT', align: 'center' },
      { label: 'Tên học phần', align: 'left' },
      { label: 'Số TC (HT)', align: 'center', isNumeric: true },
      {
        label: 'Đối tượng (Lào, Cuba, Campuchia, Việt Nam, Đóng HP)',
        align: 'center',
        validation: ['Lào', 'Cuba', 'Campuchia', 'Việt Nam', 'Đóng HP'],
        highlightColumn: true,
      },
      {
        label: 'Số tiết theo TKB',
        align: 'center',
        isNumeric: true,
        includeInSubtotal: true,
        numericFormat: { decimalPlaces: 2, useThousandsSeparator: true },
      },
      {
        label: 'Số tiết QC',
        align: 'center',
        isNumeric: true,
        includeInSubtotal: true,
        numericFormat: { decimalPlaces: 2, useThousandsSeparator: true },
      },
    ];

    const blockA1: BlockDef = {
      title: {
        label: 'Giảng dạy',
        bulletLines: [
          { text: 'Ghi rõ đối tượng giảng dạy, coi chấm chi cho từng lớp:' },
          { text: '  - Mật mã: Việt Nam; Lào; Cuba; Campuchia' },
          { text: '  - Đóng HP' },
        ],
      },
      columns: columnsA1,
      sections: [
        {
          label: 'Học kỳ I - Đào tạo chuyên ngành Kỹ thuật mật mã',
          annotation: '(ghi rõ đối tượng cho từng lớp)',
          rows: [
            {
              cells: [1, 'Mạng máy tính', 2, 'Việt Nam', 60.45, 60.45],
            },
            { cells: [2, '', '', '', 0, 0] },
          ],
        },
        {
          label: 'Học kỳ I - Đào tạo hệ đóng học phí',
          annotation: '(ghi rõ đối tượng cho từng lớp)',
          rows: [{ cells: [1, '', '', '', 0, 0] }, { cells: [2, '', '', '', 0, 0] }],
        },
        {
          label: 'Học kỳ II - Đào tạo chuyên ngành Kỹ thuật mật mã',
          annotation: '(ghi rõ đối tượng cho từng lớp)',
          rows: [{ cells: [1, '', '', '', 0, 0] }, { cells: [2, '', '', '', 0, 0] }, { cells: [3, '', '', '', 0, 0] }],
        },
        {
          label: 'Học kỳ II - Đào tạo hệ đóng học phí',
          annotation: '(ghi rõ đối tượng cho từng lớp)',
          rows: [{ cells: [1, '', '', '', 0, 0] }, { cells: [2, '', '', '', 0, 0] }],
        },
      ],
    };

    const columnsA2: ColumnDef[] = [
      { label: 'TT', align: 'center' },
      { label: 'Tên học phần', align: 'left' },
      {
        label: 'Ra đề/ Coi thi/ Chấm thi kết thúc học phần',
        align: 'center',
        validation: ['Ra đề', 'Coi thi', 'Chấm thi', 'Ra đề + Coi thi', 'Ra đề + Chấm thi'],
      },
      { label: 'Lớp học phần', align: 'center' },
      {
        label: 'Đối tượng (Lào, Cuba, Campuchia, Việt Nam, Đóng HP)',
        align: 'center',
        highlightColumn: true,
        validation: ['Lào', 'Cuba', 'Campuchia', 'Việt Nam', 'Đóng HP'],
      },
      { label: 'Số sinh viên của lớp', align: 'center' },
      {
        label: 'Số tiết ra đề/ Coi thi/ Chấm thi',
        align: 'center',
        includeInSubtotal: true,
      },
    ];

    const blockA2: BlockDef = {
      title: {
        label: 'Đánh giá kết thúc học phần',
        annotation: '(theo tổng hợp của phòng Khảo thí và đảm bảo chất lượng)',
      },
      columns: columnsA2,
      sections: [
        {
          label: 'Học kỳ I - Đào tạo chuyên ngành Kỹ thuật mật mã',
          annotation: '(ghi rõ đối tượng cho từng lớp)',
          rows: [
            { cells: [1, 'Toán rời rạc', 'Ra đề', 'MMT01', 'Việt Nam', 42, 12] },
            { cells: [2, 'Cấu trúc dữ liệu', 'Coi thi', 'MMT02', 'Việt Nam', 38, 8] },
          ],
        },
        {
          label: 'Học kỳ I - Đào tạo hệ đóng học phí',
          annotation: '(ghi rõ đối tượng cho từng lớp)',
          rows: [
            { cells: [1, 'An toàn mạng', 'Ra đề + Coi thi', 'ATTT01', 'Đóng HP', 45, 15] },
            { cells: [2, 'Kỹ thuật mật mã', 'Chấm thi', 'MM01', 'Đóng HP', 40, 10] },
          ],
        },
        {
          label: 'Học kỳ II - Đào tạo chuyên ngành Kỹ thuật mật mã',
          annotation: '(ghi rõ đối tượng cho từng lớp)',
          rows: [
            { cells: [1, 'Hệ điều hành', 'Coi thi', 'MMT03', 'Lào', 30, 6] },
            { cells: [2, 'Mật mã ứng dụng', 'Ra đề + Chấm thi', 'MMT04', 'Campuchia', 28, 11] },
          ],
        },
        {
          label: 'Học kỳ II - Đào tạo hệ đóng học phí',
          annotation: '(ghi rõ đối tượng cho từng lớp)',
          rows: [
            { cells: [1, 'Trí tuệ nhân tạo', 'Ra đề', 'AI01', 'Đóng HP', 52, 14] },
            { cells: [2, 'Cơ sở dữ liệu', 'Chấm thi', 'CSDL02', 'Đóng HP', 48, 9] },
          ],
        },
      ],
    };

    const columnsB: ColumnDef[] = [
      { label: 'TT', align: 'center' },
      { label: 'Họ tên NCS, Học viên, Sinh viên', align: 'left' },
      {
        label: 'Khóa đào tạo',
        align: 'center',
      },
      { label: 'Số QĐ Giao Luận án, Luận văn, đồ án', align: 'center' },
      {
        label: 'Số người HD',
        align: 'center',
      },
      { label: 'HD chính/HD hai', align: 'center' },
      {
        label: 'Số tiết quy đổi',
        align: 'center',
        includeInSubtotal: true,
      },
    ];

    const blockB: BlockDef = {
      columns: columnsB,
      sections: [
        {
          label: 'Hướng dẫn cho sinh viên Mật mã đối tượng Việt Nam',
          rows: [{ cells: [1, '', '', '', '', '', 0] }, { cells: [2, '', '', '', '', '', 0] }],
        },
        {
          label: 'Hướng dẫn cho sinh viên Mật mã đối tượng Lào',
          rows: [
            { cells: [1, 'Phanla Thepphavong', 'CNTT Lào', '', 1, 'HD Chính', 20] },
            { cells: [2, '', '', '', '', '', 0] },
          ],
        },
        {
          label: 'Hướng dẫn cho sinh viên Mật mã đối tượng Cuba',
          rows: [{ cells: [1, '', '', '', '', '', 0] }, { cells: [2, '', '', '', '', '', 0] }],
        },
        {
          label: 'Hướng dẫn cho sinh viên Mật mã đối tượng Campuchia',
          rows: [{ cells: [1, '', '', '', '', '', 0] }, { cells: [2, '', '', '', '', '', 0] }],
        },
        {
          label: 'Hướng dẫn cho sinh viên hệ đóng học phí',
          rows: [
            { cells: [1, 'Nguyễn Tùng Dương', 'CT6', '', 2, 'HD hai', 12] },
            { cells: [2, 'Đoàn Minh Phương', 'CT6', '', 2, 'HD hai', 12] },
            { cells: [3, 'Bùi Đức Trọng', 'CT6', '', 2, 'HD hai', 12] },
            { cells: [4, 'Nguyễn Quang Tùng', 'CT6', '', 2, 'HD hai', 12] },
            { cells: [5, 'Nguyễn Thị Hồng Ngân', 'CT6', '', 2, 'HD hai', 12] },
            { cells: [6, 'Thân Nhân Chính', 'CT6', '', 2, 'HD hai', 12] },
            { cells: [7, 'Đỗ Mạnh Nghĩa', 'CT6', '', 2, 'HD hai', 12] },
            { cells: [8, 'Nguyễn Văn Phú Thịnh', 'CT6', '', 2, 'HD hai', 8] },
            { cells: [9, 'Đinh Bảo Sơn', 'CT6', '', 2, 'HD hai', 8] },
          ],
        },
      ],
    };

    const groups: BlockGroupDef[] = [
      {
        title: {
          label: 'GIẢNG DẠY VÀ ĐÁNH GIÁ HỌC PHẦN',
          annotation: '(không thống kê số giờ đã được thanh toán)',
        },
        blocks: [blockA1, blockA2],
        finalTotal: { colIndex: 6 },
      },
      {
        title: {
          label: 'HƯỚNG DẪN LUẬN ÁN, LUẬN VĂN, ĐỒ ÁN TỐT NGHIỆP',
        },
        blocks: [blockB],
        finalTotal: { colIndex: 6 },
      },
    ];

    const header: DocumentHeader = {
      leftTop: 'HỌC VIỆN KỸ THUẬT MẬT MÃ',
      leftSub: 'KHOA CÔNG NGHỆ THÔNG TIN',
      rightTop: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
      rightSub: 'Độc lập - Tự do - Hạnh phúc',
      dateLine: 'Hà Nội, ngày ...... tháng ...... năm 2026',
      title: 'KÊ KHAI',
      subtitle: 'Khối lượng thực hiện nhiệm vụ đào tạo, khoa học và công nghệ năm học 2026 - 2027',
      legalNote:
        '(Căn cứ theo QĐ 1267/QĐ-HVM ngày 04 tháng 12 năm 2025 về việc ban hành Quy định mức giờ chuẩn giảng dạy và nghiên cứu khoa học đối với nhà giáo và trợ lý nghiên cứu tại Học viện Kỹ thuật mật mã',
      personalFields: [
        { label: 'Họ và tên:', value: 'Nguyễn Văn A' },
        { label: 'Ngày sinh:', value: '11/11/1987' },
        { label: 'Học hàm, học vị:', value: 'Tiến sĩ', fullWidth: true },
        { label: 'Chức vụ hiện nay (Đảng, CQ, đoàn thể):', value: 'Giảng viên', fullWidth: true },
        { label: 'Hệ số lương:', value: '5.6', fullWidth: true, highlightValue: true },
        {
          label: 'Thu nhập (lương thực nhận, không tính phụ cấp học hàm, học vị):',
          value: '19.000.000',
          fullWidth: true,
          highlightValue: true,
        },
      ],
      totalCols: 7,
    };

    const footer: DocumentFooter = {
      totalCols: 7,
    };

    const buffer = await this.excelService.createDocument({
      header,
      groups,
      footer,
      sheetName: 'Demo_Vuot_Gio',
      rowGap: 0,
    });

    const excelBuffer = Buffer.from(buffer as ArrayBuffer);

    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="demo.xlsx"',
      'Content-Length': excelBuffer.byteLength.toString(),
    });
    res.send(excelBuffer);
  }
}
