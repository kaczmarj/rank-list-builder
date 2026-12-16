import { describe, expect, it } from 'vitest';
import {
  MAX_PASSES,
  aOnLeft,
  addProgram,
  addPrograms,
  answer,
  canUndo,
  comparisonsFor,
  confirmedPairs,
  moveProgram,
  nearTies,
  nextQuestion,
  progress,
  recheck,
  removeProgram,
  resetProgram,
  liveLog,
  start,
  undo,
  unsettledPairs,
  type Question,
  type RankState,
} from './ranking';

/** Small seeded generator (mulberry32) so every run is reproducible. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

function shuffled<T>(items: T[], random: () => number): T[] {
  return items
    .map((item) => [random(), item] as const)
    .sort((x, y) => x[0] - y[0])
    .map(([, item]) => item);
}

type Judge = (q: Question, state: RankState, index: number) => string;

const prefer =
  (truth: string[]): Judge =>
  ({ a, b }) =>
    truth.indexOf(a) < truth.indexOf(b) ? a : b;

const other = (q: Question, id: string) => (id === q.a ? q.b : q.a);

/** Answer questions until done (or until `stop`), recording what was asked. */
function run(
  state: RankState,
  judge: Judge,
  stop: (s: RankState) => boolean = (s) => s.phase === 'done',
) {
  const asked: { q: Question; phase: string; state: RankState; choice: string }[] = [];
  while (!stop(state)) {
    const q = nextQuestion(state)!;
    const choice = judge(q, state, asked.length);
    asked.push({ q, phase: state.phase, state, choice });
    state = answer(state, choice, asked.length);
    if (asked.length > 2000) throw new Error('Does not terminate');
  }
  return { state, asked };
}

const key = (q: Question) => [q.a, q.b].sort().join('|');
const bound = (n: number) => {
  let sum = 0;
  for (let k = 2; k <= n; k++) sum += Math.ceil(Math.log2(k));
  return sum;
};
const SIZES = ids(25).map((_, i) => i + 1);

describe('consistent answers', () => {
  it.each(SIZES)('recovers the true order exactly for %i programs', (n) => {
    for (let seed = 0; seed < 20; seed++) {
      const random = rng(seed * 100 + n);
      const truth = shuffled(ids(n), random);
      const { state } = run(start(ids(n), random), prefer(truth));
      expect(state.order).toEqual(truth);
      expect(unsettledPairs(state)).toEqual([]);
    }
  });

  it('never exceeds the Phase 1 bound, and Phase 2 asks exactly the n-1 neighbors top to bottom', () => {
    expect(bound(9)).toBe(21);
    for (const n of SIZES) {
      for (let seed = 0; seed < 20; seed++) {
        const random = rng(seed * 100 + n);
        const truth = shuffled(ids(n), random);
        const { asked } = run(start(ids(n), random), prefer(truth));
        expect(asked.filter((x) => x.phase === 'sort').length).toBeLessThanOrEqual(bound(n));
        expect(asked.filter((x) => x.phase === 'check').map((x) => [x.q.a, x.q.b])).toEqual(
          truth.slice(1).map((id, i) => [truth[i], id]),
        );
      }
    }
  });

  it('Phase 1 never repeats a question or asks one that transitivity answers', () => {
    for (const n of [2, 5, 9, 16, 25]) {
      for (let seed = 0; seed < 10; seed++) {
        const random = rng(seed * 7 + n);
        const { asked } = run(start(ids(n), random), prefer(shuffled(ids(n), random)));
        const sort = asked.filter((x) => x.phase === 'sort');
        expect(new Set(sort.map((x) => key(x.q))).size).toBe(sort.length);
        // Independent transitive closure of everything answered so far.
        const beats = new Set<string>();
        for (const { q, choice } of sort) {
          expect(beats.has(`${q.a}>${q.b}`) || beats.has(`${q.b}>${q.a}`)).toBe(false);
          const loser = other(q, choice);
          const above = [choice, ...ids(n).filter((x) => beats.has(`${x}>${choice}`))];
          const below = [loser, ...ids(n).filter((x) => beats.has(`${loser}>${x}`))];
          for (const x of above) for (const y of below) beats.add(`${x}>${y}`);
        }
      }
    }
  });

  it('shuffles the entered order', () => {
    const firsts = new Set(SIZES.map((s) => nextQuestion(start(ids(9), rng(s)))!.b));
    expect(firsts.size).toBeGreaterThan(3);
  });
});

describe('one wrong Phase 1 answer', () => {
  it('is recovered by Phase 2 + re-insertion, whichever answer was wrong', () => {
    for (let n = 2; n <= 14; n++) {
      for (let seed = 0; seed < 12; seed++) {
        const random = rng(seed * 1000 + n);
        const truth = shuffled(ids(n), random);
        const initial = start(ids(n), random);
        const honest = prefer(truth);
        for (let wrong = 0; ; wrong++) {
          let used = false;
          const { state, asked } = run(initial, (q, s, i) => {
            if (i !== wrong || s.phase !== 'sort') return honest(q, s, i);
            used = true;
            return other(q, honest(q, s, i));
          });
          if (!used) break;
          expect(state.order).toEqual(truth);
          expect(unsettledPairs(state)).toEqual([]);
          const later = asked.filter((x) => x.phase === 'check').map((x) => key(x.q));
          expect(new Set(later).size).toBe(later.length);
        }
      }
    }
  });

  it('is recovered at a random position for 25 programs', () => {
    for (let seed = 0; seed < 200; seed++) {
      const random = rng(seed);
      const truth = shuffled(ids(25), random);
      const honest = prefer(truth);
      const wrong = Math.floor(random() * 80);
      const { state } = run(start(ids(25), random), (q, s, i) =>
        i === wrong ? other(q, honest(q, s, i)) : honest(q, s, i),
      );
      expect(state.order).toEqual(truth);
    }
  });

  it('moves the program that was being inserted, not just one step', () => {
    // Order p0 p1 p2 is built, then p3 (truly best) loses to p1 by mistake.
    const fixed = () => 0.999; // keeps the entered order
    const truth = ['p3', 'p0', 'p1', 'p2'];
    const honest = prefer(truth);
    let { state } = run(
      start(ids(4), fixed),
      (q, s, i) => (key(q) === 'p1|p3' ? 'p1' : honest(q, s, i)),
      (s) => s.phase === 'check',
    );
    expect(state.order).toEqual(['p0', 'p1', 'p3', 'p2']);
    state = answer(state, 'p0', 1);
    state = answer(state, 'p3', 2); // flips p1 vs p3
    expect(state.current?.id).toBe('p3');
    expect(nextQuestion(state)).toMatchObject({ a: 'p0', b: 'p3', source: 'reinsert' });
    state = answer(state, 'p3', 3);
    expect(state.order).toEqual(truth);

    const history = comparisonsFor(state.log, 'p3').find((c) => c.opponent === 'p1')!;
    expect(history.result).toBe('won');
    expect(history.answers.map((x) => [x.winner, x.source])).toEqual([
      ['p1', 'sort'],
      ['p3', 'check'],
    ]);
  });
});

describe('inconsistent answers', () => {
  it('always finishes within the pass limit, keeps every program, never repeats a pair per phase', () => {
    let sawUnsettled = false;
    for (let seed = 0; seed < 600; seed++) {
      const random = rng(seed);
      const n = 2 + (seed % 24);
      // Half of these people flip almost everything in Phase 2, which can exhaust the passes.
      const fickle = seed % 48 >= 24;
      const { state, asked } = run(start(ids(n), random), (q) => {
        const r = random();
        if (fickle && q.source === 'check') return r < 0.95 ? q.b : q.a;
        return r < 0.45 ? q.a : r < 0.9 ? q.b : 'tie';
      });
      expect([...state.order].sort()).toEqual(ids(n).sort());
      for (const phase of ['sort', 'check']) {
        const keys = asked.filter((x) => x.phase === phase).map((x) => key(x.q));
        expect(new Set(keys).size).toBe(keys.length);
      }
      for (const { state: s } of asked) expect(s.check?.pass ?? 1).toBeLessThanOrEqual(MAX_PASSES);
      // Anything neither confirmed nor consistent must be reported.
      const reported = unsettledPairs(state).map(String);
      state.order.slice(1).forEach((lower, i) => {
        const pair = [state.order[i], lower];
        const newest = state.log.findLast(
          (x) => pair.includes(x.winner) && pair.includes(x.loser),
        );
        const fine = newest && newest.source !== 'sort' && (newest.tie || newest.winner === pair[0]);
        expect(reported.includes(String(pair))).toBe(!fine);
      });
      if (reported.length) sawUnsettled = true;
    }
    expect(sawUnsettled).toBe(true);
  });
});

describe('undo', () => {
  it('restores exactly the previous state after every answer, in both phases', () => {
    for (let seed = 0; seed < 30; seed++) {
      const random = rng(seed);
      const { asked, state: final } = run(start(ids(9), random), (q) =>
        random() < 0.1 ? 'tie' : random() < 0.5 ? q.a : q.b,
      );
      const states = [...asked.map((x) => x.state), final];
      const frozen = states.map((s) => JSON.stringify(s));
      let state = final;
      for (let i = states.length - 2; i >= 0; i--) {
        state = undo(state);
        expect(JSON.stringify(state)).toBe(frozen[i]);
        expect(aOnLeft(state)).toBe(aOnLeft(states[i]));
      }
      expect(canUndo(state)).toBe(false);
      expect(undo(state)).toBe(state);
      expect(new Set(asked.map((x) => x.phase))).toEqual(new Set(['sort', 'check']));
    }
  });

  it('restores the previous state after add, remove, move and re-check', () => {
    const { state } = run(start(ids(6), rng(1)), prefer(ids(6)));
    expect(undo(addProgram(state, 'new'))).toEqual(state);
    expect(undo(removeProgram(state, 'p2'))).toEqual(state);
    expect(undo(moveProgram(state, 4, 1, 0))).toEqual(state);
    expect(undo(resetProgram(state, 'p2'))).toEqual(state);
    expect(undo(recheck(state, 'p2', 'p3'))).toEqual(state);
  });
});

describe('ties', () => {
  it('places the new program directly below and marks the pair', () => {
    let state = start(ids(5), rng(3));
    ({ state } = run(state, prefer(ids(5)), (s) => s.order.length === 4 && !!s.current));
    const q = nextQuestion(state)!;
    state = answer(state, 'tie', 0);
    expect(state.order[state.order.indexOf(q.a) + 1]).toBe(q.b);
    expect(nearTies(state)).toEqual([[q.a, q.b]]);
  });

  it('in Phase 2 keeps the order; a later clear answer clears the mark', () => {
    let { state } = run(start(ids(4), rng(3)), prefer(ids(4)), (s) => s.phase === 'check');
    state = answer(state, 'tie', 0);
    ({ state } = run(state, prefer(ids(4))));
    expect(state.order).toEqual(ids(4));
    expect(nearTies(state)).toEqual([['p0', 'p1']]);
    state = answer(recheck(state, 'p0', 'p1'), 'p0', 0);
    expect(state.phase).toBe('done');
    expect(nearTies(state)).toEqual([]);
  });

  it('all ties still finishes', () => {
    const { state } = run(start(ids(9), rng(5)), () => 'tie');
    expect(state.order).toHaveLength(9);
    expect(unsettledPairs(state)).toEqual([]);
  });
});

describe('changes after finishing', () => {
  const finished = (truth: string[], seed = 2) =>
    run(start(truth, rng(seed)), prefer(truth)).state;

  it('inserts a new program at every possible position, then checks only its neighbors', () => {
    for (let n = 0; n <= 10; n++) {
      for (let at = 0; at <= n; at++) {
        const truth = [...ids(n)];
        truth.splice(at, 0, 'new');
        const { state, asked } = run(addProgram(finished(ids(n)), 'new'), prefer(truth));
        expect(state.order).toEqual(truth);
        const inserts = asked.filter((x) => x.q.source === 'insert').length;
        expect(inserts).toBeLessThanOrEqual(Math.ceil(Math.log2(n + 1)));
        const checks = asked.filter((x) => x.q.source === 'check');
        expect(checks.length).toBe((at > 0 ? 1 : 0) + (at < n ? 1 : 0));
        for (const { q } of checks) expect([q.a, q.b]).toContain('new');
      }
    }
  });

  it('adds several programs at any point without losing answers', () => {
    const truth = ['x', 'p0', 'p1', 'y', 'p2', 'p3', 'p4', 'z'];
    const judge = prefer(truth);
    let state = start(ids(5), rng(3));
    for (;;) {
      const added = addPrograms(state, ['x', 'y', 'z']);
      expect(added.log).toEqual(state.log);
      expect(undo(added)).toEqual(state);
      const estimate = progress(added).estimate;
      const { state: end, asked } = run(added, judge);
      expect(end.order).toEqual(truth);
      expect(end.pending).toEqual([]);
      expect(unsettledPairs(end)).toEqual([]);
      if (added.phase !== 'sort') expect(added.asked + asked.length).toBeLessThanOrEqual(estimate);
      const q = nextQuestion(state);
      if (!q) break;
      state = answer(state, judge(q, state, 0), 1);
    }
    expect(() => addPrograms(state, ['p1'])).toThrow();
  });

  it('recovers from one wrong answer while inserting', () => {
    const truth = ['p0', 'new', ...ids(8).slice(1)];
    for (let wrong = 0; wrong < 3; wrong++) {
      const honest = prefer(truth);
      const { state } = run(addProgram(finished(ids(8)), 'new'), (q, s, i) =>
        i === wrong && q.source === 'insert' ? other(q, honest(q, s, i)) : honest(q, s, i),
      );
      expect(state.order).toEqual(truth);
    }
  });

  it('removing keeps the rest in order and flags nothing', () => {
    const state = removeProgram(finished(ids(9)), 'p4');
    expect(state.order).toEqual(ids(9).filter((x) => x !== 'p4'));
    expect(unsettledPairs(state)).toEqual([]);
    const { state: added } = run(
      addProgram(state, 'new'),
      prefer(['p0', 'p1', 'p2', 'p3', 'new', 'p5', 'p6', 'p7', 'p8']),
    );
    expect(added.order[4]).toBe('new');
  });

  it('reset forgets old answers and moves, and can place the program anywhere', () => {
    for (let from = 0; from < 7; from++) {
      for (let to = 0; to < 7; to++) {
        const id = `p${from}`;
        // A manual move must not pin a program that is reset afterwards.
        const before = moveProgram(finished(ids(7)), from, 6 - from, 0);
        const truth = ids(7).filter((x) => x !== id);
        truth.splice(to, 0, id);
        const reset = resetProgram(before, id);
        expect(liveLog(reset).some((x) => x.winner === id || x.loser === id)).toBe(false);
        const { state, asked } = run(reset, prefer(truth));
        expect(state.order).toEqual(truth);
        expect(unsettledPairs(state)).toEqual([]);
        for (const { q } of asked) expect([q.a, q.b]).toContain(id);
        // Undoing every answer and the reset itself restores the old list and answers.
        let undone = state;
        for (let i = 0; i <= asked.length; i++) undone = undo(undone);
        expect(undone).toEqual(before);
      }
    }
  });

  it('resetting the only program asks nothing', () => {
    const state = resetProgram(finished(['p0']), 'p0');
    expect(state.phase).toBe('done');
    expect(state.order).toEqual(['p0']);
  });

  it('re-check with the same answer changes nothing; a flip re-inserts', () => {
    const state = finished(ids(6));
    const same = answer(recheck(state, 'p2', 'p3'), 'p2', 0);
    expect(same.phase).toBe('done');
    expect(same.order).toEqual(state.order);
    const truth = ['p0', 'p1', 'p3', 'p2', 'p4', 'p5'];
    expect(run(recheck(state, 'p2', 'p3'), prefer(truth)).state.order).toEqual(truth);
  });

  it('keeps manual moves through later additions and re-checks', () => {
    for (let seed = 0; seed < 300; seed++) {
      const random = rng(seed);
      const pick = (n: number) => Math.floor(random() * n);
      let state = finished(ids(8), seed);
      const from = pick(8);
      const to = pick(8);
      state = moveProgram(state, from, to, 0);
      if (from === to) continue;
      const id = `p${from}`;
      expect(state.order[to]).toBe(id);
      const passed = ids(8).slice(Math.min(from, to), Math.max(from, to) + 1);
      const coin: Judge = (q) => (random() < 0.5 ? q.a : q.b);

      ({ state } = run(addProgram(state, 'new'), coin));
      for (let k = 0; k < 4; k++) {
        const i = pick(state.order.length - 1);
        const pair = [state.order[i], state.order[i + 1]];
        // Re-answering the overridden pair itself is allowed to change it.
        if (pair.includes(id) && passed.some((x) => x !== id && pair.includes(x))) continue;
        ({ state } = run(recheck(state, pair[0], pair[1]), coin));
      }
      for (const x of passed.filter((p) => p !== id)) {
        const above = state.order.indexOf(id) < state.order.indexOf(x);
        expect(above).toBe(to < from);
      }
    }
  });
});

it('marks a pair confirmed when both answers match, but not after a change of mind', () => {
  const truth = ids(6);
  const { state } = run(start(truth, rng(4)), prefer(truth));
  expect(confirmedPairs(state)).toHaveLength(5);
  const swapped = ['p0', 'p1', 'p3', 'p2', 'p4', 'p5'];
  const flipped = run(recheck(state, 'p2', 'p3'), prefer(swapped)).state;
  expect(confirmedPairs(flipped)).not.toContainEqual(['p3', 'p2']);
  expect(confirmedPairs(flipped)).toContainEqual(['p0', 'p1']);
});

describe('progress', () => {
  it('starts at about 21 for 9 programs and 8 for the neighbor check', () => {
    let state = start(ids(9), rng(1));
    expect(progress(state)).toEqual({ phase: 'sort', question: 1, estimate: 21 });
    ({ state } = run(state, prefer(ids(9)), (s) => s.phase === 'check'));
    expect(progress(state)).toEqual({ phase: 'check', question: 1, estimate: 8 });
  });
});

it('state survives a JSON round trip mid-session', () => {
  const { state } = run(start(ids(9), rng(1)), prefer(ids(9)), (s) => s.log.length === 7);
  const reloaded = JSON.parse(JSON.stringify(state)) as RankState;
  expect(reloaded).toEqual(state);
  expect(run(reloaded, prefer(ids(9))).state.order).toEqual(ids(9));
});
