import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { REPORT_SCRIPT } from '@/lib/page-report';
import { PAGE_SCRIPT, parsePriceText } from '@/lib/page-script';
import type { ReadResult } from '@/lib/reader';

type Read = (url: string, ms?: number, slow?: boolean) => Promise<ReadResult>;
const Ctx = createContext<Read>(async () => ({ ok: false, error: 'unavailable' }));
const CancelCtx = createContext<() => void>(() => {});
const ReportCtx = createContext<(url: string) => Promise<string>>(async () => '');

/**
 * Backup link reader: opens the store page in an invisible browser on the phone and reads the
 * product from it. Used when Stashd's server reader is blocked or finds no price.
 */
export function PageReaderProvider({ children }: { children: ReactNode }) {
  const [job, setJob] = useState<{ url: string; key: number; report?: boolean; slow?: boolean } | null>(null);
  const reportDone = useRef<((r: string) => void) | null>(null);
  const done = useRef<((r: ReadResult) => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finish = useCallback((r: ReadResult) => {
    if (timer.current) clearTimeout(timer.current);
    const cb = done.current;
    done.current = null;
    setJob(null);
    cb?.(r);
  }, []);

  const read = useCallback<Read>((url, ms = 20000, slow = false) => {
    if (Platform.OS === 'web') return Promise.resolve({ ok: false, error: 'unavailable' });
    done.current?.({ ok: false, error: 'replaced' });
    return new Promise<ReadResult>((resolve) => {
      done.current = resolve;
      setJob({ url, key: Date.now(), slow });
      timer.current = setTimeout(() => finish({ ok: false, error: 'timeout' }), ms);
    });
  }, [finish]);

  /** A page report (what the reader sees on this page), for fixing a store that reads wrong. '' if it fails. */
  const report = useCallback((url: string) => {
    if (Platform.OS === 'web') return Promise.resolve('');
    done.current?.({ ok: false, error: 'replaced' });
    done.current = null;
    return new Promise<string>((resolve) => {
      reportDone.current = resolve;
      setJob({ url, key: Date.now(), report: true });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => { reportDone.current = null; setJob(null); resolve(''); }, 25000);
    });
  }, []);

  /** Stop reading (e.g. the server already found the price). */
  const cancel = useCallback(() => { if (done.current) finish({ ok: false, error: 'cancelled' }); }, [finish]);

  /** Close the hidden page now (left the app, or the page's browser process crashed). */
  const stopAll = useCallback((error: string) => {
    if (timer.current) clearTimeout(timer.current);
    const rep = reportDone.current; reportDone.current = null;
    const cb = done.current; done.current = null;
    setJob(null);
    rep?.(''); cb?.({ ok: false, error });
  }, []);

  // A store page loading in the background uses memory and battery, and iOS may close the app for it:
  // stop as soon as Stashd leaves the screen (the check runs again next time it opens).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st !== 'active') stopAll('background'); });
    return () => sub.remove();
  }, [stopAll]);

  function onMessage(data: string) {
    if (reportDone.current) {
      if (!data.startsWith('STASHDCHECK')) return;
      if (timer.current) clearTimeout(timer.current);
      const cb = reportDone.current; reportDone.current = null; setJob(null); cb(data); return;
    }
    try {
      const r = JSON.parse(data);
      const p = r.p != null && r.p !== '' ? parsePriceText(r.p) : parsePriceText(r.pt);
      const w = parsePriceText(r.wt);
      const currency = (r.c || p.currency || w.currency || '').toUpperCase();
      const images: string[] = Array.isArray(r.im) ? r.im : [];
      finish({
        ok: !!(r.t || p.amount != null || (r.login && images.length)), login: !!r.login,
        title: r.t || '', brand: r.b || '', image_url: r.i || images[0] || '', images,
        price: p.amount, was_price: w.amount != null && p.amount != null && w.amount > p.amount ? w.amount : null,
        currency, sold_out: !!r.s, sizes: [],
      });
    } catch {
      finish({ ok: false, error: 'error' });
    }
  }

  return (
    <Ctx.Provider value={read}><CancelCtx.Provider value={cancel}><ReportCtx.Provider value={report}>
      {children}
      {job ? (
        <View pointerEvents="none" style={s.hidden} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <WebView
            key={job.key}
            source={{ uri: job.url }}
            injectedJavaScript={job.report ? REPORT_SCRIPT : (job.slow ? 'window.__stashdSlow=1;' : '') + PAGE_SCRIPT}
            onMessage={(e) => onMessage(e.nativeEvent.data)}
            onError={() => { if (reportDone.current) return; finish({ ok: false, error: 'error' }); }}
            // Heavy store pages can make the phone close the page's browser process. Without these, iOS waits
            // for the timeout and Android closes the whole app.
            onContentProcessDidTerminate={() => stopAll('error')}
            onRenderProcessGone={() => stopAll('error')}
            // Don't keep store pages' videos/sounds running in the hidden page.
            allowsAirPlayForMediaPlayback={false}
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
    </ReportCtx.Provider></CancelCtx.Provider></Ctx.Provider>
  );
}

export const usePageReader = () => useContext(Ctx);
export const usePageReaderCancel = () => useContext(CancelCtx);
export const usePageReport = () => useContext(ReportCtx);

const s = StyleSheet.create({
  // Real size (some stores don't render in a 0×0 page) but invisible and behind everything.
  hidden: { position: 'absolute', left: 0, top: 0, width: 390, height: 844, opacity: 0, zIndex: -1 },
});
