/** Finds the pairs that were hardest to choose between, from how they were answered. */
import { liveLog, pairKey, unsettledPairs, type Answer, type Pair, type RankState } from './ranking';

export interface HardChoice {
  /** In the order of the list. */
  pair: Pair;
  /** Right next to each other, so the order between them can be re-checked. */
  adjacent: boolean;
  /** Left unsettled, or the newest answer disagrees with the final order. */
  conflict: boolean;
  /** How often the pick changed from one program to the other, including moves by hand. */
  switches: number;
  /** How often it was too close to call. */
  ties: number;
  /** Set if an answer took much longer than usual. */
  slow: { ms: number; estimated: boolean } | null;
}

/** Longer than this was probably a break. */
const BREAK_MS = 3 * 60_000;
const MIN_TIMED = 5;
const MIN_SLOW_MS = 5_000;

/**
 * Time spent on each answer. Answers from before times were recorded are estimated from the gap
 * since the previous answer, but only where questions directly follow each other.
 */
function times(log: Answer[]) {
  const result = new Map<Answer, { ms: number; estimated: boolean }>();
  log.forEach((x, i) => {
    if (x.source === 'manual') return;
    const estimated = x.ms === undefined;
    if (estimated && (i === 0 || x.source === 'recheck' || x.source === 'insert')) return;
    const ms = x.ms ?? x.at - log[i - 1].at;
    if (ms > 0 && ms <= BREAK_MS) result.set(x, { ms, estimated });
  });
  return result;
}

const score = (c: HardChoice) =>
  (c.conflict ? 3 : 0) + c.switches * 3 + c.ties * 2 + (c.slow ? 1 : 0);

/** Pairs with at least one sign of a hard choice, hardest first. */
export function hardChoices(state: RankState): HardChoice[] {
  const log = liveLog(state);
  const time = times(state.log);
  const timed = log.flatMap((x) => time.get(x)?.ms ?? []).sort((a, b) => a - b);
  const slowFrom =
    timed.length < MIN_TIMED
      ? Infinity
      : Math.max(MIN_SLOW_MS, 2 * timed[Math.floor(timed.length / 2)]);

  const place = new Map(state.order.map((id, i) => [id, i]));
  const unsettled = new Set(unsettledPairs(state).map(([a, b]) => pairKey(a, b)));

  const groups = new Map<string, Answer[]>();
  for (const x of log) {
    if (!place.has(x.winner) || !place.has(x.loser)) continue; // removed
    const key = pairKey(x.winner, x.loser);
    groups.set(key, [...(groups.get(key) ?? []), x]);
  }

  const choices = [...groups].map(([key, answers]): HardChoice => {
    const { winner, loser } = answers[0];
    const pair: Pair = place.get(winner)! < place.get(loser)! ? [winner, loser] : [loser, winner];
    const newest = answers.at(-1)!;
    const picks = answers.filter((x) => !x.tie);
    const slowest = answers
      .flatMap((x) => time.get(x) ?? [])
      .reduce<HardChoice['slow']>((max, t) => (max && max.ms >= t.ms ? max : t), null);
    return {
      pair,
      adjacent: place.get(pair[1])! - place.get(pair[0])! === 1,
      conflict: unsettled.has(key) || (!newest.tie && newest.winner === pair[1]),
      switches: picks.filter((x, i) => i > 0 && x.winner !== picks[i - 1].winner).length,
      ties: answers.length - picks.length,
      slow: slowest && slowest.ms >= slowFrom ? slowest : null,
    };
  });

  return choices
    .filter((c) => score(c) > 0)
    .sort(
      (x, y) =>
        score(y) - score(x) ||
        (y.slow?.ms ?? 0) - (x.slow?.ms ?? 0) ||
        place.get(x.pair[0])! - place.get(y.pair[0])!,
    );
}
