import { useCallback, useState } from 'react';

// Store back offices (e.g. Sephora's *.commercecloud.salesforce.com) give photo addresses that don't open for shoppers.
const BAD_HOST = /^https?:\/\/[^/]*(commercecloud\.salesforce\.com|\.demandware\.net|sandbox|staging|localhost)[/:]/i;
// Photos that failed to load on this phone (shared by every screen, so a broken one is skipped everywhere).
const broken = new Set<string>();

/** The item's photos, cover first, without repeats or addresses that can't open. */
export function photoList(it: { image_url?: string | null; images?: string[] | null } | null | undefined): string[] {
  if (!it) return [];
  return Array.from(new Set([it.image_url, ...(it.images || [])].filter((u): u is string => !!u && /^(https?:|file:|data:image)/i.test(u) && !BAD_HOST.test(u))));
}

/** Photos that load: a photo that fails is dropped, so the first photo is never blank. */
export function usePhotos(list: string[]): [string[], (u: string) => void] {
  const [, bump] = useState(0);
  const failed = useCallback((u: string) => { if (!broken.has(u)) { broken.add(u); bump((n) => n + 1); } }, []);
  return [list.filter((u) => !broken.has(u)), failed];
}
