/** The bar on top of the demo page: what to show, the theme, and a fresh start. */

export type DemoPage = "card" | "editor" | "empty";

const PAGES: readonly (readonly [DemoPage, string])[] = [
  ["editor", "Editor"],
  ["card", "Dashboard card"],
  ["empty", "Draw your own"],
];

export function renderBar(
  bar: HTMLElement,
  options: {
    page: DemoPage;
    dark: boolean;
    show: (page: DemoPage) => void;
    setDark: (dark: boolean) => void;
    reset: () => void;
  },
): void {
  const button = (label: string, pressed: boolean | null, click: () => void): HTMLElement => {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    if (pressed !== null) element.setAttribute("aria-pressed", String(pressed));
    element.addEventListener("click", click);
    return element;
  };
  const note = document.createElement("span");
  note.textContent = "Demo with an invented house. Nothing leaves your browser.";
  bar.hidden = false;
  bar.replaceChildren(
    ...PAGES.map(([page, label]) => button(label, page === options.page, () => options.show(page))),
    note,
    button(options.dark ? "Light" : "Dark", null, () => options.setDark(!options.dark)),
    button("Start over", null, options.reset),
  );
}
