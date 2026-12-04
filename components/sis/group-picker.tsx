"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** A combobox over the platform's groups: type to search by name. */
export function GroupPicker({
  id,
  value,
  onChange,
  groups,
  placeholder,
  "aria-label": ariaLabel,
}: {
  id?: string;
  /** The picked group's id, `""` for none. */
  value: string;
  onChange: (groupId: string) => void;
  groups: { id: number; name: string }[];
  placeholder: string;
  "aria-label"?: string;
}) {
  const t = useTranslations("groups");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = groups.find((g) => String(g.id) === value);
  const q = query.trim().toLowerCase();
  const results = q ? groups.filter((g) => g.name.toLowerCase().includes(q)) : groups;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            variant="outline"
            aria-expanded={open}
            aria-label={ariaLabel}
            className="w-full justify-between font-normal"
          />
        }
      >
        <span
          className={cn("min-w-0 flex-1 truncate text-left", !selected && "text-muted-foreground")}
        >
          {selected ? selected.name : placeholder}
        </span>
        <ChevronsUpDown className="text-muted-foreground size-3.5" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) min-w-72 p-0">
        <Command shouldFilter={false}>
          <CommandInput
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={t("searchPlaceholder")}
          />
          <CommandList>
            {results.length === 0 ? (
              // Outside CommandEmpty: cmdk shows that only while no row is mounted.
              <p className="text-muted-foreground px-3 py-6 text-center text-sm">
                {t("empty.noMatch")}
              </p>
            ) : (
              <CommandGroup>
                {results.map((g) => (
                  <CommandItem
                    key={g.id}
                    value={String(g.id)}
                    onSelect={() => {
                      onChange(String(g.id));
                      setOpen(false);
                      setQuery("");
                    }}
                    className="gap-2"
                  >
                    <span className="min-w-0 flex-1 truncate">{g.name}</span>
                    {String(g.id) === value ? <Check className="size-4 text-[#0058cc]" /> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
