import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { exec } from 'child_process';
import { createReadStream, createWriteStream } from 'fs';
import * as fs from 'fs/promises';
import { Client } from 'minio';
import { existsSync } from 'node:fs';
import * as os from 'os';
import * as path from 'path';
import { BackupResponseDto, CreateBackupDto, RestoreBackupDto } from 'src/modules/backup/backup.dto';
import { BackupGateway } from 'src/modules/backup/backup.gateway';
import {
  BackupContentType,
  BackupRecord,
  BackupStatus,
  BackupStorageType,
  BackupStore,
} from 'src/modules/backup/backup.store';
import { InjectMinio } from 'src/shared/decorators/minio.decorator';
import { ConfigService } from 'src/shared/services/config.service';
import { decryptBackupFileIfNeeded, encryptFileAes256Cbc } from 'src/shared/utils/backup-aes.util';
import { hashSchemaSnapshot, hmacFileStream, verifyHmac } from 'src/shared/utils/hmac.util';
import type { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { DataSource } from 'typeorm';
import { promisify } from 'util';

const execAsync = promisify(exec);

/** Giảm số lượng objects mỗi page để tránh XML parser OOM */
const MINIO_LIST_OBJECTS_PAGE_SIZE = 500;

@Injectable()
export class BackupService implements OnModuleInit {
  private readonly hmacSecret: string;
  private readonly backupAesKey: Buffer;
  private readonly localBackupDir: string;
  private readonly backupBucketDir: string;
  private readonly store: BackupStore;
  private readonly logger = new Logger(BackupService.name);

  constructor(
    @InjectMinio() private readonly minioClient: Client,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
    private readonly backupV2Gateway: BackupGateway,
  ) {
    this.hmacSecret = this.configService.get('BACKUP_HMAC_SECRET');
    this.localBackupDir = this.configService.get('BACKUP_LOCAL_DIR');
    this.backupBucketDir = this.configService.get('BACKUP_BUCKET_NAME');
    this.backupAesKey = Buffer.from(this.configService.get('BACKUP_AES256_KEY'), 'hex');
    this.store = new BackupStore(this.localBackupDir);
  }

  async onModuleInit(): Promise<void> {
    await this.store.init();
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // PUBLIC API
  // ─────────────────────────────────────────────────────────────────────────────

  async createBackup(dto: CreateBackupDto): Promise<BackupResponseDto> {
    const operationId = this.backupV2Gateway.beginOperation('BACKUP');
    const storageType = dto.storageType ?? BackupStorageType.BOTH;
    const contentType = dto.contentType ?? BackupContentType.DATABASE_ONLY;

    const record = await this.store.create({
      schemaHash: '',
      schemaSnapshot: {},
      fileHmac: '',
      fileSize: '0',
      storageType,
      contentType,
      status: BackupStatus.PENDING,
      minioBuckets: [],
      minioPath: null,
      localPath: null,
    });

    const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'backup-'));

    try {
      const schemaSnapshot = await this.getSchemaSnapshot();
      const schemaHash = hashSchemaSnapshot(schemaSnapshot);

      // pg_dump
      const pgDumpPath = path.join(workDir, 'database.dump');
      await this.dumpPostgres(pgDumpPath);

      const minioBuckets =
        contentType === BackupContentType.DATABASE_AND_MINIO ? await this.dumpAllMinioBuckets(workDir) : [];

      // metadata.json
      const metadata = {
        backupId: record.id,
        schemaHash,
        schemaSnapshot,
        contentType,
        minioBuckets,
        createdAt: record.createdAt,
        appVersion: process.env.npm_package_version ?? 'unknown',
      };
      await fs.writeFile(path.join(workDir, 'metadata.json'), JSON.stringify(metadata, null, 2), 'utf-8');

      // Tạo .tar.gz
      const plainName = `backup_${record.id}_${Date.now()}.tar.gz`;
      const archivePath = path.join(os.tmpdir(), plainName);
      await this.createTarGz(workDir, archivePath);

      // HMAC trước khi mã hóa
      const fileHmac = await hmacFileStream(archivePath, this.hmacSecret);

      // Mã hóa AES-256-CBC
      const encName = plainName.replace(/\.tar\.gz$/, '.tar.gz.enc');
      const encPath = path.join(os.tmpdir(), encName);
      await encryptFileAes256Cbc(archivePath, encPath, this.backupAesKey);
      const fileSize = (await fs.stat(encPath)).size.toString();

      // Lưu file
      let minioPath: string | null = null;
      let localPath: string | null = null;

      if (storageType === BackupStorageType.MINIO || storageType === BackupStorageType.BOTH) {
        minioPath = await this.uploadToMinio(encPath, encName);
      }
      if (storageType === BackupStorageType.LOCAL || storageType === BackupStorageType.BOTH) {
        localPath = await this.saveToLocal(encPath, encName);
      }

      // Cleanup tmp files
      await Promise.all([fs.unlink(archivePath).catch(() => null), fs.unlink(encPath).catch(() => null)]);

      const updated = await this.store.update(record.id, {
        schemaHash,
        schemaSnapshot,
        fileHmac,
        fileSize,
        minioPath,
        localPath,
        minioBuckets,
        contentType,
        status: BackupStatus.COMPLETED,
      });

      this.logger.log(`Backup completed: ${record.id} | schemaHash: ${schemaHash}`);
      this.backupV2Gateway.endOperation(operationId, 'SUCCESS', {
        backupId: record.id,
        message: `Backup completed: ${record.id}`,
      });
      return this.toDto(updated);
    } catch (error) {
      await this.store.update(record.id, {
        status: BackupStatus.FAILED,
        errorMessage: (error as Error).message,
      });
      this.backupV2Gateway.endOperation(operationId, 'FAILED', {
        backupId: record.id,
        message: `Backup failed: ${(error as Error).message}`,
      });
      this.logger.error(`Backup failed: ${record.id}`, (error as Error).stack);
      throw new InternalServerErrorException(`Backup failed: ${(error as Error).message}`);
    } finally {
      await fs.rm(workDir, { recursive: true, force: true });
    }
  }

  async uploadBackup(
    tmpPath: string,
    originalName: string,
    storageType: BackupStorageType = BackupStorageType.BOTH,
  ): Promise<BackupResponseDto> {
    // Validate đuôi .enc (double-check phòng fileFilter bị bypass)
    if (!originalName.endsWith('.enc')) {
      await fs.unlink(tmpPath).catch(() => null);
      throw new BadRequestException('Chỉ chấp nhận file backup đã mã hóa có đuôi .enc');
    }

    try {
      // Đọc HMAC từ file đã giải mã
      const decTmpPath = `${tmpPath}.dec`;
      const wasEncrypted = await decryptBackupFileIfNeeded(tmpPath, decTmpPath, this.backupAesKey);
      if (!wasEncrypted) {
        throw new BadRequestException('File không đúng định dạng backup đã mã hóa (thiếu KMABACK2 header)');
      }

      // Verify HMAC & đọc metadata từ archive
      const fileHmac = await hmacFileStream(decTmpPath, this.hmacSecret);
      const metaWorkDir = await fs.mkdtemp(path.join(os.tmpdir(), 'upload-meta-'));
      let schemaHash = '';
      let schemaSnapshot: object = {};
      let minioBuckets: string[] = [];
      let contentType: BackupContentType = BackupContentType.DATABASE_AND_MINIO;

      try {
        await this.extractTarGz(decTmpPath, metaWorkDir);
        const metaPath = path.join(metaWorkDir, 'metadata.json');
        if (existsSync(metaPath)) {
          const meta = JSON.parse(await fs.readFile(metaPath, 'utf-8'));
          schemaHash = meta.schemaHash ?? '';
          schemaSnapshot = meta.schemaSnapshot ?? {};
          minioBuckets = meta.minioBuckets ?? [];
          if (
            meta.contentType === BackupContentType.DATABASE_ONLY ||
            meta.contentType === BackupContentType.DATABASE_AND_MINIO
          ) {
            contentType = meta.contentType;
          }
        }
      } finally {
        await fs.rm(metaWorkDir, { recursive: true, force: true });
        await fs.unlink(decTmpPath).catch(() => null);
      }

      const fileSize = (await fs.stat(tmpPath)).size.toString();
      const encName = originalName;

      let minioPath: string | null = null;
      let localPath: string | null = null;

      if (storageType === BackupStorageType.MINIO || storageType === BackupStorageType.BOTH) {
        minioPath = await this.uploadToMinio(tmpPath, encName);
      }
      if (storageType === BackupStorageType.LOCAL || storageType === BackupStorageType.BOTH) {
        localPath = await this.saveToLocal(tmpPath, encName);
      }

      const record = await this.store.create({
        schemaHash,
        schemaSnapshot,
        fileHmac,
        fileSize,
        storageType,
        contentType,
        status: BackupStatus.COMPLETED,
        minioPath,
        localPath,
        minioBuckets,
      });

      this.logger.log(`Backup uploaded: ${record.id} (originalName: ${originalName})`);
      return this.toDto(record);
    } finally {
      await fs.unlink(tmpPath).catch(() => null);
    }
  }

  async listBackups(): Promise<BackupResponseDto[]> {
    const records = await this.store.list();
    return records.map(this.toDto);
  }

  async getBackup(id: string): Promise<BackupResponseDto> {
    const record = await this.store.findById(id);
    if (!record) throw new NotFoundException(`Backup ${id} not found`);
    return this.toDto(record);
  }

  async getBackupEncryptedDownloadStream(id: string): Promise<{ stream: Readable; filename: string; size: number }> {
    const record = await this.requireCompleted(id);
    const filename = this.resolveFilename(record);

    if (record.localPath && existsSync(record.localPath)) {
      const stat = await fs.stat(record.localPath);
      return { stream: createReadStream(record.localPath), filename, size: stat.size };
    }

    if (record.minioPath) {
      const stream = await this.minioClient.getObject(this.backupBucketDir, record.minioPath);
      const size = parseInt(record.fileSize, 10);
      return { stream, filename, size: Number.isFinite(size) ? size : 0 };
    }

    throw new InternalServerErrorException(`No valid file location found for backup ${id}`);
  }

  async restoreBackup(dto: RestoreBackupDto): Promise<{ message: string }> {
    const record = await this.requireCompleted(dto.backupId);
    const operationId = this.backupV2Gateway.beginOperation('RESTORE', record.id);
    const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'restore-'));

    try {
      const downloadedPath = await this.downloadBackupFile(record, workDir);

      const archivePath = path.join(workDir, 'decrypted.tar.gz');
      await decryptBackupFileIfNeeded(downloadedPath, archivePath, this.backupAesKey);

      const actualHmac = await hmacFileStream(archivePath, this.hmacSecret);
      if (!verifyHmac(record.fileHmac, actualHmac)) {
        throw new BadRequestException('HMAC mismatch: file may have been tampered.');
      }
      this.logger.log(`HMAC verified OK for backup ${record.id}`);

      const extractDir = path.join(workDir, 'extracted');
      await fs.mkdir(extractDir, { recursive: true });
      await this.extractTarGz(archivePath, extractDir);

      const metadata = JSON.parse(await fs.readFile(path.join(extractDir, 'metadata.json'), 'utf-8'));

      // if (!dto.forceSchemaOverride) {
      //   await this.verifySchemaCompatibility(record.schemaHash, metadata.schemaHash);
      // } else {
      //   this.logger.warn(`Schema check SKIPPED for backup ${record.id} (forceSchemaOverride=true)`);
      // }

      await this.restorePostgres(path.join(extractDir, 'database.dump'));
      this.logger.log(`PostgreSQL restored from backup ${record.id}`);

      const minioBucketsDir = path.join(extractDir, 'minio-buckets');
      if (existsSync(minioBucketsDir)) {
        await this.restoreAllMinioBuckets(minioBucketsDir, metadata.minioBuckets);
        this.logger.log(`MinIO buckets restored: ${metadata.minioBuckets.join(', ')}`);
      }

      this.backupV2Gateway.endOperation(operationId, 'SUCCESS', {
        backupId: record.id,
        message: `Restore completed: ${record.id}`,
      });
      return { message: `Restore completed from backup ${record.id} (schemaHash: ${record.schemaHash})` };
    } catch (error) {
      this.backupV2Gateway.endOperation(operationId, 'FAILED', {
        backupId: record.id,
        message: `Restore failed: ${(error as Error).message}`,
      });
      throw error;
    } finally {
      await fs.rm(workDir, { recursive: true, force: true });
    }
  }

  async deleteBackup(id: string): Promise<{ message: string }> {
    const record = await this.store.findById(id);
    if (!record) throw new NotFoundException(`Backup ${id} not found`);

    await Promise.all([
      record.minioPath
        ? this.minioClient.removeObject(this.backupBucketDir, record.minioPath).catch((e) => {
            this.logger.warn(`Could not delete MinIO object ${record.minioPath}: ${e}`);
          })
        : null,
      record.localPath && existsSync(record.localPath) ? fs.unlink(record.localPath).catch(() => null) : null,
    ]);

    await this.store.remove(id);
    return { message: `Backup ${id} deleted` };
  }

  async getBackupStatistics() {
    const records = await this.store.list();

    const completedRecords = records.filter((r) => r.status === BackupStatus.COMPLETED);
    const failedRecords = records.filter((r) => r.status === BackupStatus.FAILED);
    const pendingRecords = records.filter((r) => r.status === BackupStatus.PENDING);

    const totalSize = completedRecords.reduce((sum, r) => sum + (parseInt(r.fileSize, 10) || 0), 0);
    const averageSize = completedRecords.length > 0 ? Math.round(totalSize / completedRecords.length) : 0;

    const latestRecord = [...records].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )[0];

    return {
      summary: {
        totalBackups: records.length,
        completedBackups: completedRecords.length,
        failedBackups: failedRecords.length,
        pendingBackups: pendingRecords.length,
        localBackups: records.filter((r) => r.storageType === BackupStorageType.LOCAL).length,
        minioBackups: records.filter((r) => r.storageType === BackupStorageType.MINIO).length,
        bothBackups: records.filter((r) => r.storageType === BackupStorageType.BOTH).length,
        databaseOnlyBackups: records.filter((r) => r.contentType === BackupContentType.DATABASE_ONLY).length,
        databaseAndMinioBackups: records.filter((r) => r.contentType === BackupContentType.DATABASE_AND_MINIO).length,
        totalSize,
        averageSize,
      },
      latestBackup: latestRecord
        ? {
            id: latestRecord.id,
            createdAt: latestRecord.createdAt,
            fileSize: latestRecord.fileSize,
            status: latestRecord.status,
            storageType: latestRecord.storageType,
            contentType: latestRecord.contentType ?? BackupContentType.DATABASE_AND_MINIO,
          }
        : null,
    };
  }

  async forceBackupCleanup(): Promise<{ deletedCount: number; errors: string[] }> {
    const records = await this.store.list();
    const errors: string[] = [];
    let deletedCount = 0;

    for (const record of records) {
      try {
        await this.deleteBackup(record.id);
        deletedCount++;
      } catch (error) {
        errors.push(`Backup ${record.id}: ${(error as Error).message}`);
      }
    }

    return { deletedCount, errors };
  }

  async rebuildBackupMetadata(): Promise<{
    rebuiltCount: number;
    discoveredCount: number;
    removedCount: number;
    errors: string[];
  }> {
    const errors: string[] = [];
    const currentRecords = await this.store.list();
    const validRecords: BackupRecord[] = [];

    for (const record of currentRecords) {
      const hasLocal = !!record.localPath && existsSync(record.localPath);
      const hasMinio = record.minioPath ? await this.isMinioObjectExists(record.minioPath) : false;

      if (hasLocal || hasMinio) {
        validRecords.push(record);
      }
    }

    const referencedLocalPathSet = new Set(validRecords.map((r) => r.localPath).filter((p): p is string => !!p));
    const discoveredRecords = await this.discoverOrphanLocalBackups(referencedLocalPathSet, errors);
    const rebuilt = [...validRecords, ...discoveredRecords];

    await this.store.replaceAll(rebuilt);

    return {
      rebuiltCount: rebuilt.length,
      discoveredCount: discoveredRecords.length,
      removedCount: currentRecords.length - validRecords.length,
      errors,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SCHEMA VERSION
  // ─────────────────────────────────────────────────────────────────────────────

  private async getSchemaSnapshot(): Promise<object> {
    const rows = await this.dataSource.query(`
        SELECT
            t.table_name, c.column_name, c.data_type,
            c.character_maximum_length, c.is_nullable, c.column_default, c.ordinal_position
        FROM information_schema.tables t
                 JOIN information_schema.columns c
                      ON c.table_name = t.table_name AND c.table_schema = t.table_schema
        WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
        ORDER BY t.table_name, c.ordinal_position
    `);

    const snapshot: Record<string, any> = {};
    for (const row of rows) {
      if (!snapshot[row.table_name]) snapshot[row.table_name] = { columns: [] };
      snapshot[row.table_name].columns.push({
        name: row.column_name,
        type: row.data_type,
        maxLength: row.character_maximum_length,
        nullable: row.is_nullable,
        default: row.column_default,
        position: row.ordinal_position,
      });
    }
    return snapshot;
  }

  private async verifySchemaCompatibility(recordHash: string, metadataHash: string): Promise<void> {
    if (recordHash !== metadataHash) {
      throw new BadRequestException(
        `Schema hash mismatch: record=${recordHash} vs metadata=${metadataHash}. Archive may be corrupted.`,
      );
    }
    const currentHash = hashSchemaSnapshot(await this.getSchemaSnapshot());
    if (currentHash !== recordHash) {
      throw new BadRequestException(
        `Current DB schema (${currentHash}) differs from backup schema (${recordHash}). ` +
          `Use forceSchemaOverride=true to bypass (DANGEROUS).`,
      );
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // POSTGRESQL
  // ─────────────────────────────────────────────────────────────────────────────

  private async dumpPostgres(outputPath: string): Promise<void> {
    const { host, port, username, password, database } = this.getPgConfig();
    await execAsync(`pg_dump -h ${host} -p ${port} -U ${username} -F c -f "${outputPath}" ${database}`, {
      env: { ...process.env, PGPASSWORD: password },
    });
    this.logger.log(`pg_dump completed → ${outputPath}`);
  }

  private async restorePostgres(dumpPath: string): Promise<void> {
    const { host, port, username, password, database } = this.getPgConfig();
    const env = { ...process.env, PGPASSWORD: password };
    const dbTmp = `${database}_restore_tmp`;
    const dbOld = `${database}_old_backup`;

    const psql = (sql: string) =>
      execAsync(`psql -h ${host} -p ${port} -U ${username} -d postgres -c "${sql}"`, { env });

    await psql(`DROP DATABASE IF EXISTS ${dbTmp};`);
    await psql(`DROP DATABASE IF EXISTS ${dbOld};`);
    await psql(`CREATE DATABASE ${dbTmp};`);
    this.logger.log(`Created temp DB: ${dbTmp}`);

    try {
      const restoreCmd = [
        'pg_restore',
        `-h ${host}`,
        `-p ${port}`,
        `-U ${username}`,
        `-d ${dbTmp}`,
        `--no-owner`,
        `--no-acl`,
        `-j 4`,
        `-F c`,
        `"${dumpPath}"`,
      ].join(' ');
      await execAsync(restoreCmd, { env });
      this.logger.log(`pg_restore into ${dbTmp} completed`);

      const { stdout } = await execAsync(
        `psql -h ${host} -p ${port} -U ${username} -d ${dbTmp} -t -c ` +
          `"SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public';"`,
        { env },
      );
      const tableCount = parseInt(stdout.trim(), 10);
      if (isNaN(tableCount) || tableCount === 0) {
        throw new Error(`Restored DB ${dbTmp} has no tables — dump may be corrupted`);
      }
      this.logger.log(`Verified ${dbTmp}: ${tableCount} tables`);

      await psql(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity ` +
          `WHERE datname='${database}' AND pid <> pg_backend_pid();`,
      );
      await psql(`ALTER DATABASE "${database}" RENAME TO ${dbOld};`);
      await psql(`ALTER DATABASE ${dbTmp} RENAME TO ${database};`);
      this.logger.log(`Swapped: ${database} ↔ ${dbTmp}`);

      await psql(`DROP DATABASE IF EXISTS ${dbOld};`);
    } catch (error) {
      this.logger.error(`Restore failed, rolling back: ${(error as Error).message}`);
      await psql(`DROP DATABASE IF EXISTS ${dbTmp};`).catch(() => null);
      const oldExists = await psql(`SELECT 1 FROM pg_database WHERE datname='${dbOld}';`)
        .then(({ stdout }) => stdout.includes('1'))
        .catch(() => false);
      if (oldExists) {
        await psql(`ALTER DATABASE ${dbOld} RENAME TO "${database}";`).catch(() => null);
        this.logger.warn(`Rolled back: renamed ${dbOld} → ${database}`);
      }
      throw error;
    }
  }

  private getPgConfig() {
    return {
      host: this.configService.get('DB_HOST'),
      port: this.configService.get('DB_PORT'),
      username: this.configService.get('DB_USERNAME'),
      password: this.configService.get('DB_PASSWORD'),
      database: this.configService.get('DB_NAME'),
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // MINIO
  // ─────────────────────────────────────────────────────────────────────────────

  private async dumpAllMinioBuckets(workDir: string): Promise<string[]> {
    await this.ensureBackupBucketExists();
    const allBuckets = await this.minioClient.listBuckets();
    const targetBuckets = allBuckets.map((b) => b.name).filter((n) => n !== this.backupBucketDir);

    const bucketsDir = path.join(workDir, 'minio-buckets');
    await fs.mkdir(bucketsDir, { recursive: true });

    for (const bucketName of targetBuckets) {
      const bucketDir = path.join(bucketsDir, bucketName);
      await fs.mkdir(bucketDir, { recursive: true });
      await this.dumpBucket(bucketName, bucketDir);
      this.logger.log(`MinIO bucket dumped: ${bucketName}`);
    }

    return targetBuckets;
  }

  private async dumpBucket(bucketName: string, destDir: string): Promise<void> {
    const objects = await this.listAllObjects(bucketName);
    await Promise.all(
      objects.map(async (objName) => {
        const destPath = path.join(destDir, objName);
        await fs.mkdir(path.dirname(destPath), { recursive: true });
        const stream = await this.minioClient.getObject(bucketName, objName);
        await pipeline(stream, createWriteStream(destPath));
      }),
    );
  }

  private async listAllObjects(bucketName: string): Promise<string[]> {
    const objects: string[] = [];
    let continuationToken = '';

    for (;;) {
      const result = await this.minioClient.listObjectsV2Query(
        bucketName,
        '',
        continuationToken,
        '',
        MINIO_LIST_OBJECTS_PAGE_SIZE,
        '',
      );
      for (const item of result.objects) {
        if ('name' in item && item.name) objects.push(item.name);
      }
      if (!result.isTruncated || !result.nextContinuationToken) break;
      continuationToken = result.nextContinuationToken;
    }

    return objects;
  }

  private async restoreAllMinioBuckets(bucketsDir: string, bucketNames: string[]): Promise<void> {
    for (const bucketName of bucketNames) {
      const bucketDir = path.join(bucketsDir, bucketName);
      if (!existsSync(bucketDir)) continue;

      if (!(await this.minioClient.bucketExists(bucketName))) {
        await this.minioClient.makeBucket(bucketName);
      }
      await this.uploadDirToBucket(bucketDir, bucketName, bucketDir);
      this.logger.log(`MinIO bucket restored: ${bucketName}`);
    }
  }

  private async uploadDirToBucket(dir: string, bucketName: string, baseDir: string): Promise<void> {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    await Promise.all(
      entries.map(async (entry) => {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await this.uploadDirToBucket(fullPath, bucketName, baseDir);
        } else {
          const objectName = path.relative(baseDir, fullPath).replace(/\\/g, '/');
          await this.minioClient.fPutObject(bucketName, objectName, fullPath);
        }
      }),
    );
  }

  private async uploadToMinio(filePath: string, fileName: string): Promise<string> {
    await this.ensureBackupBucketExists();
    const objectName = `backups/${fileName}`;
    await this.minioClient.fPutObject(this.backupBucketDir, objectName, filePath);
    this.logger.log(`Uploaded to MinIO: ${this.backupBucketDir}/${objectName}`);
    return objectName;
  }

  private async ensureBackupBucketExists(): Promise<void> {
    if (!(await this.minioClient.bucketExists(this.backupBucketDir))) {
      await this.minioClient.makeBucket(this.backupBucketDir);
      this.logger.log(`Created MinIO backup bucket: ${this.backupBucketDir}`);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // FILE HELPERS
  // ─────────────────────────────────────────────────────────────────────────────

  private async createTarGz(sourceDir: string, destPath: string): Promise<void> {
    await execAsync(`tar -czf "${destPath}" -C "${sourceDir}" .`);
  }

  private async extractTarGz(archivePath: string, destDir: string): Promise<void> {
    await execAsync(`tar -xzf "${archivePath}" -C "${destDir}" --no-same-owner`);
  }

  private async saveToLocal(srcPath: string, fileName: string): Promise<string> {
    await fs.mkdir(this.localBackupDir, { recursive: true });
    const destPath = path.join(this.localBackupDir, fileName);
    await fs.copyFile(srcPath, destPath);
    this.logger.log(`Saved locally: ${destPath}`);
    return destPath;
  }

  private async isMinioObjectExists(objectName: string): Promise<boolean> {
    try {
      await this.minioClient.statObject(this.backupBucketDir, objectName);
      return true;
    } catch {
      return false;
    }
  }

  private async discoverOrphanLocalBackups(
    referencedLocalPathSet: Set<string>,
    errors: string[],
  ): Promise<BackupRecord[]> {
    await fs.mkdir(this.localBackupDir, { recursive: true });
    const entries = await fs.readdir(this.localBackupDir, { withFileTypes: true });
    const orphanRecords: BackupRecord[] = [];

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.enc')) continue;

      const fullPath = path.join(this.localBackupDir, entry.name);
      if (referencedLocalPathSet.has(fullPath)) continue;

      try {
        const inspected = await this.inspectEncryptedBackupFile(fullPath);
        orphanRecords.push({
          id: randomUUID(),
          schemaHash: inspected.schemaHash,
          schemaSnapshot: inspected.schemaSnapshot,
          fileHmac: inspected.fileHmac,
          fileSize: inspected.fileSize,
          storageType: BackupStorageType.LOCAL,
          contentType: inspected.contentType,
          status: BackupStatus.COMPLETED,
          minioPath: null,
          localPath: fullPath,
          minioBuckets: inspected.minioBuckets,
          createdAt: inspected.createdAt,
        });
      } catch (error) {
        errors.push(`Cannot parse local backup ${entry.name}: ${(error as Error).message}`);
      }
    }

    return orphanRecords;
  }

  private async inspectEncryptedBackupFile(filePath: string): Promise<{
    schemaHash: string;
    schemaSnapshot: object;
    fileHmac: string;
    fileSize: string;
    contentType: BackupContentType;
    minioBuckets: string[];
    createdAt: string;
  }> {
    const stat = await fs.stat(filePath);
    const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'backup-v2-rebuild-'));

    try {
      const decryptedPath = path.join(workDir, 'archive.tar.gz');
      const wasEncrypted = await decryptBackupFileIfNeeded(filePath, decryptedPath, this.backupAesKey);
      if (!wasEncrypted) {
        throw new Error('File không đúng định dạng backup-v2 mã hóa (KMABACK2)');
      }

      const fileHmac = await hmacFileStream(decryptedPath, this.hmacSecret);

      const extractedDir = path.join(workDir, 'extracted');
      await fs.mkdir(extractedDir, { recursive: true });
      await this.extractTarGz(decryptedPath, extractedDir);

      const metadataPath = path.join(extractedDir, 'metadata.json');
      const metadata = JSON.parse(await fs.readFile(metadataPath, 'utf-8'));

      let contentType = BackupContentType.DATABASE_AND_MINIO;
      if (
        metadata.contentType === BackupContentType.DATABASE_ONLY ||
        metadata.contentType === BackupContentType.DATABASE_AND_MINIO
      ) {
        contentType = metadata.contentType;
      }

      return {
        schemaHash: metadata.schemaHash ?? '',
        schemaSnapshot: metadata.schemaSnapshot ?? {},
        fileHmac,
        fileSize: stat.size.toString(),
        contentType,
        minioBuckets: Array.isArray(metadata.minioBuckets) ? metadata.minioBuckets : [],
        createdAt: stat.mtime.toISOString(),
      };
    } finally {
      await fs.rm(workDir, { recursive: true, force: true });
    }
  }

  private async downloadBackupFile(record: BackupRecord, workDir: string): Promise<string> {
    const archiveName = path.basename(record.localPath ?? record.minioPath ?? `backup_${record.id}.tar.gz.enc`);
    const destPath = path.join(workDir, archiveName);

    if (record.localPath && existsSync(record.localPath)) {
      await fs.copyFile(record.localPath, destPath);
      return destPath;
    }
    if (record.minioPath) {
      await this.minioClient.fGetObject(this.backupBucketDir, record.minioPath, destPath);
      return destPath;
    }
    throw new InternalServerErrorException(`No valid file location for backup ${record.id}`);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // HELPERS
  // ─────────────────────────────────────────────────────────────────────────────

  private async requireCompleted(id: string): Promise<BackupRecord> {
    const record = await this.store.findById(id);
    if (!record) throw new NotFoundException(`Backup ${id} not found`);
    if (record.status !== BackupStatus.COMPLETED) {
      throw new BadRequestException(`Backup ${id} is not in COMPLETED status`);
    }
    return record;
  }

  private resolveFilename(record: BackupRecord): string {
    return path.basename(record.localPath ?? record.minioPath ?? `backup_${record.id}.tar.gz.enc`);
  }

  private readonly toDto = (record: BackupRecord): BackupResponseDto => ({
    id: record.id,
    schemaHash: record.schemaHash,
    fileHmac: record.fileHmac,
    fileSize: record.fileSize,
    storageType: record.storageType,
    contentType: record.contentType ?? BackupContentType.DATABASE_AND_MINIO,
    status: record.status,
    minioPath: record.minioPath ?? null,
    localPath: record.localPath ?? null,
    minioBuckets: record.minioBuckets,
    errorMessage: record.errorMessage,
    createdAt: record.createdAt,
  });
}
