import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { createReadStream, createWriteStream } from 'fs';
import { copyFile, open } from 'fs/promises';
import { finished } from 'stream/promises';

/** 8-byte prefix: encrypted backup payload = MAGIC + IV(16) + ciphertext */
export const BACKUP_AES_MAGIC = Buffer.from('KMABACK2', 'utf8');

/**
 * AES-256-CBC, PKCS#7 padding. Output: MAGIC || IV || ciphertext
 */
export async function encryptFileAes256Cbc(plainPath: string, encPath: string, key: Buffer): Promise<void> {
  if (key.length !== 32) {
    throw new Error('Khóa AES-256 phải dài đúng 32 byte');
  }
  const iv = randomBytes(16);
  const cipher = createCipheriv('aes-256-cbc', key, iv);
  const out = createWriteStream(encPath);
  const input = createReadStream(plainPath);

  out.write(BACKUP_AES_MAGIC);
  out.write(iv);
  input.pipe(cipher).pipe(out);
  await finished(out);
}

/**
 * Giải mã file backup. Nếu không có MAGIC (backup cũ dạng .tar.gz thuần), copy nguyên file ra plainPath.
 * @returns true nếu đã giải mã từ định dạng AES, false nếu là file gzip legacy.
 */
export async function decryptBackupFileIfNeeded(encPath: string, plainPath: string, key: Buffer): Promise<boolean> {
  if (key.length !== 32) {
    throw new Error('Khóa AES-256 phải dài đúng 32 byte');
  }

  const fh = await open(encPath, 'r');
  const header = Buffer.alloc(24);
  let bytesRead = 0;
  try {
    const r = await fh.read(header, 0, 24, 0);
    bytesRead = r.bytesRead;
  } finally {
    await fh.close();
  }

  if (bytesRead < 24 || !header.subarray(0, 8).equals(BACKUP_AES_MAGIC)) {
    await copyFile(encPath, plainPath);
    return false;
  }

  const iv = header.subarray(8, 24);
  const decipher = createDecipheriv('aes-256-cbc', key, iv);
  const input = createReadStream(encPath, { start: 24 });
  const out = createWriteStream(plainPath);
  input.pipe(decipher).pipe(out);
  await finished(out);
  return true;
}
