import { useRef, useState } from 'react';
import { Compare } from './components/Compare';
import { PalettePicker } from './components/PalettePicker';
import { Results } from './components/Results';
import { Setup } from './components/Setup';
import { Tutorial } from './components/Tutorial';
import { download } from './export';
import { markTutorialSeen, shouldShowTutorial } from './state/storage';
import { useSession } from './state/useSession';

export function App() {
  const api = useSession();
  const { session } = api;
  const fileInput = useRef<HTMLInputElement>(null);
  const [tutorial, setTutorial] = useState(shouldShowTutorial);
  // Whether to show the home page although a ranking exists.
  const [home, setHome] = useState<false | 'list' | 'paste'>(false);
  const goHome = (view: 'list' | 'paste' = 'list') => {
    setHome(view);
    window.scrollTo(0, 0);
  };
  const leaveHome = () => {
    setHome(false);
    window.scrollTo(0, 0);
  };
  const [importError, setImportError] = useState('');

  async function importFile(file: File) {
    setImportError('');
    if (session.rank && !confirm('Importing replaces your current progress. Continue?')) return;
    try {
      api.importJson(await file.text());
      setHome(false);
    } catch {
      setImportError(`“${file.name}” is not a valid Rank List Builder session. Nothing was changed.`);
    }
  }

  return (
    <>
      <header className="site no-print">
        <div>
          <button className="site-name" title="Go to your programs" onClick={() => goHome()}>
            Rank List Builder
          </button>
          <em>Create your list using tournament-style choices</em>
        </div>
        <div className="site-tools">
          <PalettePicker />
          <button className="quiet" onClick={() => setTutorial(true)}>
            How it works
          </button>
        </div>
      </header>

      {tutorial && (
        <Tutorial
          onClose={() => {
            markTutorialSeen();
            setTutorial(false);
          }}
        />
      )}

      {api.saveFailed && (
        <p className="banner no-print" role="alert">
          Your browser would not save this session. Use “Export session” below before closing the
          tab.
        </p>
      )}
      {importError && (
        <p className="banner no-print" role="alert">
          {importError}
        </p>
      )}

      <main>
        {session.rank && !home && (
          <nav className="back no-print">
            <button className="quiet" onClick={() => goHome()}>
              ← Your programs
            </button>
          </nav>
        )}
        {!session.rank || home ? (
          <Setup api={api} pasting={home === 'paste'} onCompare={leaveHome} />
        ) : session.rank.phase === 'done' ? (
          <Results api={api} rank={session.rank} onPaste={() => goHome('paste')} />
        ) : (
          <Compare api={api} rank={session.rank} />
        )}
      </main>

      <footer className="site no-print">
        <p>Your list is saved only on your device and never sent anywhere.</p>
        <button
          className="quiet"
          onClick={() =>
            download(
              `rank-list-builder-${new Date().toLocaleDateString('en-CA')}.json`,
              'application/json',
              JSON.stringify(session, null, 2),
            )
          }
        >
          Export session
        </button>
        <button className="quiet" onClick={() => fileInput.current?.click()}>
          Import session
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          aria-label="Session file"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void importFile(file);
          }}
        />
        <button
          className="quiet danger"
          onClick={() => {
            if (
              confirm(
                'Reset everything? This deletes your programs, notes, answers and rank list, and cannot be undone.',
              )
            ) {
              setImportError('');
              setHome(false);
              api.reset();
            }
          }}
        >
          Reset everything
        </button>
      </footer>
    </>
  );
}
