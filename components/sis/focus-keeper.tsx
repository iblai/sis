"use client";

import { useEffect } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Where focus was, remembered while it is still in the page. */
interface Spot {
  el: HTMLElement;
  /** The element focused before a dialog took focus; it gets focus back when the dialog closes. */
  opener: HTMLElement | null;
  row: { list: Element; index: number; control: number } | null;
  /** The heading over the list the row sits in. */
  heading: HTMLElement | null;
}

const ROW = 'tr, [role="row"], li';

function rowOf(el: HTMLElement): Spot["row"] {
  const row = el.closest(ROW);
  const list = row?.parentElement;
  if (!row || !list) return null;
  return {
    list,
    index: Array.from(list.children).indexOf(row),
    control: Array.from(row.querySelectorAll(FOCUSABLE)).indexOf(el),
  };
}

function headingOver(el: HTMLElement): HTMLElement | null {
  const section = el.closest("section, [role='tabpanel'], [data-slot='card']");
  return (section?.querySelector("h2, h3") as HTMLElement | null) ?? null;
}

/** The page's own heading once it shows: the open page gate's, never one still loading. */
function pageHeading(): HTMLElement | null {
  for (const h of Array.from(document.querySelectorAll<HTMLElement>("main h1, h1"))) {
    if (h.closest('[data-page-gate="loading"]') || !h.offsetParent) continue;
    return h;
  }
  return null;
}

function focusHeading(h: HTMLElement) {
  if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
  h.focus({ preventScroll: true });
}

/**
 * Puts focus back when what held it is gone (A11Y-03, D-116): a dialog whose action removed its
 * opener or left the page sends it to the page's heading as soon as that shows; a control that
 * removed its own row, to the same control on the next row, else the previous, else the list's
 * heading.
 */
export function FocusKeeper() {
  useEffect(() => {
    let spot: Spot | null = null;
    let waiting: MutationObserver | null = null;
    const stopWaiting = () => {
      waiting?.disconnect();
      waiting = null;
    };
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement;
      if (!(el instanceof HTMLElement) || el === document.body) return;
      stopWaiting();
      const inDialog = !!el.closest('[role="dialog"], [role="alertdialog"]');
      const opener = inDialog
        ? spot && !spot.el.closest('[role="dialog"], [role="alertdialog"]')
          ? spot.el
          : (spot?.opener ?? null)
        : null;
      spot = { el, opener, row: inDialog ? null : rowOf(el), heading: headingOver(el) };
    };
    const recover = () => {
      const was = spot;
      if (!was || was.el.isConnected) return;
      const active = document.activeElement;
      if (active && active !== document.body) return;
      if (was.opener) {
        if (was.opener.isConnected) return was.opener.focus({ preventScroll: true });
      } else if (was.row) {
        const rows = Array.from(was.row.list.children);
        for (const row of [rows[was.row.index], rows[was.row.index - 1]]) {
          const control = row?.querySelectorAll<HTMLElement>(FOCUSABLE)[was.row.control];
          if (control) return control.focus({ preventScroll: true });
        }
        if (was.heading?.isConnected) return focusHeading(was.heading);
      }
      const heading = pageHeading();
      if (heading) return focusHeading(heading);
      // The page is still loading: wait for its heading.
      stopWaiting();
      waiting = new MutationObserver(() => {
        const h = pageHeading();
        if (!h) return;
        stopWaiting();
        if (!document.activeElement || document.activeElement === document.body) focusHeading(h);
      });
      waiting.observe(document.body, { subtree: true, childList: true, attributes: true });
    };
    // After the DOM change settles, once a dialog has returned focus itself.
    let frame = 0;
    const removed = new MutationObserver(() => {
      if (!spot || spot.el.isConnected) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setTimeout(recover, 0));
    });
    removed.observe(document.body, { subtree: true, childList: true });
    document.addEventListener("focusin", onFocusIn);
    return () => {
      removed.disconnect();
      stopWaiting();
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, []);
  return null;
}
