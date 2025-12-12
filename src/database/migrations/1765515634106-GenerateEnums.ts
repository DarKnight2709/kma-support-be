import { MigrationInterface, QueryRunner } from 'typeorm';

export class GenerateEnums1765515634106 implements MigrationInterface {
  name = 'GenerateEnums1765515634106';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_b697423323d825ce75e1e97286"`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_educational_systems_education_levels_enum" RENAME TO "tbl_educational_systems_education_levels_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."education_levels_enum" AS ENUM('Nghiên cứu sinh', 'Đại học', 'Cao học', 'Đồ án')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_educational_systems" ALTER COLUMN "education_levels" TYPE "public"."education_levels_enum" USING "education_levels"::"text"::"public"."education_levels_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."tbl_educational_systems_education_levels_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_educational_systems_tuitions_enum" RENAME TO "tbl_educational_systems_tuitions_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tuitions_enum" AS ENUM('Đóng học phí', 'Mật mã', 'Cao học', 'Nghiên cứu sinh', 'Đại học')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_educational_systems" ALTER COLUMN "tuitions" TYPE "public"."tuitions_enum" USING "tuitions"::"text"::"public"."tuitions_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."tbl_educational_systems_tuitions_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_contract_numbers_type_enum" RENAME TO "tbl_contract_numbers_type_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."contract_number_type_enum" AS ENUM('Mời giảng', 'Đồ án')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" ALTER COLUMN "type" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" ALTER COLUMN "type" TYPE "public"."contract_number_type_enum" USING "type"::"text"::"public"."contract_number_type_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" ALTER COLUMN "type" SET DEFAULT 'Mời giảng'`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."tbl_contract_numbers_type_enum_old"`,
    );
    // Create shared enums first (only once)
    await queryRunner.query(
      `CREATE TYPE "public"."semester_enum" AS ENUM('Kỳ 1 đợt 1', 'Kỳ 1 đợt 2', 'Kỳ 2 đợt 1', 'Kỳ 2 đợt 2')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."gender_enum" AS ENUM('MALE', 'FEMALE', 'OTHER')`,
    );

    // Migrate contract_numbers semester
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_contract_numbers_semester_enum" RENAME TO "tbl_contract_numbers_semester_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" ALTER COLUMN "semester" TYPE "public"."semester_enum" USING "semester"::"text"::"public"."semester_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."tbl_contract_numbers_semester_enum_old"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_5af21a2639df2a7c9f5c8c16d9"`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_permissions_method_enum" RENAME TO "tbl_permissions_method_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."http_method_enum" AS ENUM('GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_permissions" ALTER COLUMN "method" TYPE "public"."http_method_enum" USING "method"::"text"::"public"."http_method_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."tbl_permissions_method_enum_old"`,
    );
    // Migrate courses semester (reuse existing semester_enum)
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_courses_semester_enum" RENAME TO "tbl_courses_semester_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_courses" ALTER COLUMN "semester" TYPE "public"."semester_enum" USING "semester"::"text"::"public"."semester_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."tbl_courses_semester_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" DROP CONSTRAINT "UQ_7c4676ff63ef5833cad54386803"`,
    );
    // Migrate standards semester (reuse existing semester_enum)
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_standards_semester_enum" RENAME TO "tbl_standards_semester_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" ALTER COLUMN "semester" TYPE "public"."semester_enum" USING "semester"::"text"::"public"."semester_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."tbl_standards_semester_enum_old"`,
    );
    // Migrate users gender
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_users_gender_enum" RENAME TO "tbl_users_gender_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" ALTER COLUMN "gender" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" ALTER COLUMN "gender" TYPE "public"."gender_enum" USING "gender"::"text"::"public"."gender_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" ALTER COLUMN "gender" SET DEFAULT 'OTHER'`,
    );
    await queryRunner.query(`DROP TYPE "public"."tbl_users_gender_enum_old"`);
    // Migrate visiting_lecturers gender (reuse existing gender_enum)
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_visiting_lecturers_gender_enum" RENAME TO "tbl_visiting_lecturers_gender_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" ALTER COLUMN "gender" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" ALTER COLUMN "gender" TYPE "public"."gender_enum" USING "gender"::"text"::"public"."gender_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" ALTER COLUMN "gender" SET DEFAULT 'OTHER'`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."tbl_visiting_lecturers_gender_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_timeslots_day_of_week_enum" RENAME TO "tbl_timeslots_day_of_week_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."day_of_week_enum" AS ENUM('2', '3', '4', '5', '6', '7', '1')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timeslots" ALTER COLUMN "day_of_week" TYPE "public"."day_of_week_enum" USING "day_of_week"::"text"::"public"."day_of_week_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."tbl_timeslots_day_of_week_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timetables" DROP CONSTRAINT "UQ_882065a876f5d6fe52edaf86415"`,
    );
    // Migrate timetables semester (reuse existing semester_enum)
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_timetables_semester_enum" RENAME TO "tbl_timetables_semester_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timetables" ALTER COLUMN "semester" TYPE "public"."semester_enum" USING "semester"::"text"::"public"."semester_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."tbl_timetables_semester_enum_old"`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "tbl_timetables"."semester" IS 'Kỳ học trong chương trình'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_settings_key_enum" RENAME TO "tbl_settings_key_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."settings_key_enum" AS ENUM('crowded_class_coefficient', 'standard_number_of_periods', 'overtime_coefficient', 'default_setting', 'project_standard_hours')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_settings" ALTER COLUMN "key" TYPE "public"."settings_key_enum" USING "key"::"text"::"public"."settings_key_enum"`,
    );
    await queryRunner.query(`DROP TYPE "public"."tbl_settings_key_enum_old"`);
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_audit_logs_action_enum" RENAME TO "tbl_audit_logs_action_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."audit_action_enum" AS ENUM('CREATE', 'UPDATE', 'DELETE', 'SOFT_DELETE', 'RESTORE', 'LOGIN', 'LOGOUT', 'FAILED_LOGIN', 'PASSWORD_CHANGE', 'PERMISSION_CHANGE', 'EXPORT', 'IMPORT', 'VIEW', 'DOWNLOAD', 'UPLOAD', 'CUSTOM')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_audit_logs" ALTER COLUMN "action" TYPE "public"."audit_action_enum" USING "action"::"text"::"public"."audit_action_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."tbl_audit_logs_action_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_audit_logs_status_enum" RENAME TO "tbl_audit_logs_status_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."audit_status_enum" AS ENUM('SUCCESS', 'FAILED', 'PENDING', 'PARTIAL')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_audit_logs" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_audit_logs" ALTER COLUMN "status" TYPE "public"."audit_status_enum" USING "status"::"text"::"public"."audit_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_audit_logs" ALTER COLUMN "status" SET DEFAULT 'SUCCESS'`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."tbl_audit_logs_status_enum_old"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_b697423323d825ce75e1e97286" ON "tbl_educational_systems" ("education_levels", "tuitions") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_5af21a2639df2a7c9f5c8c16d9" ON "tbl_permissions" ("path", "method") `,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" ADD CONSTRAINT "UQ_7c4676ff63ef5833cad54386803" UNIQUE ("class_name", "semester", "academic_year_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timetables" ADD CONSTRAINT "UQ_882065a876f5d6fe52edaf86415" UNIQUE ("class_name", "semester", "academic_year_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tbl_timetables" DROP CONSTRAINT "UQ_882065a876f5d6fe52edaf86415"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" DROP CONSTRAINT "UQ_7c4676ff63ef5833cad54386803"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_5af21a2639df2a7c9f5c8c16d9"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_b697423323d825ce75e1e97286"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_audit_logs_status_enum_old" AS ENUM('SUCCESS', 'FAILED', 'PENDING', 'PARTIAL')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_audit_logs" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_audit_logs" ALTER COLUMN "status" TYPE "public"."tbl_audit_logs_status_enum_old" USING "status"::"text"::"public"."tbl_audit_logs_status_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_audit_logs" ALTER COLUMN "status" SET DEFAULT 'SUCCESS'`,
    );
    await queryRunner.query(`DROP TYPE "public"."audit_status_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_audit_logs_status_enum_old" RENAME TO "tbl_audit_logs_status_enum"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_audit_logs_action_enum_old" AS ENUM('CREATE', 'UPDATE', 'DELETE', 'SOFT_DELETE', 'RESTORE', 'LOGIN', 'LOGOUT', 'FAILED_LOGIN', 'PASSWORD_CHANGE', 'PERMISSION_CHANGE', 'EXPORT', 'IMPORT', 'VIEW', 'DOWNLOAD', 'UPLOAD', 'CUSTOM')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_audit_logs" ALTER COLUMN "action" TYPE "public"."tbl_audit_logs_action_enum_old" USING "action"::"text"::"public"."tbl_audit_logs_action_enum_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."audit_action_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_audit_logs_action_enum_old" RENAME TO "tbl_audit_logs_action_enum"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_settings_key_enum_old" AS ENUM('crowded_class_coefficient', 'standard_number_of_periods', 'overtime_coefficient', 'default_setting', 'project_standard_hours')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_settings" ALTER COLUMN "key" TYPE "public"."tbl_settings_key_enum_old" USING "key"::"text"::"public"."tbl_settings_key_enum_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."settings_key_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_settings_key_enum_old" RENAME TO "tbl_settings_key_enum"`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "tbl_timetables"."semester" IS 'Kỳ học'`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_timetables_semester_enum_old" AS ENUM('Kỳ 1 đợt 1', 'Kỳ 1 đợt 2', 'Kỳ 2 đợt 1', 'Kỳ 2 đợt 2')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timetables" ALTER COLUMN "semester" TYPE "public"."tbl_timetables_semester_enum_old" USING "semester"::"text"::"public"."tbl_timetables_semester_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_timetables_semester_enum_old" RENAME TO "tbl_timetables_semester_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timetables" ADD CONSTRAINT "UQ_882065a876f5d6fe52edaf86415" UNIQUE ("class_name", "semester", "academic_year_id")`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_timeslots_day_of_week_enum_old" AS ENUM('2', '3', '4', '5', '6', '7', '1')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_timeslots" ALTER COLUMN "day_of_week" TYPE "public"."tbl_timeslots_day_of_week_enum_old" USING "day_of_week"::"text"::"public"."tbl_timeslots_day_of_week_enum_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."day_of_week_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_timeslots_day_of_week_enum_old" RENAME TO "tbl_timeslots_day_of_week_enum"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_visiting_lecturers_gender_enum_old" AS ENUM('MALE', 'FEMALE', 'OTHER')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" ALTER COLUMN "gender" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" ALTER COLUMN "gender" TYPE "public"."tbl_visiting_lecturers_gender_enum_old" USING "gender"::"text"::"public"."tbl_visiting_lecturers_gender_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_visiting_lecturers" ALTER COLUMN "gender" SET DEFAULT 'OTHER'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_visiting_lecturers_gender_enum_old" RENAME TO "tbl_visiting_lecturers_gender_enum"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_users_gender_enum_old" AS ENUM('MALE', 'FEMALE', 'OTHER')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" ALTER COLUMN "gender" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" ALTER COLUMN "gender" TYPE "public"."tbl_users_gender_enum_old" USING "gender"::"text"::"public"."tbl_users_gender_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_users" ALTER COLUMN "gender" SET DEFAULT 'OTHER'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_users_gender_enum_old" RENAME TO "tbl_users_gender_enum"`,
    );
    // Drop shared enums after all tables have been rolled back
    await queryRunner.query(`DROP TYPE "public"."gender_enum"`);
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_standards_semester_enum_old" AS ENUM('Kỳ 1 đợt 1', 'Kỳ 1 đợt 2', 'Kỳ 2 đợt 1', 'Kỳ 2 đợt 2')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" ALTER COLUMN "semester" TYPE "public"."tbl_standards_semester_enum_old" USING "semester"::"text"::"public"."tbl_standards_semester_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_standards_semester_enum_old" RENAME TO "tbl_standards_semester_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_standards" ADD CONSTRAINT "UQ_7c4676ff63ef5833cad54386803" UNIQUE ("class_name", "semester", "academic_year_id")`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_courses_semester_enum_old" AS ENUM('Kỳ 1 đợt 1', 'Kỳ 1 đợt 2', 'Kỳ 2 đợt 1', 'Kỳ 2 đợt 2')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_courses" ALTER COLUMN "semester" TYPE "public"."tbl_courses_semester_enum_old" USING "semester"::"text"::"public"."tbl_courses_semester_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_courses_semester_enum_old" RENAME TO "tbl_courses_semester_enum"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_permissions_method_enum_old" AS ENUM('GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_permissions" ALTER COLUMN "method" TYPE "public"."tbl_permissions_method_enum_old" USING "method"::"text"::"public"."tbl_permissions_method_enum_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."http_method_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_permissions_method_enum_old" RENAME TO "tbl_permissions_method_enum"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_5af21a2639df2a7c9f5c8c16d9" ON "tbl_permissions" ("method", "path") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_contract_numbers_semester_enum_old" AS ENUM('Kỳ 1 đợt 1', 'Kỳ 1 đợt 2', 'Kỳ 2 đợt 1', 'Kỳ 2 đợt 2')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" ALTER COLUMN "semester" TYPE "public"."tbl_contract_numbers_semester_enum_old" USING "semester"::"text"::"public"."tbl_contract_numbers_semester_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_contract_numbers_semester_enum_old" RENAME TO "tbl_contract_numbers_semester_enum"`,
    );
    // Drop shared semester_enum after all tables have been rolled back
    await queryRunner.query(`DROP TYPE "public"."semester_enum"`);
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_contract_numbers_type_enum_old" AS ENUM('Mời giảng', 'Đồ án')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" ALTER COLUMN "type" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" ALTER COLUMN "type" TYPE "public"."tbl_contract_numbers_type_enum_old" USING "type"::"text"::"public"."tbl_contract_numbers_type_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_contract_numbers" ALTER COLUMN "type" SET DEFAULT 'Mời giảng'`,
    );
    await queryRunner.query(`DROP TYPE "public"."contract_number_type_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_contract_numbers_type_enum_old" RENAME TO "tbl_contract_numbers_type_enum"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_educational_systems_tuitions_enum_old" AS ENUM('Đóng học phí', 'Mật mã', 'Cao học', 'Nghiên cứu sinh', 'Đại học')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_educational_systems" ALTER COLUMN "tuitions" TYPE "public"."tbl_educational_systems_tuitions_enum_old" USING "tuitions"::"text"::"public"."tbl_educational_systems_tuitions_enum_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."tuitions_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_educational_systems_tuitions_enum_old" RENAME TO "tbl_educational_systems_tuitions_enum"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tbl_educational_systems_education_levels_enum_old" AS ENUM('Nghiên cứu sinh', 'Đại học', 'Cao học', 'Đồ án')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tbl_educational_systems" ALTER COLUMN "education_levels" TYPE "public"."tbl_educational_systems_education_levels_enum_old" USING "education_levels"::"text"::"public"."tbl_educational_systems_education_levels_enum_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."education_levels_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."tbl_educational_systems_education_levels_enum_old" RENAME TO "tbl_educational_systems_education_levels_enum"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_b697423323d825ce75e1e97286" ON "tbl_educational_systems" ("education_levels", "tuitions") `,
    );
  }
}
