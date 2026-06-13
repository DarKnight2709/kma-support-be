import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BuildingEntity } from 'src/database/entities/building.entity';
import { ClassroomEntity } from 'src/database/entities/classrooms.entity';
import { TimeSlotEntity } from 'src/database/entities/timeslot.entity';
import { paginate } from 'src/shared/utils/paginate';
import { ILike, In, QueryFailedError, Repository } from 'typeorm';
import {
  BuildingClassroomAvailabilityResponseDto,
  ClassroomAvailabilityQueryDto,
  ClassroomAvailabilityResponseDto,
  ClassroomDto,
  OccupancyDetailsDto,
  QueryClassroomDto,
  UpdateClassroomDto,
} from './classroom.dto';

@Injectable()
export class ClassroomService {
  constructor(
    @InjectRepository(ClassroomEntity)
    private readonly classroomRepository: Repository<ClassroomEntity>,
    @InjectRepository(BuildingEntity)
    private readonly buildingRepository: Repository<BuildingEntity>,
    @InjectRepository(TimeSlotEntity)
    private readonly timeSlotRepository: Repository<TimeSlotEntity>,
  ) {}

  async create(createClassroomDto: ClassroomDto) {
    await this.validateBuildings([createClassroomDto.buildingId]);

    try {
      const classroom = this.classroomRepository.create({
        ...createClassroomDto,
        description: createClassroomDto.description ?? '',
      });
      const savedClassroom = await this.classroomRepository.save(classroom);
      return this.findOneOrFail(savedClassroom.id);
    } catch (error) {
      this.handlePersistenceError(error);
    }
  }

  async findAll(queryDto: QueryClassroomDto) {
    const { search, buildingId } = queryDto;
    return paginate(this.classroomRepository, queryDto, {
      where: {
        name: search ? ILike(`%${search}%`) : undefined,
        buildingId: buildingId || undefined,
      },
      relations: { building: true },
      select: {
        id: true,
        name: true,
        type: true,
        description: true,
        buildingId: true,
        building: { id: true, name: true, description: true },
      },
      order: { name: 'ASC', building: { name: 'ASC' } },
    });
  }

  async update(body: UpdateClassroomDto) {
    const ids = body.data.map((item) => item.id);
    this.validateUniqueValues(ids, 'Danh sách phòng học không được trùng ID');

    const buildingIds = [...new Set(body.data.map((item) => item.buildingId))];
    await this.validateBuildings(buildingIds);
    this.validateUniqueValues(
      body.data.map((item) => `${item.buildingId}:${item.name.toLowerCase()}`),
      'Trong cùng tòa nhà không được có nhiều phòng học trùng tên',
    );

    const classrooms = await this.classroomRepository.find({
      where: { id: In(ids) },
      select: { id: true, name: true, type: true, description: true, buildingId: true },
    });

    if (classrooms.length !== ids.length) {
      const foundIds = new Set(classrooms.map((classroom) => classroom.id));
      const missingIds = ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều phòng học không tồn tại: ${missingIds.join(', ')}`);
    }

    const classroomMap = new Map(classrooms.map((classroom) => [classroom.id, classroom]));
    const updatedClassrooms = body.data.map((item) =>
      this.classroomRepository.merge(classroomMap.get(item.id)!, {
        name: item.name,
        type: item.type,
        description: item.description ?? '',
        buildingId: item.buildingId,
      }),
    );

    try {
      await this.classroomRepository.manager.transaction(async (manager) => {
        await manager.save(ClassroomEntity, updatedClassrooms);
      });
    } catch (error) {
      this.handlePersistenceError(error);
    }

    return this.classroomRepository.find({
      where: { id: In(ids) },
      relations: { building: true },
      select: {
        id: true,
        name: true,
        type: true,
        description: true,
        buildingId: true,
        building: { id: true, name: true, description: true },
      },
      order: { building: { name: 'ASC' }, name: 'ASC' },
    });
  }

  async remove(ids: string[]) {
    this.validateUniqueValues(ids, 'Danh sách ID không được trùng lặp');

    const existingClassrooms = await this.classroomRepository.find({
      where: { id: In(ids) },
      select: { id: true },
    });

    if (existingClassrooms.length !== ids.length) {
      const existingIds = new Set(existingClassrooms.map((classroom) => classroom.id));
      const missingIds = ids.filter((id) => !existingIds.has(id));
      throw new NotFoundException(`Một hoặc nhiều phòng học không tồn tại: ${missingIds.join(', ')}`);
    }

    const result = await this.classroomRepository.delete({ id: In(ids) });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundException('Không tìm thấy phòng học');
    }

    return ids;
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

  private async findOneOrFail(id: string) {
    const classroom = await this.classroomRepository.findOne({
      where: { id },
      relations: { building: true },
      select: {
        id: true,
        name: true,
        type: true,
        description: true,
        buildingId: true,
        building: { id: true, name: true, description: true },
      },
    });

    if (!classroom) {
      throw new NotFoundException('Không tìm thấy phòng học');
    }

    return classroom;
  }

  private async validateBuildings(buildingIds: string[]) {
    const uniqueIds = [...new Set(buildingIds)];
    const buildings = await this.buildingRepository.find({
      where: { id: In(uniqueIds) },
      select: { id: true },
    });

    if (buildings.length !== uniqueIds.length) {
      const foundIds = new Set(buildings.map((building) => building.id));
      const missingIds = uniqueIds.filter((id) => !foundIds.has(id));
      throw new NotFoundException(`Không tìm thấy tòa nhà: ${missingIds.join(', ')}`);
    }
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
        throw new ConflictException('Phòng học đã tồn tại trong tòa nhà này');
      }
      if (driverError?.code === '23503') {
        throw new ConflictException('Tòa nhà không tồn tại hoặc phòng học đang được liên kết');
      }
    }

    throw error;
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
