/** Distância de edição (inserir, apagar, trocar, inverter vizinhas), desistindo acima de `max`. */
function distance(a: string, b: string, max: number): number {
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2] + 1);
      row.push(d);
      if (d < best) best = d;
    }
    if (best > max) return Infinity;
    before = prev;
    prev = row;
  }
  return prev[b.length];
}

/** Nomes mais parecidos com `target` (ambos já normalizados), do mais próximo ao menos. */
export function closest(target: string, names: readonly string[], limit: number): string[] {
  const max = Math.max(1, Math.min(4, Math.floor(target.length / 4)));
  const pairs = new Set<string>();
  for (let i = 0; i < target.length - 1; i++) pairs.add(target.slice(i, i + 2));
  // Cada erro estraga no máximo 3 pares de letras: descarta rápido o que não tem chance.
  const needed = Math.max(1, pairs.size - max * 3);
  const hits: [number, string][] = [];
  for (const name of names) {
    if (Math.abs(name.length - target.length) > max) continue;
    let shared = 0;
    for (let i = 0; i < name.length - 1; i++) if (pairs.has(name.slice(i, i + 2))) shared++;
    if (shared < needed) continue;
    const d = distance(target, name, max);
    if (d <= max) hits.push([d, name]);
  }
  return [...new Set(hits.sort((x, y) => x[0] - y[0]).map(([, name]) => name))].slice(0, limit);
}
