// Which addresses are our own proxies (#415). Express walks the X-Forwarded-For chain from the right, skips the
// addresses that are trusted, and takes the first one that is not as the caller (`req.ip`). A number of hops cannot
// do this here: a player comes through a different number of proxies depending on the way in, and one of them,
// Render's own, changes from request to request. An address list does not care how many there are, and a caller who
// puts fake addresses into the header only adds entries to the left of its real address, which are never reached.
//
// What a request goes through before it reaches the API, measured on staging on 21.11.2026:
//   the caller → Cloudflare (the edge of the site) → Render's static site, which forwards /api/* to the API
//   → Cloudflare (the edge of the API) → Render's internal proxy (10.x.x.x) → the server (peer ::1)
// so X-Forwarded-For ends with: caller, Cloudflare, Cloudflare, Render's proxy, Cloudflare, Render's 10.x.x.x.
//
// To measure it again (Render or Cloudflare change something, or the limits count the wrong address): a temporary
// route that answers a request with its own `req.ip`, `req.ips`, socket address and address headers does it, as in
// #469 (removed in #415's last PR, see git history), called through the game's address and on the API service.

/** Cloudflare's published ranges, https://www.cloudflare.com/ips (checked 21.11.2026; they change rarely) */
export const CLOUDFLARE_RANGES = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
] as const;

/**
 * Render's allocation (ARIN, RS-1125): the static site's rewrite reaches the API from 74.220.48.207, an address of
 * it. Render does not publish the addresses of its static sites.
 */
export const RENDER_RANGES = ['74.220.48.0/20'] as const;

/**
 * `loopback` is the peer of the server on Render, `uniquelocal` Render's internal proxy (10.x.x.x). An address
 * outside this list is taken as the caller: if Render or Cloudflare get a new range, players behind it share one
 * counter until the list is updated, which is the behaviour before this list, not a new weakness.
 */
export const TRUSTED_PROXIES: string[] = [
  'loopback',
  'uniquelocal',
  ...CLOUDFLARE_RANGES,
  ...RENDER_RANGES,
];
