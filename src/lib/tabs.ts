// Tabs over static markup, with the keyboard behavior of the ARIA tabs pattern:
// one tab stop, arrows to move, and selection that follows focus.

export function getTabForKey(key: string, current: number, count: number): number | null {
  if (key === 'ArrowRight') return (current + 1) % count;
  if (key === 'ArrowLeft') return (current - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;

  return null;
}

export function bindTabs(root: Element): void {
  const tabs = [...root.querySelectorAll<HTMLElement>('[role="tab"]')];
  const panels = tabs.map((tab) =>
    root.querySelector<HTMLElement>(`#${tab.getAttribute('aria-controls')}`),
  );

  const select = (selected: number) => {
    tabs.forEach((tab, index) => {
      const active = index === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      const panel = panels[index];
      if (panel) panel.hidden = !active;
    });
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(index));
    tab.addEventListener('keydown', (event) => {
      const target = getTabForKey(event.key, index, tabs.length);
      if (target === null) return;

      event.preventDefault();
      select(target);
      tabs[target]!.focus();
    });
  });
}
