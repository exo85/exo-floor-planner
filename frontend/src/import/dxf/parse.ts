/**
 * Reads the structure of a DXF file: pairs of a number (what it is) and a value.
 * Only knows what a floor plan needs, and keeps going when something is odd.
 */
import { ImportError } from "../files.ts";

/** Values of an entity by group code. Codes can repeat, for example for corners. */
export interface Entity {
  readonly type: string;
  readonly codes: readonly number[];
  readonly values: readonly string[];
  /** Corners of an old POLYLINE, texts that belong to a block. */
  readonly children: Entity[];
}

export interface Block {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly entities: readonly Entity[];
}

export interface DxfLayer {
  readonly name: string;
  /** Switched off or frozen in the CAD program. */
  readonly hidden: boolean;
  readonly color: number;
}

export interface DxfFile {
  readonly units: number | undefined;
  readonly layers: readonly DxfLayer[];
  readonly blocks: ReadonlyMap<string, Block>;
  readonly entities: readonly Entity[];
}

export const text = (e: Entity, code: number): string | undefined => {
  const i = e.codes.indexOf(code);
  return i < 0 ? undefined : e.values[i];
};
export const num = (e: Entity, code: number, fallback = 0): number => {
  const value = Number.parseFloat(text(e, code) ?? "");
  return Number.isFinite(value) ? value : fallback;
};

/** Stops now and then, so that a cancel button works and a broken file can not hang. */
export type Tick = (done: number) => void;

export function parseDxf(source: string, tick: Tick = () => undefined): DxfFile {
  const layers: DxfLayer[] = [];
  const blocks = new Map<string, Block>();
  const entities: Entity[] = [];
  let units: number | undefined;

  let position = 0;
  const length = source.length;
  const line = (): string | null => {
    if (position >= length) return null;
    let end = source.indexOf("\n", position);
    if (end < 0) end = length;
    const value = source.slice(position, source[end - 1] === "\r" ? end - 1 : end);
    position = end + 1;
    return value;
  };

  let code = 0;
  let value = "";
  let pairs = 0;
  /** Moves to the next pair. False at the end of the file. */
  const next = (): boolean => {
    const first = line();
    const second = line();
    if (first === null || second === null) return false;
    code = Number.parseInt(first, 10);
    value = second;
    if (Number.isNaN(code)) throw new ImportError("error_damaged");
    if (++pairs % 50_000 === 0) tick(position / length);
    return true;
  };

  /** Reads one entity. Afterwards the pair after it is the current one. */
  const entity = (): Entity => {
    const type = value.trim();
    const codes: number[] = [];
    const values: string[] = [];
    let inside = next();
    // oxlint-disable-next-line no-unmodified-loop-condition -- `next` changes it
    while (inside && code !== 0) {
      codes.push(code);
      values.push(value);
      inside = next();
    }
    return { type, codes, values, children: [] };
  };

  const addEntity = (list: Entity[], e: Entity): void => {
    const last = list[list.length - 1];
    const open = last?.type === "POLYLINE" || last?.type === "INSERT";
    if (open && (e.type === "VERTEX" || e.type === "ATTRIB")) last.children.push(e);
    else if (e.type !== "SEQEND") list.push(e);
  };

  let ended = false;
  let section = "";
  let block: { name: string; x: number; y: number; entities: Entity[] } | null = null;
  let more = next();
  while (more) {
    if (code !== 0) {
      if (section === "HEADER" && code === 9 && value.trim() === "$INSUNITS") {
        more = next();
        units = Number.parseInt(value, 10);
      } else more = next();
      continue;
    }
    const name = value.trim();
    if (name === "SECTION") {
      more = next();
      section = value.trim();
      more = next();
    } else if (name === "ENDSEC") {
      section = "";
      more = next();
    } else if (name === "EOF") {
      ended = true;
      break;
    } else {
      const e = entity();
      more = code === 0;
      if (section === "TABLES" && e.type === "LAYER") {
        const color = num(e, 62, 7);
        layers.push({
          name: text(e, 2) ?? "",
          hidden: color < 0 || (num(e, 70) & 1) === 1,
          color: Math.abs(color),
        });
      } else if (section === "BLOCKS") {
        if (e.type === "BLOCK") {
          block = { name: text(e, 2) ?? "", x: num(e, 10), y: num(e, 20), entities: [] };
        } else if (e.type === "ENDBLK") {
          if (block) blocks.set(block.name.toLowerCase(), block);
          block = null;
        } else if (block) addEntity(block.entities, e);
      } else if (section === "ENTITIES") addEntity(entities, e);
      // After the last entity of a file that stops in the middle, `next` has failed.
      if (position >= length && !more) break;
    }
  }
  // A file that was cut off has no end. What is there can still be useless, so say it.
  if (!ended && section !== "") throw new ImportError("error_damaged");
  if (entities.length === 0) throw new ImportError("error_empty");
  return { units: Number.isNaN(units) ? undefined : units, layers, blocks, entities };
}
