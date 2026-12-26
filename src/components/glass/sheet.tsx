"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { GLASS } from "@/lib/glass/lens";
import { Icon } from "../icon";
import { LiquidButton } from "./liquid-button";
import { useGlass } from "./use-glass";

/**
 * A pane of thick glass, like Backdrop's dialog.
 * `beside` keeps the pane away from the YouTube players: nothing may cover them.
 */
export function Sheet({ title, close, onClose, beside, children, actions }: {
  title: string;
  /** label of the close button */
  close: string;
  onClose: () => void;
  beside?: boolean;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useGlass(ref, GLASS.sheet);

  // Next.js hides pages instead of removing them, so close the dialog when that happens too
  useLayoutEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    // showModal() picks the first button; a sheet can name a better place to start
    d.querySelector<HTMLElement>("[data-start]")?.focus();
    return () => d.close();
  }, []);

  const gone = useRef(onClose);
  useEffect(() => {
    gone.current = onClose;
  });

  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="sheet"
      data-beside={beside}
      onCancel={(e) => {
        e.preventDefault();
        gone.current();
      }}
      onClick={(e) => {
        // a click on the page around the pane
        if (e.target !== ref.current) return;
        const r = ref.current!.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) gone.current();
      }}
    >
      <header>
        <h2>{title}</h2>
        <LiquidButton look="flat" round aria-label={close} onClick={onClose}>
          <Icon name="x" />
        </LiquidButton>
      </header>
      <div className="sheet-body">{children}</div>
      {actions && <footer>{actions}</footer>}
    </dialog>
  );
}
