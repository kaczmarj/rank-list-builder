import { useRef, useState } from 'react';
import { isSampleList } from '../data/programs';
import { filterPrograms } from '../filter';
import { decodeText, parseList, type ParsedList } from '../import';
import type { SessionApi } from '../state/useSession';
import { activePrograms, fullName } from '../types';
import { BulkTags } from './BulkTags';
import { Icon } from './Icon';
import { ImportList } from './ImportList';
import { ProgramForm } from './ProgramForm';
import { Tag } from './Tags';

interface Props {
  api: SessionApi;
  /** Leave this page for the comparisons or the rank list. */
  onCompare: () => void;
  /** Open with the paste box showing. */
  pasting: boolean;
}

/** The home page. Once ranking has started, programs can be edited and added here, but not removed. */
export function Setup({ api, onCompare, pasting }: Props) {
  const { rank } = api.session;
  const programs = activePrograms(api.session);
  const sample = !rank && isSampleList(programs);
  const [editing, setEditing] = useState<string | null>(null); // program id or 'new'
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selected = programs.filter((p) => selectedIds.includes(p.id));
  const [filter, setFilter] = useState('');
  const matching = filterPrograms(programs, filter);
  // Keep a program in view while it is being edited.
  const visible = programs.filter((p) => matching.includes(p) || p.id === editing);
  const close = () => setEditing(null);
  const [incoming, setIncoming] = useState<{ fileName: string; list: ParsedList } | null>(null);
  const [pasted, setPasted] = useState<string | null>(pasting ? '' : null); // null when the box is closed
  const pastedList = pasted === null ? null : parseList(pasted);
  const preview = pastedList ? pastedList.programs.length > 0 && { list: pastedList } : incoming;
  const importing = incoming !== null || pasted !== null;
  const closeImport = () => {
    setIncoming(null);
    setPasted(null);
  };
  const [importError, setImportError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  async function readFile(file: File) {
    setImportError('');
    closeImport();
    try {
      const list = parseList(decodeText(await file.arrayBuffer()));
      if (list.programs.length) setIncoming({ fileName: file.name, list });
      else setImportError(`No programs found in “${file.name}”.`);
    } catch {
      setImportError(
        `“${file.name}” is not a text file. From Excel or Numbers, export the list as CSV first.`,
      );
    }
  }

  return (
    <section className="column">
      <h1>Your programs</h1>
      <p className="lead">
        {rank
          ? rank.phase === 'done'
            ? 'Your rank list is ready. You can add more programs here, and you’ll only compare the new ones.'
            : 'Your answers so far are saved. You can add or edit programs here, then pick up where you left off.'
          : sample
          ? 'These are examples. Import your list or add your own programs, then rank them tournament-style.'
          : 'Check the list, then rank it tournament-style, two programs at a time. The order here doesn’t matter.'}
      </p>

      <div className="actions">
        <button
          onClick={() => {
            setImportError('');
            setIncoming(null);
            setPasted(pasted ?? '');
          }}
        >
          Paste a list
        </button>
        <button onClick={() => fileInput.current?.click()}>Import list from a file</button>
        <input
          ref={fileInput}
          type="file"
          accept=".csv,.txt,.tsv,text/csv,text/plain"
          aria-label="Program list file"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void readFile(file);
          }}
        />
        {!rank && programs.length > 0 && (
          <button
            onClick={() => {
              if (!sample && !confirm('Remove all programs and their notes from the list?')) return;
              api.clearPrograms();
              setSelectedIds([]);
              setFilter('');
              close();
            }}
          >
            Clear list
          </button>
        )}
      </div>
      <p className="hint">Paste or import one program per line, or a CSV with column headings.</p>
      {importError && (
        <p className="error" role="alert">
          {importError}
        </p>
      )}
      {pasted !== null && (
        <div className="program-form">
          <label className="full">
            Your programs, one per line
            <textarea
              autoFocus
              rows={8}
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && !pasted.trim() && closeImport()}
            />
          </label>
          {!preview && (
            <div className="actions full">
              <button onClick={closeImport}>Cancel</button>
            </div>
          )}
        </div>
      )}
      {preview && (
        <ImportList
          {...preview}
          existing={sample ? [] : programs}
          ranking={rank !== null}
          onCancel={closeImport}
          onImport={(list, replace) => {
            api.importPrograms(list, replace);
            if (replace) setSelectedIds([]);
            setFilter('');
            closeImport();
            close();
          }}
        />
      )}

      {programs.length > 0 && (
        <>
          <input
            type="search"
            className="filter"
            aria-label="Filter programs"
            placeholder="Filter by name, label or notes"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <BulkTags
            programs={programs}
            visible={visible}
            selected={selected}
            onSelect={setSelectedIds}
            onTag={api.tagPrograms}
          />
          {visible.length === 0 && <p>No programs match “{filter.trim()}”.</p>}
        </>
      )}
      <ul className="programs">
        {visible.map((p) => (
          <li key={p.id} data-color={p.color}>
            {editing === p.id ? (
              <ProgramForm
                program={p}
                existing={programs}
                submitLabel="Save"
                onCancel={close}
                onSubmit={(fields) => {
                  api.editProgram(p.id, fields);
                  close();
                }}
              />
            ) : (
              <div className="row">
                <input
                  type="checkbox"
                  aria-label={`Select ${fullName(p)}`}
                  checked={selected.includes(p)}
                  onChange={(e) =>
                    setSelectedIds(
                      e.target.checked
                        ? [...selectedIds, p.id]
                        : selectedIds.filter((id) => id !== p.id),
                    )
                  }
                />
                <div className="grow">
                  <span className="name">{p.name}</span> <Tag program={p} />
                  {p.notes && <p className="notes">{p.notes}</p>}
                </div>
                <button
                  className="quiet icon-button"
                  aria-label={`Edit ${fullName(p)}`}
                  title="Edit"
                  onClick={() => setEditing(p.id)}
                >
                  <Icon name="edit" />
                </button>
                {!rank && (
                  <button
                    className="quiet icon-button"
                    aria-label={`Remove ${fullName(p)}`}
                    title="Remove"
                    onClick={() => api.removeProgram(p.id)}
                  >
                    <Icon name="remove" />
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      {editing === 'new' ? (
        <ProgramForm
          existing={programs}
          submitLabel="Add program"
          onCancel={close}
          onSubmit={(fields) => {
            api.addProgram(fields);
            setFilter('');
            close();
          }}
        />
      ) : (
        <button onClick={() => setEditing('new')}>Add program</button>
      )}

      {rank ? (
        <div className="start actions">
          <button className="primary large" disabled={editing !== null || importing} onClick={onCompare}>
            {rank.phase === 'done' ? 'View rank list' : 'Continue comparing'}
          </button>
          <button
            className="large"
            disabled={editing !== null || importing}
            onClick={() => {
              if (
                confirm(
                  'Start over? This deletes your answers and rank order, and cannot be undone. Your programs and notes are kept.',
                )
              ) {
                api.startOver();
              }
            }}
          >
            Start over
          </button>
        </div>
      ) : (
        <div className="start">
          <button
            className="primary large"
            disabled={programs.length < 2 || editing !== null || importing}
            onClick={() => {
              api.start();
              onCompare();
            }}
          >
            Start comparing
          </button>
          <p className="hint">
            {programs.length < 2
              ? 'Add at least two programs to start.'
              : importing
                ? 'Finish or cancel the import to start.'
                : editing
                  ? 'Save or cancel your edit to start.'
                  : `${programs.length} programs. You can add or remove programs after you finish.`}
          </p>
        </div>
      )}
    </section>
  );
}
