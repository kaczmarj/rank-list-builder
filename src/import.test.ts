import { describe, expect, it } from 'vitest';
import { toCsv, toText } from './export';
import { decodeText, parseList, withoutDuplicates } from './import';
import type { Program } from './types';

const read = (text: string) => parseList(text).programs.map((p) => [p.name, p.notes]);

describe('parseList', () => {
  it('reads one program per line and keeps the whole line as the name', () => {
    const names = ['Program A', 'Program B Research', 'Program C (Pediatrics)', 'Program G, North Campus'];
    expect(read(`${names[0]}\r\n\r\n  ${names.slice(1).join(' \n')}\n`)).toEqual(
      names.map((name) => [name, '']),
    );
  });

  it('drops numbers and bullets', () => {
    expect(read('1. Program A\n2) Program C\n- Program D\n• Program E\nProgram-F')).toEqual(
      ['Program A', 'Program C', 'Program D', 'Program E', 'Program-F'].map((name) => [name, '']),
    );
    expect(read('1,Program A\n2,Program C')).toEqual([['Program A', ''], ['Program C', '']]);
  });

  it('reads CSV with headings in any order and reports unused columns', () => {
    const text = 'Notes,City,Program\n"Nice, ""very"" nice",City A,Program A\n,City B,"Program H, Main Campus"\n,X,\n';
    expect(read(text)).toEqual([
      ['Program A', 'Nice, "very" nice'],
      ['Program H, Main Campus', ''],
    ]);
    expect(parseList(text).ignored).toEqual(['City']);
  });

  it('reads a label, track or specialty column as the label, and known colors', () => {
    expect(parseList('Institution,Specialty,Color\nProgram C,Pediatrics,Red\nProgram C,Neurology,x\nProgram C,,').programs).toEqual([
      { name: 'Program C', notes: '', label: 'Pediatrics', color: 'red' },
      { name: 'Program C', notes: '', label: 'Neurology' },
      { name: 'Program C', notes: '' },
    ]);
  });

  it('reads tab and semicolon files', () => {
    expect(read('Program\tNotes\nProgram A\tgood')).toEqual([['Program A', 'good']]);
    expect(read('Program;Notes\nProgram A;good')).toEqual([['Program A', 'good']]);
  });

  it('survives an unclosed quote and empty files', () => {
    expect(read('"Program A\nProgram C')).toHaveLength(2);
    expect(read('')).toEqual([]);
    expect(read('Program,Notes\n')).toEqual([]);
  });

  it("reads the app's own exports", () => {
    const programs: Program[] = [
      { id: 'p1', name: 'Program G, South Campus', notes: 'a, "b"' },
      { id: 'p2', name: 'Program B', notes: '', label: 'Preliminary, x', color: 'teal' },
    ];
    expect(parseList(toCsv(programs, [['p1', 'p2']], [])).programs).toEqual(
      programs.map(({ id: _, ...fields }) => fields),
    );
    expect(read(toText(programs))).toEqual([
      ['Program G, South Campus', ''],
      ['Program B – Preliminary, x', ''],
    ]);
  });

  it('reads CSV exports from before tracks were removed', () => {
    const old =
      '\ufeffRank,Institution,Track,Notes,Near-tie with,Unsettled with\r\n1,Program A,Research,good,,\r\n2,Program A,Categorical,,,\r\n';
    expect(parseList(old).programs).toEqual([
      { name: 'Program A', notes: 'good', label: 'Research' },
      { name: 'Program A', notes: '', label: 'Categorical' },
    ]);
  });
});

it('withoutDuplicates skips repeats and programs already in the list', () => {
  const { programs } = parseList('Program A\nprogram a\nProgram C\nProgram E');
  expect(withoutDuplicates(programs, [{ name: 'PROGRAM C' }]).map((p) => p.name)).toEqual(['Program A', 'Program E']);
});

it('withoutDuplicates keeps the same name with different labels apart', () => {
  const { programs } = parseList('Program,Label\nProgram A,Research\nProgram A,Categorical\nProgram A,research\nProgram A,');
  expect(withoutDuplicates(programs, []).map((p) => p.label)).toEqual(['Research', 'Categorical']);
  expect(withoutDuplicates(programs, [{ name: 'Program A', label: 'Research' }]).map((p) => p.label)).toEqual(['Categorical']);
  expect(withoutDuplicates(parseList('program a').programs, [{ name: 'Program A', label: 'Research' }])).toEqual([]);
});

it('decodeText falls back to the Windows encoding and rejects binary files', () => {
  expect(decodeText(new TextEncoder().encode('Café').buffer)).toBe('Café');
  expect(decodeText(new Uint8Array([0x72, 0xe9]).buffer)).toBe('ré');
  expect(() => decodeText(new Uint8Array([0x50, 0x4b, 0, 0]).buffer)).toThrow();
});
