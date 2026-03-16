export const EntityStatus = {
  LOCKED: 'locked',
  OPEN: 'open',
} as const;

export type EntityStatus = (typeof EntityStatus)[keyof typeof EntityStatus];
