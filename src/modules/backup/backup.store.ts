import * as fs from 'fs/promises';
import { existsSync } from 'node:fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

export enum BackupStorageType {
  LOCAL = 'LOCAL',
  MINIO = 'MINIO',
  BOTH = 'BOTH',
}

/** Nội dung archive: chỉ PostgreSQL hay kèm dữ liệu các bucket MinIO (trừ bucket backup). */
export enum BackupContentType {
  DATABASE_ONLY = 'DATABASE_ONLY',
  DATABASE_AND_MINIO = 'DATABASE_AND_MINIO',
}

export enum BackupStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export interface BackupRecord {
  id: string;
  schemaHash: string;
  schemaSnapshot: object;
  fileHmac: string;
  fileSize: string;
  storageType: BackupStorageType;
  /** Bản ghi cũ có thể thiếu — coi như DATABASE_AND_MINIO. */
  contentType?: BackupContentType;
  status: BackupStatus;
  minioPath: string | null;
  localPath: string | null;
  minioBuckets: string[];
  errorMessage?: string;
  createdAt: string; // ISO 8601
}

export class BackupStore {
  private readonly indexPath: string;

  /** Gọi init() ngay sau khi khởi tạo để đảm bảo thư mục tồn tại. */
  constructor(private readonly dir: string) {
    this.indexPath = path.join(dir, 'index.json');
  }

  async init(): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
    if (!existsSync(this.indexPath)) {
      await fs.writeFile(this.indexPath, '[]', 'utf-8');
    }
  }

  // ─── Read ──────────────────────────────────────────────────────────────────

  async list(): Promise<BackupRecord[]> {
    return this.readIndex();
  }

  async findById(id: string): Promise<BackupRecord | null> {
    const records = await this.readIndex();
    return records.find((r) => r.id === id) ?? null;
  }

  // ─── Write ─────────────────────────────────────────────────────────────────

  async create(partial: Omit<BackupRecord, 'id' | 'createdAt'>): Promise<BackupRecord> {
    const record: BackupRecord = {
      id: uuidv4(),
      createdAt: new Date().toISOString(),
      ...partial,
    };
    const records = await this.readIndex();
    records.unshift(record); // mới nhất đứng đầu
    await this.writeIndex(records);
    return record;
  }

  async update(id: string, patch: Partial<Omit<BackupRecord, 'id' | 'createdAt'>>): Promise<BackupRecord> {
    const records = await this.readIndex();
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error(`BackupRecord ${id} not found`);
    records[idx] = { ...records[idx], ...patch };
    await this.writeIndex(records);
    return records[idx];
  }

  async remove(id: string): Promise<void> {
    const records = await this.readIndex();
    const filtered = records.filter((r) => r.id !== id);
    if (filtered.length === records.length) throw new Error(`BackupRecord ${id} not found`);
    await this.writeIndex(filtered);
  }

  async replaceAll(records: BackupRecord[]): Promise<void> {
    // Keep newest items first, same ordering contract as create().
    const sorted = [...records].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    await this.writeIndex(sorted);
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private async readIndex(): Promise<BackupRecord[]> {
    const raw = await fs.readFile(this.indexPath, 'utf-8');
    return JSON.parse(raw) as BackupRecord[];
  }

  private async writeIndex(records: BackupRecord[]): Promise<void> {
    // Ghi atomic: write → rename để tránh corrupt nếu process crash giữa chừng
    const tmp = `${this.indexPath}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(records, null, 2), 'utf-8');
    await fs.rename(tmp, this.indexPath);
  }
}
