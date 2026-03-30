import { ApiHideProperty, ApiProperty } from '@nestjs/swagger';
import { CreateDateColumn, PrimaryGeneratedColumn, UpdateDateColumn, VersionColumn } from 'typeorm';
import { Exclude } from 'class-transformer';

export abstract class AbstractEntity {
  @ApiProperty({
    description: 'ID của đối tượng',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Exclude()
  @ApiHideProperty()
  @VersionColumn({ default: 0, comment: 'Phiên bản của đối tượng' })
  version: number;

  @ApiProperty({
    description: 'Ngày tạo',
    example: '2021-01-01T00:00:00.000Z',
  })
  @CreateDateColumn({
    type: 'timestamptz',
    name: 'created_at',
    comment: 'Ngày tạo',
  })
  createdAt: Date;

  @ApiProperty({
    description: 'Ngày cập nhật',
    example: '2021-01-01T00:00:00.000Z',
  })
  @UpdateDateColumn({
    type: 'timestamptz',
    name: 'updated_at',
    comment: 'Ngày cập nhật',
  })
  updatedAt: Date;
}
