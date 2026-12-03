/**
 * A small reader for the one TOML file this screen needs (ops/collections/collections.toml):
 * comments, `[[collection]]` tables, `key = value` lines where a value is a string, a whole number
 * or a one-line list of strings. It refuses anything else with the line number, so a change to the
 * file that this reader cannot read stops the console instead of loading half a rule.
 */
export type TomlValue = string | number | string[];
export type TomlTable = Record<string, TomlValue>;

export class TomlError extends Error {
  constructor(line: number, message: string) {
    super(`collections.toml line ${line}: ${message}`);
  }
}

function readString(text: string, from: number, line: number): { value: string; end: number } {
  // `from` is the index of the opening quote.
  let out = "";
  let i = from + 1;
  while (i < text.length) {
    const ch = text[i]!;
    if (ch === "\\") {
      const next = text[i + 1];
      if (next === '"' || next === "\\") out += next;
      else if (next === "n") out += "\n";
      else if (next === "t") out += "\t";
      else throw new TomlError(line, `unknown escape \\${next ?? ""}`);
      i += 2;
      continue;
    }
    if (ch === '"') return { value: out, end: i + 1 };
    out += ch;
    i++;
  }
  throw new TomlError(line, "a string is not closed");
}

function readValue(raw: string, line: number): TomlValue {
  const text = raw.trim();
  if (text.startsWith('"')) {
    const { value, end } = readString(text, 0, line);
    if (stripComment(text.slice(end)).trim() !== "") throw new TomlError(line, "text after a string");
    return value;
  }
  if (text.startsWith("[")) {
    const list: string[] = [];
    let i = 1;
    for (;;) {
      while (text[i] === " " || text[i] === "\t") i++;
      if (text[i] === "]") break;
      if (text[i] !== '"') throw new TomlError(line, "lists hold only strings");
      const { value, end } = readString(text, i, line);
      list.push(value);
      i = end;
      while (text[i] === " " || text[i] === "\t") i++;
      if (text[i] === ",") i++;
      else if (text[i] !== "]") throw new TomlError(line, "a list needs commas between strings and a closing ]");
    }
    if (stripComment(text.slice(i + 1)).trim() !== "") throw new TomlError(line, "text after a list");
    return list;
  }
  const bare = stripComment(text).trim();
  if (/^-?\d+$/.test(bare)) return Number(bare);
  throw new TomlError(line, `cannot read the value ${bare.slice(0, 30)}`);
}

/** Drops a trailing `# comment` that is not inside a string. */
function stripComment(text: string): string {
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "#") return text.slice(0, i);
  }
  return text;
}

/** Returns the tables of every `[[<name>]]` section, in file order. */
export function parseTomlTables(source: string, name: string): TomlTable[] {
  const tables: TomlTable[] = [];
  let current: TomlTable | null = null;
  source.split(/\r?\n/).forEach((rawLine, idx) => {
    const line = idx + 1;
    const trimmed = rawLine.trim();
    if (trimmed === "" || trimmed.startsWith("#")) return;
    const header = /^\[\[\s*([A-Za-z0-9_-]+)\s*\]\]\s*(#.*)?$/.exec(trimmed);
    if (header) {
      if (header[1] !== name) throw new TomlError(line, `only [[${name}]] sections are expected`);
      current = {};
      tables.push(current);
      return;
    }
    if (trimmed.startsWith("[")) throw new TomlError(line, `only [[${name}]] sections are expected`);
    const eq = /^([A-Za-z0-9_-]+)\s*=\s*(.*)$/.exec(trimmed);
    if (!eq) throw new TomlError(line, "expected key = value");
    if (!current) throw new TomlError(line, "a value before the first section");
    const key = eq[1]!;
    if (Object.hasOwn(current, key)) throw new TomlError(line, `${key} is set twice`);
    current[key] = readValue(eq[2]!, line);
  });
  return tables;
}
