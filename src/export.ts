import type { Pair } from './ranking/ranking';
import { fullName, type Program } from './types';

export const toText = (programs: Program[]) =>
  programs.map((p, i) => `${i + 1}. ${fullName(p)}`).join('\n');

const cell = (value: string | number) => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export function toCsv(programs: Program[], nearTies: Pair[], unsettled: Pair[]) {
  const names = new Map(programs.map((p) => [p.id, fullName(p)]));
  const partners = (pairs: Pair[], id: string) =>
    pairs
      .filter((pair) => pair.includes(id))
      .map(([a, b]) => names.get(a === id ? b : a))
      .join('; ');
  const rows = [
    ['Rank', 'Program', 'Label', 'Color', 'Notes', 'Near-tie with', 'Unsettled with'],
    ...programs.map((p, i) => [
      i + 1,
      p.name,
      p.label ?? '',
      p.color ?? '',
      p.notes ?? '',
      partners(nearTies, p.id),
      partners(unsettled, p.id),
    ]),
  ];
  // The BOM makes Excel read the file as UTF-8.
  return '﻿' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function download(filename: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
