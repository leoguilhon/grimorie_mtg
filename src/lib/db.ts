import { deleteDatabaseAsync, importDatabaseFromAssetAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import meta from './cards-meta.json';

/** Somente leitura e descartável: trocado inteiro quando o app traz cartas novas. */
export let cardsDb: SQLiteDatabase;
/** Dados do usuário. Nunca é apagado por atualização das cartas. */
export let decksDb: SQLiteDatabase;

let ready: Promise<void> | undefined;

/** Preferências em memória, lidas uma vez ao abrir o app. */
const settings = new Map<string, string>();

export const getSetting = (key: string) => settings.get(key);

export async function setSetting(key: string, value: string) {
  settings.set(key, value);
  await decksDb.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
}

export function openDatabases(): Promise<void> {
  ready ??= open().catch((e) => {
    ready = undefined;
    throw e;
  });
  return ready;
}

/** Decks criados antes dos favoritos e da escolha de capa. */
async function addDeckColumns() {
  const columns = new Set((await decksDb.getAllAsync<{ name: string }>('PRAGMA table_info(decks)')).map((c) => c.name));
  if (!columns.has('favorite')) await decksDb.execAsync('ALTER TABLE decks ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0');
  if (!columns.has('cover')) await decksDb.execAsync("ALTER TABLE decks ADD COLUMN cover TEXT NOT NULL DEFAULT ''");
}

/** Decks criados antes da escolha de arte: a impressão entrou na chave da tabela. */
async function addPrintColumn() {
  const columns = await decksDb.getAllAsync<{ name: string }>('PRAGMA table_info(deck_cards)');
  if (columns.some((c) => c.name === 'print_id')) return;
  await decksDb.withTransactionAsync(() =>
    decksDb.execAsync(`
      ALTER TABLE deck_cards RENAME TO deck_cards_old;
      CREATE TABLE deck_cards (
        deck_id INTEGER NOT NULL,
        oracle_id TEXT NOT NULL,
        board TEXT NOT NULL,
        qty INTEGER NOT NULL,
        name TEXT NOT NULL,
        print_id TEXT NOT NULL DEFAULT '',
        PRIMARY KEY (deck_id, oracle_id, board, print_id)
      ) WITHOUT ROWID;
      INSERT INTO deck_cards (deck_id, oracle_id, board, qty, name)
        SELECT deck_id, oracle_id, board, qty, name FROM deck_cards_old;
      DROP TABLE deck_cards_old;
    `),
  );
}

async function open() {
  decksDb = await openDatabaseAsync('decks.db');
  await decksDb.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS decks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      format TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      favorite INTEGER NOT NULL DEFAULT 0,
      cover TEXT NOT NULL DEFAULT '' -- vazio: capa automática
    );
    CREATE TABLE IF NOT EXISTS deck_cards (
      deck_id INTEGER NOT NULL,
      oracle_id TEXT NOT NULL,
      board TEXT NOT NULL,
      qty INTEGER NOT NULL,
      name TEXT NOT NULL,
      print_id TEXT NOT NULL DEFAULT '', -- vazio: impressão padrão da carta
      PRIMARY KEY (deck_id, oracle_id, board, print_id)
    ) WITHOUT ROWID;
  `);
  await addPrintColumn();
  await addDeckColumns();

  const file = `cards-${meta.version}.db`;
  for (const r of await decksDb.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings'))
    settings.set(r.key, r.value);
  const installed = getSetting('cards_file');
  // O nome só é gravado depois da cópia concluída; até lá, sobrescreve uma cópia parcial.
  await importDatabaseFromAssetAsync(file, {
    assetId: require('../../assets/cards.db'),
    forceOverwrite: installed !== file,
  });
  cardsDb = await openDatabaseAsync(file);
  if (installed !== file) {
    await setSetting('cards_file', file);
    if (installed) await deleteDatabaseAsync(installed).catch(() => {});
  }
}
