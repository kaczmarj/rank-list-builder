import type { Program } from './types';

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

/** Programs whose name, label or notes contain every word of the query. */
export function filterPrograms(programs: Program[], query: string): Program[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return programs.filter((p) => {
    const text = plain([p.name, p.label, p.notes].filter(Boolean).join('\n'));
    return words.every((word) => text.includes(word));
  });
}
