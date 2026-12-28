import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { Button } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { GENERIC_TIP, STORES, markConnected, type Conn } from '@/lib/stores';

// Any Temu product: signed out, Temu sends it to login.html; signed in, it opens.
const TEMU_CHECK = 'https://www.temu.com/goods.html?goods_id=607566356658043';

// Reads what the page says about the shopper's currency (Shein keeps it in gbCommonInfo or a cookie).
const PROBE = `(function(){try{
  var cur='';var g=window.gbCommonInfo||{};cur=g.currency||g.currencyCode||'';
  if(!cur){var m=document.cookie.match(/(?:^|;\\s*)(?:currency|cur|currencyCode)=([A-Za-z]{3})\\b/);if(m)cur=m[1];}
  if(!cur){for(var i=0;i<localStorage.length&&!cur;i++){var v=localStorage.getItem(localStorage.key(i))||'';var n=v.match(/"currency(?:Code)?"\\s*:\\s*"([A-Z]{3})"/);if(n)cur=n[1];}}
  if(!cur){var me=document.querySelector('meta[property="product:price:currency"],meta[itemprop="priceCurrency"]');if(me)cur=me.getAttribute('content')||'';}
  window.ReactNativeWebView.postMessage(JSON.stringify({probe:1,href:location.href,cur:String(cur).toUpperCase().slice(0,3)}));
}catch(e){window.ReactNativeWebView.postMessage(JSON.stringify({probe:1,href:location.href,cur:''}));}})();true;`;

type Check = { state: 'checking' } | { state: 'bad'; msg: string } | null;

/**
 * Connect a store: the store's own website, inside Stashd. The person picks their country or signs in,
 * then taps Done. Stashd checks it worked before calling it connected. Cookies stay in the phone's
 * web storage, which the hidden reader shares.
 */
export default function Connect() {
  const t = useTheme();
  const { key, name, url } = useLocalSearchParams<{ key: string; name: string; url: string }>();
  const store = STORES.find((s) => s.key === key);
  const start = /^https:\/\//.test(String(url || '')) ? String(url) : 'about:blank';
  const [uri, setUri] = useState(start);
  const [loading, setLoading] = useState(true);
  const [check, setCheck] = useState<Check>(null);
  const web = useRef<ComponentRef<typeof WebView>>(null);
  const here = useRef(start);
  const temuWait = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checkingRef = useRef(false);
  checkingRef.current = check?.state === 'checking';

  const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  const save = async (extra: Partial<Conn>) => { await markConnected(String(key), String(name), start, extra); close(); };
  const hostOf = (h: string) => { try { return new URL(h).hostname.toLowerCase(); } catch { return ''; } };

  function done() {
    setCheck({ state: 'checking' });
    if (key === 'temu') {
      // Open a product: if Temu still sends it to the sign-in page, you're not signed in yet.
      setUri(TEMU_CHECK + '&_t=' + Date.now());
      if (temuWait.current) clearTimeout(temuWait.current);
      temuWait.current = setTimeout(() => decideTemu(true), 20000);
      return;
    }
    web.current?.injectJavaScript(PROBE);
    // The page didn't answer: keep it, unchecked.
    setTimeout(() => { if (checkingRef.current) save({ ok: true, detail: '' }); }, 6000);
  }

  function decideTemu(timedOut = false) {
    if (temuWait.current) clearTimeout(temuWait.current);
    temuWait.current = null;
    if (/\/login\.html/i.test(here.current)) {
      setCheck({ state: 'bad', msg: 'Temu still asks you to sign in. Sign in with your email or phone number (not Google or Apple), then tap Done again.' });
      setUri('https://www.temu.com/login.html');
    } else save({ ok: true, detail: timedOut ? '' : 'Signed in', host: hostOf(here.current) });
  }

  function onNav(n: WebViewNavigation) {
    here.current = n.url;
    if (check?.state === 'checking' && key === 'temu' && !n.loading) {
      // Give Temu a moment to redirect to its sign-in page.
      if (temuWait.current) clearTimeout(temuWait.current);
      temuWait.current = setTimeout(() => decideTemu(), /\/login\.html/i.test(n.url) ? 300 : 3500);
    }
  }

  function onMessage(data: string) {
    let m: { probe?: number; href?: string; cur?: string } = {};
    try { m = JSON.parse(data); } catch { return; }
    if (!m.probe || check?.state !== 'checking') return;
    const href = m.href || '';
    if (key === 'shein') {
      if (m.cur === 'USD') return setCheck({ state: 'bad', msg: 'Shein still shows US dollars here. Pick your country and currency (menu, then Ship to), then tap Done again.' });
      return save({ ok: true, detail: m.cur || '', host: hostOf(href) });
    }
    if (/login|signin|sign-in/i.test(href)) return setCheck({ state: 'bad', msg: `Looks like you're not signed in to ${name} yet. Sign in with your email or phone number, then tap Done again.` });
    save({ ok: true, detail: m.cur || '', host: hostOf(href) });
  }

  const checking = check?.state === 'checking';
  return (
    <SafeAreaView edges={['top']} style={[s.fill, { backgroundColor: t.background }]}>
      <View style={[s.top, { borderBottomColor: t.line }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={close} style={s.side} hitSlop={8}>
          <Text style={[s.back, { color: t.text }]}>‹</Text>
        </Pressable>
        <Text style={[s.title, { color: t.text }]} numberOfLines={1}>Connect {name}</Text>
        <Pressable accessibilityRole="button" onPress={done} disabled={checking} style={s.side} hitSlop={8}>
          {checking ? <ActivityIndicator color={t.accent} /> : <Text style={[s.done, { color: t.accent }]}>Done</Text>}
        </Pressable>
      </View>
      {check?.state === 'bad' ? (
        <View style={[s.bad, { backgroundColor: t.surface, borderBottomColor: t.line }]}>
          <Text style={[s.badText, { color: t.text }]}>{check.msg}</Text>
          <View style={s.badRow}>
            <View style={{ flex: 1 }}><Button title="Try again" onPress={() => setCheck(null)} /></View>
            <View style={{ flex: 1 }}><Button title="Skip for now" quiet onPress={() => save({ ok: false })} /></View>
          </View>
        </View>
      ) : (
        <Text style={[s.tip, { color: t.muted, backgroundColor: t.surface, borderBottomColor: t.line }]}>
          {checking ? `Checking ${name}…` : `${store?.tip || GENERIC_TIP} Your password goes only to ${name}.`}
        </Text>
      )}
      {/* Sign-in pop-ups (e.g. "Continue with email") open in this same page instead of going nowhere. */}
      <View style={s.fill}>
        <WebView
          ref={web}
          source={{ uri }}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onNavigationStateChange={onNav}
          onMessage={(e) => onMessage(e.nativeEvent.data)}
          onOpenWindow={(e) => { const u = e.nativeEvent.targetUrl; if (/^https:\/\//.test(u)) setUri(u); }}
          javaScriptCanOpenWindowsAutomatically
          setSupportMultipleWindows
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          domStorageEnabled
          javaScriptEnabled
          originWhitelist={['https://*']}
          // The store page's browser process was closed (low memory): reload it instead of a blank or closed app.
          onContentProcessDidTerminate={() => web.current?.reload()}
          onRenderProcessGone={() => web.current?.reload()}
        />
        {loading || checking ? <ActivityIndicator style={s.spin} color={t.accent} /> : null}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  top: { minHeight: 48, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  side: { minWidth: 64, height: 44, alignItems: 'center', justifyContent: 'center' },
  back: { fontSize: 32, lineHeight: 34 },
  title: { flex: 1, textAlign: 'center', fontFamily: Fonts.serif, fontSize: 20 },
  done: { fontSize: 13, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
  tip: { fontSize: 13, lineHeight: 18, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  bad: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  badText: { fontSize: 14, lineHeight: 20, marginBottom: 10 },
  badRow: { flexDirection: 'row', gap: 10 },
  spin: { position: 'absolute', top: 40, alignSelf: 'center' },
});
