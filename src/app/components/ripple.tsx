// The ripple where a button is pressed (screen spec section 1.4). Drawn with SVG
// attributes, because the security policy allows no style attributes.

import { type PointerEvent, useState } from 'react';

interface Drop {
  id: number;
  x: number;
  y: number;
}

export function useRipple() {
  const [drops, setDrops] = useState<Drop[]>([]);

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    if (event.currentTarget.getAttribute('aria-disabled') === 'true') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = event.currentTarget.getBoundingClientRect();
    const drop = { id: event.timeStamp, x: event.clientX - box.left, y: event.clientY - box.top };
    setDrops((all) => [...all, drop]);
  }

  const ripple = drops.map((drop) => (
    <svg key={drop.id} className="ripple" aria-hidden="true" focusable="false">
      <circle
        cx={drop.x}
        cy={drop.y}
        r="6"
        onAnimationEnd={() => setDrops((all) => all.filter((other) => other.id !== drop.id))}
      />
    </svg>
  ));

  return { onPointerDown, ripple };
}
