// The menu (opening hours screen spec, section 1). The layout depends on the number of
// links: one or two show as they are; three or more are a row of their own, or on phones
// a "Menu" button with the list under it.

import { type KeyboardEvent, type MouseEvent, useId, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { Button } from '../components/Button.tsx';

interface Props {
  links: { to: string; label: string }[];
  /** The person's own home: "Today" must not stay current on the pages under it. */
  home: string;
  /** 768 px and up. */
  oneRow: boolean;
}

export function MainMenu({ links, home, oneRow }: Props) {
  const { key, pathname } = useLocation();
  const listId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  // Open for one history entry only, so that any change of address closes it.
  const [openAt, setOpenAt] = useState<string | null>(null);
  if (oneRow && openAt !== null) setOpenAt(null);
  const many = links.length >= 3;
  const open = openAt === key;

  const items = links.map((link) => {
    // "end" on a home page, or "Today" would stay current on the pages under it.
    const anchor = (
      <NavLink key={link.to} to={link.to} end={link.to === home} onClick={choose(link.to)}>
        {link.label}
      </NavLink>
    );
    return many ? <li key={link.to}>{anchor}</li> : anchor;
  });

  function choose(to: string) {
    return (event: MouseEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      setOpenAt(null);
      // The page being shown may stay as it is: its heading takes focus here.
      if (to === pathname) document.querySelector<HTMLElement>('#main h1')?.focus();
    };
  }

  function escape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return;
    setOpenAt(null);
    toggle.current?.focus();
  }

  if (!many) return <nav aria-label="Main">{items}</nav>;
  return (
    <nav className="main-menu" aria-label="Main" onKeyDown={escape}>
      {!oneRow && (
        <Button
          ref={toggle}
          variant="secondary"
          small
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpenAt(open ? null : key)}
        >
          Menu
        </Button>
      )}
      <ul id={listId} hidden={!oneRow && !open}>
        {items}
      </ul>
    </nav>
  );
}
