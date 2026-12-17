/**
 * Gera assets/cards.db com todas as cartas em inglês do Scryfall e todas as impressões delas.
 *
 *   npm run cards            usa os arquivos já baixados em data/, se houver
 *   npm run cards -- --fresh baixa a versão mais recente antes
 */
import { createReadStream, createWriteStream, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import { LEGALITY_KEYS } from '../src/lib/formats.ts';
import { normalize } from '../src/lib/normalize.ts';
import { PRINT } from '../src/lib/prints.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const GZ = path.join(ROOT, 'data', 'oracle-cards.jsonl.gz');
const PRINTS_GZ = path.join(ROOT, 'data', 'default-cards.jsonl.gz');
const DB = path.join(ROOT, 'assets', 'cards.db');
const META = path.join(ROOT, 'src', 'lib', 'cards-meta.json');
const HEADERS = { 'User-Agent': 'DeckBuilderPersonal/1.0', Accept: 'application/json' };

/** Não são cartas que entram em deck. */
const SKIP_LAYOUTS = new Set([
  'token', 'double_faced_token', 'emblem', 'art_series', 'vanguard', 'scheme', 'planar', 'front_card',
]);
const COLOR_BITS: Record<string, number> = { W: 1, U: 2, B: 4, R: 8, G: 16 };
const mask = (colors: string[] = []) => colors.reduce((m, c) => m | (COLOR_BITS[c] ?? 0), 0);

async function download(type: string, target: string) {
  const res = await fetch('https://api.scryfall.com/bulk-data', { headers: HEADERS });
  if (!res.ok) throw new Error(`Scryfall respondeu ${res.status}`);
  const list = (await res.json()) as { data: any[] };
  const item = list.data.find((d) => d.type === type);
  if (!item) throw new Error(`Arquivo "${type}" não encontrado no Scryfall`);
  console.log(`Baixando ${(item.compressed_size / 1e6).toFixed(1)} MB...`);
  const file = await fetch(item.jsonl_download_uri, { headers: { ...HEADERS, Accept: '*/*' } });
  if (!file.ok || !file.body) throw new Error(`Download falhou: ${file.status}`);
  mkdirSync(path.dirname(target), { recursive: true });
  await pipeline(Readable.fromWeb(file.body as any), createWriteStream(target));
}

async function* readCards(file: string): AsyncGenerator<any> {
  const lines = readline.createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity });
  for await (const line of lines) if (line.trim()) yield JSON.parse(line);
}

const fresh = process.argv.includes('--fresh');
if (fresh || !existsSync(GZ)) await download('oracle_cards', GZ);
if (fresh || !existsSync(PRINTS_GZ)) await download('default_cards', PRINTS_GZ);

rmSync(DB, { force: true });
const db = new DatabaseSync(DB);
db.exec(`
  PRAGMA journal_mode = DELETE;
  CREATE TABLE cards (
    oracle_id TEXT PRIMARY KEY NOT NULL,
    image_id TEXT NOT NULL,        -- id da impressão, usado na URL da imagem
    image_version TEXT NOT NULL,
    double_sided INTEGER NOT NULL, -- 1 quando o verso tem imagem própria
    name TEXT NOT NULL,
    name_norm TEXT NOT NULL,
    front_norm TEXT NOT NULL,
    mana_cost TEXT NOT NULL,
    cmc REAL NOT NULL,
    type_line TEXT NOT NULL,
    oracle_text TEXT NOT NULL,
    power TEXT, toughness TEXT, loyalty TEXT, defense TEXT,
    colors INTEGER NOT NULL,
    color_identity INTEGER NOT NULL,
    rarity TEXT NOT NULL,
    set_code TEXT NOT NULL,
    set_name TEXT NOT NULL,
    artist TEXT,
    faces TEXT,                    -- JSON, só em cartas com mais de uma face
    legal INTEGER NOT NULL, banned INTEGER NOT NULL, restricted INTEGER NOT NULL,
    game_changer INTEGER NOT NULL,
    rank INTEGER NOT NULL,
    num INTEGER NOT NULL,          -- liga a carta às suas impressões
    collector_number TEXT NOT NULL,
    year INTEGER NOT NULL
  ) WITHOUT ROWID;
  CREATE TABLE sets (id INTEGER PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL);
  CREATE TABLE artists (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
  CREATE TABLE prints (
    card INTEGER NOT NULL,         -- cards.num
    seq INTEGER NOT NULL,          -- ordem de exibição: mais novas primeiro
    id BLOB NOT NULL,              -- uuid da impressão, usado na URL da imagem
    version TEXT NOT NULL,
    set_id INTEGER NOT NULL,
    number TEXT NOT NULL,
    year INTEGER NOT NULL,
    artist_id INTEGER,
    art INTEGER NOT NULL,          -- impressões da carta com o mesmo número têm a mesma arte
    rarity TEXT NOT NULL,
    flags INTEGER NOT NULL,        -- PRINT, em src/lib/prints.ts
    PRIMARY KEY (card, seq)
  ) WITHOUT ROWID;
`);
const COLS = 30;
const insert = db.prepare(`INSERT INTO cards VALUES (${Array(COLS).fill('?').join(',')})`);

let count = 0;
const known = new Map<string, { num: number; image: string }>();
const versionOf = (c: any): string => ((c.image_uris ?? c.card_faces?.[0]?.image_uris)?.normal ?? '').split('?')[1] ?? '';
const isDoubleSided = (c: any) => !c.image_uris && c.card_faces?.length > 1 && !!c.card_faces[1].image_uris;
db.exec('BEGIN');
for await (const c of readCards(GZ)) {
  if (c.lang !== 'en' || SKIP_LAYOUTS.has(c.layout)) continue;
  const statuses = Object.values(c.legalities) as string[];
  const playable = statuses.some((s) => s !== 'not_legal');
  if (!playable && (c.set_type === 'memorabilia' || c.set_type === 'token')) continue;

  const faces: any[] = c.card_faces ?? [];
  const front = faces[0] ?? c;
  const legalMask = (status: string) =>
    LEGALITY_KEYS.reduce((m, k, i) => (c.legalities[k] === status ? m | (1 << i) : m), 0);
  const restricted = legalMask('restricted');

  insert.run(
    c.oracle_id,
    c.id,
    versionOf(c),
    isDoubleSided(c) ? 1 : 0,
    c.name,
    normalize(c.name),
    normalize(front.name),
    c.mana_cost ?? front.mana_cost ?? '',
    c.cmc ?? 0,
    c.type_line ?? faces.map((f) => f.type_line).join(' // '),
    c.oracle_text ?? faces.map((f) => f.oracle_text ?? '').join('\n//\n'),
    c.power ?? front.power ?? null,
    c.toughness ?? front.toughness ?? null,
    c.loyalty ?? front.loyalty ?? null,
    c.defense ?? front.defense ?? null,
    mask(c.colors ?? front.colors),
    mask(c.color_identity),
    c.rarity,
    c.set,
    c.set_name,
    c.artist ?? null,
    faces.length > 1
      ? JSON.stringify(
          faces.map((f) => ({
            name: f.name,
            mana_cost: f.mana_cost ?? '',
            type_line: f.type_line ?? '',
            oracle_text: f.oracle_text ?? '',
            power: f.power,
            toughness: f.toughness,
            loyalty: f.loyalty,
            defense: f.defense,
          })),
        )
      : null,
    legalMask('legal') | restricted,
    legalMask('banned'),
    restricted,
    c.game_changer ? 1 : 0,
    c.edhrec_rank ?? 999999,
    count,
    c.collector_number,
    Number(c.released_at.slice(0, 4)),
  );
  known.set(c.oracle_id, { num: count, image: c.id });
  count++;
}

/** Número de cada texto repetido (coleção, artista), na ordem em que aparece. */
function numbering() {
  const ids = new Map<string, number>();
  return { ids, of: (key: string) => ids.get(key) ?? (ids.set(key, ids.size), ids.size - 1) };
}
const sets = numbering();
const artists = numbering();
const setNames = new Map<string, string>();
const byCard = new Map<number, any[]>();
for await (const c of readCards(PRINTS_GZ)) {
  // Nas cartas reversíveis o oracle_id fica nas faces.
  const card = known.get(c.oracle_id ?? c.card_faces?.[0]?.oracle_id);
  if (!card || c.lang !== 'en') continue;
  const noImage = !versionOf(c) || c.image_status === 'missing' || c.image_status === 'placeholder';
  if (c.id !== card.image && (c.oversized || noImage)) continue;
  const effects: string[] = c.frame_effects ?? [];
  const flags =
    (c.full_art ? PRINT.fullArt : 0) |
    (c.border_color === 'borderless' ? PRINT.borderless : 0) |
    (effects.includes('extendedart') ? PRINT.extended : 0) |
    (effects.includes('showcase') ? PRINT.showcase : 0) |
    (c.frame === '1993' || c.frame === '1997' ? PRINT.oldFrame : 0) |
    (c.digital ? PRINT.digital : 0) |
    (isDoubleSided(c) ? PRINT.doubleSided : 0);
  setNames.set(c.set, c.set_name);
  const list = byCard.get(card.num) ?? [];
  byCard.set(card.num, list);
  list.push({
    id: c.id, version: versionOf(c), set: c.set, number: c.collector_number, released: c.released_at,
    artist: c.artist || null, art: c.illustration_id ?? c.card_faces?.[0]?.illustration_id ?? c.id, rarity: c.rarity, flags,
  });
}
const insertPrint = db.prepare(`INSERT INTO prints VALUES (${Array(11).fill('?').join(',')})`);
const natural = new Intl.Collator('en', { numeric: true }).compare;
let printCount = 0;
for (const [num, list] of byCard) {
  list.sort((a, b) => b.released.localeCompare(a.released) || a.set.localeCompare(b.set) || natural(a.number, b.number));
  const arts = numbering();
  list.forEach((p, seq) =>
    insertPrint.run(
      num, seq, Buffer.from(p.id.replaceAll('-', ''), 'hex'), p.version, sets.of(p.set), p.number,
      Number(p.released.slice(0, 4)), p.artist && artists.of(p.artist), arts.of(p.art), p.rarity, p.flags,
    ),
  );
  printCount += list.length;
}
const insertSet = db.prepare('INSERT INTO sets VALUES (?, ?, ?)');
for (const [code, id] of sets.ids) insertSet.run(id, code, setNames.get(code)!);
const insertArtist = db.prepare('INSERT INTO artists VALUES (?, ?)');
for (const [name, id] of artists.ids) insertArtist.run(id, name);
db.exec(`
  COMMIT;
  CREATE INDEX cards_name ON cards(name_norm);
  CREATE INDEX cards_front ON cards(front_norm);
  VACUUM;
`);
db.close();

const date = new Date(statSync(GZ).mtimeMs).toISOString().slice(0, 10);
const version = `${date.replaceAll('-', '')}-${statSync(DB).size.toString(36)}`;
writeFileSync(META, JSON.stringify({ version, date, count, prints: printCount }, null, 2) + '\n');
console.log(`${count} cartas, ${printCount} impressões, ${(statSync(DB).size / 1e6).toFixed(1)} MB -> assets/cards.db (${version})`);
