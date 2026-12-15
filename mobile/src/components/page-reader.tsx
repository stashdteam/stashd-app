import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { PAGE_SCRIPT, parsePriceText } from '@/lib/page-script';
import type { ReadResult } from '@/lib/reader';

type Read = (url: string) => Promise<ReadResult>;
const Ctx = createContext<Read>(async () => ({ ok: false, error: 'unavailable' }));
const CancelCtx = createContext<() => void>(() => {});

/**
 * Backup link reader: opens the store page in an invisible browser on the phone and reads the
 * product from it. Used when Stashd's server reader is blocked or finds no price.
 */
export function PageReaderProvider({ children }: { children: ReactNode }) {
  const [job, setJob] = useState<{ url: string; key: number } | null>(null);
  const done = useRef<((r: ReadResult) => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finish = useCallback((r: ReadResult) => {
    if (timer.current) clearTimeout(timer.current);
    const cb = done.current;
    done.current = null;
    setJob(null);
    cb?.(r);
  }, []);

  const read = useCallback<Read>((url) => {
    if (Platform.OS === 'web') return Promise.resolve({ ok: false, error: 'unavailable' });
    done.current?.({ ok: false, error: 'replaced' });
    return new Promise<ReadResult>((resolve) => {
      done.current = resolve;
      setJob({ url, key: Date.now() });
      timer.current = setTimeout(() => finish({ ok: false, error: 'timeout' }), 15000);
    });
  }, [finish]);

  /** Stop reading (e.g. the server already found the price). */
  const cancel = useCallback(() => { if (done.current) finish({ ok: false, error: 'cancelled' }); }, [finish]);

  function onMessage(data: string) {
    try {
      const r = JSON.parse(data);
      const p = r.p != null && r.p !== '' ? parsePriceText(r.p) : parsePriceText(r.pt);
      const w = parsePriceText(r.wt);
      const currency = (r.c || p.currency || w.currency || '').toUpperCase();
      const images: string[] = Array.isArray(r.im) ? r.im : [];
      finish({
        ok: !!(r.t || p.amount != null),
        title: r.t || '', brand: r.b || '', image_url: r.i || images[0] || '', images,
        price: p.amount, was_price: w.amount != null && p.amount != null && w.amount > p.amount ? w.amount : null,
        currency, sold_out: !!r.s, sizes: [],
      });
    } catch {
      finish({ ok: false, error: 'error' });
    }
  }

  return (
    <Ctx.Provider value={read}><CancelCtx.Provider value={cancel}>
      {children}
      {job ? (
        <View pointerEvents="none" style={s.hidden} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <WebView
            key={job.key}
            source={{ uri: job.url }}
            injectedJavaScript={PAGE_SCRIPT}
            onMessage={(e) => onMessage(e.nativeEvent.data)}
            onError={() => finish({ ok: false, error: 'error' })}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            mediaPlaybackRequiresUserAction
            allowsInlineMediaPlayback={false}
            originWhitelist={['https://*', 'http://*']}
            setSupportMultipleWindows={false}
          />
        </View>
      ) : null}
    </CancelCtx.Provider></Ctx.Provider>
  );
}

export const usePageReader = () => useContext(Ctx);
export const usePageReaderCancel = () => useContext(CancelCtx);

const s = StyleSheet.create({
  // Real size (some stores don't render in a 0×0 page) but invisible and behind everything.
  hidden: { position: 'absolute', left: 0, top: 0, width: 390, height: 844, opacity: 0, zIndex: -1 },
});
