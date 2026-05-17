import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropLegacyLecturerColumns1778756400000 implements MigrationInterface {
  name = 'DropLegacyLecturerColumns1778756400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['tbl_standards', 'tbl_projects']) {
      await queryRunner.query(`
        DO $$
        DECLARE
          constraint_name text;
        BEGIN
          FOR constraint_name IN
            SELECT c.conname
            FROM pg_constraint c
            WHERE c.conrelid = '"${table}"'::regclass
              AND c.contype = 'f'
              AND pg_get_constraintdef(c.oid) ~ '(first_lecturer_id|second_lecturer_id|first_visiting_lecturer_id|second_visiting_lecturer_id)'
          LOOP
            EXECUTE format('ALTER TABLE "${table}" DROP CONSTRAINT IF EXISTS %I', constraint_name);
          END LOOP;
        END $$;
      `);

      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "is_first_visiting_lecturer"`);
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "first_visiting_lecturer_id"`);
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "is_second_visiting_lecturer"`);
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "second_visiting_lecturer_id"`);
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "first_lecturer_id"`);
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "second_lecturer_id"`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['tbl_standards', 'tbl_projects']) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "is_first_visiting_lecturer" boolean NOT NULL DEFAULT false`,
      );
      await queryRunner.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "first_visiting_lecturer_id" varchar`);
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "is_second_visiting_lecturer" boolean NOT NULL DEFAULT false`,
      );
      await queryRunner.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "second_visiting_lecturer_id" varchar`);
      await queryRunner.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "first_lecturer_id" varchar`);
      await queryRunner.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "second_lecturer_id" varchar`);
    }
  }
}
