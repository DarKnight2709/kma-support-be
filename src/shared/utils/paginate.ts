import { FindManyOptions, ObjectLiteral, Repository } from 'typeorm';
import { PaginatedResult, PaginationDto } from 'src/shared/dto/PaginationDto';

export async function paginate<T extends ObjectLiteral>(
  repository: Repository<T>,
  queryDto: PaginationDto,
  options: Omit<FindManyOptions<T>, 'skip' | 'take'> = {},
): Promise<PaginatedResult<T>> {
  const { page, limit } = queryDto;
  const skip = (page - 1) * limit;

  const [data, total] = await repository.findAndCount({
    ...options,
    skip,
    take: limit,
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
}
