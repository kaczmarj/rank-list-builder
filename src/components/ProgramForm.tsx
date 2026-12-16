import { useState } from 'react';
import type { ProgramFields } from '../state/useSession';
import { fullName, type Program } from '../types';
import { LabelOptions, Swatches } from './Tags';

interface Props {
  /** Omit to add a new program. */
  program?: Program;
  /** Programs in the list, to catch duplicates. */
  existing: Program[];
  submitLabel: string;
  onSubmit: (fields: ProgramFields) => void;
  onCancel: () => void;
}

export function ProgramForm({ program, existing, submitLabel, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(program?.name ?? '');
  const [label, setLabel] = useState(program?.label ?? '');
  const [color, setColor] = useState(program?.color);
  const [notes, setNotes] = useState(program?.notes ?? '');
  const [error, setError] = useState('');

  return (
    <form
      className="program-form"
      onSubmit={(e) => {
        e.preventDefault();
        const fields = {
          name: name.trim(),
          notes: notes.trim(),
          label: label.trim() || undefined,
          color,
        };
        if (!fields.name) return setError('Enter a program name.');
        const duplicate = existing.find(
          (p) =>
            p.id !== program?.id && fullName(p).toLowerCase() === fullName(fields).toLowerCase(),
        );
        if (duplicate) return setError(`${fullName(duplicate)} is already in your list.`);
        onSubmit(fields);
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <label className="grow">
        Program name
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        Label (optional)
        <input list="form-labels" value={label} onChange={(e) => setLabel(e.target.value)} />
      </label>
      <LabelOptions id="form-labels" programs={existing} />
      <div className="full">
        <Swatches value={color} onChange={setColor} />
      </div>
      <label className="full">
        Notes (optional)
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      {error && (
        <p className="error full" role="alert">
          {error}
        </p>
      )}
      <div className="actions full">
        <button className="primary">{submitLabel}</button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
