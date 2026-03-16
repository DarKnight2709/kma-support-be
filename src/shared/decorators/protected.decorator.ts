import { SetMetadata } from '@nestjs/common';

// Metadata key để xác định endpoint cần được bảo vệ JWT guard nhưng không cần permission guard
export const SKIP_PERMISSION_KEY = 'skipPermission';
export const SkipPermission = () => SetMetadata(SKIP_PERMISSION_KEY, true);
