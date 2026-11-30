"use client";

import { useId, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { CircleHelp } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * A muted question-mark next to a label or a stat title that explains the
 * concept behind it. Keep the copy to one short sentence — anything longer
 * belongs in the page description. A click or a tap toggles it (touch has no hover).
 */
export function InfoTip({
  children,
  label,
  side = "top",
  className,
}: {
  children: ReactNode;
  /** Accessible name of the trigger — the tooltip text is the description. */
  label?: string;
  side?: "top" | "bottom" | "left" | "right";
  className?: string;
}) {
  const t = useTranslations("fields");
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger
          aria-label={label ?? t("whatIsThis")}
          aria-describedby={id}
          closeOnClick={false}
          onClick={() => setOpen((o) => !o)}
          className={cn(
            // A 24 px target that takes the icon's 14 px in the line.
            "text-muted-foreground/60 hover:text-muted-foreground -m-[5px] inline-flex shrink-0 cursor-help items-center p-[5px] align-middle transition-colors",
            className,
          )}
        >
          <CircleHelp className="size-3.5" strokeWidth={1.75} aria-hidden />
        </TooltipTrigger>
        <TooltipContent side={side}>{children}</TooltipContent>
      </Tooltip>
      {/* Read as the button's description; `hidden` keeps it out of a label's name. */}
      <span id={id} hidden>
        {children}
      </span>
    </>
  );
}
