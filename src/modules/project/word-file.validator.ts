import { FileValidator } from '@nestjs/common';

export class WordFileValidator extends FileValidator {
  constructor() {
    super({});
  }

  isValid(file?: Express.Multer.File): boolean {
    if (!file) return false;

    const allowedMimeTypes = [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
      'application/msword', // .doc
    ];

    return allowedMimeTypes.includes(file.mimetype);
  }

  buildErrorMessage(): string {
    return 'File phải là định dạng Word (.doc hoặc .docx)';
  }
}
