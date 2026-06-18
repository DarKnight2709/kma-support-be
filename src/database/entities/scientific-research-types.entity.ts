import { AbstractEntity } from 'src/database/base/abstract.entity';
import {
  DynamicFieldDefinition,
  DynamicFieldsSchema,
} from 'src/modules/scientific-research/interfaces/dynamic-field.interface';
import { ColumnNumericTransformer } from 'src/shared/utils/column-numeric-transformer';
import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';

@Entity('tbl_scientific_research_types')
@Index(['parentId', 'name'], { unique: true })
export class ScientificResearchTypesEntity extends AbstractEntity {
  @Column({
    name: 'name',
    type: 'text',
    comment: 'Tên loại nghiên cứu khoa học',
  })
  name!: string;

  @Column({
    name: 'with_faculty_department',
    type: 'boolean',
    default: false,
    comment: 'Loại nghiên cứu khoa học có liên quan đến khoa/phòng ban',
  })
  withFacultyDepartment: boolean;

  @Column({
    name: 'divide_equally',
    type: 'boolean',
    default: false,
    comment: 'Loại nghiên cứu khoa học có được chia đều số giờ quy chuẩn cho các thành tham gia',
  })
  divideEqually: boolean;

  @Column({
    name: 'standard_hours',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    comment: 'Số giờ tiêu chuẩn cho loại nghiên cứu khoa học',
    transformer: ColumnNumericTransformer,
  })
  standardHours!: number;

  @Column({
    type: 'int',
    name: 'level',
    default: 0,
    comment: 'Cấp độ của loại nghiên cứu khoa học',
  })
  level!: number;

  @Column({
    type: 'varchar',
    name: 'parent_id',
    nullable: true,
    comment: 'ID của loại nghiên cứu khoa học cha',
  })
  parentId?: string | null;

  @ManyToOne(() => ScientificResearchTypesEntity, (type) => type.children, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'parent_id' })
  parent!: ScientificResearchTypesEntity | null;

  @OneToMany(() => ScientificResearchTypesEntity, (type) => type.parent)
  children: ScientificResearchTypesEntity[];

  @Column({
    name: 'is_active',
    type: 'boolean',
    default: true,
    comment: 'Cấu hình còn được sử dụng để tạo mới hay không',
  })
  isActive!: boolean;

  @Column({
    name: 'dynamic_fields_schema',
    type: 'jsonb',
    nullable: true,
    comment: 'Định nghĩa các trường động cho loại nghiên cứu khoa học (chỉ áp dụng cho level 0)',
  })
  dynamicFieldsSchema?: DynamicFieldsSchema;

  @Column({ name: 'field_definitions', type: 'jsonb', default: [] })
  fieldDefinitions: DynamicFieldDefinition[];
}
