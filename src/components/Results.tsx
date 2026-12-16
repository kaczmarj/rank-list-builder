import {
  Fragment,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { download, toCsv, toText } from '../export';
import {
  canUndo,
  confirmedPairs,
  nearTies,
  unsettledPairs,
  type Pair,
  type RankState,
} from '../ranking/ranking';
import type { SessionApi } from '../state/useSession';
import { fullName } from '../types';
import { HardChoices } from './HardChoices';
import { Icon } from './Icon';
import { ProgramForm } from './ProgramForm';
import { Tag } from './Tags';
import { Why } from './Why';

interface Drag {
  from: number;
  to: number;
  offset: number;
}

const has = (pairs: Pair[], a: string, b: string) => pairs.some(([x, y]) => x === a && y === b);

interface Props {
  api: SessionApi;
  rank: RankState;
  onPaste: () => void;
}

export function Results({ api, rank, onPaste }: Props) {
  const programs = rank.order.map((id) => api.session.programs.find((p) => p.id === id)!);
  const ties = nearTies(rank);
  const unsettled = unsettledPairs(rank);
  const confirmed = confirmedPairs(rank);

  const [open, setOpen] = useState<string | null>(null); // program id whose "why" is open
  const [editing, setEditing] = useState<string | null>(null); // program id or 'new'
  const [message, setMessage] = useState('');
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragStart = useRef({ y: 0, scroll: 0 });
  const rows = useRef(new Map<string, HTMLElement>());
  const refocus = useRef<{ id: string; direction: 'up' | 'down' } | null>(null);

  // Reordering the DOM drops focus, so put it back on the button that was used.
  useLayoutEffect(() => {
    if (!refocus.current) return;
    const { id, direction } = refocus.current;
    refocus.current = null;
    const button = (d: string) =>
      rows.current.get(id)?.querySelector<HTMLButtonElement>(`[data-move="${d}"]:not(:disabled)`);
    (button(direction) ?? button(direction === 'up' ? 'down' : 'up'))?.focus();
  }, [rank]);

  const onUndoKey = useEffectEvent((e: KeyboardEvent) => {
    if (document.querySelector('dialog[open]')) return; // the tutorial is open
    const typing = (e.target as Element).closest?.('input, textarea, select');
    if (typing || e.repeat || !(e.ctrlKey || e.metaKey) || e.shiftKey) return;
    if (e.key.toLowerCase() !== 'z' || !canUndo(rank)) return;
    e.preventDefault();
    api.undo();
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onUndoKey(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  function move(from: number, to: number) {
    api.move(from, to);
    setMessage(`${fullName(programs[from])} moved to number ${to + 1}.`);
  }

  function dragMove(e: ReactPointerEvent) {
    if (!drag) return;
    const y = e.clientY;
    if (y < 60) window.scrollBy(0, -12);
    else if (y > window.innerHeight - 60) window.scrollBy(0, 12);
    const to = programs.filter((p, i) => {
      if (i === drag.from) return false;
      const box = rows.current.get(p.id)!.getBoundingClientRect();
      return box.top + box.height / 2 < y;
    }).length;
    const offset = y - dragStart.current.y + window.scrollY - dragStart.current.scroll;
    setDrag({ ...drag, to, offset });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(toText(programs));
      setMessage('Copied the list.');
    } catch {
      setMessage('Your browser blocked copying. Download the CSV instead.');
    }
  }

  return (
    <section className="column results">
      <h1>Your rank list</h1>
      <p className="lead no-print">
        Drag a program to override its place. Your moves are kept in later checks.
      </p>

      <div className="actions no-print">
        <button onClick={() => setEditing('new')}>Add program</button>
        <button onClick={onPaste}>Paste a list</button>
        <button disabled={!canUndo(rank)} onClick={api.undo}>
          Undo
        </button>
        <span className="grow" />
        <button onClick={copy}>Copy as text</button>
        <button
          onClick={() =>
            download('rank-list.csv', 'text/csv;charset=utf-8', toCsv(programs, ties, unsettled))
          }
        >
          Download CSV
        </button>
        <button onClick={() => window.print()}>Print</button>
      </div>
      <p className="message no-print" role="status">
        {message}
      </p>

      {editing === 'new' && (
        <ProgramForm
          existing={programs}
          submitLabel={programs.length ? 'Add and compare' : 'Add program'}
          onCancel={() => setEditing(null)}
          onSubmit={(fields) => {
            setEditing(null);
            api.addProgram(fields);
          }}
        />
      )}

      {unsettled.length > 0 && (
        <p className="summary unsettled">
          {unsettled.length === 1 ? 'One pair is' : `${unsettled.length} pairs are`} still
          unsettled: your answers didn’t agree after three passes. Use Re-check to decide.
        </p>
      )}

      {programs.length === 0 && <p>Your list is empty. Add a program to begin.</p>}

      <HardChoices rank={rank} programs={programs} onRecheck={api.recheck} />

      <ol className="ranking">
        {programs.map((p, i) => {
          const next = programs[i + 1];
          const distantTies = ties
            .filter((pair) => pair.includes(p.id))
            .map(([a, b]) => (a === p.id ? b : a))
            .filter((id) => Math.abs(rank.order.indexOf(id) - i) > 1);
          const tied = next && has(ties, p.id, next.id);
          const isUnsettled = next && has(unsettled, p.id, next.id);
          const dragging = drag?.from === i;
          const drop =
            drag && drag.to !== drag.from && drag.to === i
              ? drag.to < drag.from
                ? ' drop-above'
                : ' drop-below'
              : '';
          return (
            <Fragment key={p.id}>
              <li
                ref={(el) => {
                  if (el) rows.current.set(p.id, el);
                  else rows.current.delete(p.id);
                }}
                data-color={p.color}
                className={`ranked${dragging ? ' dragging' : ''}${drop}`}
                style={dragging ? { transform: `translateY(${drag.offset}px)` } : undefined}
              >
                {editing === p.id ? (
                  <ProgramForm
                    program={p}
                    existing={programs}
                    submitLabel="Save"
                    onCancel={() => setEditing(null)}
                    onSubmit={(fields) => {
                      api.editProgram(p.id, fields);
                      setEditing(null);
                    }}
                  />
                ) : (
                  <>
                    <div className="row">
                      <span
                        className="handle no-print"
                        aria-hidden="true"
                        title="Drag to reorder"
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.currentTarget.setPointerCapture(e.pointerId);
                          dragStart.current = { y: e.clientY, scroll: window.scrollY };
                          setDrag({ from: i, to: i, offset: 0 });
                        }}
                        onPointerMove={dragMove}
                        onPointerUp={() => {
                          if (drag && drag.to !== drag.from) move(drag.from, drag.to);
                          setDrag(null);
                        }}
                        onPointerCancel={() => setDrag(null)}
                      >
                        ⠿
                      </span>
                      <span className="number">{i + 1}</span>
                      <div className="grow">
                        <span className="name">{p.name}</span> <Tag program={p} />
                        {p.notes && <p className="notes">{p.notes}</p>}
                        {distantTies.length > 0 && (
                          <p className="distant">
                            Near-tie with{' '}
                            {distantTies
                              .map((id) => fullName(programs[rank.order.indexOf(id)]))
                              .join(', ')}
                          </p>
                        )}
                      </div>
                      <div className="move no-print">
                        {(['up', 'down'] as const).map((direction) => (
                          <button
                            key={direction}
                            className="quiet"
                            data-move={direction}
                            aria-label={`Move ${fullName(p)} ${direction}`}
                            disabled={direction === 'up' ? i === 0 : !next}
                            onClick={() => {
                              refocus.current = { id: p.id, direction };
                              move(i, direction === 'up' ? i - 1 : i + 1);
                            }}
                          >
                            {direction === 'up' ? '↑' : '↓'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="row-actions no-print">
                      <button
                        className="quiet icon-button"
                        aria-label={`Why ${fullName(p)} is here`}
                        title="Why it’s here"
                        aria-expanded={open === p.id}
                        onClick={() => setOpen(open === p.id ? null : p.id)}
                      >
                        <Icon name="why" />
                      </button>
                      <button
                        className="quiet icon-button"
                        aria-label={`Edit ${fullName(p)}`}
                        title="Edit"
                        onClick={() => setEditing(p.id)}
                      >
                        <Icon name="edit" />
                      </button>
                      <button
                        className="quiet icon-button"
                        aria-label={`Reset ${fullName(p)}`}
                        title="Reset: forget its answers and place it again"
                        disabled={programs.length < 2}
                        onClick={() => api.resetProgram(p.id)}
                      >
                        <Icon name="reset" />
                      </button>
                      <button
                        className="quiet icon-button"
                        aria-label={`Remove ${fullName(p)}`}
                        title="Remove"
                        onClick={() => {
                          api.removeProgram(p.id);
                          setMessage(`Removed ${fullName(p)}. Use Undo to bring it back.`);
                        }}
                      >
                        <Icon name="remove" />
                      </button>
                    </div>
                    {open === p.id && (
                      <Why program={p} programs={api.session.programs} rank={rank} />
                    )}
                  </>
                )}
              </li>
              {next && (
                <li
                  className={`between${tied ? ' tied' : ''}${isUnsettled ? ' unsettled' : ''}`}
                  role="presentation"
                >
                  {tied && <span className="flag">Near-tie</span>}
                  {isUnsettled && <span className="flag">Unsettled</span>}
                  {has(confirmed, p.id, next.id) && (
                    <span className="confirmed no-print">✓ Confirmed</span>
                  )}
                  <button
                    className="quiet no-print"
                    aria-label={`Re-check ${fullName(p)} against ${fullName(next)}`}
                    title={`Compare ${fullName(p)} and ${fullName(next)} again. If you change your mind, the list is updated.`}
                    onClick={() => api.recheck(p.id, next.id)}
                  >
                    Re-check
                  </button>
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </section>
  );
}
