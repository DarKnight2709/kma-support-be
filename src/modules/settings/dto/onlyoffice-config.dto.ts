import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';

/**
 * Document permissions interface for OnlyOffice
 */
export interface DocumentPermissions {
  comment: boolean;
  copy: boolean;
  download: boolean;
  edit: boolean;
  fillForms: boolean;
  modifyContentControl: boolean;
  modifyFilter: boolean;
  print: boolean;
  review: boolean;
}

/**
 * OnlyOffice document type based on file extension
 */
export type OnlyOfficeDocumentType = 'word' | 'cell' | 'slide';

/**
 * Mode for opening document
 */
export type OnlyOfficeMode = 'edit' | 'view';

/**
 * DTO for requesting OnlyOffice document configuration
 */
export class GetOnlyOfficeConfigDto {
  @ApiProperty({
    description: 'URL tới file document',
    example: 'https://example.com/documents/file.docx',
  })
  @IsString()
  @IsNotEmpty()
  documentUrl: string;

  @ApiProperty({
    description: 'Unique key cho document session',
    example: 'doc-key-12345',
  })
  @IsString()
  @IsNotEmpty()
  documentKey: string;

  @ApiProperty({
    description: 'Tên hiển thị của document',
    example: 'My Document.docx',
  })
  @IsString()
  @IsNotEmpty()
  documentTitle: string;

  @ApiPropertyOptional({
    description: 'Chế độ mở document',
    enum: ['edit', 'view'],
    default: 'view',
  })
  @IsEnum(['edit', 'view'])
  @IsOptional()
  mode?: OnlyOfficeMode = 'view';

  @ApiProperty({
    description: 'ID của user',
    example: 'user-123',
  })
  @IsString()
  @IsNotEmpty()
  userId: string;

  @ApiProperty({
    description: 'Tên hiển thị của user',
    example: 'Nguyen Van A',
  })
  @IsString()
  @IsNotEmpty()
  userName: string;

  @ApiPropertyOptional({
    description: 'URL callback khi save document',
    example: 'https://your-server.com/api/onlyoffice/callback',
  })
  @IsString()
  @IsOptional()
  callbackUrl?: string;
}

/**
 * Response interface for OnlyOffice document configuration
 */
export interface OnlyOfficeDocumentConfig {
  documentServerUrl: string;
  document: {
    fileType: string;
    key: string;
    title: string;
    url: string;
    permissions: DocumentPermissions;
  };
  documentType: OnlyOfficeDocumentType;
  editorConfig: {
    callbackUrl: string;
    mode: OnlyOfficeMode;
    user: {
      id: string;
      name: string;
    };
  };
  token: string;
}
