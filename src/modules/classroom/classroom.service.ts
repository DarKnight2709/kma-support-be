import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BuildingEntity } from 'src/database/entities/building.entity';
import { ClassroomEntity } from 'src/database/entities/classrooms.entity';
import { TimeSlotEntity } from 'src/database/entities/timeslot.entity';
import { ILike, Repository } from 'typeorm';
import {
  BuildingClassroomAvailabilityResponseDto,
  ClassroomAvailabilityQueryDto,
  ClassroomAvailabilityResponseDto,
  ClassroomDto,
  OccupancyDetailsDto,
  QueryClassroomDto,
} from './classroom.dto';
import { paginate } from 'src/shared/utils/paginate';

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

  async create(createClassroomDto: ClassroomDto) {
    const building = await this.buildingRepository.findOne({
      where: { id: createClassroomDto.buildingId },
    });

    if (!building) {
      throw new NotFoundException('Không tìm thấy tòa nhà');
    }

    const classroom = this.classroomRepository.create(createClassroomDto);

    return await this.classroomRepository.save(classroom);
  }

  async findAll(queryDto: QueryClassroomDto) {
    return paginate(this.classroomRepository, queryDto, {
      where: {
        name: queryDto.search ? ILike(`%${queryDto.search}%`) : undefined,
        buildingId: queryDto.buildingId || undefined,
      },
      relations: {
        building: true,
      },
      order: {
        building: {
          name: 'ASC',
        },
      },
    });
  }

  async update(id: string, dto: ClassroomDto) {
    // preload: findOne + merge dto vào entity, trả về undefined nếu không tìm thấy
    const classroom = await this.classroomRepository.preload({
      id,
      name: dto.name,
      type: dto.type,
      description: dto.description,
    });

    if (!classroom) {
      throw new NotFoundException('Không tìm thấy phòng học');
    }

    // Chỉ validate building khi buildingId thực sự thay đổi
    if (dto.buildingId && dto.buildingId !== classroom.buildingId) {
      const buildingExists = await this.buildingRepository.existsBy({
        id: dto.buildingId,
      });

      if (!buildingExists) {
        throw new NotFoundException('Không tìm thấy tòa nhà');
      }

      classroom.buildingId = dto.buildingId;
    }

    return this.classroomRepository.save(classroom);
  }

  async hardRemove(id: string) {
    const result = await this.classroomRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException('Không tìm thấy phòng học');
    }

    return { id };
  }

  async getClassroomAvailability(
    queryDto: ClassroomAvailabilityQueryDto,
  ): Promise<BuildingClassroomAvailabilityResponseDto> {
    const { buildingId, date, timeSlot } = queryDto;

    const building = await this.buildingRepository.findOne({
      where: { id: buildingId },
    });
    if (!building) throw new NotFoundException('Không tìm thấy tòa nhà');

    const { startSlot, endSlot } = parseTimeSlot(timeSlot);
    const dayOfWeek = getDayOfWeek(date); // 1-7, thứ 2 = 1, CN = 7

    // Fetch song song, không phụ thuộc nhau
    const [classrooms, occupiedSlots] = await Promise.all([
      this.classroomRepository.find({
        where: { buildingId },
        order: { name: 'ASC' },
      }),
      this.findOccupiedSlots({ buildingId, date, dayOfWeek, startSlot, endSlot }),
    ]);

    const occupiedMap = buildOccupiedMap(occupiedSlots);

    const classroomAvailability = classrooms.map((classroom) => mapClassroomAvailability(classroom, occupiedMap));

    const occupied = classroomAvailability.filter((c) => c.isOccupied).length;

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
        total: classrooms.length,
        occupied,
        available: classrooms.length - occupied,
      },
    };
  }

  private findOccupiedSlots({
    buildingId,
    date,
    dayOfWeek,
    startSlot,
    endSlot,
  }: {
    buildingId: string;
    date: string;
    dayOfWeek: number;
    startSlot: number;
    endSlot: number;
  }) {
    return (
      this.timeSlotRepository
        .createQueryBuilder('ts')
        .innerJoin('ts.classroom', 'classroom') // innerJoin: không cần select classroom
        .where('classroom.buildingId = :buildingId', { buildingId })
        .andWhere('ts.startDate <= :date AND ts.endDate >= :date', { date })
        .andWhere('ts.dayOfWeek = :dayOfWeek', { dayOfWeek })
        // Overlap condition: existingStart <= queryEnd AND existingEnd >= queryStart
        .andWhere(
          `CAST(SPLIT_PART(ts.timeSlot, '->', 1) AS INTEGER) <= :endSlot AND CAST(SPLIT_PART(ts.timeSlot, '->', 2) AS INTEGER) >= :startSlot`,
          { startSlot, endSlot },
        )
        .getMany()
    );
  }
}

// ── Helpers (đặt cuối file hoặc tách ra utils) ──────────────────────────────

/** "3->5" → { startSlot: 3, endSlot: 5 } */
function parseTimeSlot(timeSlot: string): { startSlot: number; endSlot: number } {
  const [start, end] = timeSlot.split('->').map(Number);
  if (isNaN(start) || isNaN(end)) {
    throw new BadRequestException('Định dạng timeSlot không hợp lệ, expected "X->Y"');
  }
  return { startSlot: start, endSlot: end };
}

/** JS getDay() trả về 0(CN)-6(T7) → convert sang 1(T2)-7(CN) theo chuẩn DB */
function getDayOfWeek(date: string): number {
  const jsDay = new Date(date).getDay(); // 0 = Sunday
  return jsDay === 0 ? 7 : jsDay; // CN: 0 → 7, các ngày khác giữ nguyên
}

/** Group occupied slots theo classroomId */
function buildOccupiedMap(slots: TimeSlotEntity[]) {
  return slots.reduce<Map<string, OccupancyDetailsDto[]>>((map, slot) => {
    if (!map.has(slot.classroomId)) map.set(slot.classroomId, []);
    map.get(slot.classroomId)!.push({
      timeSlot: slot.timeSlot,
      startDate: slot.startDate,
      endDate: slot.endDate,
      dayOfWeek: slot.dayOfWeek,
      timetableId: slot.standardId,
    });
    return map;
  }, new Map());
}

function mapClassroomAvailability(
  classroom: ClassroomEntity,
  occupiedMap: Map<string, OccupancyDetailsDto[]>,
): ClassroomAvailabilityResponseDto {
  const occupancyDetails = occupiedMap.get(classroom.id);
  return {
    id: classroom.id,
    name: classroom.name,
    type: classroom.type,
    description: classroom.description,
    isOccupied: !!occupancyDetails?.length,
    occupancyDetails,
  };
}
