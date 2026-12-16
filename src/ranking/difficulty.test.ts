import { describe, expect, it } from 'vitest';
import { hardChoices } from './difficulty';
import { answer, nextQuestion, start, type Answer, type RankState } from './ranking';

const base = start(['a', 'b', 'c', 'd', 'e', 'f'], () => 0.5);
const done = (log: Answer[], extra: Partial<RankState> = {}): RankState => ({
  ...base,
  phase: 'done',
  order: ['a', 'b', 'c', 'd', 'e', 'f'],
  pending: [],
  current: null,
  check: null,
  log,
  ...extra,
});
const pick = (winner: string, loser: string, more: Partial<Answer> = {}): Answer => ({
  winner,
  loser,
  tie: false,
  source: 'check',
  subject: null,
  at: 0,
  ms: 2000,
  ...more,
});
const pairsOf = (state: RankState) => hardChoices(state).map((c) => c.pair.join(''));
const quick = [pick('a', 'c'), pick('a', 'd'), pick('a', 'e'), pick('a', 'f'), pick('b', 'f')];

describe('hardChoices', () => {
  it('finds nothing in quick, consistent answers', () => {
    expect(hardChoices(done([...quick, pick('a', 'c')]))).toEqual([]);
  });

  it('puts switched picks before ties before slow answers', () => {
    const state = done([
      ...quick,
      pick('e', 'f', { ms: 20_000 }),
      pick('c', 'd', { tie: true }),
      pick('b', 'a'),
      pick('a', 'b'),
    ]);
    expect(pairsOf(state)).toEqual(['ab', 'cd', 'ef']);
    expect(hardChoices(state)[0]).toMatchObject({ switches: 1, conflict: false, adjacent: true });
    expect(hardChoices(state)[2].slow).toEqual({ ms: 20_000, estimated: false });
  });

  it('finds answers that disagree with the final order, even between distant programs', () => {
    const [choice] = hardChoices(done([pick('e', 'b')]));
    expect(choice).toMatchObject({ pair: ['b', 'e'], conflict: true, adjacent: false });
  });

  it('skips removed programs and answers from before a reset', () => {
    const log = [pick('c', 'd', { tie: true }), pick('a', 'x', { tie: true })];
    expect(pairsOf(done(log))).toEqual(['cd']);
    expect(pairsOf(done(log, { resets: { c: 2 } }))).toEqual([]);
  });

  it('needs a few timed answers, and ignores breaks', () => {
    expect(pairsOf(done([pick('a', 'b', { ms: 60_000 })]))).toEqual([]);
    expect(pairsOf(done([...quick, pick('a', 'b', { ms: 3_600_000 })]))).toEqual([]);
  });

  it('estimates the time of older answers from their timestamps', () => {
    const ends = [0, 2000, 4000, 6000, 8000, 10_000, 40_000];
    const log = [...quick, pick('b', 'e'), pick('c', 'd')].map((x, i) => ({
      ...x,
      ms: undefined,
      at: ends[i],
    }));
    expect(hardChoices(done(log))).toMatchObject([
      { pair: ['c', 'd'], slow: { ms: 30_000, estimated: true } },
    ]);
  });
});

it('answer records the time taken only when it is given', () => {
  const choice = nextQuestion(base)!.a;
  expect(answer(base, choice, 1, 1234).log[0].ms).toBe(1234);
  expect(answer(base, choice, 1).log[0]).not.toHaveProperty('ms');
});
