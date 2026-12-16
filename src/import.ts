import type { ProgramFields } from './state/useSession';
import { COLORS, fullName, type Program } from './types';

export interface ParsedList {
  programs: ProgramFields[];
  /** Headings of columns that are not used. */
  ignored: string[];
}

// Best match first, for files that have more than one of these.
const NAME = ['institution', 'institution name', 'hospital', 'program name', 'program', 'programs', 'name', 'school', 'site'];
const LABEL = ['label', 'track', 'specialty', 'program type'];
const COLOR = ['color', 'colour'];
const NOTES = ['notes', 'note', 'comments', 'comment'];

/** Cells of a delimited file. Returns null if a quote is never closed. */
function parseRows(text: string, delimiter: string, quotes: boolean): string[][] | null {
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    rows.at(-1)!.push(cell.replace(/\s+/g, ' ').trim());
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (quotes && char === '"' && !cell.trim()) {
      quoted = true;
      cell = '';
    } else if (char === delimiter) {
      endCell();
    } else if (char === '\n') {
      endCell();
      rows.push([]);
    } else {
      cell += char;
    }
  }
  endCell();
  return quoted ? null : rows.filter((row) => row.some(Boolean));
}

/**
 * Read a CSV file with headings, or plain text with one program per line.
 * Without headings the whole line is the name, so "Program G, North Campus" stays in
 * one piece.
 */
export function parseList(input: string): ParsedList {
  const text = input.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const firstLine = text.trimStart().split('\n')[0];
  const delimiter = firstLine.includes('\t')
    ? '\t'
    : firstLine.includes(';') && !firstLine.includes(',')
      ? ';'
      : ',';
  const rows = parseRows(text, delimiter, true) ?? parseRows(text, delimiter, false)!;
  if (!rows.length) return { programs: [], ignored: [] };

  const headings = rows[0].map((cell) => cell.toLowerCase());
  const column = (names: string[]) =>
    names.map((name) => headings.indexOf(name)).find((i) => i >= 0) ?? -1;
  const nameColumn = column(NAME);

  if (nameColumn >= 0) {
    const labelColumn = column(LABEL);
    const colorColumn = column(COLOR);
    const notesColumn = column(NOTES);
    const used = [nameColumn, labelColumn, colorColumn, notesColumn];
    return {
      programs: rows.slice(1).flatMap((row) => {
        const name = row[nameColumn];
        if (!name) return [];
        const label = row[labelColumn];
        const color = COLORS.find((c) => c === row[colorColumn]?.toLowerCase());
        return [
          { name, notes: row[notesColumn] ?? '', ...(label && { label }), ...(color && { color }) },
        ];
      }),
      ignored: rows[0].filter((heading, i) => heading && !used.includes(i)),
    };
  }

  const programs = rows.flatMap((row) => {
    // Drop list numbers and bullets.
    const cells = row.length > 1 && /^\d+$/.test(row[0]) ? row.slice(1) : [...row];
    cells[0] = cells[0].replace(/^(?:\d+[.)]|[-*•])\s+/, '');
    const name = cells.filter(Boolean).join(', ');
    return name ? [{ name, notes: '' }] : [];
  });
  return { programs, ignored: [] };
}

/**
 * Drop programs that are already in `existing` or listed twice. The same name with another label is
 * a different program, but a name without a label matches any program with that name.
 */
export function withoutDuplicates(
  programs: ProgramFields[],
  existing: Pick<Program, 'name' | 'label'>[],
): ProgramFields[] {
  const seen = new Set<string>();
  const add = (p: Pick<Program, 'name' | 'label'>) =>
    seen.add(p.name.toLowerCase()).add(fullName(p).toLowerCase());
  existing.forEach(add);
  return programs.filter((p) => !seen.has(fullName(p).toLowerCase()) && add(p));
}

/** Decode a text file. Excel may save CSV in the older Windows encoding instead of UTF-8. */
export function decodeText(bytes: ArrayBuffer): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  if (text.includes('\0')) throw new Error('Not a text file');
  return text;
}
