/** In an own file: the card needs it at once, the rest only when somebody wants to see people. */

/** What a card can show: a button, people on the plan from the start, or nothing. */
export const PEOPLE_OPTIONS = ["button", "always", "hidden"] as const;
export type PeopleOption = (typeof PEOPLE_OPTIONS)[number];
