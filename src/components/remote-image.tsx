import { Image, type ImageProps } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { idleSince, imageActivity, imageDownloaded, imageFailed, retryDelay, STALL_MS, useRetryWave } from '@/lib/image-status';

type Props = Omit<ImageProps, 'source' | 'onLoad' | 'onError' | 'onProgress' | 'cachePolicy'> & {
  uri: string;
  onStatus?: (status: ImageStatus, uri: string) => void;
};
export type ImageStatus = 'loaded' | 'failed';

/**
 * Imagem do Scryfall. A expo-image desiste na primeira falha e, no Android, espera para sempre por
 * uma conexão travada; aqui ela tenta de novo até conseguir.
 */
export function RemoteImage({ uri, onStatus, ...rest }: Props) {
  const wave = useRetryWave();
  const [load, setLoad] = useState({ uri, wave, attempt: 0, state: 'loading' as ImageStatus | 'loading' });

  // Outra carta no mesmo lugar recomeça a conta; quem falhou aproveita a volta do servidor.
  let now = load;
  if (load.uri !== uri) now = { uri, wave, attempt: 0, state: 'loading' };
  else if (load.wave !== wave) now = load.state === 'failed' ? { uri, wave, attempt: load.attempt + 1, state: 'loading' } : { ...load, wave };
  if (now !== load) setLoad(now);

  const { attempt, state } = now;
  const notify = useRef(onStatus);
  useEffect(() => {
    notify.current = onStatus;
  });

  const finish = (status: ImageStatus) => {
    setLoad((l) => (l.uri === uri && l.attempt === attempt ? { ...l, state: status } : l));
    notify.current?.(status, uri);
  };

  useEffect(() => {
    if (state === 'loaded') return;
    const again = () => setLoad((l) => (l.uri === uri && l.attempt === attempt ? { ...l, attempt: attempt + 1, state: 'loading' } : l));
    if (state === 'failed') {
      const timer = setTimeout(again, retryDelay(attempt));
      return () => clearTimeout(timer);
    }
    const start = Date.now();
    const timer = setInterval(() => {
      if (idleSince(start) < STALL_MS) return;
      imageFailed(uri);
      setLoad((l) => (l.uri === uri && l.attempt === attempt ? { ...l, state: 'failed' } : l));
      notify.current?.('failed', uri);
    }, 3_000);
    return () => clearInterval(timer);
  }, [uri, attempt, state]);

  return (
    <Image
      {...rest}
      // Trocar a chave recria a imagem, o que cancela o pedido anterior e faz outro.
      key={attempt}
      source={state === 'failed' ? null : { uri }}
      cachePolicy="memory-disk"
      onProgress={imageActivity}
      onLoad={(e) => {
        if (e.cacheType === 'none') imageDownloaded();
        finish('loaded');
      }}
      onError={() => {
        if (state !== 'loading') return;
        imageFailed(uri);
        finish('failed');
      }}
    />
  );
}
