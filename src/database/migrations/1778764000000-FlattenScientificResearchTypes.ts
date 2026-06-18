import { MigrationInterface, QueryRunner } from 'typeorm';

export class FlattenScientificResearchTypes1778764000000 implements MigrationInterface {
  name = 'FlattenScientificResearchTypes1778764000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "tbl_scientific_research_types_closure"`);
    await queryRunner.query(`
      ALTER TABLE "tbl_scientific_research_types"
      ADD COLUMN IF NOT EXISTS "is_active" boolean NOT NULL DEFAULT true
    `);
    await queryRunner.query(`
      UPDATE "tbl_scientific_research_types"
      SET "level" = CASE WHEN "parent_id" IS NULL THEN 0 ELSE 1 END
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_scientific_research_types_parent_name"
      ON "tbl_scientific_research_types" (COALESCE("parent_id", ''), "name")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_scientific_research_types_parent_name"`);
    await queryRunner.query(`ALTER TABLE "tbl_scientific_research_types" DROP COLUMN IF EXISTS "is_active"`);
  }
}
