"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Award,
  BookOpen,
  FileChartColumn,
  GraduationCap,
  Home,
  IdCard,
  Megaphone,
  Plus,
  Settings,
  UserCog,
  Users,
  UsersRound,
} from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { EntityAvatar } from "@/components/sis/entity-avatar";
import { useIsLiveAdmin } from "@/components/sis/admin-mode";
import { useDebounced } from "@/hooks/use-debounced";
import { useLeaveGuard } from "@/components/sis/unsaved-changes";
import { useSession } from "@/hooks/use-session";
import { useSections } from "@/hooks/use-sections";
import { errorMessage, usePlatformUsersQuery } from "@/lib/sis/api";
import { displayName, roleOf } from "@/lib/sis/format";

const PaletteContext = createContext<{ open: () => void; close: () => void }>({
  open: () => {},
  close: () => {},
});

export function useCommandPalette() {
  return useContext(PaletteContext);
}

/** ⌘K: students and staff from the directory search, courses from the section list, plus navigation and "New …" actions. */
export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  // Focus goes back to what opened the palette (the sidebar's Search), not to the page.
  const opener = useRef<HTMLElement | null>(null);
  const open = useCallback(() => {
    const active = document.activeElement as HTMLElement | null;
    // Search in the phone sheet closes the sheet: focus comes back to the menu button (D-83).
    opener.current = active?.closest('[data-mobile="true"]')
      ? document.querySelector<HTMLElement>("[data-sidebar-toggle]")
      : active;
    setIsOpen(true);
  }, []);
  const close = useCallback(() => setIsOpen(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsOpen((v) => {
          if (!v) opener.current = document.activeElement as HTMLElement | null;
          return !v;
        });
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <PaletteContext.Provider value={{ open, close }}>
      {children}
      <CommandPalette open={isOpen} onOpenChange={setIsOpen} opener={opener} />
    </PaletteContext.Provider>
  );
}

function CommandPalette({
  open,
  onOpenChange,
  opener,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  opener: RefObject<HTMLElement | null>;
}) {
  const t = useTranslations("palette");
  const tn = useTranslations("nav");
  const tc = useTranslations("common");
  const router = useRouter();
  const { tenantKey, href, username } = useSession();
  const isLiveAdmin = useIsLiveAdmin();
  const [query, setQuery] = useState("");

  const q = useDebounced(query.trim(), 250);
  const { data, error, isFetching } = usePlatformUsersQuery(
    { platformKey: tenantKey, query: q, page_size: 8 },
    { skip: !open || !q || !isLiveAdmin },
  );
  // User mode is a member's view: only the person's own courses (D-04).
  const sections = useSections({ skip: !open, own: !isLiveAdmin });
  const people = q ? (data?.results ?? []) : [];
  const students = people.filter((p) => roleOf(p) === "student");
  const staff = people.filter((p) => roleOf(p) !== "student");
  const needle = q.toLowerCase();
  const matchedCourses = q
    ? sections.rows
        .map((r) => r.course)
        .filter((c) => c.name.toLowerCase().includes(needle) || c.id.toLowerCase().includes(needle))
        .slice(0, 6)
    : [];

  // Every close — Escape, a click outside, ⌘K or a pick — clears the text (D-86).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) setQuery("");
  }
  const guard = useLeaveGuard();
  const go = (path: string) => {
    onOpenChange(false);
    guard(() => router.push(href(path)));
  };

  // Commands narrow to what is typed, so Enter opens the typed page.
  const typed = query.trim().toLowerCase();
  const shows = (label: string) => label.toLowerCase().includes(typed);
  const starts = (label: string) => !!typed && label.toLowerCase().startsWith(typed);
  const creates = isLiveAdmin
    ? (
        [
          ["inviteStudent", "/students?invite=1"],
          ["inviteStaff", "/staff?invite=1"],
          ["importStudents", "/students?import=1"],
          ["newGroup", "/groups?new=1"],
          ["newEmail", "/messages"],
        ] as const
      ).filter(([key]) => shows(t(key)))
    : [];
  const rows = isLiveAdmin
    ? ([
        ["home", "", Home],
        ["students", "/students", Users],
        ["staff", "/staff", UserCog],
        ["courses", "/courses", BookOpen],
        ["groups", "/groups", UsersRound],
        ["grades", "/grades", GraduationCap],
        ["credentials", "/credentials", Award],
        ["reports", "/reports", FileChartColumn],
        ["messages", "/messages", Megaphone],
        ["setup", "/setup", Settings],
      ] as const)
    : ([
        ["home", "", Home],
        ["courses", "/courses", BookOpen],
        ["details", `/students/${encodeURIComponent(username)}`, IdCard],
      ] as const);
  const goTo = rows
    .filter(([id]) => shows(tn(id)))
    .sort((a, b) => Number(starts(tn(b[0]))) - Number(starts(tn(a[0]))));
  // A page whose name starts with the typed text comes first, so Enter opens it (D-05).
  const pageFirst = goTo.some(([id]) => starts(tn(id)));
  const goToGroup = goTo.length ? (
    <CommandGroup heading={t("goTo")}>
      {goTo.map(([id, path, Icon]) => (
        <CommandItem key={id} value={`go ${id}`} onSelect={() => go(path)}>
          <Icon className="size-4" /> {tn(id)}
        </CommandItem>
      ))}
    </CommandGroup>
  ) : null;

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={tc("search")}
      description={isLiveAdmin ? t("description") : t("descriptionMember")}
      className="top-4 sm:top-1/3"
      finalFocus={opener}
    >
      <Command shouldFilter={false} className="rounded-xl">
        <CommandInput
          autoFocus
          placeholder={isLiveAdmin ? t("placeholder") : t("placeholderMember")}
          value={query}
          onValueChange={setQuery}
        />
        {/* Outside the list: a listbox holds options and groups only. */}
        {q && error ? (
          <p role="alert" className="text-destructive px-3 py-2 text-xs">
            {errorMessage(error, tc("errorGeneric"))}
          </p>
        ) : null}
        <CommandList className="max-h-[50dvh] sm:max-h-[60vh]">
          {query.trim() === q && !isFetching ? <CommandEmpty>{t("noResults")}</CommandEmpty> : null}
          {pageFirst ? goToGroup : null}
          {students.length ? (
            <CommandGroup heading={tn("students")}>
              {students.map((p) => (
                <CommandItem
                  key={p.user_id}
                  value={`student-${p.user_id}`}
                  onSelect={() => go(`/students/${encodeURIComponent(p.username)}`)}
                >
                  <EntityAvatar name={displayName(p)} seed={p.username} size="sm" />
                  <span className="truncate">{displayName(p)}</span>
                  <span className="text-muted-foreground ml-auto truncate text-xs">{p.email}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {staff.length ? (
            <CommandGroup heading={tn("staff")}>
              {staff.map((p) => (
                <CommandItem
                  key={p.user_id}
                  value={`staff-${p.user_id}`}
                  onSelect={() => go(`/staff/${encodeURIComponent(p.username)}`)}
                >
                  <EntityAvatar name={displayName(p)} seed={p.username} size="sm" />
                  <span className="truncate">{displayName(p)}</span>
                  <span className="text-muted-foreground ml-auto truncate text-xs">{p.email}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {matchedCourses.length ? (
            <CommandGroup heading={tn("courses")}>
              {matchedCourses.map((c) => (
                <CommandItem
                  key={c.id}
                  value={`course-${c.id}`}
                  onSelect={() => go(`/courses/${encodeURIComponent(c.id)}`)}
                >
                  <EntityAvatar name={c.name} seed={c.id} kind="course" size="sm" />
                  <span className="truncate">{c.name}</span>
                  <span className="text-muted-foreground ml-auto truncate text-xs">{c.run}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {creates.length ? (
            <CommandGroup heading={tc("create")}>
              {creates.map(([key, path]) => (
                <CommandItem key={key} value={key} onSelect={() => go(path)}>
                  <Plus className="size-4" /> {t(key)}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {pageFirst ? null : goToGroup}
        </CommandList>
        <div className="text-muted-foreground hidden flex-wrap items-center gap-x-3 gap-y-1 border-t border-gray-100 px-3 py-2 text-[11px] sm:flex">
          <span>
            <kbd className="rounded border border-gray-200 bg-white px-1 font-sans">↑</kbd>
            <kbd className="ml-0.5 rounded border border-gray-200 bg-white px-1 font-sans">
              ↓
            </kbd>{" "}
            {t("toNavigate")}
          </span>
          <span>
            <kbd className="rounded border border-gray-200 bg-white px-1 font-sans">↵</kbd>{" "}
            {t("toOpen")}
          </span>
          <span>
            <kbd className="rounded border border-gray-200 bg-white px-1 font-sans">esc</kbd>{" "}
            {t("toClose")}
          </span>
        </div>
      </Command>
    </CommandDialog>
  );
}
