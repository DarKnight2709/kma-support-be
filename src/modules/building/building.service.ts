import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BuildingEntity } from 'src/database/entities/building.entity';
import { ILike, Repository } from 'typeorm';
import { BuildingDto, BuildingQueryDto } from './building.dto';
import { paginate } from 'src/shared/utils/paginate';

@Injectable()
export class BuildingService {
  constructor(
    @InjectRepository(BuildingEntity)
    private readonly buildingRepository: Repository<BuildingEntity>,
  ) {}

  async create(createBuildingDto: BuildingDto) {
    const building = this.buildingRepository.create(createBuildingDto);
    return await this.buildingRepository.save(building);
  }

  async findAll(queryDto: BuildingQueryDto) {
    return paginate(this.buildingRepository, queryDto, {
      where: {
        name: queryDto?.search ? ILike(`%${queryDto.search}%`) : undefined,
      },
      order: {
        createdAt: 'DESC',
      },
    });
  }

  async update(id: string, updateDto: BuildingDto) {
    // preload: tìm entity theo id, merge data mới vào, trả về entity đã merge
    // trả về undefined nếu không tìm thấy
    const building = await this.buildingRepository.preload({
      id,
      name: updateDto.name,
      description: updateDto.description ?? '',
    });

    if (!building) {
      throw new NotFoundException('Không tìm thấy toà nhà.');
    }

    return await this.buildingRepository.save(building);
  }

  async hardRemove(id: string) {
    const result = await this.buildingRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException('Không tìm thấy toà nhà.');
    }

    return { id };
  }
}
