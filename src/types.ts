import type { RankState } from './ranking/ranking';

/** Each has a light and a dark version in styles.css. */
export const COLORS = [
  'red',
  'orange',
  'gold',
  'olive',
  'green',
  'teal',
  'blue',
  'indigo',
  'purple',
  'pink',
  'brown',
  'gray',
] as const;
export type Color = (typeof COLORS)[number];

export interface Program {
  id: string;
  name: string;
  notes?: string;
  /** Any text, such as "Categorical". Labels and colors never affect the ranking. */
  label?: string;
  color?: Color;
}

/** The name with its label, to tell apart two programs at one institution. */
export const fullName = (p: Pick<Program, 'name' | 'label'>) =>
  p.label ? `${p.name} – ${p.label}` : p.name;

/** Programs on the list now, without the ones removed after ranking started. */
export function activePrograms({ programs, rank }: Session): Program[] {
  if (!rank) return programs;
  const ids = new Set([...rank.order, ...rank.pending, rank.current?.id]);
  return programs.filter((p) => ids.has(p.id));
}

export interface Session {
  version: 2;
  /** Includes programs removed after ranking started, so undo and the answer history can name them. */
  programs: Program[];
  /** null until "Start comparing". */
  rank: RankState | null;
}
