# Cleanup — Fix #3: delete only what is confirmed dead

Checked 1 Dec 2026 against every HTML/JS file in the repo
(`index.html`, `admin.html`, `produk/index.html`, `sjs-preview-store.js`,
`sjs-preview-catalog.js`, `sjs-storefront.js`, `sjs-homepage.js`,
`sjs-product-dialog.js`, `admin.js`, `produk/katalog.js`).

## ✅ Safe to delete (no file references them)

| File | Size |
|---|---|
| `sjs-homepage.css` | 45,925 bytes |
| `sjs-homepage.js` | 19,001 bytes |
| `sjs-product-dialog.js` | 8,026 bytes |
| `assets/hero-badminton-navy.webp` | 47,278 bytes |
| `assets/hero-badminton-navy-v2.webp` | 50,982 bytes |
| `assets/hero-sjs-sport-guitar.webp` | 82,588 bytes |
| `assets/badminton-banner.webp` | 73,168 bytes (only used by dead `sjs-homepage.js`) |
| `sjs-berau-hero.jpg` | 146,084 bytes (only used by dead `sjs-homepage.js`) |
| `sjs-mark.png` | 11,666,292 bytes — AFTER uploading `sjs-mark-512-optimized.png` + the patched `index.html` |

Total if all deleted: ~12.1 MB, almost all of it the old logo.

## ❌ Do NOT delete — correction to my first message

I first said `sjs-storefront.js` and `sjs-preview-catalog.js` were dead.
That was wrong: `sjs-preview-store.js` imports both of them, so the
live homepage needs them. Keep them. Likewise keep `brand.css` and
`palette.css` (used by `produk/index.html` and `admin.html`), and keep
`assets/posters/` — `produk/katalog.js` loads product posters from there.

## ⚠️ Check before deleting

- `assets/category-studio/*.jpg` (5 files, ~30–40 KB each) — no reference
  found in any HTML/JS file, but confirm they are not used by an admin
  upload flow before deleting.
- `CARA-UPLOAD.txt` — a how-to note, not code. Keep or delete, your call.

## How to delete on GitHub

Open the file on github.com → top-right `...` → Delete file → Commit.
Do the logo last, after the new logo + patched `index.html` are live.
