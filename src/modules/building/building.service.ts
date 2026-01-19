import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BuildingEntity } from 'src/database/entities/building.entity';
import { ILike, QueryFailedError, Repository } from 'typeorm';
import {
  CreateBuildingDto,
  QueryBuildingDto,
  UpdateBuildingDto,
} from './building.dto';
import merge from '../../shared/utils/merge';

@Injectable()
export class BuildingService {
  private readonly logger = new Logger(BuildingService.name);

  constructor(
    @InjectRepository(BuildingEntity)
    private readonly buildingRepository: Repository<BuildingEntity>,
  ) {}

  async create(createBuildingDto: CreateBuildingDto) {
    try {
      const building = this.buildingRepository.create(createBuildingDto);

      return await this.buildingRepository.save(building);
    } catch (error) {
      this.logger.error('Lỗi tạo tòa nhà', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Tòa nhà đã tồn tại');
      }
      throw new BadRequestException('Không thể tạo tòa nhà');
    }
  }

  async findAll(queryDto: QueryBuildingDto) {
    try {
      const { page, limit, search } = queryDto;
      const skip = (page - 1) * limit;

      const [data, total] = await this.buildingRepository.findAndCount({
        where: {
          name: search ? ILike(`%${search}%`) : undefined,
        },
        skip,
        take: limit,
        order: {
          createdAt: 'DESC',
        },
      });

      return {
        data,
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      this.logger.error('Lỗi lấy danh sách tòa nhà', error);
      throw new BadRequestException('Không thể lấy danh sách tòa nhà');
    }
  }

  async update(id: string, updateBuildingDto: UpdateBuildingDto) {
    const building = await this.buildingRepository.findOne({
      where: {
        id,
      },
    });

    if (!building) {
      throw new NotFoundException('Không tìm thấy tòa nhà');
    }

    try {
      const updatedBuilding = merge(building, updateBuildingDto, [
        'name',
        'description',
      ]);

      return await this.buildingRepository.save(updatedBuilding);
    } catch (error) {
      this.logger.error('Lỗi cập nhật tòa nhà', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Tên tòa nhà đã tồn tại');
      }
      throw new BadRequestException('Không thể cập nhật tòa nhà');
    }
  }

  async hardRemove(id: string) {
    const building = await this.buildingRepository.findOne({
      where: {
        id,
      },
    });

    if (!building) {
      throw new NotFoundException('Không tìm thấy tòa nhà');
    }

    try {
      await this.buildingRepository.remove(building);

      return { id };
    } catch (error) {
      this.logger.error('Lỗi xóa vĩnh viễn tòa nhà', error);
      throw new BadRequestException('Không thể xóa vĩnh viễn tòa nhà');
    }
  }
}
