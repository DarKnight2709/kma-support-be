import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';

export class FileUploadResponseDto {
  @ApiProperty({
    description: 'Tên file gốc',
    example: 'image.jpg',
  })
  @IsOptional()
  originalName: string;

  @ApiProperty({
    description: 'Tên file đã được lưu',
    example: '2024-01-15-123456-image.jpg',
  })
  @IsOptional()
  fileName: string;

  @ApiProperty({
    description: 'URL để truy cập file',
    example: 'http://localhost:9000/bucket/2024-01-15-123456-image.jpg',
  })
  @IsOptional()
  url: string;

  @ApiProperty({
    description: 'Kích thước file (bytes)',
    example: 1024000,
  })
  @IsOptional()
  size: number;

  @ApiProperty({
    description: 'MIME type của file',
    example: 'image/jpeg',
  })
  @IsOptional()
  mimeType: string;

  @ApiProperty({
    description: 'Loại file (image/document)',
    example: 'image',
  })
  @IsOptional()
  fileType: 'image' | 'document';

  @ApiProperty({
    description: 'Thời gian upload',
    example: '2024-01-15T10:30:00.000Z',
  })
  @IsOptional()
  uploadedAt: Date;
}

export class MultipleFileUploadResponseDto {
  @ApiProperty({
    description: 'Danh sách file đã upload thành công',
    type: [FileUploadResponseDto],
  })
  files: FileUploadResponseDto[];

  @ApiProperty({
    description: 'Tổng số file đã upload',
    example: 3,
  })
  totalFiles: number;

  @ApiProperty({
    description: 'Tổng kích thước tất cả file (bytes)',
    example: 3072000,
  })
  totalSize: number;
}

export enum INSERT_TO {
  SCIENTIFIC_RESEARCH = 'scientific-research',
}

export class FilesUploadQueryDto {
  @ApiProperty({
    description: 'Xác định nơi lưu trữ file (ví dụ: "contracts", "reports", "avatars")',
    example: 'contracts',
  })
  @IsOptional()
  @IsEnum(INSERT_TO)
  insertTo?: INSERT_TO;
}
