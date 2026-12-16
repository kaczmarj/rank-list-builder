import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  aOnLeft,
  canUndo,
  nextQuestion,
  progress,
  undoesAdding,
  type RankState,
} from '../ranking/ranking';
import type { SessionApi } from '../state/useSession';
import { fullName, type Program } from '../types';
import { Tag } from './Tags';

/** Ignore input this soon after a new pair appears, so a double-click doesn't answer it too. */
const GUARD_MS = 250;
/** How long the chosen answer is shown before the next pair. Matches the CSS animations. */
const REVEAL_MS = 500;
/** How far to swipe, in pixels, for it to count as an answer. */
const SWIPE_PX = 56;

export function Compare({ api, rank }: { api: SessionApi; rank: RankState }) {
  const question = nextQuestion(rank)!;
  const { question: number, estimate } = progress(rank);
  const find = (id: string) => api.session.programs.find((p) => p.id === id)!;
  const [left, right] = (aOnLeft(rank) ? [question.a, question.b] : [question.b, question.a]).map(
    find,
  );

  const local = rank.check?.scope === 'local';
  const resetting = question.source === 'insert' && rank.resets?.[question.b] !== undefined;
  const starting = local && rank.asked === 0;
  const phase = !local && question.source !== 'insert'
    ? rank.phase === 'sort'
      ? 'Sorting'
      : 'Checking neighbors'
    : question.source === 'insert'
      ? resetting
        ? 'Placing again'
        : 'Placing new program'
      : question.source === 'recheck'
        ? 'Re-checking'
        : 'Checking neighbors';
  const detail =
    question.source === 'reinsert'
      ? `You changed your mind, so ${fullName(find(question.b))} is being placed again.`
      : question.source === 'check'
        ? 'A second gut check. You may have seen this pair before.'
        : resetting
          ? `You reset ${fullName(find(question.b))}, so it is being placed from scratch.`
          : '';

  const shownAt = useRef(0);
  // Time spent on this question, without the time the page was hidden.
  const timer = useRef({ spent: 0, since: 0 });
  useEffect(() => {
    const now = performance.now();
    shownAt.current = now;
    timer.current = { spent: 0, since: now };
    const onVisibility = () => {
      const t = timer.current;
      if (document.hidden) t.spent += performance.now() - t.since;
      else t.since = performance.now();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [rank]);

  // The answer being shown. Tied to `rank`, so it expires as soon as the question changes.
  const [reveal, setReveal] = useState<{ choice: string; ms: number; rank: RankState } | null>(
    null,
  );
  const picked = reveal?.rank === rank ? reveal.choice : null;
  const commit = useEffectEvent((choice: string) => api.choose(choice, reveal!.ms));
  useEffect(() => {
    if (picked === null) return;
    const timeout = setTimeout(() => commit(picked), REVEAL_MS);
    return () => clearTimeout(timeout);
  }, [picked, rank]);

  const choose = (choice: string) => {
    if (picked === null && performance.now() - shownAt.current > GUARD_MS) {
      const { spent, since } = timer.current;
      setReveal({ choice, ms: Math.round(spent + performance.now() - since), rank });
    }
  };

  /** While an answer is being shown it isn't recorded yet, so undo just takes it back. */
  const undo = () => {
    if (picked !== null) setReveal(null);
    else if (canUndo(rank)) api.undo();
  };

  // Swiping toward a program picks it. Vertical swipes still scroll (touch-action in styles.css);
  // the browser then sends pointercancel.
  const [dx, setDx] = useState(0);
  const touch = useRef<{ id: number; x: number; y: number } | null>(null);
  const lastSwipe = useRef(-Infinity);
  const leaning = Math.abs(dx) < SWIPE_PX ? null : dx < 0 ? left.id : right.id;

  function swipeStart(e: ReactPointerEvent) {
    if (e.pointerType === 'mouse') return;
    // A second finger means pinching, not swiping.
    touch.current =
      e.isPrimary && picked === null ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    setDx(0);
  }
  function swipeMove(e: ReactPointerEvent) {
    const from = touch.current;
    if (from?.id !== e.pointerId) return;
    const x = e.clientX - from.x;
    setDx(Math.abs(x) > 10 && Math.abs(x) > Math.abs(e.clientY - from.y) ? x : 0);
  }
  function swipeEnd(e: ReactPointerEvent) {
    if (touch.current?.id !== e.pointerId) return;
    touch.current = null;
    if (dx !== 0) lastSwipe.current = performance.now();
    if (leaning !== null && e.type === 'pointerup') choose(leaning);
    setDx(0);
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (document.querySelector('dialog[open]')) return; // the tutorial is open
    const undoKey = (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z';
    if (!undoKey && (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey)) return;
    const action = undoKey
      ? undo
      : {
          ArrowLeft: () => choose(left.id),
          ArrowRight: () => choose(right.id),
          ArrowDown: () => choose('tie'),
          Backspace: undo,
        }[e.key];
    if (!action) return;
    e.preventDefault();
    if (!e.repeat) action();
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const outcome = (p: Program) =>
    picked === null ? '' : picked === 'tie' ? ' tied' : picked === p.id ? ' won' : ' lost';

  const card = (p: Program, arrow: string) => (
    <button
      className={`card${outcome(p)}${leaning === null ? '' : leaning === p.id ? ' toward' : ' away'}`}
      data-color={p.color}
      onClick={() => {
        // A swipe that was taken back should not count as a tap.
        if (performance.now() - lastSwipe.current > 300) choose(p.id);
      }}
    >
      <span className="name">{p.name}</span>
      <Tag program={p} />
      {p.notes && <span className="notes">{p.notes}</span>}
      <kbd aria-hidden="true">{arrow}</kbd>
    </button>
  );

  return (
    <section
      className="compare"
      onPointerDown={swipeStart}
      onPointerMove={swipeMove}
      onPointerUp={swipeEnd}
      onPointerCancel={swipeEnd}
    >
      <div className="progress">
        <div>
          <strong>{phase}</strong>
          <span>
            Question {number} of ~{estimate}
          </span>
        </div>
        <progress value={number - 1} max={estimate} aria-label={phase} />
      </div>

      <h1>Which would you rather match at?</h1>
      <p className="detail">{detail}</p>
      <p className="sr-only" aria-live="polite">
        {picked === null
          ? `${fullName(left)} or ${fullName(right)}?`
          : picked === 'tie'
            ? 'Too close to call.'
            : `You picked ${fullName(find(picked))}.`}
      </p>

      <p className="swipe-hint touch-only">Swipe toward the one you prefer, or tap it.</p>
      <div
        className={`cards${dx ? ' swiping' : ''}`}
        style={dx ? { transform: `translateX(${Math.max(-90, Math.min(90, dx)) * 0.4}px)` } : undefined}
      >
        {card(left, '←')}
        {card(right, '→')}
      </div>

      <div className="actions center">
        <button className={picked === 'tie' ? 'tie-picked' : ''} onClick={() => choose('tie')}>
          Too close to call <kbd aria-hidden="true">↓</kbd>
        </button>
        <button disabled={picked === null && !canUndo(rank)} onClick={undo}>
          {starting ? 'Cancel' : picked === null && undoesAdding(rank) ? 'Undo adding programs' : 'Undo'} <kbd aria-hidden="true">⌫</kbd>
        </button>
      </div>
    </section>
  );
}
