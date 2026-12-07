import type { AntwortenZurAbstimmung } from './app';

export type EnrichedAntwortenZurAbstimmung = AntwortenZurAbstimmung & {
  stimmabgabeName: string;
  stueckName: string;
};
