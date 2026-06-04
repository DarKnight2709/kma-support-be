/* eslint-disable no-useless-escape */
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as archiver from 'archiver';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import * as sharp from 'sharp';
import { ContractEntity, ContractType } from 'src/database/entities/contract.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { facultyDepartmentSelection } from 'src/shared/constants/relation-selection';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import { MinioService } from 'src/shared/services/minio.service';
import { In, Repository } from 'typeorm';
import { ExportSupportingAppendixProjectDto } from '../../contract.dto';

interface CellBorder {
  style: (typeof BorderStyle)[keyof typeof BorderStyle];
  size: number;
  color: string;
}

interface LecturerWithImages {
  id: string;
  fullName: string;
  code: string;
  facultyDepartment: { id: string; name: string; code: string };
  citizenIdFrontBuffer: Buffer | null;
  citizenIdBackBuffer: Buffer | null;
  highestDegreeBuffer: Buffer | null;
  citizenIdFrontMime: string;
  citizenIdBackMime: string;
  highestDegreeMime: string;
}

export interface ExportSupportingAppendixProjectResult {
  archive: archiver.Archiver;
  filename: string;
  metadata: {
    totalFiles: number;
    totalLecturers: number;
    size: number;
  };
}

@Injectable()
export class ExportSupportingAppendixProjectService {
  private readonly bucketName: string;

  constructor(
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepository: Repository<VisitingLecturerEntity>,
    @InjectRepository(ContractEntity)
    private readonly contractsRepository: Repository<ContractEntity>,
    @InjectRepository(ProjectBatchEntity)
    private readonly projectBatchRepository: Repository<ProjectBatchEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    private readonly minioService: MinioService,
    private readonly configService: ConfigService,
  ) {
    this.bucketName = this.configService.get('MINIO_BUCKET_NAME');
  }

  /**
   * Export Supporting Appendix - Xuất phụ lục minh chứng đồ án
   * 1. Lấy danh sách giảng viên mời theo hợp đồng đồ án
   * 2. Dựng từng file docx minh chứng từ ảnh CCCD/bằng cấp và zip lại
   * 3. Trả về stream để download
   */
  async exportSupportingAppendix(
    queryDto: ExportSupportingAppendixProjectDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<ExportSupportingAppendixProjectResult> {
    if (queryDto.facultyDepartmentId && !isAdmin && !permission.scope.includes(queryDto.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền xuất phụ lục minh chứng đồ án ở khoa này');
    }

    const contracts = await this.contractsRepository.find({
      where: {
        type: ContractType.PROJECT,
        projectBatchId: queryDto.projectBatchId,
        educationalSystemId: queryDto.educationalSystemId,
        visitingLecturerId: queryDto.visitingLecturerId,
        isSaved: true,
        facultyDepartmentId: queryDto.facultyDepartmentId
          ? queryDto.facultyDepartmentId
          : !isAdmin
            ? In(permission.scope)
            : undefined,
      },
      select: {
        id: true,
        type: true,
        academicYearId: true,
        projectBatchId: true,
        educationalSystemId: true,
        facultyDepartmentId: true,
        visitingLecturerId: true,
        isSaved: true,
      },
    });

    const visitingLecturerIds = [...new Set(contracts.map((contract) => contract.visitingLecturerId))].filter(Boolean);

    if (visitingLecturerIds.length === 0) {
      throw new NotFoundException('Không có hồ sơ minh chứng nào của giảng viên mời để xuất');
    }

    const visitingLecturers = await this.visitingLecturerRepository.find({
      where: { id: In(visitingLecturerIds) },
      select: {
        id: true,
        fullName: true,
        code: true,
        facultyDepartment: facultyDepartmentSelection,
        citizenIdFront: true,
        citizenIdBack: true,
        highestDegree: true,
      },
      relations: { facultyDepartment: true },
    });

    const lecturersWithImages = await Promise.all(
      visitingLecturers.map(async (lecturer) => {
        const [citizenIdFrontBuffer, citizenIdBackBuffer, highestDegreeBuffer] = await Promise.all([
          this.downloadFile(lecturer.citizenIdFront?.fileName),
          this.downloadFile(lecturer.citizenIdBack?.fileName),
          this.downloadFile(lecturer.highestDegree?.fileName),
        ]);

        return {
          id: lecturer.id,
          fullName: lecturer.fullName,
          code: lecturer.code,
          facultyDepartment: lecturer.facultyDepartment,
          citizenIdFrontBuffer,
          citizenIdBackBuffer,
          highestDegreeBuffer,
          citizenIdFrontMime: lecturer.citizenIdFront?.mimeType ?? 'image/jpeg',
          citizenIdBackMime: lecturer.citizenIdBack?.mimeType ?? 'image/jpeg',
          highestDegreeMime: lecturer.highestDegree?.mimeType ?? 'image/jpeg',
        } as LecturerWithImages;
      }),
    );

    const archive = await this.createZipFromLecturers(lecturersWithImages);

    return {
      archive,
      filename: await this.buildZipName(queryDto),
      metadata: {
        totalFiles: lecturersWithImages.length,
        totalLecturers: lecturersWithImages.length,
        size: archive.pointer(),
      },
    };
  }

  private async downloadFile(fileName: string | undefined): Promise<Buffer | null> {
    if (!fileName) return null;
    return this.minioService.getFile(fileName, this.bucketName);
  }

  private sanitizeFileName(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/\s+/g, '_')
      .replace(/[^a-zA-Z0-9_\-]/g, '');
  }

  private async buildZipName(queryDto: ExportSupportingAppendixProjectDto): Promise<string> {
    const parts: string[] = ['phu_luc_minh_chung_do_an'];
    if (queryDto.projectBatchId) {
      const projectBatch = await this.projectBatchRepository.findOne({ where: { id: queryDto.projectBatchId } });
      if (projectBatch) {
        parts.push(this.sanitizeFileName(projectBatch.name.toLocaleLowerCase()));
      }
    }
    if (queryDto.facultyDepartmentId) {
      const facultyDepartment = await this.facultyDepartmentRepository.findOne({
        where: { id: queryDto.facultyDepartmentId },
      });
      if (facultyDepartment) {
        parts.push(this.sanitizeFileName(facultyDepartment.name.toLocaleLowerCase()));
      }
    }
    if (queryDto.educationalSystemId) {
      const educationalSystem = await this.educationalSystemRepository.findOne({
        where: { id: queryDto.educationalSystemId },
      });
      if (educationalSystem) {
        parts.push(
          this.sanitizeFileName(
            `${educationalSystem.educationLevels}_${educationalSystem.tuitions}_${educationalSystem.studentCategory}`.toLocaleLowerCase(),
          ),
        );
      }
    }
    if (queryDto.visitingLecturerId) {
      const visitingLecturer = await this.visitingLecturerRepository.findOne({
        where: { id: queryDto.visitingLecturerId },
      });
      if (visitingLecturer) {
        parts.push(this.sanitizeFileName(visitingLecturer.fullName.toLocaleLowerCase()));
      }
    }
    return `${parts.join('_')}.zip`;
  }

  private async makeImageRun(buffer: Buffer, mimeType: string): Promise<ImageRun> {
    const ext = mimeType?.split('/')[1] ?? 'jpg';
    const normalized = ext === 'jpeg' ? 'jpg' : ext;
    const imageType = (['png', 'jpg', 'gif', 'bmp', 'svg'].includes(normalized) ? normalized : 'jpg') as
      | 'png'
      | 'jpg'
      | 'gif'
      | 'bmp';
    const metadata = await sharp(buffer).metadata();
    const width = 605;
    const height =
      metadata.width && metadata.height && metadata.width > 0
        ? Math.round((metadata.height / metadata.width) * width)
        : 393;

    return new ImageRun({
      data: buffer,
      transformation: { width, height },
      type: imageType,
    });
  }

  private async makeImageParagraph(buffer: Buffer, mimeType: string): Promise<Paragraph> {
    return new Paragraph({
      children: [await this.makeImageRun(buffer, mimeType)],
      spacing: { after: 160 },
    });
  }

  private makeTableRow(borders: Record<string, CellBorder>, label: string, value: string): TableRow {
    return new TableRow({
      children: [
        new TableCell({
          borders,
          width: { size: 3010, type: WidthType.DXA },
          shading: { fill: 'F2F2F2', type: ShadingType.CLEAR },
          margins: { top: 80, bottom: 80, left: 120, right: 120 },
          children: [
            new Paragraph({
              children: [new TextRun({ text: label, bold: true, size: 22 })],
            }),
          ],
        }),
        new TableCell({
          borders,
          width: { size: 6016, type: WidthType.DXA },
          margins: { top: 80, bottom: 80, left: 120, right: 120 },
          children: [
            new Paragraph({
              children: [new TextRun({ text: value ?? '—', size: 22 })],
            }),
          ],
        }),
      ],
    });
  }

  private async buildDocxForLecturer(lecturer: LecturerWithImages): Promise<Buffer> {
    const border = { style: BorderStyle.SINGLE, size: 1, color: 'CCCCCC' };
    const borders = {
      top: border,
      bottom: border,
      left: border,
      right: border,
    };

    const heading = (text: string) =>
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [new TextRun({ text, bold: true, size: 26 })],
        spacing: { before: 300, after: 120 },
      });

    const missingNote = () =>
      new Paragraph({
        children: [new TextRun({ text: 'Không có file đính kèm.', italics: true, size: 22, color: '888888' })],
        spacing: { after: 160 },
      });

    const citizenIdFrontParagraph = lecturer.citizenIdFrontBuffer
      ? await this.makeImageParagraph(lecturer.citizenIdFrontBuffer, lecturer.citizenIdFrontMime)
      : missingNote();
    const citizenIdBackParagraph = lecturer.citizenIdBackBuffer
      ? await this.makeImageParagraph(lecturer.citizenIdBackBuffer, lecturer.citizenIdBackMime)
      : missingNote();
    const highestDegreeParagraph = lecturer.highestDegreeBuffer
      ? await this.makeImageParagraph(lecturer.highestDegreeBuffer, lecturer.highestDegreeMime)
      : missingNote();

    const sectionChildren: (Paragraph | Table)[] = [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: 'PHỤ LỤC MINH CHỨNG GIẢNG VIÊN MỜI',
            bold: true,
            size: 32,
            allCaps: true,
          }),
        ],
        spacing: { after: 400 },
      }),
      heading('I. THÔNG TIN GIẢNG VIÊN'),
      new Table({
        width: { size: 9026, type: WidthType.DXA },
        columnWidths: [3010, 6016],
        rows: [
          this.makeTableRow(borders, 'Họ và tên', lecturer.fullName),
          this.makeTableRow(borders, 'Mã giảng viên', lecturer.code),
          this.makeTableRow(borders, 'Khoa/Bộ môn', lecturer.facultyDepartment?.name ?? '—'),
        ],
      }),
      new Paragraph({ spacing: { after: 200 } }),
      heading('II. CCCD/CMND – MẶT TRƯỚC'),
      citizenIdFrontParagraph,
      new Paragraph({ spacing: { after: 200 } }),
      heading('III. CCCD/CMND – MẶT SAU'),
      citizenIdBackParagraph,
      new Paragraph({ spacing: { after: 200 } }),
      heading('IV. BẰNG CẤP CAO NHẤT'),
      highestDegreeParagraph,
    ];

    const doc = new Document({
      styles: {
        default: {
          document: { run: { font: 'Times New Roman', size: 24 } },
        },
        paragraphStyles: [
          {
            id: 'Heading2',
            name: 'Heading 2',
            basedOn: 'Normal',
            next: 'Normal',
            quickFormat: true,
            run: { size: 26, bold: true, font: 'Times New Roman' },
            paragraph: { spacing: { before: 240, after: 120 }, outlineLevel: 1 },
          },
        ],
      },
      sections: [
        {
          properties: {
            page: {
              size: { width: 11906, height: 16838 },
              margin: { top: 1134, right: 1134, bottom: 1134, left: 1701 },
            },
          },
          children: sectionChildren,
        },
      ],
    });

    return Packer.toBuffer(doc);
  }

  private async createZipFromLecturers(lecturers: LecturerWithImages[]) {
    const archive = archiver('zip', { zlib: { level: 6 } });
    archive.on('error', (err: Error) => {
      throw new BadRequestException(`Không thể tạo zip: ${err.message}`);
    });

    for (const lecturer of lecturers) {
      const docBuffer = await this.buildDocxForLecturer(lecturer);
      const deptCode = this.sanitizeFileName(lecturer.facultyDepartment?.code ?? 'UNKNOWN');
      const name = this.sanitizeFileName(lecturer.fullName ?? 'UNKNOWN');
      const code = this.sanitizeFileName(lecturer.code ?? 'UNKNOWN');
      archive.append(docBuffer, { name: `${deptCode}_${name}_${code}.docx` });
    }

    return archive;
  }
}
