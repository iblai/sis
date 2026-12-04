"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/sis/confirm-dialog";
import { holdForcedLeave, type ForcedLeave } from "@/lib/iblai/forced-leave";

interface UnsavedChanges {
  /** Mark one source of unsaved changes, by id. */
  setDirty: (id: string, dirty: boolean) => void;
  /** Run `go` at once, or after "Leave without saving?" when the page holds unsaved changes. */
  guard: (go: () => void, opts?: { discard?: boolean }) => void;
  /** Resolves once the extra Back entry of saved or discarded changes is gone. */
  settled: () => Promise<void>;
}

const UnsavedContext = createContext<UnsavedChanges | null>(null);

const CARET_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "PageUp",
  "PageDown",
  "Shift",
]);

/**
 * Asks before unsaved changes are dropped (SHELL-38, D-85): the browser's own prompt on a reload
 * or a closed tab, "Leave without saving?" on a link, the palette, the mode switch or Log Out.
 */
export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("shell.leave");
  const te = useTranslations("errors");
  const router = useRouter();
  const dirty = useRef(new Set<string>());
  const [pending, setPending] = useState<(() => void) | null>(null);
  // A discard (a list's Reload) drops only its own changes; the page's others stay registered.
  const discarding = useRef(false);

  // While changes are unsaved, an extra history entry for this page catches Back (SHELL-38).
  const held = useRef(false);
  // The address to keep when dropping the extra entry: the page may have replaced it meanwhile.
  const skipPop = useRef<string | null>(null);
  const waiters = useRef<(() => void)[]>([]);
  const settled = useCallback(
    () =>
      new Promise<void>((resolve) => {
        if (skipPop.current === null) resolve();
        else waiters.current.push(resolve);
      }),
    [],
  );
  const hold = () => {
    if (held.current) return;
    window.history.pushState(window.history.state, "", window.location.href);
    held.current = true;
  };
  const setDirty = useCallback((id: string, on: boolean) => {
    const was = dirty.current.size;
    if (on) dirty.current.add(id);
    else dirty.current.delete(id);
    if (!was && dirty.current.size) hold();
    else if (was && !dirty.current.size && held.current) {
      // Saved or discarded on the page: drop the extra entry so Back leaves at once.
      held.current = false;
      skipPop.current = window.location.href;
      window.history.back();
    }
  }, []);
  const guard = useCallback((go: () => void, opts?: { discard?: boolean }) => {
    discarding.current = !!opts?.discard;
    if (dirty.current.size) setPending(() => go);
    else go();
  }, []);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirty.current.size) return;
      e.preventDefault();
      e.returnValue = "";
    };
    // A link to another page, followed in this tab; a tab switch stays on the page and asks nothing.
    const onClick = (e: MouseEvent) => {
      if (!dirty.current.size || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname)
        return;
      e.preventDefault();
      e.stopPropagation();
      discarding.current = false;
      setPending(() => () => router.push(`${url.pathname}${url.search}${url.hash}`));
    };
    // Back from the extra entry lands on this page again; ask before going back for real.
    const onPopState = () => {
      if (skipPop.current !== null) {
        const keep = new URL(skipPop.current);
        skipPop.current = null;
        // After Next restores the entry below, put back what the page had replaced it with.
        if (window.location.href !== keep.href)
          setTimeout(() =>
            router.replace(`${keep.pathname}${keep.search}${keep.hash}`, { scroll: false }),
          );
        for (const resolve of waiters.current.splice(0)) resolve();
        return;
      }
      if (!held.current) return;
      held.current = false;
      if (!dirty.current.size) return;
      discarding.current = false;
      setPending(() => () => window.history.back());
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("popstate", onPopState);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("popstate", onPopState);
      document.removeEventListener("click", onClick, true);
    };
  }, [router]);

  // When the SIS itself must leave with changes unsaved, it says so first and waits (AUTH-16, AUTH-18).
  const [forced, setForced] = useState<{ why: ForcedLeave; go: () => void } | null>(null);
  useEffect(() => {
    holdForcedLeave((why, go) => {
      if (!dirty.current.size) return false;
      setForced((held) => held ?? { why, go });
      return true;
    });
    return () => holdForcedLeave(null);
  }, []);
  // Meanwhile the page and any open dialog take no input but the bar's: what was typed can be
  // copied, nothing sent, and the dialog stays open (AUTH-16). A press only stops travelling, so
  // text can still be selected while nothing, a dialog's outside press included, sees it.
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!forced) return;
    const outside = (target: EventTarget | null) => !barRef.current?.contains(target as Node);
    document
      .querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")
      .forEach((field) => {
        if (outside(field)) field.readOnly = true;
      });
    const block = (e: Event) => {
      if (e.type === "keydown") {
        const key = e as KeyboardEvent;
        // Escape would close a dialog, wherever it starts; the bar has no use for it.
        if (key.key !== "Escape") {
          if (!outside(e.target) || key.key === "Tab" || key.ctrlKey || key.metaKey) return;
          // A read-only field still moves its caret and selection; nothing else takes a key.
          const field = (e.target as Element | null)?.closest?.("input, textarea");
          if (field && CARET_KEYS.has(key.key)) return;
        }
      } else if (e.type === "focusin" || e.type === "focusout") {
        // A dialog's focus trap would pull focus back from the bar.
        const to = e.type === "focusin" ? e.target : (e as FocusEvent).relatedTarget;
        if (to && !outside(to)) e.stopPropagation();
        return;
      } else if (!outside(e.target)) {
        // A press on the bar is not a press outside the dialog, which would close it.
        if (e.type === "pointerdown" || e.type === "mousedown") e.stopPropagation();
        return;
      } else if (e.type === "pointerdown" || e.type === "mousedown") {
        return e.stopPropagation();
      }
      e.preventDefault();
      e.stopPropagation();
    };
    const types = ["click", "submit", "pointerdown", "mousedown", "keydown", "focusin", "focusout"];
    types.forEach((type) => window.addEventListener(type, block, true));
    // Focus the bar only once the trap can no longer pull it back.
    barRef.current?.querySelector("button")?.focus();
    return () => types.forEach((type) => window.removeEventListener(type, block, true));
  }, [forced]);

  const value = useMemo(() => ({ setDirty, guard, settled }), [setDirty, guard, settled]);
  return (
    <UnsavedContext.Provider value={value}>
      {/* On the body, above any open dialog, which stays open beneath it. */}
      {forced
        ? createPortal(
            <div
              ref={barRef}
              role="alert"
              className="pointer-events-auto fixed inset-x-0 top-0 z-[100] flex flex-wrap items-center justify-center gap-3 border-b border-gray-200 bg-gray-50 px-4 py-2 text-sm text-gray-900"
            >
              <span>
                {forced.why.kind === "session"
                  ? t("sessionEnded")
                  : t("switched", { platform: forced.why.platform })}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  dirty.current.clear();
                  forced.go();
                }}
              >
                {forced.why.kind === "session"
                  ? te("signInAgain")
                  : t("goTo", { platform: forced.why.platform })}
              </Button>
            </div>,
            document.body,
          )
        : null}
      {children}
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (open) return;
          setPending(null);
          // Stay after Back: catch the next Back too.
          if (dirty.current.size) hold();
        }}
        title={t("title")}
        cancelLabel={t("stay")}
        confirmLabel={t("leave")}
        onConfirm={() => {
          const go = pending;
          // Leave drops the changes, so nothing asks again on the way out.
          if (!discarding.current) dirty.current.clear();
          setPending(null);
          go?.();
        }}
      />
    </UnsavedContext.Provider>
  );
}

/** Registers unsaved changes while `dirty` holds, so leaving the page asks first. */
export function useUnsavedChanges(dirty: boolean) {
  const id = useId();
  const ctx = useContext(UnsavedContext);
  useEffect(() => {
    ctx?.setDirty(id, dirty);
    return () => ctx?.setDirty(id, false);
  }, [ctx, id, dirty]);
}

/** Waits until the history holds no extra entry for changes just saved or discarded. */
export function useHistorySettled(): () => Promise<void> {
  return useContext(UnsavedContext)?.settled ?? (() => Promise.resolve());
}

/** Runs a navigation at once, or after "Leave without saving?" when the page holds unsaved changes. */
export function useLeaveGuard(): (go: () => void, opts?: { discard?: boolean }) => void {
  return useContext(UnsavedContext)?.guard ?? ((go) => go());
}
