import * as crypto from 'crypto';
import { pipeline } from 'stream/promises';
import { createReadStream } from 'fs';

/**
 * Tạo HMAC-SHA256 của một file bằng streaming (không load cả file vào RAM).
 */
export async function hmacFileStream(filePath: string, secret: string): Promise<string> {
  const hmac = crypto.createHmac('sha256', secret);
  const readStream = createReadStream(filePath);
  await pipeline(readStream, hmac);
  return hmac.digest('hex');
}

/**
 * Tạo HMAC-SHA256 từ Buffer (dùng khi đã có data trong memory).
 */
export function hmacBuffer(data: Buffer, secret: string): string {
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

/**
 * So sánh constant-time để chống timing attack.
 */
export function verifyHmac(expected: string, actual: string): boolean {
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(actual, 'hex'));
}

/**
 * Hash schema snapshot (object) → SHA-256 hex string.
 * Dùng để fingerprint DB version.
 */
export function hashSchemaSnapshot(snapshot: object): string {
  const normalized = JSON.stringify(snapshot, Object.keys(snapshot as any).sort());
  return crypto.createHash('sha256').update(normalized).digest('hex');
}
