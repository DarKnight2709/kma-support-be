import { MigrationInterface, QueryRunner } from 'typeorm';

export class FlattenSemesters1778670000000 implements MigrationInterface {
  name = 'FlattenSemesters1778670000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "tbl_semesters" AS child
      SET "academic_year_id" = parent."academic_year_id"
      FROM "tbl_semesters" AS parent
      WHERE child."parent_id" = parent."id"
        AND child."academic_year_id" IS NULL
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM "tbl_semesters" WHERE "academic_year_id" IS NULL) THEN
          RAISE EXCEPTION 'Cannot flatten semesters: academic_year_id is still null for one or more semesters';
        END IF;
      END $$;
    `);

    await queryRunner.query(`DROP TABLE IF EXISTS "tbl_semesters_closure"`);

    await queryRunner.query(`
      DO $$
      DECLARE
        constraint_name text;
      BEGIN
        FOR constraint_name IN
          SELECT c.conname
          FROM pg_constraint c
          JOIN pg_attribute a
            ON a.attrelid = c.conrelid
           AND a.attnum = ANY(c.conkey)
          WHERE c.conrelid = '"tbl_semesters"'::regclass
            AND a.attname = 'parent_id'
        LOOP
          EXECUTE format('ALTER TABLE "tbl_semesters" DROP CONSTRAINT IF EXISTS %I', constraint_name);
        END LOOP;
      END $$;
    `);

    await queryRunner.query(`ALTER TABLE "tbl_semesters" DROP COLUMN IF EXISTS "parent_id"`);
    await queryRunner.query(`ALTER TABLE "tbl_semesters" DROP COLUMN IF EXISTS "level"`);
    await queryRunner.query(`ALTER TABLE "tbl_semesters" ALTER COLUMN "academic_year_id" SET NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "tbl_semesters" ALTER COLUMN "academic_year_id" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "tbl_semesters" ADD COLUMN IF NOT EXISTS "level" integer NOT NULL DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE "tbl_semesters" ADD COLUMN IF NOT EXISTS "parent_id" varchar`);
  }
}
