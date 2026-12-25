/** Address used in emailed links. Set explicitly, never taken from the visitor's request, which can be forged. */
export function siteUrl() {
  const url = process.env.SITE_URL;
  if (url) return url.replace(/\/+$/, '');
  if (process.env.NODE_ENV === 'production') throw new Error('Set SITE_URL to the public address of the site, such as https://example.com');
  return 'http://localhost:3000';
}
