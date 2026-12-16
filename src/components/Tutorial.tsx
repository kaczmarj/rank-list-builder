import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

const STEPS: { title: string; body: ReactNode }[] = [
  {
    title: 'Welcome to Rank List Builder!',
    body: (
      <>
        <p>
          This page helps you build your rank list. Your programs go head to head in pairs, you pick
          the winner of each matchup, and the app works out the order.
        </p>
        <p>No program is eliminated: every one gets a place on your list.</p>
        <p>
          <b>Your list is private.</b> Everything runs in your browser. Your programs, notes,
          answers and results are saved only on your device and are not sent anywhere.
        </p>
      </>
    ),
  },
  {
    title: 'Add your programs',
    body: (
      <>
        <p>
          The app starts with examples. Click <b>Paste a list</b> and paste your programs, one per
          line, or import a text or CSV file.
        </p>
        <p>
          To type them in, click <b>Clear list</b>, then <b>Add program</b>. Notes you add to a
          program are shown while you compare.
        </p>
        <p>
          Select programs to give them a <b>label</b>, such as Categorical, Preliminary or Research, or a{' '}
          <b>color</b>.
        </p>
      </>
    ),
  },
  {
    title: 'Pick the one you prefer',
    body: (
      <>
        <p>Each question is a matchup between two programs. Go by where you’d rather be, not by where you think you’ll match.</p>
        <p className="touch-only">
          <b>Swipe</b> toward the program you prefer, left or right, or tap it. If you can’t decide,
          tap <b>Too close to call</b>. <b>Undo</b> takes back your last answer.
        </p>
        <ul className="keyboard-only">
          <li>
            <kbd>←</kbd> <kbd>→</kbd> or click: pick a program
          </li>
          <li>
            <kbd>↓</kbd> Too close to call
          </li>
          <li>
            <kbd>⌫</kbd> Undo
          </li>
        </ul>
        <p>Near the end, some pairs come up again to catch misclicks. It’s fine to change your mind.</p>
        <p>You can go back to your programs at any time. Your answers are kept.</p>
      </>
    ),
  },
  {
    title: 'Adjust the result',
    body: (
      <ul>
        <li>
          <b>Drag</b> a program, or use ↑ and ↓, to move it yourself.
        </li>
        <li>
          <b>Re-check</b> asks about two neighbors again.
        </li>
        <li>
          <b>Your hardest choices</b> lists the pairs you struggled with most.
        </li>
        <li>
          <Icon name="reset" /> <b>Reset</b> forgets one program’s answers and places it again.
        </li>
        <li>
          <Icon name="why" /> <b>Why it’s here</b> shows the answers behind its position.
        </li>
      </ul>
    ),
  },
  {
    title: 'Save it and submit it yourself',
    body: (
      <>
        <p>
          Progress is saved as you go, but clearing this site’s browser data deletes it. Click{' '}
          <b>Export session</b> at the bottom of the page to download a backup.
        </p>
        <p>
          Nothing is sent to NRMP or anyone else. When your list is ready, enter and certify it on the NRMP site
          before the deadline.
        </p>
      </>
    ),
  },
];

export function Tutorial({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const last = step === STEPS.length - 1;

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  // Move focus to each new step, so screen readers announce it.
  useEffect(() => heading.current?.focus(), [step]);

  return (
    <dialog ref={dialog} className="tutorial" aria-labelledby="tutorial-title" onCancel={onClose}>
      <p className="hint">
        Step {step + 1} of {STEPS.length}
      </p>
      <h2 id="tutorial-title" ref={heading} tabIndex={-1}>
        {STEPS[step].title}
      </h2>
      <div className="tutorial-body">{STEPS[step].body}</div>
      <div className="actions">
        {!last && (
          <button className="quiet" onClick={onClose}>
            Skip
          </button>
        )}
        <span className="grow" />
        {step > 0 && <button onClick={() => setStep(step - 1)}>Back</button>}
        <button className="primary" onClick={() => (last ? onClose() : setStep(step + 1))}>
          {last ? 'Done' : 'Next'}
        </button>
      </div>
    </dialog>
  );
}
