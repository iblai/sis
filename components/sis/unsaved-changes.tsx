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
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/sis/confirm-dialog";
import { holdForcedLeave, type ForcedLeave } from "@/lib/iblai/forced-leave";

interface UnsavedChanges {
  /** Mark one source of unsaved changes, by id. */
  setDirty: (id: string, dirty: boolean) => void;
  /** Run `go` at once, or after "Leave without saving?" when the page holds unsaved changes. */
  guard: (go: () => void) => void;
}

const UnsavedContext = createContext<UnsavedChanges | null>(null);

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

  const setDirty = useCallback((id: string, on: boolean) => {
    if (on) dirty.current.add(id);
    else dirty.current.delete(id);
  }, []);
  const guard = useCallback((go: () => void) => {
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
      setPending(() => () => router.push(`${url.pathname}${url.search}${url.hash}`));
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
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
  // Meanwhile the page is read-only: what was typed can be copied, nothing can be sent.
  useEffect(() => {
    if (!forced) return;
    const main = document.getElementById("main-content");
    main
      ?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")
      .forEach((field) => (field.readOnly = true));
    const block = (e: Event) => {
      const target = e.target as Element | null;
      if (!main?.contains(target)) return;
      if (e.type === "submit" || target?.closest("button, a, select, label, [role]")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener("click", block, true);
    document.addEventListener("submit", block, true);
    return () => {
      document.removeEventListener("click", block, true);
      document.removeEventListener("submit", block, true);
    };
  }, [forced]);

  const value = useMemo(() => ({ setDirty, guard }), [setDirty, guard]);
  return (
    <UnsavedContext.Provider value={value}>
      {forced ? (
        <div
          role="alert"
          className="fixed inset-x-0 top-0 z-50 flex flex-wrap items-center justify-center gap-3 border-b border-gray-200 bg-gray-50 px-4 py-2 text-sm text-gray-900"
        >
          <span>
            {forced.why.kind === "session"
              ? t("sessionEnded")
              : t("switched", { platform: forced.why.platform })}
          </span>
          <Button
            size="sm"
            variant="outline"
            autoFocus
            onClick={() => {
              dirty.current.clear();
              forced.go();
            }}
          >
            {forced.why.kind === "session"
              ? te("signInAgain")
              : t("goTo", { platform: forced.why.platform })}
          </Button>
        </div>
      ) : null}
      {children}
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => (open ? null : setPending(null))}
        title={t("title")}
        cancelLabel={t("stay")}
        confirmLabel={t("leave")}
        onConfirm={() => {
          const go = pending;
          // Leave drops the changes, so nothing asks again on the way out.
          dirty.current.clear();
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

/** Runs a navigation at once, or after "Leave without saving?" when the page holds unsaved changes. */
export function useLeaveGuard(): (go: () => void) => void {
  return useContext(UnsavedContext)?.guard ?? ((go) => go());
}
