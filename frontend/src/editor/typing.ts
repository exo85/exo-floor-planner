/**
 * Fields that only count when one is done with them, because half a number means something else.
 * Until then, what is typed has to survive that the editor draws itself again, which happens
 * whenever a device changes. And it has to count when somebody saves without leaving the field.
 */
import { noChange } from "lit";
import { isSingleExpression, setCommittedValue } from "lit/directive-helpers.js";
import { Directive, directive, type AttributePart } from "lit/directive.js";

const typing = new WeakSet<EventTarget>();

export const isTyping = (element: EventTarget | null | undefined): boolean =>
  element !== null && element !== undefined && typing.has(element);

export const startTyping = (event: Event): void => void typing.add(event.target!);
export const stopTyping = (event: Event): void => void typing.delete(event.target!);

/** The field that has the focus, also inside of other elements. */
function focused(): Element | null {
  let element = document.activeElement;
  while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
  return element;
}

/** Takes over what is typed right now. The field keeps the focus. */
export function finishTyping(): void {
  const field = focused();
  if (isTyping(field)) field!.dispatchEvent(new Event("change", { bubbles: true }));
}

class Typed extends Directive {
  render(value: string): string {
    return value;
  }

  override update(part: AttributePart, [value]: [string]): unknown {
    const field = part.element as HTMLInputElement;
    if (!isSingleExpression(part) || typing.has(field) || field.value === value) return noChange;
    // Also when it is the same as the last time: somebody may have typed something else.
    setCommittedValue(part);
    return value;
  }
}

/** For `.value`: as `live`, but not while somebody types. */
export const typed = directive(Typed);
