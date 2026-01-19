import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BuildingEntity } from 'src/database/entities/building.entity';
import { ClassroomEntity } from 'src/database/entities/classrooms.entity';
import { TimeSlotEntity } from 'src/database/entities/timeslot.entity';
import { ILike, QueryFailedError, Repository } from 'typeorm';
import {
  BuildingClassroomAvailabilityResponseDto,
  ClassroomAvailabilityResponseDto,
  CreateClassroomDto,
  QueryClassroomAvailabilityDto,
  QueryClassroomDto,
  UpdateClassroomDto,
} from './classroom.dto';
import merge from '../../shared/utils/merge';

@Injectable()
export class ClassroomService {
  private readonly logger = new Logger(ClassroomService.name);

  constructor(
    @InjectRepository(ClassroomEntity)
    private readonly classroomRepository: Repository<ClassroomEntity>,
    @InjectRepository(BuildingEntity)
    private readonly buildingRepository: Repository<BuildingEntity>,
    @InjectRepository(TimeSlotEntity)
    private readonly timeSlotRepository: Repository<TimeSlotEntity>,
  ) {}

  async create(createClassroomDto: CreateClassroomDto) {
    // Kiểm tra tòa nhà tồn tại
    const building = await this.buildingRepository.findOne({
      where: { id: createClassroomDto.buildingId },
    });

    if (!building) {
      throw new NotFoundException('Không tìm thấy tòa nhà');
    }

    try {
      const classroom = this.classroomRepository.create(createClassroomDto);

      return await this.classroomRepository.save(classroom);
    } catch (error) {
      this.logger.error('Lỗi tạo phòng học', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException('Phòng học đã tồn tại trong tòa nhà này');
      }
      throw new BadRequestException('Không thể tạo phòng học');
    }
  }

  async findAll(queryDto: QueryClassroomDto) {
    try {
      const { page, limit, search, buildingId } = queryDto;
      const skip = (page - 1) * limit;

      const whereCondition: any = {
        name: search ? ILike(`%${search}%`) : undefined,
        buildingId: buildingId || undefined,
      };

      const [data, total] = await this.classroomRepository.findAndCount({
        where: whereCondition,
        relations: {
          building: true,
        },
        skip,
        take: limit,
        order: {
          building: {
            name: 'ASC',
          },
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
      this.logger.error('Lỗi lấy danh sách phòng học', error);
      throw new BadRequestException('Không thể lấy danh sách phòng học');
    }
  }

  async update(id: string, updateClassroomDto: UpdateClassroomDto) {
    const classroom = await this.classroomRepository.findOne({
      where: { id },
      select: { id: true, name: true, buildingId: true },
    });

    if (!classroom) {
      throw new NotFoundException({
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Không tìm thấy phòng học',
      });
    }

    if (
      updateClassroomDto.buildingId &&
      updateClassroomDto.buildingId !== classroom.buildingId
    ) {
      const building = await this.buildingRepository.findOne({
        where: { id: updateClassroomDto.buildingId },
      });

      if (!building) {
        throw new NotFoundException({
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Không tìm thấy tòa nhà',
        });
      }
    }

    try {
      Object.assign(classroom, updateClassroomDto);

      const updatedClassroom = merge(classroom, updateClassroomDto, [
        'name',
        'buildingId',
        'type',
        'description',
      ]);

      return await this.classroomRepository.save(updatedClassroom);
    } catch (error) {
      this.logger.error('Lỗi cập nhật phòng học', error);
      if (error instanceof QueryFailedError) {
        throw new ConflictException(
          'Tên phòng học đã tồn tại trong tòa nhà này',
        );
      }
      throw new BadRequestException('Không thể cập nhật phòng học');
    }
  }

  async hardRemove(id: string) {
    const classroom = await this.classroomRepository.findOne({
      where: {
        id,
      },
      relations: {
        building: true,
      },
    });

    if (!classroom) {
      throw new NotFoundException({
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Không tìm thấy phòng học',
      });
    }

    try {
      await this.classroomRepository.remove(classroom);

      return { id };
    } catch (error) {
      this.logger.error('Lỗi xóa vĩnh viễn phòng học', error);
      throw new BadRequestException('Không thể xóa vĩnh viễn phòng học');
    }
  }

  async getClassroomAvailability(
    queryDto: QueryClassroomAvailabilityDto,
  ): Promise<BuildingClassroomAvailabilityResponseDto> {
    const { buildingId, date, timeSlot } = queryDto;

    // Kiểm tra tòa nhà tồn tại
    const building = await this.buildingRepository.findOne({
      where: { id: buildingId },
    });

    if (!building) {
      throw new NotFoundException({
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Không tìm thấy tòa nhà',
      });
    }

    try {
      // Lấy tất cả phòng học của tòa nhà
      const classrooms = await this.classroomRepository.find({
        where: { buildingId },
        order: { name: 'ASC' },
      });

      // Chuyển đổi ngày thành thứ trong tuần (1-7)
      const queryDate = new Date(date);
      const dayOfWeek = queryDate.getDay(); // Chủ nhật = 0, thứ 2 = 1

      // Parse timeSlot để lấy tiết bắt đầu và kết thúc (format: "X->Y")
      const timeSlotParts = timeSlot.split('->');
      const queryStartSlot = parseInt(timeSlotParts[0], 10);
      const queryEndSlot = parseInt(timeSlotParts[1], 10);

      // Tìm các timeslot đang được sử dụng trong ngày và ca đó
      // Kiểm tra overlap: queryStart <= existingEnd AND queryEnd >= existingStart
      const timeSlotQuery = this.timeSlotRepository
        .createQueryBuilder('timeslot')
        .leftJoinAndSelect('timeslot.classroom', 'classroom')
        .where('classroom.buildingId = :buildingId', { buildingId })
        .andWhere('timeslot.startDate <= :date AND timeslot.endDate >= :date', {
          date,
        })
        .andWhere('timeslot.dayOfWeek = :dayOfWeek', {
          dayOfWeek: dayOfWeek + 1,
        })
        // Lọc các timeslot có overlap với khoảng thời gian query
        // Sử dụng SPLIT_PART để parse timeSlot format "X->Y" và kiểm tra overlap
        .andWhere(
          `CAST(SPLIT_PART(timeslot.timeSlot, '->', 1) AS INTEGER) <= :queryEndSlot 
            AND CAST(SPLIT_PART(timeslot.timeSlot, '->', 2) AS INTEGER) >= :queryStartSlot`,
          { queryStartSlot, queryEndSlot },
        );

      const occupiedTimeSlots = await timeSlotQuery.getMany();

      // Map thông tin phòng đang được sử dụng
      const occupiedClassroomMap = new Map<
        string,
        {
          timeSlot: string;
          startDate: Date;
          endDate: Date;
          dayOfWeek: number;
          timetableId: string;
        }[]
      >();
      occupiedTimeSlots.forEach((slot) => {
        if (!occupiedClassroomMap.has(slot.classroomId)) {
          occupiedClassroomMap.set(slot.classroomId, []);
        }
        occupiedClassroomMap.get(slot.classroomId)!.push({
          timeSlot: slot.timeSlot,
          startDate: slot.startDate,
          endDate: slot.endDate,
          dayOfWeek: slot.dayOfWeek,
          timetableId: slot.timetableId,
        });
      });

      // Tạo response cho từng phòng học
      const classroomAvailability: ClassroomAvailabilityResponseDto[] =
        classrooms.map((classroom) => {
          const occupancyInfo = occupiedClassroomMap.get(classroom.id);
          const isOccupied = occupancyInfo && occupancyInfo.length > 0;

          return {
            id: classroom.id,
            name: classroom.name,
            type: classroom.type,
            description: classroom.description,
            isOccupied: !!isOccupied,
            occupancyDetails: isOccupied ? occupancyInfo : undefined,
          };
        });

      // Tính toán thống kê
      const total = classrooms.length;
      const occupied = classroomAvailability.filter(
        (cr) => cr.isOccupied,
      ).length;
      const available = total - occupied;

      return {
        building: {
          id: building.id,
          name: building.name,
          description: building.description,
        },
        date,
        timeSlot,
        classrooms: classroomAvailability,
        summary: {
          total,
          occupied,
          available,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi lấy thông tin tình trạng phòng học', error);
      throw new BadRequestException(
        'Không thể lấy thông tin tình trạng phòng học',
      );
    }
  }
}
