import { MigrationInterface, QueryRunner } from 'typeorm';

export class MoveOvertimeCoefficientsToEducationalSystems1778762000000 implements MigrationInterface {
  name = 'MoveOvertimeCoefficientsToEducationalSystems1778762000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "tbl_educational_systems"
      ADD COLUMN "office_hours_coefficient" numeric(5,2) NOT NULL DEFAULT 1,
      ADD COLUMN "outside_office_hours_coefficient" numeric(5,2) NOT NULL DEFAULT 1
    `);

    await queryRunner.query(`
      UPDATE "tbl_educational_systems"
      SET
        "office_hours_coefficient" = CASE "education_levels"::text
          WHEN 'Đại học' THEN 1
          WHEN 'Cao học' THEN 1.5
          WHEN 'Nghiên cứu sinh' THEN 2
          ELSE 1
        END,
        "outside_office_hours_coefficient" = CASE "education_levels"::text
          WHEN 'Đại học' THEN 1.5
          WHEN 'Cao học' THEN 2.25
          WHEN 'Nghiên cứu sinh' THEN 3
          ELSE 1
        END
    `);

    await queryRunner.query(`
      UPDATE "tbl_educational_systems" AS educational_system
      SET
        "office_hours_coefficient" = COALESCE(
          (setting."value" -> educational_system."education_levels"::text ->> 'officeHours')::numeric,
          educational_system."office_hours_coefficient"
        ),
        "outside_office_hours_coefficient" = COALESCE(
          (setting."value" -> educational_system."education_levels"::text ->> 'outsideOfficeHours')::numeric,
          educational_system."outside_office_hours_coefficient"
        )
      FROM "tbl_settings" AS setting
      WHERE setting."key"::text = 'overtime_coefficient'
    `);

    await queryRunner.query(`DELETE FROM "tbl_settings" WHERE "key"::text = 'overtime_coefficient'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "tbl_educational_systems"
      DROP COLUMN "outside_office_hours_coefficient",
      DROP COLUMN "office_hours_coefficient"
    `);
  }
}
