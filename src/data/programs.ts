import type { Program } from '../types';

/** Placeholder programs shown on first launch, until the user enters their own. */
export const SAMPLE_PROGRAMS: Omit<Program, 'id'>[] = ['A', 'B', 'C', 'D', 'E', 'F'].map(
  (letter) => ({ name: `Program ${letter}`, notes: '' }),
);

/** True while the list is still exactly the placeholders. */
export const isSampleList = (programs: Program[]) =>
  programs.length === SAMPLE_PROGRAMS.length &&
  programs.every((p, i) => p.name === SAMPLE_PROGRAMS[i].name && !p.notes && !p.label && !p.color);
