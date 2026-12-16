import { useState } from 'react';
import type { ProgramFields } from '../state/useSession';
import type { Program } from '../types';
import { LabelOptions, Swatches } from './Tags';

interface Props {
  programs: Program[];
  /** The ones the filter shows. “Select all” applies only to these. */
  visible: Program[];
  /** May include programs the filter hides. */
  selected: Program[];
  onSelect: (ids: string[]) => void;
  onTag: (ids: string[], tags: Pick<ProgramFields, 'label' | 'color'>) => void;
}

/** Select several programs and give them a label or a color. */
export function BulkTags({ programs, visible, selected, onSelect, onTag }: Props) {
  const [label, setLabel] = useState('');
  const ids = selected.map((p) => p.id);
  const shown = visible.filter((p) => selected.includes(p)).length;
  const hidden = selected.length - shown;
  const all = visible.length > 0 && shown === visible.length;
  const filtered = visible.length < programs.length;
  const shared = selected.every((p) => p.color === selected[0].color);

  function applyLabel() {
    const text = label.trim();
    if (!text) return;
    onTag(ids, { label: text });
    // Follow the color this label already has, without changing colors that were picked.
    const color = programs.find((p) => p.label === text && p.color)?.color;
    const plain = selected.filter((p) => !p.color).map((p) => p.id);
    if (color && plain.length) onTag(plain, { color });
    setLabel('');
  }

  return (
    <section className={`bulk${selected.length ? ' active' : ''}`} aria-label="Labels and colors">
      <div className="row">
        <label className="check">
          <input
            type="checkbox"
            checked={all}
            ref={(el) => {
              if (el) el.indeterminate = shown > 0 && !all;
            }}
            disabled={!visible.length}
            onChange={() => {
              const others = selected.filter((p) => !visible.includes(p));
              onSelect((all ? others : [...others, ...visible]).map((p) => p.id));
            }}
          />
          {filtered ? `Select all ${visible.length} shown` : 'Select all'}
        </label>
        <span className="grow" role="status">
          {selected.length
            ? `${selected.length} selected${hidden ? `, including ${hidden} not shown` : ''}`
            : 'Select programs to give them a label or color.'}
        </span>
        {selected.length > 0 && (
          <button className="quiet" onClick={() => onSelect([])}>
            Done
          </button>
        )}
      </div>
      {selected.length > 0 && (
        <>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              applyLabel();
            }}
          >
            <input
              className="grow"
              aria-label="Label"
              list="bulk-labels"
              placeholder="Label, such as Categorical, Preliminary or Research"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
            <LabelOptions id="bulk-labels" programs={programs} />
            <button disabled={!label.trim()}>Set label</button>
            {selected.some((p) => p.label) && (
              <button type="button" onClick={() => onTag(ids, { label: undefined })}>
                Remove label
              </button>
            )}
          </form>
          <Swatches
            value={shared ? selected[0].color : null}
            onChange={(color) => onTag(ids, { color })}
          />
        </>
      )}
    </section>
  );
}
