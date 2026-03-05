export const YearStatus = {
  LOCKED: 'locked',
  OPEN: 'open',
} as const;

export type YearStatus = (typeof YearStatus)[keyof typeof YearStatus];
