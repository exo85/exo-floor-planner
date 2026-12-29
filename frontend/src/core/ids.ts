/** Short ids like `w12`. Unique within one list, and stable: they are saved in the plan. */
export function idMaker(prefix: string, taken: Iterable<{ readonly id: string }>): () => string {
  const used = new Set<string>();
  for (const { id } of taken) used.add(id);
  let next = 1;
  return () => {
    while (used.has(`${prefix}${next}`)) next++;
    const id = `${prefix}${next}`;
    used.add(id);
    return id;
  };
}
