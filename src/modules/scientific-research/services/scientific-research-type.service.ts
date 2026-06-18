import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ScientificResearchTypesEntity } from 'src/database/entities/scientific-research-types.entity';
import { ScientificResearchEntity } from 'src/database/entities/scientific-research.entity';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { CreateScientificResearchTypeDto, UpdateScientificResearchTypeDto } from '../dto/scientific-research-type.dto';
import { DynamicFieldType } from '../enums/dynamic-field-type.enum';
import { DynamicFieldDefinition } from '../interfaces/dynamic-field.interface';

interface FieldDiffResult {
  removedKeys: string[];
  selectOptionsChanges: Array<{
    key: string;
    newOptions: string[];
    defaultValue: DynamicFieldDefinition['defaultValue'];
  }>;
}

@Injectable()
export class ScientificResearchTypeService {
  private readonly logger = new Logger(ScientificResearchTypeService.name);

  constructor(
    @InjectRepository(ScientificResearchTypesEntity)
    private readonly typeRepo: Repository<ScientificResearchTypesEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async create(dto: CreateScientificResearchTypeDto): Promise<ScientificResearchTypesEntity> {
    const parent = await this.resolveParent(dto.parentId);
    await this.ensureNameAvailable(dto.name, parent?.id ?? null);

    const isCategory = !parent;
    this.validateDefinitions(isCategory ? (dto.fieldDefinitions ?? []) : []);

    const type = this.typeRepo.create({
      name: dto.name,
      parent,
      parentId: parent?.id ?? null,
      level: parent ? 1 : 0,
      withFacultyDepartment: parent?.withFacultyDepartment ?? dto.withFacultyDepartment ?? false,
      divideEqually: parent?.divideEqually ?? dto.divideEqually ?? false,
      standardHours: parent ? dto.standardHours : 0,
      fieldDefinitions: parent?.fieldDefinitions ?? dto.fieldDefinitions ?? [],
      isActive: true,
    });

    try {
      return await this.typeRepo.save(type);
    } catch (error) {
      this.logger.error('Lỗi tạo cấu hình nghiên cứu khoa học', error);
      throw new BadRequestException('Không thể tạo cấu hình nghiên cứu khoa học');
    }
  }

  async findAll(): Promise<ScientificResearchTypesEntity[]> {
    const rows = await this.typeRepo.find({
      relations: { parent: true },
      order: { createdAt: 'ASC' },
    });

    const categories = rows.filter((item) => item.level === 0 || !item.parentId);
    const itemsByParentId = new Map<string, ScientificResearchTypesEntity[]>();

    for (const item of rows) {
      if (!item.parentId) continue;
      const siblings = itemsByParentId.get(item.parentId) ?? [];
      siblings.push(item);
      itemsByParentId.set(item.parentId, siblings);
    }

    return categories.map((category) => ({
      ...category,
      children: itemsByParentId.get(category.id) ?? [],
    }));
  }

  async update(id: string, dto: UpdateScientificResearchTypeDto): Promise<ScientificResearchTypesEntity> {
    return this.dataSource.transaction(async (manager) => {
      const typeRepo = manager.getRepository(ScientificResearchTypesEntity);
      const researchRepo = manager.getRepository(ScientificResearchEntity);

      const type = await typeRepo.findOne({ where: { id }, relations: { parent: true, children: true } });
      if (!type) throw new NotFoundException('Cấu hình nghiên cứu khoa học không tồn tại');

      const isCategory = type.level === 0 || !type.parentId;
      await this.ensureNameAvailable(dto.name, type.parentId ?? null, id, typeRepo);

      type.name = dto.name;
      type.isActive = true;

      if (isCategory) {
        const incomingFields = dto.fieldDefinitions ?? [];
        this.validateDefinitions(incomingFields);

        const diff = this.diffFieldDefinitions(type.fieldDefinitions ?? [], incomingFields);
        type.withFacultyDepartment = dto.withFacultyDepartment ?? false;
        type.divideEqually = dto.divideEqually ?? false;
        type.standardHours = 0;
        type.fieldDefinitions = incomingFields as DynamicFieldDefinition[];

        const savedType = await typeRepo.save(type);
        await typeRepo.update(
          { parentId: id },
          {
            withFacultyDepartment: savedType.withFacultyDepartment,
            divideEqually: savedType.divideEqually,
            fieldDefinitions: savedType.fieldDefinitions,
          },
        );

        if (diff.removedKeys.length > 0) {
          await this.removeKeysFromResearches(
            researchRepo,
            [id, ...(type.children ?? []).map((child) => child.id)],
            diff.removedKeys,
          );
        }

        for (const change of diff.selectOptionsChanges) {
          await this.reconcileSelectOptionsBatched(
            researchRepo,
            [id, ...(type.children ?? []).map((child) => child.id)],
            change.key,
            change.newOptions,
            change.defaultValue,
          );
        }

        return savedType;
      }

      const parent = type.parent ?? (await typeRepo.findOne({ where: { id: type.parentId ?? '' } }));
      if (!parent) throw new BadRequestException('Loại nghiên cứu khoa học phải thuộc một nhóm cấu hình');

      type.standardHours = dto.standardHours;
      type.withFacultyDepartment = parent.withFacultyDepartment;
      type.divideEqually = parent.divideEqually;
      type.fieldDefinitions = parent.fieldDefinitions ?? [];

      return typeRepo.save(type);
    });
  }

  async remove(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const typeRepo = manager.getRepository(ScientificResearchTypesEntity);
      const researchRepo = manager.getRepository(ScientificResearchEntity);

      const type = await typeRepo.findOne({ where: { id }, relations: { children: true } });
      if (!type) throw new NotFoundException('Cấu hình nghiên cứu khoa học không tồn tại');

      const ids = [type.id, ...(type.children ?? []).map((child) => child.id)];
      const count = await researchRepo.count({ where: { typeId: In(ids) } });

      if (count > 0) {
        await typeRepo.update({ id: In(ids) }, { isActive: false });
        return;
      }

      await typeRepo.delete({ id: In(ids) });
    });
  }

  async getUsableTypeOrThrow(id: string): Promise<ScientificResearchTypesEntity> {
    const type = await this.typeRepo.findOne({ where: { id }, relations: { parent: true } });
    if (!type || !type.isActive) {
      throw new NotFoundException('Loại nghiên cứu khoa học không tồn tại');
    }
    if (type.level === 0 || !type.parentId || !type.parent) {
      throw new BadRequestException('Vui lòng chọn loại nghiên cứu cụ thể trong một nhóm cấu hình');
    }
    if (!type.parent.isActive) {
      throw new BadRequestException('Nhóm cấu hình của loại nghiên cứu này đã ngừng sử dụng');
    }
    return type;
  }

  private async resolveParent(parentId?: string | null): Promise<ScientificResearchTypesEntity | null> {
    if (!parentId) return null;

    const parent = await this.typeRepo.findOne({ where: { id: parentId } });
    if (!parent || !parent.isActive) {
      throw new NotFoundException('Nhóm cấu hình nghiên cứu khoa học không tồn tại');
    }
    if (parent.level !== 0 || parent.parentId) {
      throw new BadRequestException('Loại cha phải là nhóm cấu hình cấp cao nhất');
    }
    return parent;
  }

  private async ensureNameAvailable(
    name: string,
    parentId: string | null,
    excludeId?: string,
    repository: Repository<ScientificResearchTypesEntity> = this.typeRepo,
  ): Promise<void> {
    const existing = await repository.findOne({
      where: {
        name,
        parentId: parentId ? parentId : IsNull(),
      },
    });

    if (existing && existing.id !== excludeId) {
      throw new ConflictException(`Cấu hình nghiên cứu khoa học "${name}" đã tồn tại`);
    }
  }

  private validateDefinitions(definitions: DynamicFieldDefinition[]): void {
    const keys = new Set<string>();
    for (const definition of definitions) {
      if (keys.has(definition.key)) {
        throw new BadRequestException(`Khóa trường động "${definition.key}" bị trùng`);
      }
      keys.add(definition.key);
      if (definition.type === DynamicFieldType.SELECT && (!definition.options || definition.options.length === 0)) {
        throw new BadRequestException(
          `Trường "${definition.label || definition.key}" kiểu lựa chọn phải có ít nhất một option`,
        );
      }
    }
  }

  private diffFieldDefinitions(oldDefs: DynamicFieldDefinition[], newDefs: DynamicFieldDefinition[]): FieldDiffResult {
    const newKeySet = new Set(newDefs.map((field) => field.key));
    const oldMap = new Map(oldDefs.map((field) => [field.key, field]));
    const removedKeys = oldDefs.filter((field) => !newKeySet.has(field.key)).map((field) => field.key);
    const selectOptionsChanges: FieldDiffResult['selectOptionsChanges'] = [];

    for (const incoming of newDefs) {
      if (incoming.type !== DynamicFieldType.SELECT) continue;
      const existing = oldMap.get(incoming.key);
      if (!existing || existing.type !== DynamicFieldType.SELECT) continue;

      const oldSorted = [...(existing.options ?? [])].sort().join('|');
      const newSorted = [...(incoming.options ?? [])].sort().join('|');
      if (oldSorted !== newSorted) {
        selectOptionsChanges.push({
          key: incoming.key,
          newOptions: incoming.options ?? [],
          defaultValue: incoming.defaultValue ?? null,
        });
      }
    }

    return { removedKeys, selectOptionsChanges };
  }

  private async removeKeysFromResearches(
    researchRepo: Repository<ScientificResearchEntity>,
    typeIds: string[],
    keys: string[],
  ): Promise<void> {
    if (typeIds.length === 0 || keys.length === 0) return;

    const removeExpr = keys.reduce((expr, key) => `${expr} - '${key.replace(/'/g, "''")}'`, '"field_values"');
    await researchRepo
      .createQueryBuilder()
      .update(ScientificResearchEntity)
      .set({ fieldValues: () => removeExpr })
      .where('"type_id" IN (:...typeIds)', { typeIds })
      .execute();
  }

  private async reconcileSelectOptionsBatched(
    researchRepo: Repository<ScientificResearchEntity>,
    typeIds: string[],
    fieldKey: string,
    newOptions: string[],
    defaultValue: DynamicFieldDefinition['defaultValue'],
  ): Promise<void> {
    const batchSize = 500;
    let offset = 0;

    while (true) {
      const batch = await researchRepo.find({
        where: { typeId: In(typeIds) },
        select: { id: true, fieldValues: true },
        skip: offset,
        take: batchSize,
      });

      if (batch.length === 0) break;

      const toUpdate = batch.filter((research) => {
        const current = research.fieldValues[fieldKey];
        if (current === null || current === undefined || typeof current !== 'string' || newOptions.includes(current)) {
          return false;
        }
        research.fieldValues = {
          ...research.fieldValues,
          [fieldKey]: (defaultValue as string | null) ?? null,
        };
        return true;
      });

      if (toUpdate.length > 0) {
        await researchRepo.save(toUpdate);
      }

      if (batch.length < batchSize) break;
      offset += batchSize;
    }
  }
}
