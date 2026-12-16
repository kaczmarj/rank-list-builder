import { describe, expect, it } from 'vitest';
import { addPrograms, answer, nextQuestion, resetProgram, start } from '../ranking/ranking';
import type { Session } from '../types';
import { newSession, parseSession } from './storage';

/** Sessions at every step of a full run, including one program added and one reset at the end. */
function sessions(): Session[] {
  const base = newSession();
  base.programs.push({ id: 'p99', name: 'New', label: 'Preliminary', color: 'blue' });
  base.programs.push({ id: 'p98', name: 'Added early' }, { id: 'p97', name: 'Added late' });
  const ids = base.programs.map((p) => p.id).filter((id) => !['p97', 'p98', 'p99'].includes(id));
  const out: Session[] = [base];
  let rank = start(ids, () => 0.4);
  rank = addPrograms(rank, ['p98']);
  const play = () => {
    while (rank.phase !== 'done') {
      out.push({ ...base, rank });
      const q = nextQuestion(rank)!;
      rank = answer(rank, rank.log.length % 5 === 0 ? 'tie' : q.a < q.b ? q.a : q.b, 1);
    }
    out.push({ ...base, rank });
  };
  play();
  rank = addPrograms(rank, ['p97', 'p99']);
  play();
  rank = resetProgram(rank, 'p2');
  play();
  return out;
}

describe('parseSession', () => {
  it('accepts every state the app can export', () => {
    for (const session of sessions()) {
      expect(parseSession(JSON.stringify(session))).toEqual(session);
    }
  });

  it('converts version 1 sessions at every stage, keeping the ranking', () => {
    for (const session of sessions()) {
      const old = {
        ...session,
        version: 1,
        programs: session.programs.map(({ name, label: _, ...rest }, i) => ({
          ...rest,
          institution: name,
          track: i % 2 ? 'Research' : 'Categorical',
        })),
      };
      expect(parseSession(JSON.stringify(old))).toEqual({
        ...session,
        programs: session.programs.map((p, i) => ({
          ...p,
          label: i % 2 ? 'Research' : 'Categorical',
        })),
      });
    }
  });

  it('rejects damaged files', () => {
    const good = sessions()[5];
    const damaged: unknown[] = [
      null,
      [],
      {},
      { ...good, version: 3 },
      { ...good, programs: good.programs.slice(1) },
      { ...good, programs: [{ ...good.programs[0], name: 1 }] },
      { ...good, programs: [{ ...good.programs[0], label: 1 }] },
      { ...good, programs: [{ ...good.programs[0], color: 'x' }] },
      { ...good, version: 1 },
      { ...good, rank: {} },
      { ...good, rank: { ...good.rank, phase: 'done' } },
      { ...good, rank: { ...good.rank, log: [{}] } },
      { ...good, rank: { ...good.rank, resets: { nope: 0 } } },
    ];
    for (const item of damaged) expect(() => parseSession(JSON.stringify(item))).toThrow();
    expect(() => parseSession('not json')).toThrow();
  });
});
