/** Emit canonical public metadata only for an explicitly configured deployment. */
export function canonicalMetadata(siteUrl) {
  if (!siteUrl?.trim()) return [];
  let url;
  try { url = new URL(siteUrl.trim()); } catch { return []; }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return [];
  return [{ tag: 'link', attrs: { rel: 'canonical', href: url.origin + '/' }, injectTo: 'head' },
    { tag: 'meta', attrs: { property: 'og:url', content: url.origin + '/' }, injectTo: 'head' }];
}
