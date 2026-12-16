/**
 * Pairwise ranking engine. Pure: no UI, storage, clock or global randomness.
 *
 * Phase 1 ("sort")  binary insertion into `order`.
 * Phase 2 ("check") every adjacent pair is asked once more. If an answer flips, the program whose
 *                   placement depended on the old answer is removed and re-inserted by binary
 *                   search, reusing every other answer.
 *
 * `log` is append-only and the newest answer for a pair is the one that counts, unless one of the two
 * programs was reset since (see `resets`). Each action saves a
 * checkpoint (all other state + log length), so undo is an exact restore in every phase.
 */

export type Id = string;
export type Pair = [upper: Id, lower: Id];
export type Phase = 'sort' | 'check' | 'done';

/**
 * sort     Phase 1 insertion
 * check    Phase 2 neighbor check
 * reinsert asked while re-placing a program after a flip
 * insert   asked while placing a program added after the sort, or reset
 * recheck  the user pressed "Re-check"
 * manual   the user dragged `subject` past the other program
 */
export type Source = 'sort' | 'check' | 'reinsert' | 'insert' | 'recheck' | 'manual';

export interface Answer {
  winner: Id;
  loser: Id;
  /** Too close to call; `winner` is then just the one placed on top. */
  tie: boolean;
  source: Source;
  /** The program being placed when this was asked, if any. */
  subject: Id | null;
  /** Epoch milliseconds. */
  at: number;
  /** Milliseconds the question was on screen. Missing for moves by hand and older answers. */
  ms?: number;
}

export interface Insertion {
  id: Id;
  /** The position is somewhere in lo..hi (inclusive) of `order`, which does not contain `id`. */
  lo: number;
  hi: number;
  source: 'sort' | 'reinsert' | 'insert';
}

export interface Check {
  /** full = the Phase 2 passes; local = only around an added or re-checked program. */
  scope: 'full' | 'local';
  pass: number;
  /** Index of the upper program of the next pair in this pass. */
  cursor: number;
  flips: number;
  /** Pairs to look at before the pass continues. */
  queue: Pair[];
  /** Pair to ask even if it was already verified. */
  forced: Pair | null;
  /** Pairs already repaired without asking in this pass; stops circular answers from looping. */
  repaired: string[];
}

interface Core {
  phase: Phase;
  order: Id[];
  pending: Id[];
  current: Insertion | null;
  check: Check | null;
  /** Oldest to newest placement. */
  insertedOrder: Id[];
  /** Pairs left open when the pass limit was hit. */
  unsettled: Pair[];
  /** Questions answered in the current phase. */
  asked: number;
  /** Log length when a program was last reset; its earlier answers no longer count. */
  resets?: Record<Id, number>;
}

export interface Checkpoint extends Core {
  logLength: number;
}

export interface RankState extends Core {
  /** Drives which side each program is shown on, so a refresh does not swap the cards. */
  seed: number;
  log: Answer[];
  history: Checkpoint[];
}

export interface Question {
  /** Program already in the list (or the upper one of a neighbor pair). */
  a: Id;
  b: Id;
  source: Exclude<Source, 'manual'>;
}

export const MAX_PASSES = 3;

// ---------------------------------------------------------------- relations

export const pairKey = (a: Id, b: Id) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** The answers that still count: everything except those from before a program's reset. */
export function liveLog({ log, resets = {} }: Pick<RankState, 'log' | 'resets'>): Answer[] {
  return log.filter((x, i) => i >= (resets[x.winner] ?? 0) && i >= (resets[x.loser] ?? 0));
}

class Relations {
  private latest = new Map<string, Answer>();
  private below = new Map<Id, Id[]>();

  constructor(log: Answer[]) {
    for (const answer of log) this.latest.set(pairKey(answer.winner, answer.loser), answer);
    for (const { winner, loser } of this.latest.values()) {
      const list = this.below.get(winner);
      if (list) list.push(loser);
      else this.below.set(winner, [loser]);
    }
  }

  get(a: Id, b: Id): Answer | undefined {
    return this.latest.get(pairKey(a, b));
  }

  private reaches(from: Id, to: Id): boolean {
    const seen = new Set([from]);
    const stack = [from];
    while (stack.length) {
      for (const next of this.below.get(stack.pop()!) ?? []) {
        if (next === to) return true;
        if (!seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
    return false;
  }

  /** Winner of a vs b if known directly or by transitivity; null if unknown or contradictory. */
  known(a: Id, b: Id): Id | null {
    const direct = this.get(a, b);
    if (direct) return direct.winner;
    const aWins = this.reaches(a, b);
    const bWins = this.reaches(b, a);
    return aWins === bWins ? null : aWins ? a : b;
  }

  /** Answered after the sort (or set by hand), so it is not asked again unless forced. */
  verified(a: Id, b: Id): boolean {
    const answer = this.get(a, b);
    return !!answer && answer.source !== 'sort' && answer.source !== 'insert';
  }

  /** The newest answer says `lower` beats `upper`. */
  contradicts(upper: Id, lower: Id): boolean {
    const answer = this.get(upper, lower);
    return !!answer && !answer.tie && answer.winner === lower;
  }
}

// ---------------------------------------------------------------- public API

export function start(ids: Id[], random: () => number): RankState {
  const pending = [...ids];
  for (let i = pending.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pending[i], pending[j]] = [pending[j], pending[i]];
  }
  return advance({
    phase: 'sort',
    order: [],
    pending,
    current: null,
    check: null,
    insertedOrder: [],
    unsettled: [],
    asked: 0,
    seed: Math.floor(random() * 2 ** 31),
    log: [],
    history: [],
  });
}

export function nextQuestion(state: RankState): Question | null {
  const { current, check, order } = state;
  if (current) {
    return { a: order[middle(current)], b: current.id, source: current.source };
  }
  if (!check) return null;
  if (check.forced) return { a: check.forced[0], b: check.forced[1], source: 'recheck' };
  const [a, b] = check.queue[0] ?? [order[check.cursor], order[check.cursor + 1]];
  return { a, b, source: 'check' };
}

/** Answer the current question with the preferred program's id, or 'tie'. */
export function answer(
  state: RankState,
  choice: Id | 'tie',
  at: number,
  ms?: number,
): RankState {
  const question = nextQuestion(state);
  if (!question) return state;
  const { a, b, source } = question;
  if (choice !== 'tie' && choice !== a && choice !== b) {
    throw new Error(`${choice} is not part of the current question`);
  }

  const next = checkpoint(state);
  const tie = choice === 'tie';
  // `a` is the one already in place, so a tie leaves `b` directly below it.
  const winner = tie ? a : choice;
  next.log.push({
    winner,
    loser: winner === a ? b : a,
    tie,
    source,
    subject: next.current?.id ?? null,
    at,
    ...(ms !== undefined && { ms }),
  });
  next.asked++;

  if (next.current) {
    const mid = middle(next.current);
    if (tie) next.current.lo = next.current.hi = mid + 1;
    else if (winner === b) next.current.hi = mid;
    else next.current.lo = mid + 1;
  } else {
    const check = next.check!;
    if (check.forced) check.forced = null;
    if (winner === b) replace(next, [a, b], new Relations(liveLog(next)));
  }
  return advance(next);
}

export function canUndo(state: RankState): boolean {
  return state.history.length > 0;
}

export function undo(state: RankState): RankState {
  const last = state.history.at(-1);
  if (!last) return state;
  const { logLength, ...core } = last;
  return {
    ...core,
    seed: state.seed,
    log: state.log.slice(0, logLength),
    history: state.history.slice(0, -1),
  };
}

/**
 * Add new programs at any point, keeping every answer so far. During the sort they join the ones
 * still waiting; afterwards each is inserted and then checked against its neighbors.
 */
export function addPrograms(state: RankState, ids: Id[]): RankState {
  if (!ids.length) return state;
  for (const id of ids) {
    if (state.order.includes(id) || state.pending.includes(id) || state.current?.id === id) {
      throw new Error(`${id} is already ranked`);
    }
  }
  const next = checkpoint(state);
  if (next.phase === 'done') beginLocalCheck(next);
  next.pending.push(...ids);
  return advance(next);
}

export const addProgram = (state: RankState, id: Id) => addPrograms(state, [id]);

/** True if undo would take back added programs instead of an answer. */
export function undoesAdding(state: RankState): boolean {
  return state.phase !== 'done' && state.history.at(-1)?.logLength === state.log.length;
}

/** Remove a program from a finished list. Everyone else keeps their order. */
export function removeProgram(state: RankState, id: Id): RankState {
  requireDone(state);
  const next = checkpoint(state);
  next.order = next.order.filter((x) => x !== id);
  next.insertedOrder = next.insertedOrder.filter((x) => x !== id);
  next.unsettled = next.unsettled.filter((pair) => !pair.includes(id));
  return next;
}

/** Forget every answer about a program and place it again. Everyone else keeps their order. */
export function resetProgram(state: RankState, id: Id): RankState {
  requireDone(state);
  if (!state.order.includes(id)) throw new Error(`${id} is not ranked`);
  const next = checkpoint(state);
  next.order = next.order.filter((x) => x !== id);
  next.unsettled = next.unsettled.filter((pair) => !pair.includes(id));
  next.resets = { ...next.resets, [id]: next.log.length };
  beginLocalCheck(next);
  beginInsertion(next, id, 'insert', new Relations(liveLog(next)));
  return advance(next);
}

/** Ask an adjacent pair again. */
export function recheck(state: RankState, upper: Id, lower: Id): RankState {
  requireDone(state);
  if (!adjacent(state.order, [upper, lower])) throw new Error('Not an adjacent pair');
  const next = checkpoint(state);
  beginLocalCheck(next);
  next.check!.forced = [upper, lower];
  return advance(next);
}

/** Manual override: each program that `order[from]` was dragged past becomes a fixed relation. */
export function moveProgram(state: RankState, from: number, to: number, at: number): RankState {
  requireDone(state);
  const last = state.order.length - 1;
  if (from === to || Math.min(from, to) < 0 || Math.max(from, to) > last) return state;
  const next = checkpoint(state);
  const [id] = next.order.splice(from, 1);
  const passed = from < to ? next.order.slice(from, to) : next.order.slice(to, from);
  next.order.splice(to, 0, id);
  for (const other of passed) {
    const up = to < from;
    next.log.push({
      winner: up ? id : other,
      loser: up ? other : id,
      tie: false,
      source: 'manual',
      subject: id,
      at,
    });
  }
  return next;
}

// ---------------------------------------------------------------- derived views

export interface Progress {
  phase: Phase;
  /** Number of the question on screen, counted within the current phase. */
  question: number;
  estimate: number;
}

export function progress(state: RankState): Progress {
  const { current, check, order, pending } = state;
  let remaining = current ? Math.ceil(Math.log2(current.hi - current.lo + 1)) : 0;
  if (state.phase === 'sort') {
    pending.forEach((_, i) => {
      remaining += Math.ceil(Math.log2(order.length + (current ? 1 : 0) + i + 1));
    });
  } else if (check) {
    if (current) remaining += Math.min(2, order.length);
    if (check.forced) remaining++;
    pending.forEach((_, i) => {
      remaining += Math.ceil(Math.log2(order.length + (current ? 1 : 0) + i + 1)) + 2;
    });
    if (check.scope === 'full') {
      const relations = new Relations(liveLog(state));
      remaining += pairs(order).filter(([a, b]) => !relations.verified(a, b)).length;
    } else {
      remaining += check.queue.length;
    }
  }
  const question = state.asked + 1;
  return { phase: state.phase, question, estimate: Math.max(question, state.asked + remaining) };
}

/** Every pair of ranked programs whose newest answer was "too close to call", top first. */
export function nearTies(state: RankState): Pair[] {
  const relations = new Relations(liveLog(state));
  const result: Pair[] = [];
  state.order.forEach((a, i) => {
    for (const b of state.order.slice(i + 1)) if (relations.get(a, b)?.tie) result.push([a, b]);
  });
  return result;
}

/** Adjacent pairs left open by the pass limit, or whose newest answer disagrees with the order. */
export function unsettledPairs(state: RankState): Pair[] {
  const relations = new Relations(liveLog(state));
  const open = new Set(state.unsettled.map(([a, b]) => pairKey(a, b)));
  return pairs(state.order).filter(
    ([a, b]) =>
      relations.contradicts(a, b) || (open.has(pairKey(a, b)) && !relations.verified(a, b)),
  );
}

/** Adjacent pairs whose newest answer repeats the one before it. */
export function confirmedPairs(state: RankState): Pair[] {
  const log = liveLog(state);
  return pairs(state.order).filter(([a, b]) => {
    const [previous, newest] = log
      .filter((x) => pairKey(x.winner, x.loser) === pairKey(a, b))
      .slice(-2);
    return (
      !!newest &&
      !previous.tie &&
      !newest.tie &&
      newest.source !== 'manual' &&
      previous.winner === a &&
      newest.winner === a
    );
  });
}

export interface Comparison {
  opponent: Id;
  result: 'won' | 'lost' | 'tie';
  /** Oldest first; more than one entry means the pair was asked again. */
  answers: Answer[];
}

/** All comparisons of one program, grouped by opponent; `result` follows the newest answer. */
export function comparisonsFor(log: Answer[], id: Id): Comparison[] {
  const groups = new Map<Id, Answer[]>();
  for (const entry of log) {
    if (entry.winner !== id && entry.loser !== id) continue;
    const opponent = entry.winner === id ? entry.loser : entry.winner;
    groups.set(opponent, [...(groups.get(opponent) ?? []), entry]);
  }
  return [...groups].map(([opponent, answers]) => {
    const newest = answers[answers.length - 1];
    return {
      opponent,
      answers,
      result: newest.tie ? 'tie' : newest.winner === id ? 'won' : 'lost',
    };
  });
}

/** Whether the question's `a` goes on the left. Random per question, stable across refreshes. */
export function aOnLeft(state: RankState): boolean {
  let x = (state.seed + Math.imul(state.log.length + 1, 0x9e3779b9)) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
  return ((x ^ (x >>> 15)) & 1) === 0;
}

// ---------------------------------------------------------------- internals

const middle = ({ lo, hi }: Insertion) => Math.floor((lo + hi) / 2);

const pairs = (order: Id[]): Pair[] => order.slice(1).map((id, i) => [order[i], id]);

const adjacent = (order: Id[], [a, b]: Pair) => {
  const i = order.indexOf(a);
  return i >= 0 && order[i + 1] === b;
};

function requireDone(state: RankState) {
  if (state.phase !== 'done') throw new Error('Finish the current comparisons first');
}

/** An independent copy of `state` with the state itself pushed onto the undo history. */
function checkpoint(state: RankState): RankState {
  const { log, history, seed, ...core } = state;
  return {
    ...structuredClone(core),
    seed,
    log: [...log],
    history: [...history, { ...core, logLength: log.length }],
  };
}

function newCheck(scope: Check['scope']): Check {
  return { scope, pass: 1, cursor: 0, flips: 0, queue: [], forced: null, repaired: [] };
}

function beginLocalCheck(state: RankState) {
  state.phase = 'check';
  state.asked = 0;
  state.check = newCheck('local');
}

/** Start a binary search for `id`, narrowed by everything already known about it. */
function beginInsertion(
  state: RankState,
  id: Id,
  source: Insertion['source'],
  relations: Relations,
  flippedWith?: Id,
) {
  const narrow = (winnerAgainst: (other: Id) => Id | null) => {
    let lo = 0;
    let hi = state.order.length;
    state.order.forEach((other, i) => {
      const winner = winnerAgainst(other);
      if (winner === other) lo = Math.max(lo, i + 1);
      else if (winner === id) hi = Math.min(hi, i);
    });
    return { lo, hi };
  };
  let range = narrow((other) => relations.known(id, other));
  if (range.lo > range.hi) {
    // Circular answers. Keep only what must hold: the newest answer and manual moves.
    range = narrow((other) => {
      const direct = relations.get(id, other);
      return direct && (other === flippedWith || direct.source === 'manual') ? direct.winner : null;
    });
  }
  state.current = { id, source, ...range };
}

/** Which program of a flipped pair to re-insert. */
function moverOf(state: RankState, [a, b]: Pair, relations: Relations): Id {
  // A hand-placed program stays put if the other one can move instead.
  const pinned = (id: Id) =>
    state.order.some((other) => {
      const entry = other === id ? undefined : relations.get(id, other);
      return entry?.source === 'manual' && entry.subject === id;
    });
  if (pinned(a) !== pinned(b)) return pinned(a) ? b : a;

  // The one being inserted when the pair was originally compared...
  const original = liveLog(state).findLast(
    (entry) =>
      entry.subject !== null &&
      entry.source !== 'manual' &&
      pairKey(entry.winner, entry.loser) === pairKey(a, b),
  );
  if (original) return original.subject!;
  // ...or, if their order was only implied, the one placed later.
  return state.insertedOrder.indexOf(a) > state.insertedOrder.indexOf(b) ? a : b;
}

/** The newest answer contradicts this adjacent pair: take one out and re-insert it. */
function replace(state: RankState, pair: Pair, relations: Relations) {
  const check = state.check!;
  const mover = moverOf(state, pair, relations);
  const index = state.order.indexOf(mover);
  state.order.splice(index, 1);
  check.flips++;
  if (check.scope === 'local') {
    // Removing the mover creates a new adjacent pair. Full passes reach it on their own.
    if (index > 0 && index < state.order.length) {
      check.queue.push([state.order[index - 1], state.order[index]]);
    }
  } else if (!check.queue.length) {
    check.cursor = Math.max(0, check.cursor - 1);
  }
  beginInsertion(state, mover, 'reinsert', relations, pair[0] === mover ? pair[1] : pair[0]);
}

/** Run every step that needs no input, until there is a question to ask or the list is done. */
function advance(state: RankState): RankState {
  const relations = new Relations(liveLog(state));

  /** True if this pair has to be asked; repairs it if a later answer already contradicts it. */
  const needsAnswer = (pair: Pair): 'ask' | 'repaired' | 'fine' => {
    if (!relations.verified(...pair)) return 'ask';
    const repaired = state.check!.repaired;
    const key = pairKey(...pair);
    if (!relations.contradicts(...pair) || repaired.includes(key)) return 'fine';
    repaired.push(key);
    replace(state, pair, relations);
    return 'repaired';
  };

  for (;;) {
    const { current, check } = state;

    if (current) {
      while (current.lo < current.hi) {
        const mid = middle(current);
        const winner = relations.known(current.id, state.order[mid]);
        if (winner === null) return state;
        if (winner === current.id) current.hi = mid;
        else current.lo = mid + 1;
      }
      const at = current.lo;
      state.order.splice(at, 0, current.id);
      state.insertedOrder = [...state.insertedOrder.filter((x) => x !== current.id), current.id];
      state.current = null;
      if (check) check.queue.unshift(...pairs(state.order.slice(Math.max(0, at - 1), at + 2)));
      continue;
    }

    if (state.phase === 'sort') {
      const id = state.pending.shift();
      if (id !== undefined) {
        beginInsertion(state, id, 'sort', relations);
      } else {
        state.phase = 'check';
        state.check = newCheck('full');
        state.asked = 0;
      }
      continue;
    }

    if (!check || check.forced) return state;

    // Programs added after the sort. Place them all before checking neighbors.
    const added = state.pending.shift();
    if (added !== undefined) {
      beginInsertion(state, added, 'insert', relations);
      continue;
    }

    if (check.queue.length) {
      const pair = check.queue[0];
      const status = adjacent(state.order, pair) ? needsAnswer(pair) : 'fine';
      if (status === 'ask') return state;
      if (status === 'fine') check.queue.shift();
      continue;
    }

    if (check.scope === 'full') {
      if (check.cursor < state.order.length - 1) {
        const status = needsAnswer([state.order[check.cursor], state.order[check.cursor + 1]]);
        if (status === 'ask') return state;
        if (status === 'fine') check.cursor++;
        continue;
      }
      if (check.flips > 0 && check.pass < MAX_PASSES) {
        state.check = { ...newCheck('full'), pass: check.pass + 1 };
        continue;
      }
      state.unsettled = pairs(state.order).filter((pair) => !relations.verified(...pair));
    }

    state.phase = 'done';
    state.check = null;
    state.asked = 0;
    return state;
  }
}
