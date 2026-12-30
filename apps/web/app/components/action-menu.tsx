'use client';

import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MoreVerticalIcon } from './order-queue-icons';

export interface ActionMenuItem {
  id: string;
  label: string;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  onSelect: () => void;
}

export interface ActionMenuProps {
  label: string;
  items: ActionMenuItem[];
  disabled?: boolean;
  triggerClassName?: string;
}

export function ActionMenu({ label, items, disabled = false, triggerClassName }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || typeof window === 'undefined') return;
    const r = triggerRef.current.getBoundingClientRect();
    const h = items.length * 36 + 12;
    const up = window.innerHeight - r.bottom < h && r.top > h;
    const top = up
      ? Math.max(8, r.top - h - 4)
      : Math.min(window.innerHeight - h - 8, r.bottom + 4);
    setCoords({ top, left: Math.max(8, Math.min(r.right - 196, window.innerWidth - 204)) });
  }, [open, items.length]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        triggerRef.current?.focus();
      }
    };
    const onPointer = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (!triggerRef.current?.contains(t) && !menuRef.current?.contains(t)) close();
    };
    const docs: Array<[keyof DocumentEventMap, EventListener]> = [
      ['keydown', onKeyDown as EventListener],
      ['mousedown', onPointer as EventListener],
      ['touchstart', onPointer as EventListener],
    ];
    for (const [ev, fn] of docs) document.addEventListener(ev, fn);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      for (const [ev, fn] of docs) document.removeEventListener(ev, fn);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open]);

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        'button[role="menuitem"]:not(:disabled)'
      ) ?? []
    );
    if (!buttons.length) return;
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const nextIndex: Record<string, number> = {
      ArrowDown: (idx + 1) % buttons.length,
      ArrowUp: (idx - 1 + buttons.length) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    };
    const target = nextIndex[e.key];
    if (target !== undefined) {
      e.preventDefault();
      buttons[target]?.focus();
    }
  };

  if (items.length === 0) return null;

  return (
    <div
      style={{ display: 'inline-flex', position: 'relative' }}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className={triggerClassName}
      >
        <MoreVerticalIcon size={14} />
      </button>
      <div
        ref={menuRef}
        id={menuId}
        role="menu"
        aria-label={label}
        hidden={!open}
        onKeyDown={handleMenuKeyDown}
        className="sp-action-menu-popover admin-action-menu-popover"
        style={open ? (coords ?? { visibility: 'hidden' }) : { display: 'none' }}
      >
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              setOpen(false);
              item.onSelect();
            }}
            className={`sp-action-menu-item admin-action-menu-item${
              item.tone === 'danger'
                ? ' sp-action-menu-item--danger admin-action-menu-item--danger'
                : ''
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
