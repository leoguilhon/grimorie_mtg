import assert from 'node:assert/strict';
import { test } from 'node:test';
import { idleSince, imageActivity, retryDelay, STALL_MS } from '../src/lib/image-status.ts';

test('a espera entre tentativas cresce e para em meio minuto', () => {
  const waits = [0, 1, 2, 3, 4, 50].map((n) => retryDelay(n, 0.5));
  assert.deepEqual(waits, [2_000, 5_000, 12_000, 30_000, 30_000, 30_000]);
  assert.ok(retryDelay(0, 0) < retryDelay(0, 1));
});

test('uma imagem na fila não conta como travada enquanto outra baixa', () => {
  const start = Date.now() - STALL_MS * 2;
  assert.ok(idleSince(start) >= STALL_MS);
  imageActivity();
  assert.ok(idleSince(start) < STALL_MS);
});
