import { withoutDuplicates, type ParsedList } from '../import';
import type { ProgramFields } from '../state/useSession';
import { fullName, type Program } from '../types';
import { Tag } from './Tags';

interface Props {
  /** Omit for a pasted list. */
  fileName?: string;
  list: ParsedList;
  /** The user's current programs; empty if there are none worth keeping. */
  existing: Program[];
  /** Whether replacing the list would delete answers. */
  ranking: boolean;
  onImport: (programs: ProgramFields[], replace: boolean) => void;
  onCancel: () => void;
}

const count = (n: number) => `${n} ${n === 1 ? 'program' : 'programs'}`;

/** Shows what was read from a file or pasted before anything in the list changes. */
export function ImportList({ fileName, list, existing, ranking, onImport, onCancel }: Props) {
  const all = withoutDuplicates(list.programs, []);
  const added = withoutDuplicates(list.programs, existing);
  const repeated = list.programs.length - all.length;
  const inList = all.length - added.length;

  return (
    <section className="import-list" aria-label="Import list">
      <h2>
        {count(all.length)} {fileName ? `in “${fileName}”` : 'in the pasted list'}
      </h2>
      <ul>
        {all.map((p) => (
          <li key={fullName(p)} data-color={p.color}>
            <span className="name">{p.name}</span> <Tag program={p} />
            {p.notes && <p className="notes">{p.notes}</p>}
          </li>
        ))}
      </ul>
      {repeated > 0 && <p className="hint">Repeated in the list, skipped: {repeated}.</p>}
      {list.ignored.length > 0 && (
        <p className="hint">Columns not used: {list.ignored.join(', ')}.</p>
      )}
      {inList > 0 && (
        <p className="hint">
          Already in your list: {inList}. “Add to list” skips {inList === 1 ? 'it' : 'them'}.
        </p>
      )}
      {ranking && (
        <p className="hint">
          Adding keeps your answers: you only compare the new programs. Replacing starts over.
        </p>
      )}
      <div className="actions">
        {existing.length > 0 && (
          <button
            className="primary"
            disabled={!added.length}
            onClick={() => onImport(added, false)}
          >
            Add to list
          </button>
        )}
        <button
          className={existing.length ? '' : 'primary'}
          onClick={() => {
            if (
              !ranking ||
              confirm(
                'Replace the current list? This deletes its programs, notes, answers and rank order, and cannot be undone.',
              )
            ) {
              onImport(all, true);
            }
          }}
        >
          {existing.length ? 'Replace current list' : 'Import'}
        </button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </section>
  );
}
