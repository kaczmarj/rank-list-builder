import { expect, it } from 'vitest';
import { filterPrograms } from './filter';

it('filterPrograms matches every word in the name, label or notes', () => {
  const programs = [
    { id: 'p1', name: 'Program A', label: 'Research', notes: 'Good food' },
    { id: 'p2', name: 'Program A', label: 'Categorical' },
    { id: 'p3', name: 'Élan' },
  ];
  const find = (query: string) => filterPrograms(programs, query).map((p) => p.id);
  expect(find('  ')).toEqual(['p1', 'p2', 'p3']);
  expect(find('program a')).toEqual(['p1', 'p2']);
  expect(find('categorical program a')).toEqual(['p2']);
  expect(find('food')).toEqual(['p1']);
  expect(find('elan')).toEqual(['p3']);
  expect(find('Program Z')).toEqual([]);
});
