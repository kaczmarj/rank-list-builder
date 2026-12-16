import { useLayoutEffect, useState } from 'react';
import { loadPalette, PALETTES, savePalette } from '../state/palette';

/** Switches the app's colors. The colors themselves are in styles.css. */
export function PalettePicker() {
  const [palette, setPalette] = useState(loadPalette);

  useLayoutEffect(() => {
    document.documentElement.dataset.palette = palette;
  }, [palette]);

  return (
    <div className="palettes" role="group" aria-label="Color palette">
      {PALETTES.map(({ id, name }) => (
        <button
          key={id}
          className="palette"
          data-palette={id}
          aria-label={`${name} palette`}
          title={`${name} palette`}
          aria-pressed={id === palette}
          onClick={() => {
            setPalette(id);
            savePalette(id);
          }}
        />
      ))}
    </div>
  );
}
