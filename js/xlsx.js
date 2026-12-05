const { TextDecoder: Decoder } = globalThis;
export const MAX_FILE = 15 * 1024 * 1024;
const MAX_ENTRY = 50 * 1024 * 1024;
const MAX_UNPACKED = 200 * 1024 * 1024;
const MAX_ROWS = 20000;
const MAX_COLS = 256;
const OLE = [0xd0, 0xcf, 0x11, 0xe0];
const OLD_EXT = /\.(xls|xlsb|numbers|ods|ots)$/i;
const TEXT_EXT = /\.(csv|tsv|txt)$/i;

const MESSAGES = {
  format: 'Ce fichier ne peut pas être lu. Choisissez un tableau Excel (.xlsx) ou un fichier .csv.',
  old: 'Ce type de tableau n\'est pas pris en charge. Ouvrez-le dans Excel ou Numbers, enregistrez-le au format Excel (.xlsx), puis réessayez.',
  size: 'Ce fichier est trop gros (plus de 15 Mo).',
  empty: 'Ce fichier ne contient aucune case remplie.',
};

export class SheetFileError extends Error {
  constructor(kind) {
    super(MESSAGES[kind] ?? MESSAGES.format);
    this.name = 'SheetFileError';
    this.kind = kind;
  }
}

const formatError = () => new SheetFileError('format');
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const u16 = (b, i) => b[i] | (b[i + 1] << 8);
const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

function findDirectoryEnd(bytes) {
  const stop = Math.max(0, bytes.length - 22 - 0xffff);
  for (let i = bytes.length - 22; i >= stop; i--) if (u32(bytes, i) === 0x06054b50) return i;
  throw formatError();
}

function entryData(bytes, local, packed) {
  if (local + 30 > bytes.length || u32(bytes, local) !== 0x04034b50) throw formatError();
  const start = local + 30 + u16(bytes, local + 26) + u16(bytes, local + 28);
  if (start + packed > bytes.length) throw formatError();
  return bytes.subarray(start, start + packed);
}

export function readZip(bytes) {
  const end = findDirectoryEnd(bytes);
  const count = u16(bytes, end + 10), dirSize = u32(bytes, end + 12), dirStart = u32(bytes, end + 16);
  if (dirStart + dirSize > end) throw formatError();
  const names = new Decoder();
  const entries = new Map();
  let p = dirStart;
  for (let n = 0; n < count; n++) {
    if (p + 46 > end || u32(bytes, p) !== 0x02014b50) throw formatError();
    const flags = u16(bytes, p + 8), method = u16(bytes, p + 10), packed = u32(bytes, p + 20), size = u32(bytes, p + 24);
    const nameEnd = p + 46 + u16(bytes, p + 28);
    if (nameEnd > end || size > MAX_ENTRY || flags & 1) throw formatError();
    entries.set(names.decode(bytes.subarray(p + 46, nameEnd)), { method, size, data: entryData(bytes, u32(bytes, p + 42), packed) });
    p = nameEnd + u16(bytes, p + 30) + u16(bytes, p + 32);
  }
  return entries;
}

async function unpack(entry, inflate) {
  if (entry.method === 0) return entry.data.subarray(0, entry.size);
  if (entry.method !== 8) throw formatError();
  const out = await inflate(entry.data, entry.size);
  if (typeof out?.length !== 'number' || out.length > entry.size) throw formatError();
  return out;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' };

function codePoint(n) {
  return n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : '';
}

function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (all, e) => {
    if (e[0] !== '#') return hasOwn(ENTITIES, e) ? ENTITIES[e] : all;
    return codePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  });
}

const unescapeOoxml = (s) => s.replace(/_x([0-9a-f]{4})_/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));

const TAGS = {
  row: () => [/<(?:[\w.-]+:)?row(?=[\s/>])([^<>]*)>/g, /<\/(?:[\w.-]+:)?row\s*>/g],
  c: () => [/<(?:[\w.-]+:)?c(?=[\s/>])([^<>]*)>/g, /<\/(?:[\w.-]+:)?c\s*>/g],
  v: () => [/<(?:[\w.-]+:)?v(?=[\s/>])([^<>]*)>/g, /<\/(?:[\w.-]+:)?v\s*>/g],
  is: () => [/<(?:[\w.-]+:)?is(?=[\s/>])([^<>]*)>/g, /<\/(?:[\w.-]+:)?is\s*>/g],
  t: () => [/<(?:[\w.-]+:)?t(?=[\s/>])([^<>]*)>/g, /<\/(?:[\w.-]+:)?t\s*>/g],
  rPh: () => [/<(?:[\w.-]+:)?rPh(?=[\s/>])([^<>]*)>/g, /<\/(?:[\w.-]+:)?rPh\s*>/g],
  si: () => [/<(?:[\w.-]+:)?si(?=[\s/>])([^<>]*)>/g, /<\/(?:[\w.-]+:)?si\s*>/g],
  sheet: () => [/<(?:[\w.-]+:)?sheet(?=[\s/>])([^<>]*)>/g, /<\/(?:[\w.-]+:)?sheet\s*>/g],
  Relationship: () => [/<(?:[\w.-]+:)?Relationship(?=[\s/>])([^<>]*)>/g, /<\/(?:[\w.-]+:)?Relationship\s*>/g],
};

function* elements(xml, tag) {
  const [open, close] = TAGS[tag]();
  for (let m = open.exec(xml); m; m = open.exec(xml)) {
    const head = m[1];
    if (head.endsWith('/')) {
      yield { attrs: head.slice(0, -1), body: '', start: m.index, end: open.lastIndex };
      continue;
    }
    close.lastIndex = open.lastIndex;
    const c = close.exec(xml);
    if (!c) return;
    yield { attrs: head, body: xml.slice(open.lastIndex, c.index), start: m.index, end: close.lastIndex };
    open.lastIndex = close.lastIndex;
  }
}

const first = (xml, tag) => elements(xml, tag).next().value;

function attributes(head) {
  const out = {};
  for (const m of head.matchAll(/([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1].replace(/^[\w.-]+:/, '')] = decode(m[2] ?? m[3]);
  return out;
}

function without(xml, tag) {
  let out = '', at = 0;
  for (const e of elements(xml, tag)) { out += xml.slice(at, e.start); at = e.end; }
  return out + xml.slice(at);
}

function richText(xml) {
  let out = '';
  for (const t of elements(without(xml, 'rPh'), 't')) out += decode(t.body);
  return unescapeOoxml(out);
}

function columnIndex(ref) {
  const m = /^\$?([A-Z]{1,3})/i.exec(ref ?? '');
  if (!m) return -1;
  let n = 0;
  for (const ch of m[1].toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

function numberText(raw) {
  if (!/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(raw)) return raw;
  return String(Number(Number(raw).toPrecision(15)));
}

function cellValue(type, body, shared) {
  if (type === 'inlineStr') {
    const is = first(body, 'is');
    return is ? richText(is.body) : '';
  }
  const v = first(body, 'v');
  const raw = v ? decode(v.body).trim() : '';
  if (type === 's') return shared[parseInt(raw, 10)] ?? '';
  if (type === 'e') return '';
  if (type === 'str' || type === 'b' || type === 'd') return unescapeOoxml(raw);
  return numberText(raw);
}

function rowCells(body, shared) {
  const cells = [];
  let next = 0;
  for (const c of elements(body, 'c')) {
    const a = attributes(c.attrs);
    const col = a.r ? columnIndex(a.r) : next;
    const at = col < 0 ? next : col;
    if (at >= MAX_COLS) continue;
    cells[at] = cellValue(a.t, c.body, shared);
    next = at + 1;
  }
  return cells;
}

function sheetRows(xml, shared) {
  const rows = [];
  let next = 0;
  for (const row of elements(xml, 'row')) {
    const r = attributes(row.attrs).r;
    const at = /^[1-9]\d*$/.test(r ?? '') ? Number(r) - 1 : next;
    if (at >= MAX_ROWS) break;
    rows[at] = rowCells(row.body, shared);
    next = at + 1;
  }
  return rows;
}

function resolvePath(base, target) {
  const out = [];
  for (const part of (target.startsWith('/') ? target : base + target).split('/')) {
    if (part === '..') out.pop();
    else if (part && part !== '.') out.push(part);
  }
  return out.join('/');
}

function relationships(xml, base) {
  if (!xml) return [];
  return [...elements(xml, 'Relationship')].map((e) => attributes(e.attrs))
    .filter((a) => a.Target && a.TargetMode !== 'External')
    .map((a) => ({ id: a.Id, type: a.Type ?? '', target: resolvePath(base, a.Target) }));
}

const zipKey = (path) => path.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();

function xmlText(bytes) {
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
  return new Decoder(utf16 ? 'utf-16le' : 'utf-8').decode(bytes);
}

async function readXlsx(bytes, inflate) {
  const index = new Map([...readZip(bytes)].map(([name, entry]) => [zipKey(name), entry]));
  let unpacked = 0;
  const text = async (path) => {
    const entry = index.get(zipKey(path));
    if (!entry) return null;
    unpacked += entry.size;
    if (unpacked > MAX_UNPACKED) throw formatError();
    return xmlText(await unpack(entry, inflate));
  };
  const bookPath = relationships(await text('_rels/.rels'), '').find((r) => r.type.endsWith('/officeDocument'))?.target || 'xl/workbook.xml';
  const book = await text(bookPath);
  if (book === null) throw formatError();
  const dir = bookPath.replace(/[^/]*$/, '');
  const links = relationships(await text(`${dir}_rels/${bookPath.slice(dir.length)}.rels`), dir);
  const sharedXml = await text(links.find((r) => r.type.endsWith('/sharedStrings'))?.target || `${dir}sharedStrings.xml`);
  const shared = sharedXml ? [...elements(sharedXml, 'si')].map((si) => richText(si.body)) : [];
  const sheets = [];
  for (const [i, s] of [...elements(book, 'sheet')].entries()) {
    const a = attributes(s.attrs);
    const target = links.find((r) => r.id === a.id)?.target;
    const xml = target ? await text(target) : null;
    if (xml) sheets.push({ name: a.name?.trim() || `Feuille ${i + 1}`, hidden: a.state === 'hidden' || a.state === 'veryHidden', rows: sheetRows(xml, shared) });
  }
  return sheets;
}

function delimiter(text) {
  const count = { ';': 0, ',': 0, '\t': 0 };
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === '\n' || ch === '\r')) break;
    else if (!quoted && hasOwn(count, ch)) count[ch]++;
  }
  return ['\t', ','].reduce((best, c) => (count[c] > count[best] ? c : best), ';');
}

export function parseCsv(text, maxRows = Infinity) {
  const s = String(text ?? '').replace(/^﻿/, '');
  const sep = delimiter(s);
  const rows = [];
  let row = [], cell = '', quoted = false, fresh = true, i = 0;
  while (i < s.length && rows.length < maxRows) {
    const ch = s[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (s[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
      i++;
    } else if (ch === '"' && fresh) {
      quoted = true; fresh = false; i++;
    } else if (ch === sep) {
      row.push(cell); cell = ''; fresh = true; i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell); rows.push(row);
      row = []; cell = ''; fresh = true;
      i += ch === '\r' && s[i + 1] === '\n' ? 2 : 1;
    } else {
      cell += ch; fresh = false; i++;
    }
  }
  if ((row.length || cell !== '') && rows.length < maxRows) { row.push(cell); rows.push(row); }
  return rows;
}

export function decodeCsv(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new Decoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new Decoder('utf-16be').decode(bytes);
  try {
    return new Decoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new Decoder('windows-1252').decode(bytes);
  }
}

function tidy(rows) {
  const clean = [];
  let width = 0, last = -1;
  for (let i = 0; i < Math.min(rows.length, MAX_ROWS); i++) {
    const src = rows[i] ?? [];
    const row = [];
    for (let j = 0; j < Math.min(src.length, MAX_COLS); j++) {
      row[j] = String(src[j] ?? '').trim();
      if (row[j]) { width = Math.max(width, j + 1); last = i; }
    }
    clean.push(row);
  }
  return clean.slice(0, last + 1).map((row) => Array.from({ length: width }, (_, j) => row[j] ?? ''));
}

const startsWith = (bytes, sig) => sig.every((b, i) => bytes[i] === b);

async function asSheetError(read) {
  try {
    return await read();
  } catch (e) {
    throw e instanceof SheetFileError ? e : formatError();
  }
}

function readText(bytes, name) {
  return [{ name: name.replace(TEXT_EXT, '').trim() || 'Feuille 1', text: true, rows: parseCsv(decodeCsv(bytes), MAX_ROWS) }];
}

export async function readSpreadsheet(bytes, name, inflate) {
  const data = bytes, file = String(name ?? '').split(/[\\/]/).pop();
  if (data.length > MAX_FILE) throw new SheetFileError('size');
  if (startsWith(data, OLE) || OLD_EXT.test(file)) throw new SheetFileError('old');
  let sheets;
  if (startsWith(data, [0x50, 0x4b, 0x03, 0x04]) || startsWith(data, [0x50, 0x4b, 0x05, 0x06])) sheets = await asSheetError(() => readXlsx(data, inflate));
  else if (TEXT_EXT.test(file)) sheets = await asSheetError(() => readText(data, file));
  else throw formatError();
  const filled = sheets.map((s) => ({ ...s, rows: tidy(s.rows) })).filter((s) => s.rows.length);
  if (!filled.length) throw new SheetFileError('empty');
  const visible = filled.filter((s) => !s.hidden);
  return { sheets: (visible.length ? visible : filled).map((s) => ({ name: s.name, ...(s.text ? { text: true } : {}), rows: s.rows })) };
}
