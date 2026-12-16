import { comparisonsFor, liveLog, type Answer, type RankState, type Source } from '../ranking/ranking';
import { fullName, type Program } from '../types';

const SOURCE: Record<Source, string> = {
  sort: 'Sorting',
  check: 'Neighbor check',
  reinsert: 'Placed again after a changed answer',
  insert: 'Placed as a new program',
  recheck: 'Re-check',
  manual: 'Moved by hand',
};

const GROUPS = [
  ['won', 'Won against'],
  ['lost', 'Lost to'],
  ['tie', 'Too close to call'],
] as const;

export function Why({
  program,
  programs,
  rank,
}: {
  program: Program;
  programs: Program[];
  rank: RankState;
}) {
  const comparisons = comparisonsFor(liveLog(rank), program.id);
  const name = (id: string) => {
    const opponent = programs.find((p) => p.id === id)!;
    return fullName(opponent) + (rank.order.includes(id) ? '' : ' (removed)');
  };
  const source = (a: Answer) =>
    a.source === 'insert' && a.subject !== null && rank.resets?.[a.subject] !== undefined
      ? 'Placed again after a reset'
      : SOURCE[a.source];
  const outcome = (a: Answer) => (a.tie ? 'tie' : a.winner === program.id ? 'won' : 'lost');

  return (
    <div className="why">
      {comparisons.length === 0 && <p>No comparisons yet.</p>}
      {GROUPS.map(([result, title]) => {
        const group = comparisons.filter((c) => c.result === result);
        if (!group.length) return null;
        return (
          <div key={result}>
            <h3>{title}</h3>
            <ul>
              {group.map((c) => (
                <li key={c.opponent}>
                  <span>{name(c.opponent)}</span>
                  {new Set(c.answers.map(outcome)).size > 1 && (
                    <span className="flag changed">Changed your mind</span>
                  )}
                  <ol>
                    {c.answers.map((a, i) => (
                      <li key={i}>
                        {source(a)}: {outcome(a)},{' '}
                        <time dateTime={new Date(a.at).toISOString()}>
                          {new Date(a.at).toLocaleString([], {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </time>
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
