import { SetMetadata } from '@nestjs/common';

export const ENTITY_NAME_KEY = 'entity-name';
export const EntityName = (entityName: Function) =>
  SetMetadata(ENTITY_NAME_KEY, entityName);
