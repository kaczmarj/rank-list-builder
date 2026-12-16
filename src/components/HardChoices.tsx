import { useState } from 'react';
import { hardChoices, type HardChoice } from '../ranking/difficulty';
import type { RankState } from '../ranking/ranking';
import { fullName, type Program } from '../types';

const SHOWN = 5;

const times = (n: number) => (n === 1 ? '' : n === 2 ? ' twice' : ` ${n} times`);

function duration(ms: number) {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds} sec` : `${Math.floor(seconds / 60)} min ${seconds % 60} sec`;
}

const reasons = ({ conflict, switches, ties, slow }: HardChoice) =>
  [
    switches > 0 && `Switched your pick${times(switches)}`,
    ties > 0 && `Too close to call${times(ties)}`,
    conflict && 'Conflicts with your other answers',
    slow && `Took ${slow.estimated ? 'about ' : ''}${duration(slow.ms)}`,
  ].filter((x) => x !== false && x !== null);

interface Props {
  rank: RankState;
  /** In the order of the list. */
  programs: Program[];
  onRecheck: (upper: string, lower: string) => void;
}

export function HardChoices({ rank, programs, onRecheck }: Props) {
  const [all, setAll] = useState(false);
  const choices = hardChoices(rank);
  if (programs.length < 2) return null;

  return (
    <details className="hard no-print">
      <summary>Your hardest choices ({choices.length})</summary>
      {choices.length === 0 ? (
        <p>None of your answers stood out as difficult.</p>
      ) : (
        <>
          <p>
            Hardest first, judging by switched picks, ties, conflicting answers and how long you took
            compared with your usual pace.
          </p>
          <ol>
            {(all ? choices : choices.slice(0, SHOWN)).map((choice) => {
              const [upper, lower] = choice.pair.map((id) => programs.find((p) => p.id === id)!);
              const number = (p: Program) => programs.indexOf(p) + 1;
              return (
                <li key={choice.pair.join('|')}>
                  <div className="grow">
                    <p>
                      <b>{fullName(upper)}</b> (#{number(upper)}) or <b>{fullName(lower)}</b> (#
                      {number(lower)})
                    </p>
                    <p className="reasons">{reasons(choice).join(' · ')}</p>
                  </div>
                  {choice.adjacent && (
                    <button
                      aria-label={`Re-check ${fullName(upper)} against ${fullName(lower)}`}
                      title="Compare these two again. If you change your mind, the list is updated."
                      onClick={() => onRecheck(upper.id, lower.id)}
                    >
                      Re-check
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
          {choices.length > SHOWN && (
            <button className="quiet" onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : `Show all ${choices.length}`}
            </button>
          )}
        </>
      )}
    </details>
  );
}
