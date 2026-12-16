import { SAMPLE_PROGRAMS } from '../data/programs';
import { nextQuestion, type RankState } from '../ranking/ranking';
import { COLORS, type Color, type Session } from '../types';

const KEY = 'match-helper-session';
const TUTORIAL_KEY = 'match-helper-tutorial-seen';

export function newSession(): Session {
  return {
    version: 2,
    programs: SAMPLE_PROGRAMS.map((program, i) => ({ ...program, id: `p${i + 1}` })),
    rank: null,
  };
}

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    try {
      return parseSession(raw);
    } catch {
      // Keep unreadable data instead of letting the next save destroy it.
      localStorage.setItem(`${KEY}-unreadable`, raw);
      return null;
    }
  } catch {
    return null;
  }
}

/** Returns false if the browser refused (private mode, storage full, ...). */
export function saveSession(session: Session): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(`${KEY}-unreadable`);
  } catch {
    // Nothing stored that we can reach.
  }
}

/** True on a first visit: no saved session, and the tutorial was never closed. */
export function shouldShowTutorial(): boolean {
  try {
    return !localStorage.getItem(KEY) && !localStorage.getItem(TUTORIAL_KEY);
  } catch {
    return true;
  }
}

export function markTutorialSeen() {
  try {
    localStorage.setItem(TUTORIAL_KEY, '1');
  } catch {
    // It will just be shown again next time.
  }
}

// ---------------------------------------------------------------- validation

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const isIndex = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0;

function check(condition: boolean): asserts condition {
  if (!condition) throw new Error('This file is not a valid Rank List Builder session.');
}

/** Version 1 stored an institution and a track instead of a name and a label. */
function upgrade(data: Obj): Obj {
  if (data.version !== 1 || !Array.isArray(data.programs)) return data;
  const programs = data.programs.map((program: unknown) => {
    check(isObj(program));
    const { institution, track, ...rest } = program;
    check(typeof institution === 'string' && typeof track === 'string');
    return { ...rest, name: institution, label: track };
  });
  return { ...data, version: 2, programs };
}

/** Parse and fully validate a session, so a damaged file cannot break the app later. */
export function parseSession(json: string): Session {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    check(false);
  }
  check(isObj(data));
  data = upgrade(data);
  check(isObj(data) && data.version === 2 && Array.isArray(data.programs));

  const ids = new Set<unknown>();
  for (const program of data.programs) {
    check(isObj(program) && typeof program.id === 'string' && !ids.has(program.id));
    check(typeof program.name === 'string');
    check(program.notes === undefined || typeof program.notes === 'string');
    check(program.label === undefined || typeof program.label === 'string');
    check(program.color === undefined || COLORS.includes(program.color as Color));
    ids.add(program.id);
  }

  const isId = (x: unknown) => ids.has(x);
  const isIds = (x: unknown): x is string[] =>
    Array.isArray(x) && x.every(isId) && new Set(x).size === x.length;
  const isPair = (x: unknown) => isIds(x) && x.length === 2;

  const checkCore = (core: unknown) => {
    check(isObj(core) && isIds(core.order) && isIds(core.pending) && isIds(core.insertedOrder));
    check(isIndex(core.asked) && Array.isArray(core.unsettled) && core.unsettled.every(isPair));
    check(core.phase === 'sort' || core.phase === 'check' || core.phase === 'done');
    const { current, check: checking, order, resets } = core;
    check(
      resets === undefined ||
        (isObj(resets) && Object.entries(resets).every(([id, at]) => isId(id) && isIndex(at))),
    );
    if (current !== null) {
      check(isObj(current) && isId(current.id) && !order.includes(current.id as string));
      check(isIndex(current.lo) && isIndex(current.hi));
      check(current.lo < current.hi && current.hi <= order.length);
      check(['sort', 'insert', 'reinsert'].includes(current.source as string));
    }
    if (checking !== null) {
      check(isObj(checking) && (checking.scope === 'full' || checking.scope === 'local'));
      check(isIndex(checking.pass) && isIndex(checking.cursor) && isIndex(checking.flips));
      check(Array.isArray(checking.queue) && checking.queue.every(isPair));
      check(checking.forced === null || isPair(checking.forced));
      check(
        Array.isArray(checking.repaired) && checking.repaired.every((x) => typeof x === 'string'),
      );
    }
    check((core.phase === 'check') === (checking !== null));
    if (core.phase === 'done') check(current === null && core.pending.length === 0);
    else {
      const question = nextQuestion(core as unknown as RankState);
      check(question !== null && isId(question.a) && isId(question.b));
    }
  };

  const { rank } = data;
  if (rank !== null) {
    checkCore(rank);
    check(isObj(rank) && typeof rank.seed === 'number');
    check(Array.isArray(rank.log) && Array.isArray(rank.history));
    for (const entry of rank.log) {
      check(isObj(entry) && isId(entry.winner) && isId(entry.loser));
      check(entry.winner !== entry.loser && typeof entry.tie === 'boolean');
      check(entry.subject === null || isId(entry.subject));
      check(typeof entry.at === 'number' && Number.isFinite(entry.at));
      check(entry.ms === undefined || isIndex(entry.ms));
      check(
        ['sort', 'check', 'reinsert', 'insert', 'recheck', 'manual'].includes(
          entry.source as string,
        ),
      );
    }
    for (const entry of rank.history) {
      checkCore(entry);
      check(isObj(entry) && isIndex(entry.logLength) && entry.logLength <= rank.log.length);
    }
  }
  return data as unknown as Session;
}
