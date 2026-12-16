import { COLORS, type Color, type Program } from '../types';

/** A program's label, in its color. */
export function Tag({ program }: { program: Pick<Program, 'label'> }) {
  return program.label ? <span className="tag">{program.label}</span> : null;
}

interface SwatchesProps {
  /** undefined = no color; null = the selected programs differ. */
  value: Color | undefined | null;
  onChange: (color: Color | undefined) => void;
}

export function Swatches({ value, onChange }: SwatchesProps) {
  return (
    <div className="swatches" role="group" aria-label="Color">
      {[undefined, ...COLORS].map((color) => (
        <button
          key={color ?? 'none'}
          type="button"
          className="swatch"
          data-color={color}
          aria-label={color ?? 'no color'}
          title={color ?? 'no color'}
          aria-pressed={value === color}
          onClick={() => onChange(color)}
        />
      ))}
    </div>
  );
}

/** Suggestions for a label field: the labels already in use. */
export function LabelOptions({ id, programs }: { id: string; programs: Program[] }) {
  const labels = [...new Set(programs.flatMap((p) => p.label ?? []))].sort();
  return (
    <datalist id={id}>
      {labels.map((label) => (
        <option key={label} value={label} />
      ))}
    </datalist>
  );
}
