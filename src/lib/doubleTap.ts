import type { MouseEvent } from "react";

/** Two taps count as a double-tap when they are this close in time and distance. */
export const DOUBLE_TAP_MS = 300;
export const DOUBLE_TAP_PX = 20;

export type Tap = { t: number; x: number; y: number };

export function isDoubleTap(prev: Tap | null | undefined, next: Tap): boolean {
  if (!prev) return false;
  const dt = next.t - prev.t;
  if (dt < 0 || dt > DOUBLE_TAP_MS) return false;
  return Math.hypot(next.x - prev.x, next.y - prev.y) < DOUBLE_TAP_PX;
}

/** Row classes: no double-tap zoom and no text selection on the row (inputs keep theirs). */
export const DOUBLE_TAP_ROW = "select-none touch-manipulation";

/** Controls that keep their own click: a double-tap starting on one is ignored unless it opts in with data-double-tap-ok. */
const CONTROLS =
  'button,a,input,textarea,select,[role="button"],[role="checkbox"],[role="switch"],[role="combobox"],[role="menu"],[role="menuitem"],[role="tab"],[contenteditable="true"],[data-no-double-tap]';

function startsOnControl(target: EventTarget, row: Element): boolean {
  if (!(target instanceof Element)) return false;
  const control = target.closest(CONTROLS);
  return !!control && control !== row && row.contains(control) && !control.hasAttribute("data-double-tap-ok");
}

let last: (Tap & { row: Element }) | null = null;
let firedAt = 0;
let pending: ReturnType<typeof setTimeout> | undefined;

/**
 * Run a single-tap action only if no double-tap follows. For the few places where
 * the single tap leaves the row (a link, opening a viewer) and would swallow the second tap.
 */
export function singleClickLater(action: () => void) {
  clearTimeout(pending);
  pending = setTimeout(() => {
    pending = undefined;
    action();
  }, DOUBLE_TAP_MS);
}

/** Opens the row's own edit control, so the existing dialog and its role rules are reused. */
export function openRowEditor(row: HTMLElement) {
  row.querySelector<HTMLElement>("[data-row-edit]")?.click();
}

/**
 * Props for a row/card: double-click (mouse) or two quick taps (touch) call onOpen.
 * Pass a falsy onOpen when the user may not edit the record.
 */
export function doubleTap(onOpen: ((row: HTMLElement) => void) | null | undefined | false) {
  if (!onOpen) return {};
  const fire = (row: HTMLElement) => {
    const now = Date.now();
    if (now - firedAt < 2 * DOUBLE_TAP_MS) return;
    firedAt = now;
    last = null;
    clearTimeout(pending);
    pending = undefined;
    onOpen(row);
  };
  return {
    onClick(e: MouseEvent<HTMLElement>) {
      // detail 0 = keyboard activation, never a tap.
      if (e.detail === 0 || startsOnControl(e.target, e.currentTarget)) {
        last = null;
        return;
      }
      const tap = { t: Date.now(), x: e.clientX, y: e.clientY };
      if (last && last.row === e.currentTarget && isDoubleTap(last, tap)) fire(e.currentTarget);
      else last = { ...tap, row: e.currentTarget };
    },
    onDoubleClick(e: MouseEvent<HTMLElement>) {
      if (startsOnControl(e.target, e.currentTarget)) return;
      fire(e.currentTarget);
    },
  };
}
