import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddContractApprovalResourceType1778760000000 implements MigrationInterface {
  name = 'AddContractApprovalResourceType1778760000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "approval_resource_type_enum" ADD VALUE IF NOT EXISTS 'contract'`);
  }

  public async down(): Promise<void> {
    // PostgreSQL does not support dropping enum values safely without recreating the enum.
  }
}
