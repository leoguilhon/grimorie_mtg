import assert from 'node:assert/strict';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { formatDecklist, parseDecklist } from '../src/lib/decklist.ts';
import { getFormat, type FormatId } from '../src/lib/formats.ts';
import { normalize } from '../src/lib/normalize.ts';
import { cardAt, cardIndex, landing, measureFan, nearest, placeCard, trackFor } from '../src/lib/fan.ts';
import { blobOf, onePerArt, PRINT, uuidOf, withPrint } from '../src/lib/prints.ts';
import { closest } from '../src/lib/suggest.ts';
import { canBeCommander, canPair, deckStats, groupOf, maxCopies, validateDeck } from '../src/lib/rules.ts';
import type { Board, Card, Deck, DeckEntry, Print } from '../src/lib/types.ts';

// Usa o banco real, para que as regras sejam conferidas contra o texto real das cartas.
const db = new DatabaseSync(path.resolve(import.meta.dirname, '../assets/cards.db'), { readOnly: true });
const find = db.prepare('SELECT * FROM cards WHERE name_norm = ? OR front_norm = ? ORDER BY legal != 0 DESC, rank LIMIT 1');
function card(name: string): Card {
  const c = find.get(normalize(name), normalize(name)) as unknown as Card | undefined;
  assert.ok(c, `carta não encontrada: ${name}`);
  return c;
}
const e = (name: string, qty = 1, board: Board = 'main'): DeckEntry => ({ card: card(name), print: '', qty, board });
const texts = (f: FormatId, entries: DeckEntry[]) => validateDeck(f, entries).map((i) => i.text);

test('nomes: acentos, apóstrofos e só a frente da carta', () => {
  assert.equal(card("urza's saga").name, "Urza's Saga");
  assert.equal(card('Lim-Dul the Necromancer').name, 'Lim-Dûl the Necromancer');
  assert.equal(card('Aether Vial').name, 'Aether Vial');
  assert.equal(card('Delver of Secrets').name, 'Delver of Secrets // Insectile Aberration');
  assert.equal(card('Fire/Ice').name, 'Fire // Ice');
});

test('limite de cópias', () => {
  const modern = getFormat('modern');
  assert.equal(maxCopies(card('Lightning Bolt'), modern), 4);
  assert.equal(maxCopies(card('Snow-Covered Island'), modern), Infinity);
  assert.equal(maxCopies(card('Relentless Rats'), getFormat('commander')), Infinity);
  assert.equal(maxCopies(card('Seven Dwarves'), getFormat('commander')), 7);
  assert.equal(maxCopies(card('Nazgûl'), getFormat('commander')), 9);
  assert.equal(maxCopies(card('Ancestral Recall'), getFormat('vintage')), 1);
  assert.equal(maxCopies(card('Sol Ring'), getFormat('commander')), 1);
});

test('quem pode ser comandante', () => {
  assert.ok(canBeCommander(card("Atraxa, Praetors' Voice"), 'commander'));
  assert.ok(canBeCommander(card('Teferi, Temporal Archmage'), 'commander'));
  assert.ok(canBeCommander(card('Grist, the Hunger Tide'), 'commander'));
  assert.ok(!canBeCommander(card('Teferi, Hero of Dominaria'), 'commander'));
  assert.ok(canBeCommander(card('Teferi, Hero of Dominaria'), 'brawl'));
  assert.ok(!canBeCommander(card('Llanowar Elves'), 'commander'));
});

test('pares de comandantes', () => {
  assert.ok(canPair(card('Thrasios, Triton Hero'), card('Tymna the Weaver')));
  assert.ok(canPair(card('Pir, Imaginative Rascal'), card('Toothy, Imaginary Friend')));
  assert.ok(!canPair(card('Pir, Imaginative Rascal'), card('Tymna the Weaver')));
  assert.ok(canPair(card('Wilson, Refined Grizzly'), card('Raised by Giants')));
  assert.ok(canPair(card('The Tenth Doctor'), card('Rose Tyler')));
  assert.ok(!canPair(card("Atraxa, Praetors' Voice"), card('Tymna the Weaver')));
});

test('validação de Modern', () => {
  const ok = [e('Lightning Bolt', 4), e('Mountain', 56)];
  assert.deepEqual(validateDeck('modern', ok), []);
  assert.deepEqual(texts('modern', [e('Lightning Bolt', 3), e('Lightning Bolt', 2, 'side'), e('Mountain', 57)]), ['Cópias demais']);
  assert.deepEqual(texts('modern', [e('Mountain', 58)]), ['Faltam 2 cartas para o mínimo de 60.']);
  assert.deepEqual(texts('modern', [e('Mental Misstep'), e('Island', 59)]), ['Banidas em Modern']);
  assert.deepEqual(texts('modern', [e('Counterspell', 4), e('Force of Will'), e('Island', 55)]), ['Não são válidas em Modern']);
  assert.deepEqual(validateDeck('casual', [e('Black Lotus', 9)]), []);
});

test('validação de Commander', () => {
  const atraxa = e("Atraxa, Praetors' Voice", 1, 'commander');
  assert.deepEqual(validateDeck('commander', [atraxa, e('Sol Ring'), e('Forest', 98)]), []);
  assert.deepEqual(texts('commander', [atraxa, e('Lightning Bolt'), e('Forest', 98)]), ['Fora da identidade de cor']);
  assert.deepEqual(texts('commander', [e('Forest', 100)]), ['Falta escolher o comandante.']);
  assert.deepEqual(texts('commander', [atraxa, e('Forest', 100)]), ['1 carta além de 100.']);
  assert.deepEqual(texts('commander', [atraxa, e('Sol Ring', 2), e('Forest', 97)]), ['Cópias demais']);
});

test('grupos e estatísticas', () => {
  assert.equal(groupOf(card('Dryad Arbor')), 'Criaturas');
  assert.equal(groupOf(card('Seat of the Synod')), 'Terrenos');
  assert.equal(groupOf(card('Delver of Secrets')), 'Criaturas');
  const s = deckStats([e('Lightning Bolt', 4), e('Emrakul, the Aeons Torn'), e('Mountain', 20), e('Counterspell', 4, 'side')]);
  assert.deepEqual(s.curve, [0, 4, 0, 0, 0, 0, 0, 1]);
  assert.equal(s.lands, 20);
  assert.deepEqual(s.pips, { W: 0, U: 0, B: 0, R: 4, G: 0 });
  assert.equal(s.averageCmc, 19 / 5);
});

test('lista do Arena', () => {
  const p = parseDecklist('About\nName Mono Red\n\nDeck\n4 Lightning Bolt (M11) 149\n20 Mountain (UNF) 238\n\nSideboard\n2 Smash to Smithereens (ORI) 163', false);
  assert.equal(p.name, 'Mono Red');
  assert.deepEqual(p.lines.map(({ raw: _, line: _l, ...l }) => l), [
    { qty: 4, name: 'Lightning Bolt', set: 'm11', number: '149', board: 'main' },
    { qty: 20, name: 'Mountain', set: 'unf', number: '238', board: 'main' },
    { qty: 2, name: 'Smash to Smithereens', set: 'ori', number: '163', board: 'side' },
  ]);
});

test('lista do Moxfield, Archidekt e MTGO', () => {
  const p = parseDecklist("1x Sol Ring (cmm) 464 *F* [Ramp]\n1 Hazmat Suit (Used)\n// Creatures (2)\n2 Llanowar Elves\nLands (1)\nSB: 1 Duress\nMaybeboard\n1 Opt", false);
  assert.deepEqual(p.lines.map((l) => [l.qty, l.name, l.board]), [
    [1, 'Sol Ring', 'main'],
    [1, 'Hazmat Suit', 'main'],
    [2, 'Llanowar Elves', 'main'],
    [1, 'Duress', 'side'],
  ]);
});

test('linha em branco separa sideboard ou comandante', () => {
  assert.deepEqual(parseDecklist('4 Opt\n56 Island\n\n3 Duress\n', false).lines.map((l) => l.board), ['main', 'main', 'side']);
  assert.deepEqual(parseDecklist("1 Sol Ring\n98 Forest\n\n1 Atraxa, Praetors' Voice", true).lines.map((l) => l.board), ['main', 'main', 'commander']);
  assert.deepEqual(parseDecklist("1 Atraxa, Praetors' Voice\n\n1 Sol Ring\n98 Forest", true).lines.map((l) => l.board), ['commander', 'main', 'main']);
});

test('quantidade depois do nome, Windows e posição da linha', () => {
  const p = parseDecklist('Deck\r\nLightning Bolt x4\r\n\r\n2 Opt\r\nBrainstorm', false);
  assert.deepEqual(p.lines.map((l) => [l.qty, l.name, l.line]), [[4, 'Lightning Bolt', 1], [2, 'Opt', 3], [1, 'Brainstorm', 4]]);
});

test('sugere o nome certo para erros de digitação', () => {
  const names = (db.prepare('SELECT name_norm AS n FROM cards UNION SELECT front_norm FROM cards').all() as { n: string }[]).map((r) => r.n);
  const best = (typo: string) => closest(normalize(typo), names, 3);
  assert.equal(best('Lightnig Bolt')[0], 'lightning bolt');
  assert.equal(best('Conterspell')[0], 'counterspell');
  assert.equal(best('Swords to Plowshare')[0], 'swords to plowshares');
  assert.equal(best('Atraxa Pretors Voice')[0], 'atraxa praetors voice');
  assert.equal(best('Sol Rign')[0], 'sol ring');
  assert.deepEqual(best('zzqqxxkkzzqq'), []);
});

test('exportar e importar devolve o mesmo deck', () => {
  const entries = [e("Atraxa, Praetors' Voice", 1, 'commander'), e('Delver of Secrets', 1), e('Forest', 98), e('Duress', 2, 'side')];
  const deck: Deck = { id: 1, name: 'x', format: 'commander', updated_at: 0, entries, missing: [] };
  const back = parseDecklist(formatDecklist(deck), true).lines;
  assert.deepEqual(back.map((l) => [l.qty, card(l.name).oracle_id, l.board]), entries.map((x) => [x.qty, x.card.oracle_id, x.board]));
});

test('todo nome do banco sobrevive à importação', () => {
  const names = (db.prepare('SELECT name FROM cards').all() as { name: string }[]).map((r) => r.name);
  const broken = names.filter((n) => {
    const l = parseDecklist(`Deck\n1 ${n}`, false).lines;
    return l.length !== 1 || ![l[0].name, l[0].raw].some((x) => normalize(x) === normalize(n));
  });
  assert.deepEqual(broken, []);
});

test('leque: o toque acerta a carta que está por cima', () => {
  const fan = measureFan(375, 690);
  const few = { loop: false, min: 0, max: 9 };
  const at = (d: number) => placeCard(d, fan);
  assert.equal(cardAt(at(0).x, at(0).y, 5, few, fan), 5);
  // A borda de fora de uma vizinha é dela; a de dentro está sob a carta da frente.
  assert.equal(cardAt(at(1).x + fan.handW * 0.4, at(1).y, 5, few, fan), 6);
  assert.equal(cardAt(at(-1).x - fan.handW * 0.4, at(-1).y, 5, few, fan), 4);
  assert.equal(cardAt(at(0).x + fan.handW * 0.4, at(0).y, 5, few, fan), 5);
  assert.equal(cardAt(375 / 2, 5, 5, few, fan), null);
  assert.equal(cardAt(at(-1).x - fan.handW * 0.4, at(-1).y, 0, few, fan), null);
});

test('leque: soltar para numa carta inteira', () => {
  const fan = measureFan(375, 690);
  const few = { loop: false, min: 0, max: 9 };
  assert.equal(landing(4.4, 0, few, fan), 4);
  assert.ok(landing(4.4, -800, few, fan) > 5);
  assert.equal(landing(1, 9000, few, fan), 0);
  assert.equal(landing(8, -9000, few, fan), 9);
  assert.ok(landing(58, -9000, trackFor(60, fan), fan) > 59);
});

test('leque: circular só quando nenhuma carta apareceria repetida', () => {
  const fan = measureFan(375, 690);
  assert.equal(trackFor(60, fan).loop, true);
  assert.equal(trackFor(2 * fan.reach + 1, fan).loop, false);
  assert.equal(trackFor(1, fan).max, 0);
  assert.equal(cardIndex(-1, 60), 59);
  assert.equal(cardIndex(121, 60), 1);
  // Da carta 58, o caminho mais curto até a 2 é para a frente.
  assert.equal(nearest(2, 58, 60, trackFor(60, fan)), 62);
  assert.equal(nearest(59, 1, 60, trackFor(60, fan)), -1);
});

test('leque: carta ampliada cabe na tela', () => {
  for (const [w, h] of [[320, 480], [375, 690], [412, 800], [800, 1100]]) {
    const fan = measureFan(w, h);
    assert.ok(fan.zoomW <= w && fan.zoomY * 2 <= h, `${w}x${h}`);
    assert.ok(fan.zoomW > fan.handW);
  }
});

const printsOf = (c: Card) =>
  (db.prepare(`SELECT lower(hex(p.id)) AS id, p.version, s.code AS set_code, s.name AS set_name, p.number, p.year, a.name AS artist,
      p.art, p.rarity, p.flags FROM prints p JOIN sets s ON s.id = p.set_id LEFT JOIN artists a ON a.id = p.artist_id
      WHERE p.card = ? ORDER BY p.seq`).all(c.num) as unknown as Print[]).map((p) => ({ ...p, id: uuidOf(p.id) }));

test('impressões: toda carta tem a sua impressão padrão na lista', () => {
  const rows = db.prepare('SELECT name, num, image_id FROM cards').all() as { name: string; num: number; image_id: string }[];
  const has = db.prepare('SELECT lower(hex(id)) AS id FROM prints WHERE card = ?');
  const without = rows.filter((r) => !has.all(r.num).some((p) => uuidOf(p.id as string) === r.image_id));
  assert.deepEqual(without.map((r) => r.name), []);
});

test('impressões: uma por arte, sem perder a que está em uso', () => {
  const prints = printsOf(card('Sol Ring'));
  const arts = onePerArt(prints);
  assert.equal(new Set(prints.map((p) => p.art)).size, arts.length);
  assert.ok(arts.length < prints.length);
  for (const p of prints) assert.ok(onePerArt(prints, p.id).some((x) => x.id === p.id));
  const paper = new Set(prints.filter((p) => !(p.flags & PRINT.digital)).map((p) => p.art));
  for (const a of arts) if (paper.has(a.art)) assert.ok(!(a.flags & PRINT.digital));
});

test('impressões: id inválido não entra no SQL', () => {
  assert.equal(blobOf("x' OR 1=1 --"), null);
  const { image_id } = card('Sol Ring');
  assert.equal(blobOf(image_id), `x'${image_id.replaceAll('-', '')}'`);
});

test('editar como lista guarda as artes; copiar lista soma as cópias', () => {
  const forest = card('Forest');
  const [a, b] = printsOf(forest).filter((p) => p.id !== forest.image_id);
  const entry = (p: Print | null, qty: number): DeckEntry => ({ card: p ? withPrint(forest, p) : forest, print: p?.id ?? '', qty, board: 'main' });
  const deck: Deck = { id: 1, name: 'x', format: 'casual', updated_at: 0, entries: [entry(a, 3), entry(b, 2), entry(null, 5)], missing: [] };
  assert.equal(formatDecklist(deck), 'Deck\n10 Forest');
  assert.deepEqual(
    parseDecklist(formatDecklist(deck, true), false).lines.map((l) => [l.qty, l.name, l.set, l.number]),
    [[3, 'Forest', a.set_code, a.number], [2, 'Forest', b.set_code, b.number], [5, 'Forest', undefined, undefined]],
  );
  assert.deepEqual(validateDeck('casual', deck.entries), []);
});

test('toda impressão volta igual pela lista', () => {
  const rows = db.prepare('SELECT DISTINCT s.code, p.number FROM prints p JOIN sets s ON s.id = p.set_id').all() as { code: string; number: string }[];
  const broken = rows.filter(({ code, number }) => {
    const l = parseDecklist(`Deck\n1 Forest (${code.toUpperCase()}) ${number}`, false).lines[0];
    return l.name !== 'Forest' || l.set !== (code === 'dar' ? 'dom' : code) || l.number !== number;
  });
  assert.deepEqual(broken, []);
});
