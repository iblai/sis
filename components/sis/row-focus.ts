/**
 * After a row's own Remove, with no dialog: focus the same control on the next row, else the
 * previous one, else the list's heading (A11Y-03, D-116). `scope` holds the rows; the heading is
 * its section's `h2`.
 */
export function focusAfterRemove(scope: HTMLElement | null, selector: string, index: number) {
  requestAnimationFrame(() => {
    const controls = scope?.querySelectorAll<HTMLElement>(selector);
    const heading = scope?.closest("section")?.querySelector<HTMLElement>("h2");
    const target = controls?.[index] ?? controls?.[index - 1] ?? heading;
    if (target && target === heading) target.tabIndex = -1;
    target?.focus();
  });
}
