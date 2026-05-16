import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddLecturerTrigramIndexes1778669406000 implements MigrationInterface {
  name = 'AddLecturerTrigramIndexes1778669406000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_tbl_users_full_name_trgm"
      ON "tbl_users"
      USING gin ("full_name" gin_trgm_ops)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_tbl_visiting_lecturers_full_name_trgm"
      ON "tbl_visiting_lecturers"
      USING gin ("full_name" gin_trgm_ops)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_tbl_visiting_lecturers_full_name_trgm"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_tbl_users_full_name_trgm"`);
  }
}
