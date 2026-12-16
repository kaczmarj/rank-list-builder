const PATHS = {
  why: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.2 9.3a2.8 2.8 0 1 1 4.2 2.5c-.9.5-1.4 1-1.4 2M12 17h.01',
  edit: 'M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19 4 20M14.5 6l3.5 3.5',
  reset: 'M4 4v5.5h5.5M4.6 9.5A8 8 0 1 1 4 13.5',
  remove: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5',
};

/** Decorative: the button around it needs an aria-label and a title. */
export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
