"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import { LoadingScreen } from "@/components/loading-screen";
import { createLoadGate, type LoadGate } from "@/lib/sis/gate";
import { cn } from "@/lib/utils";

const GateContext = createContext<LoadGate | null>(null);

/**
 * The loading screen until the page and every `useGateLoading` beneath it have
 * loaded, then never again (AGENTS.md rule 11). The children render invisibly
 * meanwhile, so every query fires at once; `inline` is the tab-panel variant.
 */
export function PageGate({
  loading = false,
  inline = false,
  children,
}: {
  /** The first-load flags of the queries the gating component issues itself. */
  loading?: boolean;
  /** Sized to a tab panel instead of the page. */
  inline?: boolean;
  children: ReactNode;
}) {
  const [gate] = useState(createLoadGate);
  const ready = useSyncExternalStore(gate.subscribe, gate.isReady, gate.isReady);
  useGateLoading(!ready);
  // After the children's layout effects, which report first.
  useLayoutEffect(() => gate.own(loading), [gate, loading]);
  const box = useRef<HTMLDivElement>(null);
  const centre = useVisibleCentre(box, !ready);
  return (
    <GateContext.Provider value={gate}>
      <div
        ref={box}
        data-page-gate={ready ? "ready" : "loading"}
        data-inline={inline || undefined}
        className={cn("relative", inline ? !ready && "min-h-48" : "flex min-h-0 flex-1 flex-col")}
      >
        <div className={cn(!inline && "flex min-h-0 flex-1 flex-col", !ready && "invisible")}>
          {children}
        </div>
        {ready ? null : (
          <div className="absolute inset-0 z-10 bg-white">
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={centre ? { left: centre.x, top: centre.y } : { left: "50%", top: "50%" }}
            >
              <LoadingScreen className="min-h-0 w-auto bg-transparent" />
            </div>
          </div>
        )}
      </div>
    </GateContext.Provider>
  );
}

/**
 * The middle of the part of `box` on screen below the top bar, relative to the box; the box's own
 * middle when none of it is on screen (X-03, D-91).
 */
function useVisibleCentre(box: RefObject<HTMLDivElement | null>, active: boolean) {
  const [centre, setCentre] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    if (!active) return;
    const measure = () => {
      const el = box.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const bar = document.querySelector("[data-top-bar]")?.getBoundingClientRect().bottom ?? 0;
      const top = Math.max(r.top, bar, 0);
      const bottom = Math.min(r.bottom, window.innerHeight);
      const left = Math.max(r.left, 0);
      const right = Math.min(r.right, window.innerWidth);
      const next =
        bottom > top && right > left
          ? { x: (left + right) / 2 - r.left, y: (top + bottom) / 2 - r.top }
          : { x: r.width / 2, y: r.height / 2 };
      setCentre((c) => (c && c.x === next.x && c.y === next.y ? c : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (box.current) observer.observe(box.current);
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [box, active]);
  return centre;
}

const noSubscribe = () => () => {};
const always = () => true;

/** Its children once the nearest `PageGate` has shown the page: a dialog the address opens waits for it (FR-020). */
export function OnceShown({ children }: { children: ReactNode }) {
  const gate = useContext(GateContext);
  const ready = useSyncExternalStore(
    gate?.subscribe ?? noSubscribe,
    gate?.isReady ?? always,
    gate?.isReady ?? always,
  );
  return ready ? children : null;
}

/** Reports a query's first-load flag to the nearest `PageGate`. */
export function useGateLoading(loading: boolean) {
  const gate = useContext(GateContext);
  const [id] = useState(() => Symbol("gate"));
  useLayoutEffect(() => {
    if (!gate) return;
    gate.report(id, loading);
    return () => gate.report(id, false);
  }, [gate, id, loading]);
}
