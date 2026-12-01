# Surya Jaya Sport — Top 3 Fixes (1 Dec 2026)

Built from the LIVE catalog on 1 Dec 2026, 13:50 WIB (Firestore `publicCatalog`):
70 variants grouped into **60 products**, total stock 1,052.
Prices and stock in the product pages are a snapshot from that moment —
re-generate the pages when prices/stock change in the admin.

## What is in this ZIP (upload everything to the repo root, keep the folders)

| File | What it does |
|---|---|
| `produk/*.html` (60 files) | NEW — one static, Google-readable page per product, e.g. `produk/sjs-023-raket-yonex-arcsaber.html`. Each has title, description, canonical URL, Open Graph, and `Product` JSON-LD with price (IDR), stock / availability, and a WhatsApp order button with the product + code pre-filled. No JavaScript needed to read them. |
| `sitemap.xml` | REPLACES the old one — was 2 URLs, now **63 URLs**: homepage, `/produk/`, privacy page, + 60 product pages. |
| `index.html` | REPLACES — only 1 line changed: the JSON-LD `image` now points to `sjs-mark-512-optimized.png` instead of the 11.6 MB `sjs-mark.png`. Everything else is byte-identical to the live homepage. |
| `sjs-mark-512-optimized.png` (96 KB, 512×512) + `.webp` (8 KB) | NEW — the same logo, 99.2% smaller than `sjs-mark.png` (11,666,292 bytes). |
| `robots.txt` | REPLACES — adds `Disallow: /admin.html` and `/admin.js` so the admin panel is not indexed. It is still reachable directly by you. |
| `CLEANUP.md` | Delete list for Fix #3 — read it before deleting anything. |

## How to upload (GitHub web, no git needed)

1. On github.com/Suryajaya-sport/suryajaya-sport.github.io, open the `produk` folder and upload all 60 `.html` files from this ZIP's `produk/` folder.
2. At the repo root, upload `index.html`, `sitemap.xml`, `robots.txt`, `sjs-mark-512-optimized.png`, `sjs-mark-512-optimized.webp`, `README-TOP3.md`, `CLEANUP.md` (overwrite when asked).
3. Wait 1–2 minutes, then check:
   - https://suryajaya-sport.github.io/produk/sjs-023-raket-yonex-arcsaber.html
   - https://suryajaya-sport.github.io/sitemap.xml (should list 63 URLs)
4. In Google Search Console, submit the sitemap again and Request Indexing for 2–3 product pages. Google can take days to index the rest.

## Data notes / things to fix in the admin

- **3 products are out of stock in this snapshot:** Raket Badminton Yonex/Lining/Victor Tarikan 27-28lbs (SJS-039), VICTOR THRUSTER K BOOM PRO B (SJS-004), Yonex BG5 (SJS-057). Their pages correctly say "Stok habis".
- **1 product has no photo:** Grip Super (SJS-063) — its page uses the shop logo as a fallback. Add a photo in the admin and re-generate.
- **Duplicate code:** `SJS-033-C` appears twice in Firestore (Kaos Kaki Futsal Junior, 6 variants). Worth checking in the admin.
- **Categories** follow your site's own rules, with one manual fix: VICTOR THRUSTER is a racket, so it is filed under Badminton, not Aksesori.
- The live JS catalog is untouched — the homepage keeps working exactly as before. These static pages are an addition, not a replacement.

## What I did NOT change

- No prices were changed. Every price is copied exactly from Firestore.
- `admin.html` / `admin.js` and the Firestore rules were not touched.
- The footer "Panel Toko" link was left in place — remove it only if you want, it is your shortcut to the admin.
