/**
 * A small reader for XML from files that nobody checked. It knows elements and attributes, and
 * leaves out all texts. It refuses entities of its own, which can make a file endless.
 */
export interface XmlElement {
  readonly name: string;
  readonly attributes: Readonly<Record<string, string>>;
  readonly children: readonly XmlElement[];
}

const DEEPEST = 100;
const NAMED: Readonly<Record<string, string>> = {
  lt: "<",
  gt: ">",
  amp: "&",
  quot: '"',
  apos: "'",
};

const decode = (text: string): string =>
  text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]{2,4}));/gi, (all, hex, decimal, name) => {
    if (name) return NAMED[name as string] ?? (all as string);
    const code = hex ? parseInt(hex as string, 16) : Number(decimal);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });

const TAG =
  /<(\/?)([\p{L}_][\p{L}\p{N}_.:-]*)((?:\s+[^\s=<>/"']+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/uy;
const ATTRIBUTE = /([^\s=<>/"']+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

export function readXml(text: string): XmlElement {
  const broken = (): Error => new Error("This is not a complete XML file");
  type Open = { name: string; attributes: Record<string, string>; children: XmlElement[] };
  const path: Open[] = [];
  let root: XmlElement | null = null;
  /** Skips a part that begins at `at`. */
  const after = (at: number, end: string): number => {
    const stop = text.indexOf(end, at);
    if (stop < 0) throw broken();
    return stop + end.length;
  };
  let at = text.indexOf("<");
  while (at >= 0) {
    if (text.startsWith("<!--", at)) at = after(at + 4, "-->");
    else if (text.startsWith("<![CDATA[", at)) at = after(at, "]]>");
    else if (text.startsWith("<?", at)) at = after(at, "?>");
    else {
      TAG.lastIndex = at;
      const tag = TAG.exec(text);
      if (!tag) throw broken();
      const [all, closes, name, attributes, isEmpty] = tag;
      at += all.length;
      if (closes) {
        if (path.pop()?.name !== name || attributes || isEmpty) throw broken();
      } else {
        if ((root && path.length === 0) || path.length >= DEEPEST) throw broken();
        const element: Open = { name: name!, attributes: Object.create(null), children: [] };
        for (const [, key, double, single] of attributes!.matchAll(ATTRIBUTE)) {
          element.attributes[key!] = decode(double ?? single ?? "");
        }
        root ??= element;
        path[path.length - 1]?.children.push(element);
        if (!isEmpty) path.push(element);
      }
    }
    at = text.indexOf("<", at);
  }
  if (!root || path.length > 0) throw broken();
  return root;
}
