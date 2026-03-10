import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ScientificResearchTypesEntity } from 'src/database/entities/scientific-research-types.entity';
import { ScientificResearchEntity } from 'src/database/entities/scientific-research.entity';
import { DataSource, IsNull, Repository, TreeRepository } from 'typeorm';
import { CreateScientificResearchTypeDto, UpdateScientificResearchTypeDto } from '../dto/scientific-research-type.dto';
import { DynamicFieldType } from '../enums/dynamic-field-type.enum';
import { DynamicFieldDefinition } from '../interfaces/dynamic-field.interface';

interface FieldDiffResult {
  /** Keys present in old but absent in new → phải xóa khỏi fieldValues */
  removedKeys: string[];
  /** Keys mới options thay đổi (SELECT) → cần reconcile fieldValues */
  selectOptionsChanges: Array<{
    key: string;
    newOptions: string[];
    defaultValue: DynamicFieldDefinition['defaultValue'];
  }>;
}

@Injectable()
export class ScientificResearchTypeService {
  private readonly logger = new Logger(ScientificResearchTypeService.name);
  private readonly typeRepo: TreeRepository<ScientificResearchTypesEntity>;

  constructor(
    @InjectRepository(ScientificResearchEntity)
    private readonly researchRepo: Repository<ScientificResearchEntity>,
    private readonly dataSource: DataSource,
  ) {
    this.typeRepo = this.dataSource.getTreeRepository(ScientificResearchTypesEntity);
  }

  async create(dto: CreateScientificResearchTypeDto): Promise<ScientificResearchTypesEntity> {
    const existing = await this.typeRepo.findOne({ where: { name: dto.name, parentId: dto.parentId ?? undefined } });

    if (existing) {
      throw new ConflictException({ message: `Loại nghiên cứu khoa học "${dto.name}" đã tồn tại` });
    }

    const parent: ScientificResearchTypesEntity | null = dto.parentId
      ? await this.typeRepo.findOne({ where: { id: dto.parentId } })
      : null;

    if (parent) {
      if (parent.level !== 0) {
        throw new BadRequestException({ message: 'Loại cha phải là level 0' });
      }
    }

    if (dto.parentId && !parent) {
      throw new NotFoundException({ message: `Loại cha không tồn tại` });
    }

    const type = this.typeRepo.create({
      name: dto.name,
      withFacultyDepartment: parent?.withFacultyDepartment ?? dto.withFacultyDepartment ?? false,
      divideEqually: parent?.divideEqually ?? dto.divideEqually ?? false,
      standardHours: parent?.standardHours ?? dto.standardHours ?? 0,
      parent: parent,
      level: parent ? parent.level + 1 : 0,
      fieldDefinitions: parent?.fieldDefinitions ?? dto.fieldDefinitions ?? [],
    });

    try {
      return await this.typeRepo.save(type);
    } catch (error) {
      this.logger.error('Lỗi tạo loại nghiên cứu khoa học', error);
      throw new BadRequestException('Không thể tạo loại nghiên cứu khoa học');
    }
  }

  async findAll(): Promise<ScientificResearchTypesEntity[]> {
    try {
      const trees = await this.typeRepo.find({
        where: {
          parentId: IsNull(),
        },
        relations: {
          children: true,
        },
        select: {
          id: true,
          name: true,
          parentId: true,
          level: true,
          withFacultyDepartment: true,
          divideEqually: true,
          fieldDefinitions: true,
          createdAt: true,
          children: {
            id: true,
            name: true,
            parentId: true,
            level: true,
            standardHours: true,
            createdAt: true,
          },
        },
      });
      return trees
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((tree) => ({
          ...tree,
          children: tree.children.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
        }));
    } catch (error) {
      this.logger.error('Lỗi lấy danh sách loại nghiên cứu khoa học', error);
      throw new BadRequestException('Không thể lấy danh sách loại nghiên cứu khoa học');
    }
  }

  /**
   * Cập nhật type — bao gồm metadata VÀ toàn bộ fieldDefinitions.
   *
   * Khi `fieldDefinitions` được truyền vào, service tự động diff với dữ liệu
   * hiện tại để xác định:
   *   - Field bị xóa  → xóa key tương ứng khỏi fieldValues của tất cả researches
   *   - Field SELECT thay đổi options → reconcile giá trị không còn hợp lệ
   *   - Field mới / thay đổi label / required → cập nhật metadata thuần túy
   *
   * Toàn bộ thực hiện trong 1 transaction để đảm bảo tính nhất quán.
   */
  async update(id: string, dto: UpdateScientificResearchTypeDto): Promise<ScientificResearchTypesEntity> {
    return this.dataSource.transaction(async (manager) => {
      const typeRepo = manager.getTreeRepository(ScientificResearchTypesEntity);
      const researchRepo = manager.getRepository(ScientificResearchEntity);

      const type = await typeRepo.findOne({ where: { id } });
      if (!type) throw new NotFoundException(`Loại nghiên cứu khoa học không tồn tại`);

      // ── Metadata ────────────────────────────────────────────────────────────
      if (dto.name !== undefined && dto.name !== type.name) {
        const conflict = await typeRepo.findOne({ where: { name: dto.name } });
        if (conflict) {
          throw new ConflictException(`Loại nghiên cứu khoa học "${dto.name}" đã tồn tại`);
        }
        type.name = dto.name;
      }

      if (dto.withFacultyDepartment !== undefined && type.level === 0) {
        type.withFacultyDepartment = dto.withFacultyDepartment;
      }

      if (dto.divideEqually !== undefined && type.level === 0) {
        type.divideEqually = dto.divideEqually;
      }

      if (dto.standardHours !== undefined && type.level !== 0) {
        type.standardHours = dto.standardHours;
      }

      // ── Field Definitions diff + cascade ────────────────────────────────────
      if (dto.fieldDefinitions !== undefined) {
        const diff = this.diffFieldDefinitions(type.fieldDefinitions, dto.fieldDefinitions);

        // Validate SELECT options
        for (const incoming of dto.fieldDefinitions) {
          if (incoming.type === DynamicFieldType.SELECT && (!incoming.options || incoming.options.length === 0)) {
            throw new BadRequestException(`Trường "${incoming.key}" kiểu SELECT phải có ít nhất một option`);
          }
        }

        // Cập nhật fieldDefinitions trên type
        type.fieldDefinitions = dto.fieldDefinitions as DynamicFieldDefinition[];

        const savedType = await typeRepo.save(type);

        // Cascade: xóa keys đã bị remove khỏi tất cả research records
        if (diff.removedKeys.length > 0) {
          await this.removeKeysFromResearches(researchRepo, id, diff.removedKeys);
        }

        // Cascade: reconcile SELECT options đã thay đổi
        for (const change of diff.selectOptionsChanges) {
          await this.reconcileSelectOptionsBatched(
            researchRepo,
            id,
            change.key,
            change.newOptions,
            change.defaultValue,
          );
        }

        return savedType;
      }

      return typeRepo.save(type);
    });
  }

  async remove(id: string): Promise<void> {
    const type = await this.typeRepo.findOne({ where: { id }, relations: { children: true } });
    if (!type) throw new NotFoundException(`Loại nghiên cứu khoa học không tồn tại`);

    if (type.children && type.children.length > 0) {
      throw new ConflictException(
        `Không thể xóa "${type.name}": có ${type.children.length} loại con. Vui lòng xóa các loại con trước.`,
      );
    }

    const count = await this.researchRepo.count({ where: { typeId: id } });
    if (count > 0) {
      throw new ConflictException(
        `Không thể xóa "${type.name}": có ${count} nghiên cứu liên quan. ` +
          `Vui lòng chuyển hoặc xóa các nghiên cứu đó trước.`,
      );
    }

    await this.typeRepo.remove(type);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PRIVATE — Diff & Cascade helpers
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * So sánh oldDefinitions vs newDefinitions để tìm:
   * - removedKeys: key có ở old nhưng không có ở new
   * - selectOptionsChanges: key SELECT có options thay đổi
   */
  private diffFieldDefinitions(oldDefs: DynamicFieldDefinition[], newDefs: DynamicFieldDefinition[]): FieldDiffResult {
    const newKeySet = new Set(newDefs.map((f) => f.key));
    const oldMap = new Map(oldDefs.map((f) => [f.key, f]));

    const removedKeys: string[] = [];
    const selectOptionsChanges: FieldDiffResult['selectOptionsChanges'] = [];

    // Tìm keys bị xóa
    for (const old of oldDefs) {
      if (!newKeySet.has(old.key)) {
        removedKeys.push(old.key);
      }
    }

    // Tìm SELECT fields có options thay đổi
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

  /**
   * Xóa nhiều keys cùng lúc khỏi fieldValues của tất cả researches thuộc type
   * bằng PostgreSQL JSONB operator (#-) để xóa nhiều key trong 1 câu lệnh.
   */
  private async removeKeysFromResearches(
    researchRepo: Repository<ScientificResearchEntity>,
    typeId: string,
    keys: string[],
  ): Promise<void> {
    if (keys.length === 0) return;

    // Xây chuỗi: "fieldValues" - 'key1' - 'key2' - ...
    const removeExpr = keys.reduce((expr, key) => `${expr} - '${key.replace(/'/g, "''")}'`, '"field_values"');

    await researchRepo
      .createQueryBuilder()
      .update(ScientificResearchEntity)
      .set({ fieldValues: () => removeExpr })
      .where(
        `"type_id" IN (
          SELECT id FROM tbl_scientific_research_types
          WHERE id = :typeId OR parent_id = :typeId
        )`,
        { typeId },
      )
      .execute();
  }

  /**
   * Với SELECT field vừa thay đổi options: duyệt tất cả research records,
   * reset giá trị không còn hợp lệ về defaultValue (batched 500 records/lần).
   */
  private async reconcileSelectOptionsBatched(
    researchRepo: Repository<ScientificResearchEntity>,
    typeId: string,
    fieldKey: string,
    newOptions: string[],
    defaultValue: DynamicFieldDefinition['defaultValue'],
  ): Promise<void> {
    const BATCH_SIZE = 500;
    let offset = 0;

    while (true) {
      const batch = await researchRepo.find({
        where: { typeId },
        select: { id: true, fieldValues: true },
        skip: offset,
        take: BATCH_SIZE,
      });

      if (batch.length === 0) break;

      const toUpdate: ScientificResearchEntity[] = [];

      for (const research of batch) {
        const current = research.fieldValues[fieldKey];
        if (current !== null && current !== undefined && typeof current === 'string' && !newOptions.includes(current)) {
          research.fieldValues = {
            ...research.fieldValues,
            [fieldKey]: (defaultValue as string | null) ?? null,
          };
          toUpdate.push(research);
        }
      }

      if (toUpdate.length > 0) {
        await researchRepo.save(toUpdate);
      }

      if (batch.length < BATCH_SIZE) break;
      offset += BATCH_SIZE;
    }
  }
}
