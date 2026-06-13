import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOutsideOfficeHoursToStandards1778763000000 implements MigrationInterface {
  name = 'AddOutsideOfficeHoursToStandards1778763000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "tbl_standards"
      ADD COLUMN "is_outside_office_hours" boolean NOT NULL DEFAULT false
    `);

    await queryRunner.query(`
      UPDATE "tbl_standards"
      SET "is_outside_office_hours" = "overtime_coefficient" > 1
    `);

    await queryRunner.query(`
      UPDATE "tbl_standards" AS standard
      SET "is_outside_office_hours" =
        ABS(
          standard."overtime_coefficient" -
          educational_system."outside_office_hours_coefficient"
        ) < ABS(
          standard."overtime_coefficient" -
          educational_system."office_hours_coefficient"
        )
      FROM "tbl_educational_systems" AS educational_system
      WHERE educational_system."id" = standard."educational_system_id"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "tbl_standards"
      DROP COLUMN "is_outside_office_hours"
    `);
  }
}
