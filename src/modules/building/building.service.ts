import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BuildingEntity } from 'src/database/entities/building.entity';
import { paginate } from 'src/shared/utils/paginate';
import { ILike, In, QueryFailedError, Repository } from 'typeorm';
import { BuildingDto, BuildingQueryDto, UpdateBuildingDto } from './building.dto';

@Injectable()
export class BuildingService {
  constructor(
    @InjectRepository(BuildingEntity)
    private readonly buildingRepository: Repository<BuildingEntity>,
  ) {}

  async create(createBuildingDto: BuildingDto) {
    try {
      const building = this.buildingRepository.create({
        ...createBuildingDto,
        description: createBuildingDto.description ?? '',
      });
      return await this.buildingRepository.save(building);
    } catch (error) {
      this.handlePersistenceError(error);
    }
  }

  async findAll(queryDto: BuildingQueryDto) {
    const { search } = queryDto;
    return paginate(this.buildingRepository, queryDto, {
      where: search ? { name: ILike(`%${search}%`) } : undefined,
      select: { id: true, name: true, description: true },
      order: { name: 'ASC' },
    });
  }

  async update(body: UpdateBuildingDto) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách tòa nhà không được trùng ID');
    this.validateUniqueValues(
      body.data.map((item) => item.name.toLowerCase()),
      'Tên tòa nhà trong danh sách cập nhật không được trùng lặp',
    );

    const buildings = await this.buildingRepository.find({
      where: { id: In(ids) },
      select: { id: true, name: true, description: true },
    });

    if (buildings.length !== ids.length) {
      const foundIds = new Set(buildings.map((building) => building.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều tòa nhà không tồn tại: ${missingIds.join(', ')}`);
    }

    const buildingMap = new Map(buildings.map((building) => [building.id, building]));
    const updatedBuildings = body.data.map((item) =>
      this.buildingRepository.merge(buildingMap.get(item.id)!, {
        name: item.name,
        description: item.description ?? '',
      }),
    );

    try {
      await this.buildingRepository.manager.transaction(async (manager) => {
        await manager.save(BuildingEntity, updatedBuildings);
      });
    } catch (error) {
      this.handlePersistenceError(error);
    }

    return this.buildingRepository.find({
      where: { id: In(ids) },
      select: { id: true, name: true, description: true },
      order: { name: 'ASC' },
    });
  }

  async remove(ids: string[]) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    const existingBuildings = await this.buildingRepository.find({
      where: { id: In(ids) },
      select: { id: true },
    });

    if (existingBuildings.length !== ids.length) {
      const existingIds = new Set(existingBuildings.map((building) => building.id));
      const missingIds = ids.filter((id) => !existingIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều tòa nhà không tồn tại: ${missingIds.join(', ')}`);
    }

    const result = await this.buildingRepository.delete({ id: In(ids) });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Không tìm thấy tòa nhà');
    }

    return ids;
  }

  private validateUniqueValues(values: string[], message: string) {
    if (new Set(values).size !== values.length) {
      throw new BadRequestException(message);
    }
  }

  private handlePersistenceError(error: unknown): never {
    if (error instanceof QueryFailedError) {
      const driverError = error.driverError as { code?: string };
      if (driverError?.code === '23505') {
        throw new ConflictException('Tòa nhà đã tồn tại');
      }
      if (driverError?.code === '23503') {
        throw new ConflictException('Tòa nhà đang được liên kết với dữ liệu khác');
      }
    }

    throw error;
  }
}
