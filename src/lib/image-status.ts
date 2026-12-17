import { useSyncExternalStore } from 'react';

/**
 * Estado geral do servidor de imagens, dividido entre todas as imagens da tela: serve para avisar
 * a pessoa e para que todas tentem de novo assim que uma conseguir baixar.
 */
const FAILURES_TO_WARN = 3;
const RETRY_DELAYS = [2_000, 5_000, 12_000, 30_000];

/** Sem nada baixando por esse tempo, a conexão travou: no Android ela não tem limite de espera. */
export const STALL_MS = 15_000;

/** Imagens diferentes que falharam desde o último sucesso: uma só, sem arquivo no servidor, não é pane. */
const failing = new Set<string>();
let down = false;
/** Muda quando vale a pena tentar de novo tudo o que falhou. */
let wave = 0;
let lastActivity = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const imageActivity = () => void (lastActivity = Date.now());
export const idleSince = (start: number) => Date.now() - Math.max(start, lastActivity);

/** Uma imagem veio do servidor (e não do aparelho). */
export function imageDownloaded() {
  imageActivity();
  failing.clear();
  if (!down) return;
  down = false;
  wave++;
  emit();
}

export function imageFailed(uri: string) {
  failing.add(uri);
  if (failing.size < FAILURES_TO_WARN || down) return;
  down = true;
  emit();
}

/** Ao voltar para o app ou a pedido da pessoa. */
export function retryImages() {
  if (!failing.size) return;
  wave++;
  emit();
}

/** Espera antes da próxima tentativa, com um pouco de sorteio para não irem todas juntas. */
export const retryDelay = (attempt: number, random = Math.random()) =>
  RETRY_DELAYS[Math.min(attempt, RETRY_DELAYS.length - 1)] * (0.8 + random * 0.4);

export const useImagesDown = () => useSyncExternalStore(subscribe, () => down, () => false);
export const useRetryWave = () => useSyncExternalStore(subscribe, () => wave, () => 0);
