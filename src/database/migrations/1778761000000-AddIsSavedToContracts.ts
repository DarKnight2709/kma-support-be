import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddIsSavedToContracts1778761000000 implements MigrationInterface {
  name = 'AddIsSavedToContracts1778761000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tbl_contracts" ADD COLUMN IF NOT EXISTS "is_saved" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "tbl_contracts" DROP COLUMN IF EXISTS "is_saved"`);
  }
}
