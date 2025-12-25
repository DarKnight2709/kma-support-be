import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { ConfigService } from 'src/shared/services/config.service';
import {
  DocumentPermissions,
  GetOnlyOfficeConfigDto,
  OnlyOfficeDocumentConfig,
  OnlyOfficeDocumentType,
  OnlyOfficeMode,
} from './dto/onlyoffice-config.dto';

/**
 * File extension to document type mapping
 */
const DOCUMENT_TYPE_MAP: Record<string, OnlyOfficeDocumentType> = {
  // Word documents
  '.doc': 'word',
  '.docx': 'word',
  '.odt': 'word',
  '.rtf': 'word',
  '.txt': 'word',
  '.pdf': 'word',
  // Spreadsheets
  '.xls': 'cell',
  '.xlsx': 'cell',
  '.ods': 'cell',
  '.csv': 'cell',
  // Presentations
  '.ppt': 'slide',
  '.pptx': 'slide',
  '.odp': 'slide',
};

/**
 * File extension to file type mapping (without dot)
 */
const FILE_TYPE_MAP: Record<string, string> = {
  '.doc': 'doc',
  '.docx': 'docx',
  '.odt': 'odt',
  '.rtf': 'rtf',
  '.txt': 'txt',
  '.pdf': 'pdf',
  '.xls': 'xls',
  '.xlsx': 'xlsx',
  '.ods': 'ods',
  '.csv': 'csv',
  '.ppt': 'ppt',
  '.pptx': 'pptx',
  '.odp': 'odp',
};

@Injectable()
export class OnlyOfficeConfigService {
  constructor(private readonly configService: ConfigService) {}

  /**
   * Detect document type from URL based on file extension
   * @param url - Document URL
   * @returns Document type ('word', 'cell', or 'slide')
   * @throws BadRequestException if URL is invalid or extension is unsupported
   */
  detectDocumentType(url: string): {
    documentType: OnlyOfficeDocumentType;
    fileType: string;
  } {
    if (!url || typeof url !== 'string') {
      throw new BadRequestException('Invalid document URL format');
    }

    // Extract file extension from URL (handle query params)
    const urlWithoutParams = url.split('?')[0];
    const lastDotIndex = urlWithoutParams.lastIndexOf('.');

    if (lastDotIndex === -1) {
      throw new BadRequestException('Document URL must have a file extension');
    }

    const extension = urlWithoutParams.substring(lastDotIndex).toLowerCase();
    const documentType = DOCUMENT_TYPE_MAP[extension];
    const fileType = FILE_TYPE_MAP[extension];

    if (!documentType || !fileType) {
      throw new BadRequestException(`Unsupported document type: ${extension}`);
    }

    return { documentType, fileType };
  }

  /**
   * Build document permissions based on mode
   * @param mode - 'edit' or 'view'
   * @returns DocumentPermissions object
   */
  buildPermissions(mode: OnlyOfficeMode): DocumentPermissions {
    const isEditMode = mode === 'edit';

    return {
      comment: isEditMode,
      copy: true,
      download: true,
      edit: isEditMode,
      fillForms: isEditMode,
      modifyContentControl: isEditMode,
      modifyFilter: isEditMode,
      print: true,
      review: isEditMode,
    };
  }

  /**
   * Generate OnlyOffice document configuration with signed JWT token
   * @param params - Configuration parameters
   * @returns OnlyOfficeDocumentConfig with JWT token
   */
  async generateDocumentConfig(
    params: GetOnlyOfficeConfigDto,
  ): Promise<OnlyOfficeDocumentConfig> {
    // Get secret key from environment
    const secret = this.configService.get('ONLYOFFICE_SECRET');

    if (!secret) {
      throw new InternalServerErrorException(
        'OnlyOffice secret key is not configured',
      );
    }

    // Detect document type from URL
    const { documentType, fileType } = this.detectDocumentType(
      params.documentUrl,
    );

    // Build permissions based on mode
    const mode = params.mode || 'view';
    const permissions = this.buildPermissions(mode);

    // Get callback URL (use provided or default from config)
    const callbackUrl =
      params.callbackUrl ||
      this.configService.get('ONLYOFFICE_CALLBACK_URL') ||
      '';

    // Build the configuration object
    const config: Omit<OnlyOfficeDocumentConfig, 'token'> = {
      documentServerUrl: this.configService.get(
        'ONLYOFFICE_DOCUMENT_SERVER_URL',
      ),
      document: {
        fileType,
        key: params.documentKey,
        title: params.documentTitle,
        url: params.documentUrl,
        permissions,
      },
      documentType,
      editorConfig: {
        callbackUrl,
        mode,
        user: {
          id: params.userId,
          name: params.userName,
        },
      },
    };

    // Build JWT payload (OnlyOffice v7.1+ requires specific structure)
    const jwtPayload = {
      document: {
        key: params.documentKey,
        permissions,
        url: params.documentUrl,
      },
      editorConfig: {
        callbackUrl,
        mode,
      },
    };

    // Sign the JWT token with HS256 algorithm
    const token = jwt.sign(jwtPayload, secret, {
      algorithm: 'HS256',
    });

    return {
      ...config,
      token,
    };
  }
}
