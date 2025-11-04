import { SetMetadata } from '@nestjs/common';

// Metadata key để xác định endpoint cần được bảo vệ JWT guard nhưng không cần permission guard
export const IS_PROTECTED_KEY = 'isProtected';
export const IsProtected = () => SetMetadata(IS_PROTECTED_KEY, true);
