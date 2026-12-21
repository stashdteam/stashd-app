// Website links (https://stashdteam.github.io/stashd-app/?i=…, ?b=…, ?u=…) open the matching screen in the app.
// Every other link (stashd://…, sharing, sign-in) passes through unchanged.
const ID = /^[0-9a-f-]{36}$/i;

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    const url = new URL(path, 'stashd://app');
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return path;
    const q = url.searchParams;
    const k = q.get('k');
    const key = k && ID.test(k) ? `?k=${k}` : '';
    const i = q.get('i'), b = q.get('b'), u = q.get('u');
    if (i && ID.test(i)) return `/i/${i}${key}`;
    if (b && ID.test(b)) return `/b/${b}${key}`;
    if (u && /^[a-z0-9_.]{3,20}$/i.test(u)) return `/u/${u.toLowerCase()}`;
    return '/';
  } catch {
    return path;
  }
}
