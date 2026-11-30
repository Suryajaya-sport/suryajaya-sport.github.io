import { readLegacyCatalog, publicCatalogKey } from "./sjs-preview-catalog.js?v=8";
import { renderGoogleMapsReviews } from "./sjs-storefront.js?v=home-21";

const $ = (selector, root = document) => root.querySelector(selector);
const dialog = $('#dialog');
const content = $('#dialog-content');
const categories = ['Semua','Badminton','Bola','Sepatu','Jersey','Kaos Kaki','Gitar & Aksesori'];
const money = amount => 'Rp ' + new Intl.NumberFormat('id-ID').format(amount);
const e = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const wa = text => 'https://wa.me/6282320033333?text='+encodeURIComponent(text);
const cartKey = 'sjs-public-cart-v1';
const catalogKey = 'sjs-preview-public-catalog-v8';
const getForm = form => Object.fromEntries(new FormData(form));
const cartNotes = new Map();
const cart = Object.create(null);
try {
  const entries=JSON.parse(localStorage.getItem(cartKey) || '[]');
  for (const [id,line] of entries) {
    if (typeof id==='string' && Number.isInteger(line?.qty) && line.qty>0 && line.qty<=99) {
      cart[id]=line.qty;
      cartNotes.set(id,String(line.note || '').slice(0,100));
    }
  }
} catch {}

let products = [];
let selected = 'Semua';
let subFilter = '';
let filterSize = '';
let stockOnly = false;
let toastTimer;
let catalogLoaded = false;
const selectedCardVariants = new Map();

// Crisp inline SVG Icons
const SVG_CART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>';
const SVG_WA = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.07 0C5.5 0 .16 5.34.16 11.91c0 2.1.55 4.15 1.59 5.95L0 24l6.31-1.65a11.88 11.88 0 0 0 5.76 1.47h.01c6.57 0 11.91-5.34 11.91-11.91 0-3.18-1.24-6.17-3.47-8.43zM12.08 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.89 7c0 5.45-4.44 9.89-9.9 9.89zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.62.71.23 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z"/></svg>';
const SVG_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
const SVG_ALERT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
const SVG_TAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>';
const SVG_SHIRT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.38 3.46L16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></svg>';
const SVG_SOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6v8.5a4.5 4.5 0 0 1-1.32 3.18l-2.8 2.8a2.83 2.83 0 0 1-4-4l2.12-2.12V3z"/></svg>';
const SVG_BALL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M4.93 4.93c4.08 2.5 6.07 6.86 5.07 14.14"/><path d="M19.07 4.93c-4.08 2.5-6.07 6.86-5.07 14.14"/><line x1="2" y1="12" x2="22" y2="12"/></svg>';
const SVG_SHOE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16h18v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2z"/><path d="M3 16l2.5-7.5L10 10l3-3 4 4 4 2v3"/></svg>';
const SVG_MUSIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';

function notify(message) {
  const el = $('#toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>{ el.hidden=true; },3500);
}

function showDialog(title,body) {
  content.innerHTML = '<header class="dialog-head"><h2 id="dialog-title">'+e(title)+'</h2><button class="close" aria-label="Tutup" type="button">×</button></header><div class="dialog-body">'+body+'</div>';
  $('.close',content).onclick = () => dialog.close();
  if (!dialog.open) dialog.showModal();
}
dialog.addEventListener('click',event=>{ if (event.target===dialog) dialog.close(); });

function formAction(form,handler) {
  const action = form.querySelector('[type="submit"]');
  const feedback = $('.error',form);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    action.disabled = true;
    if (feedback) feedback.textContent='';
    try { await handler(getForm(form)); }
    catch (reason) { if (feedback) feedback.textContent=reason.message; else notify(reason.message); }
    finally { action.disabled=false; }
  });
}

function buttonHandler(root,selector,callback) {
  for (const btn of root.querySelectorAll(selector)) btn.onclick = () => callback(btn);
}

function saveCart() {
  const entries=Object.entries(cart).map(([id,qty])=>[id,{qty,note:cartNotes.get(id)||''}]);
  try { localStorage.setItem(cartKey,JSON.stringify(entries)); } catch {}
  const totalQty = Object.values(cart).reduce((sum,qty)=>sum+qty,0);
  if ($('#cart-count')) $('#cart-count').textContent = totalQty;
  if ($('#mobile-cart-count')) $('#mobile-cart-count').textContent = totalQty;
}

function allVariants() {
  return products.flatMap(product=>product.variants.map(variant=>({...variant,product})));
}


const COLOR_DICT = {
  'white': { label: 'Putih', hex: '#FFFFFF' },
  'putih': { label: 'Putih', hex: '#FFFFFF' },
  'black': { label: 'Hitam', hex: '#0F172A' },
  'hitam': { label: 'Hitam', hex: '#0F172A' },
  'red': { label: 'Merah', hex: '#DC2626' },
  'merah': { label: 'Merah', hex: '#DC2626' },
  'blue': { label: 'Biru', hex: '#2563EB' },
  'biru': { label: 'Biru', hex: '#2563EB' },
  'navy': { label: 'Navy', hex: '#1E3A8A' },
  'navy blue': { label: 'Navy', hex: '#1E3A8A' },
  'sky blue': { label: 'Biru Muda', hex: '#38BDF8' },
  'biru muda': { label: 'Biru Muda', hex: '#38BDF8' },
  'yellow': { label: 'Kuning', hex: '#FACC15' },
  'kuning': { label: 'Kuning', hex: '#FACC15' },
  'neon yellow': { label: 'Kuning Stabilo', hex: '#D9F99D' },
  'stabilo': { label: 'Stabilo', hex: '#A3E635' },
  'green': { label: 'Hijau', hex: '#16A34A' },
  'hijau': { label: 'Hijau', hex: '#16A34A' },
  'tosca': { label: 'Tosca', hex: '#14B8A6' },
  'orange': { label: 'Oranye', hex: '#F97316' },
  'oranye': { label: 'Oranye', hex: '#F97316' },
  'grey': { label: 'Abu-abu', hex: '#94A3B8' },
  'gray': { label: 'Abu-abu', hex: '#94A3B8' },
  'abu': { label: 'Abu-abu', hex: '#94A3B8' },
  'abu-abu': { label: 'Abu-abu', hex: '#94A3B8' },
  'silver': { label: 'Silver', hex: '#CBD5E1' },
  'gold': { label: 'Emas', hex: '#EAB308' },
  'emas': { label: 'Emas', hex: '#EAB308' },
  'purple': { label: 'Ungu', hex: '#9333EA' },
  'ungu': { label: 'Ungu', hex: '#9333EA' },
  'pink': { label: 'Pink', hex: '#EC4899' },
  'maroon': { label: 'Marun', hex: '#881337' },
  'marun': { label: 'Marun', hex: '#881337' },
  'brown': { label: 'Cokelat', hex: '#78350F' },
  'coklat': { label: 'Cokelat', hex: '#78350F' },
  'cokelat': { label: 'Cokelat', hex: '#78350F' }
};

function normalizeColorMeta(rawColor, rawSwatch) {
  const clean = String(rawColor || '').trim();
  if (!clean || clean === 'Standar') return { label: '', hex: '' };
  const key = clean.toLowerCase();
  const mapped = COLOR_DICT[key];
  const label = mapped ? mapped.label : clean;
  const validRawHex = /^#[0-9a-f]{6}$/i.test(rawSwatch || '') ? rawSwatch : '';
  const hex = validRawHex || (mapped ? mapped.hex : '');
  return { label, hex };
}

// ==========================================================================
// NORMALISASI VARIAN UNIVERSAL (Mendukung Varian Model, Varian Warna, & Ukuran)
// ==========================================================================
function extractVariantModel(v, p) {
  if (v.model && String(v.model).trim() && v.model !== 'Standar') {
    return String(v.model).trim();
  }
  const pName = String(p.name || '').trim();
  const vName = String(v.name || '').trim();
  if (vName && vName.toLowerCase() !== pName.toLowerCase()) {
    let diff = vName;
    if (diff.toLowerCase().startsWith(pName.toLowerCase())) {
      diff = diff.slice(pName.length);
    }
    diff = diff.replace(/^[\s\-–:|/()]+|[\s\-–:|/()]+$/g, '').trim();
    // Jika beda dari sekadar nama warna/ukuran, anggap sebagai nama Model/Tipe varian
    if (diff && diff.toLowerCase() !== String(v.color || '').toLowerCase() && diff.toLowerCase() !== String(v.size || '').toLowerCase()) {
      return diff;
    }
  }
  return '';
}

function getVariantAxisInfo(p) {
  const vars = p.variants || [];
  const enriched = vars.map(v => {
    const colorMeta = normalizeColorMeta(v.color, v.swatch);
    const color = colorMeta.label;
    const model = extractVariantModel(v, p);
    const size = v.size && v.size !== 'Standar' ? String(v.size).trim() : '';
    const code = v.code && v.code !== 'Standar' ? String(v.code).trim() : '';
    const swatchHex = colorMeta.hex;
    const hasSwatch = Boolean(swatchHex);
    return { ...v, _color: color, _model: model, _size: size, _code: code, _swatchHex: swatchHex, _hasSwatch: hasSwatch };
  });

  const uniqueColors = [...new Set(enriched.map(v => v._color).filter(Boolean))];
  const uniqueModels = [...new Set(enriched.map(v => v._model).filter(Boolean))];
  const uniqueSizes = [...new Set(enriched.map(v => v._size).filter(Boolean))];

  // Tentukan jenis varian utama item ini: 'model', 'color', 'size', atau 'code'
  let primaryType = 'single';
  if (enriched.length > 1) {
    if (uniqueModels.length > 1 && uniqueColors.length <= 1) primaryType = 'model';
    else if (uniqueColors.length > 1 && uniqueModels.length <= 1) primaryType = 'color';
    else if (uniqueModels.length > 1 && uniqueColors.length > 1) primaryType = 'model_color';
    else if (uniqueSizes.length > 1) primaryType = 'size';
    else primaryType = 'model';
  } else if (enriched.length === 1) {
    if (uniqueModels.length === 1) primaryType = 'model';
    else if (uniqueColors.length === 1) primaryType = 'color';
    else if (uniqueSizes.length === 1) primaryType = 'size';
  }

  return { enriched, uniqueColors, uniqueModels, uniqueSizes, primaryType };
}

function variantChipLabel(ev) {
  // Prioritaskan kombinasi yang paling informatif untuk chip kartu
  const parts = [];
  if (ev._model) parts.push(ev._model);
  if (ev._color && ev._color.toLowerCase() !== ev._model.toLowerCase()) parts.push(ev._color);
  if (ev._size && !parts.includes(ev._size)) parts.push(ev._size);
  if (parts.length) return parts.join(' · ');
  if (ev._code) return ev._code;
  return 'Standar';
}

let catalogRequest;
let lastRefresh=0;
function applyCatalog(next, cached) {
  if (!Array.isArray(next)) return;
  const normalizedList = next.filter(p => p && typeof p === 'object').map(p => {
    const safeVariants = Array.isArray(p.variants) ? p.variants : [];
    const rawName = String(p.name || '').trim();
    const rawCat = String(p.category || '').trim();
    const desc = String(p.description || '').trim();
    const codes = safeVariants.map(v => [v.code, v.name, v.model].filter(Boolean).join(' ')).join(' ');
    const fullContext = (rawName + ' ' + desc + ' ' + codes).toLowerCase();

    // Perbaiki kategori Kaos Kaki (jangan dilabeli Jersey)
    let fixedCategory = rawCat;
    if (/kaos\s*kaki|sock|avo /i.test(rawName)) {
      fixedCategory = 'Kaos Kaki';
    }

    // Lengkapi nama produk yang terlalu umum (misal "Bola Basket" -> "Bola Basket Molten GR7")
    let fixedName = rawName;
    if (/^bola basket$/i.test(rawName)) {
      if (/gr7/i.test(fullContext)) fixedName = 'Bola Basket Molten GR7';
      else if (/gr6/i.test(fullContext)) fixedName = 'Bola Basket Molten GR6';
      else if (/gr5/i.test(fullContext)) fixedName = 'Bola Basket Molten GR5';
      else if (/gg7x/i.test(fullContext)) fixedName = 'Bola Basket Molten GG7X';
      else if (/molten/i.test(fullContext)) fixedName = 'Bola Basket Molten';
    }

    return { ...p, name: fixedName, category: fixedCategory, variants: safeVariants };
  });

  // Gabungkan produk duplikat (nama, kategori, dan harga sama, misal SJS-033-B & SJS-033-C) ke dalam 1 kartu multi-varian
  const mergedMap = new Map();
  for (const item of normalizedList) {
    const validPrices = item.variants.map(v => Number(v.price)).filter(n => Number.isFinite(n) && n > 0);
    const basePrice = validPrices.length ? Math.min(...validPrices) : '';
    const normName = item.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const normCat = item.category.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const mergeKey = [normName, normCat, basePrice].join('||');

    if (!mergedMap.has(mergeKey)) {
      mergedMap.set(mergeKey, {
        ...item,
        variants: item.variants.map(v => ({ ...v, image: v.image || item.image }))
      });
    } else {
      const existing = mergedMap.get(mergeKey);
      const seenVariantIds = new Set(existing.variants.map(v => v.id));
      for (const v of item.variants) {
        if (!seenVariantIds.has(v.id)) {
          existing.variants.push({ ...v, image: v.image || item.image || existing.image });
          seenVariantIds.add(v.id);
        }
      }
      if (!existing.image && item.image) existing.image = item.image;
      if (!existing.description && item.description) existing.description = item.description;
      if (item.created && (!existing.created || Date.parse(item.created) > Date.parse(existing.created))) {
        existing.created = item.created;
      }
    }
  }
  products = [...mergedMap.values()];

  catalogLoaded=true;
  $('#catalog-note').textContent=cached ? 'Menampilkan katalog tersimpan. Stok perlu dikonfirmasi.' : '';
  const statCountEl = $('#hero-stat-count');
  if (statCountEl && products.length) {
    statCountEl.textContent = '✓ ' + products.length + '+ Produk';
  }
  renderHeroFeatured();
  computeNew();
  renderCatalog();
  if ($('#terlaris')) { $('#terlaris').hidden = true; $('#terlaris').remove(); }
  if ($('#rutin')) { $('#rutin').hidden = true; $('#rutin').remove(); }
}

function renderHeroFeatured() {
  const box = $('#hero-featured');
  if (!box) return;
  const withPhoto = products.filter(p => (p.image || p.variants?.some(v => v.image)) && p.variants?.some(v => v.available > 0));
  if (!withPhoto.length) return;

  const picks = [];
  const tagLabels = ['TERLARIS', 'POPULER', 'READY STOK'];
  const matchers = [
    p => /raket|astrox|ezone|nanoflare|windstorm|badminton/i.test(p.name + ' ' + p.category),
    p => /sepatu/i.test(p.category + ' ' + p.name),
    p => /shuttle?cock|kok|bola/i.test(p.name + ' ' + p.category)
  ];

  for (const fn of matchers) {
    const found = withPhoto.find(p => !picks.includes(p) && fn(p));
    if (found) picks.push(found);
  }
  for (const p of withPhoto) {
    if (picks.length >= 3) break;
    if (!picks.includes(p)) picks.push(p);
  }

  box.innerHTML = picks.slice(0, 3).map((p, idx) => {
    const v = getActiveVariant(p);
    const img = v?.image || p.image;
    const priceText = v?.price !== null && v?.price !== undefined ? money(v.price) : 'Cek Harga →';
    return '<button type="button" class="hero-feat-card" data-hero-product="' + e(p.id) + '" data-hero-variant="' + e(v?.id || '') + '">' +
      '<img src="' + e(img) + '" alt="' + e(p.name) + '" loading="eager">' +
      '<div>' +
        '<span class="hero-feat-tag">' + tagLabels[idx] + '</span>' +
        '<div class="hero-feat-title">' + e(p.name) + '</div>' +
        '<div class="hero-feat-price">' + e(priceText) + '</div>' +
      '</div>' +
    '</button>';
  }).join('');

  buttonHandler(box, '[data-hero-product]', btn => openProduct(btn.dataset.heroProduct, btn.dataset.heroVariant));
}

function fetchCatalog(force=false) {
  if (!force && lastRefresh && Date.now()-lastRefresh<60000) return Promise.resolve();
  catalogRequest ??= readLegacyCatalog(publicCatalogKey).then(next=>{
    lastRefresh=Date.now();
    try { localStorage.setItem(catalogKey,JSON.stringify(next)); } catch {}
    applyCatalog(next,false);
  }).catch(()=>{
    if (!catalogLoaded) throw new Error('Katalog gagal dimuat. Coba muat ulang atau hubungi toko.');
    $('#catalog-note').textContent='Menampilkan katalog tersimpan. Stok perlu dikonfirmasi.';
  }).finally(()=>{ catalogRequest=undefined; });
  return catalogRequest;
}

function productMatches(product, text) {
  const source = [product.name,product.description,product.category,...product.variants.map(v=>[v.code,v.name,v.model,v.color,v.size].filter(Boolean).join(' '))].join(' ').toLowerCase();
  return text.split(/\s+/).every(word=>source.includes(word));
}


// ---------- kartu produk Pro Sport 2026 (V22) ----------
let newIds = new Set();
function computeNew() {
  const day = 864e5, recent = products.filter(p=>p.created && Date.now()-Date.parse(p.created) < 30*day);
  newIds = recent.length && recent.length <= Math.max(12, products.length*0.25) ? new Set(recent.map(p=>p.id)) : new Set();
}

function formatCategoryBadge(p) {
  const cat = String(p.category || '').trim();
  const name = String(p.name || '').toLowerCase();
  const low = cat.toLowerCase();

  if (/kaos\s*kaki|sock/.test(low) || /kaos\s*kaki|sock/.test(name)) {
    return SVG_SOCK + '<span>Kaos Kaki</span>';
  }
  if (low === 'bola') {
    if (/basket/.test(name)) return SVG_BALL + '<span>Basket</span>';
    if (/futsal/.test(name)) return SVG_BALL + '<span>Futsal</span>';
    if (/voli|volley/.test(name)) return SVG_BALL + '<span>Voli</span>';
    if (/tenis|tennis/.test(name)) return SVG_BALL + '<span>Tenis</span>';
    return SVG_BALL + '<span>Bola</span>';
  }
  if (low === 'badminton') return SVG_TAG + '<span>Badminton</span>';
  if (low === 'sepatu') return SVG_SHOE + '<span>Sepatu</span>';
  if (low === 'jersey') return SVG_SHIRT + '<span>Jersey</span>';
  if (/gitar/.test(low)) return SVG_MUSIC + '<span>Gitar &amp; Aksesori</span>';
  if (/catur/.test(low) || /catur/.test(name)) return SVG_TAG + '<span>Catur</span>';
  return SVG_TAG + '<span>' + e(cat || 'Olahraga') + '</span>';
}

function formatSpecHint(p, activeVar) {
  const parts = [];
  if (activeVar?.size && activeVar.size !== 'Standar') {
    parts.push('Ukuran ' + activeVar.size);
  }
  if (p.description) {
    const cleanDesc = String(p.description).replace(/\s+/g, ' ').trim();
    if (cleanDesc) parts.push(cleanDesc);
  }
  if (!parts.length && activeVar?.code && activeVar.code !== 'Standar') {
    parts.push('Kode ' + activeVar.code);
  }
  return parts.join(' · ');
}

function getActiveVariant(p) {
  const savedId = selectedCardVariants.get(p.id);
  if (savedId) {
    const found = p.variants.find(v => v.id === savedId);
    if (found) return found;
  }
  const preferred = p.variants.find(v => v.available > 0 && (!filterSize || v.size === filterSize))
    || p.variants.find(v => v.available > 0)
    || p.variants[0];
  if (preferred) selectedCardVariants.set(p.id, preferred.id);
  return preferred;
}

// Setiap item memiliki blok varian (baik varian Model, Warna, Ukuran, maupun 1 varian aktif)
function cardVariantSelectorHtml(p, activeVar) {
  const { enriched, primaryType } = getVariantAxisInfo(p);
  if (!enriched.length) return '';

  const typeLabelMap = {
    model: 'Model:',
    color: 'Warna:',
    model_color: 'Varian:',
    size: 'Ukuran:',
    single: 'Varian:'
  };
  const typeTag = '<span class="card-var-type">' + typeLabelMap[primaryType] + '</span>';

  // Jika hanya ada 1 varian pada item tersebut, tetap tampilkan chip varian aktifnya
  if (enriched.length === 1) {
    const single = enriched[0];
    const dot = single._hasSwatch
      ? '<span class="card-var-dot" style="background:' + single._swatchHex + '"></span>'
      : '';
    const label = variantChipLabel(single);
    return '<div class="card-variant-picker">' +
      '<div class="card-var-group">' +
        typeTag +
        '<span class="card-var-btn is-single" title="' + e(label) + '">' + dot + '<span class="var-txt">' + e(label) + '</span></span>' +
      '</div>' +
    '</div>';
  }

  // Jika ada >1 varian (bisa varian Model atau varian Warna atau kombinasi), tampilkan chip interaktif
  const maxVisible = 4;
  const shown = enriched.slice(0, maxVisible);
  const extraCount = enriched.length - maxVisible;

  const buttons = shown.map(ev => {
    const isSel = ev.id === activeVar.id;
    const isSold = !ev.available || ev.available <= 0;
    const dot = ev._hasSwatch
      ? '<span class="card-var-dot" style="background:' + ev._swatchHex + '"></span>'
      : '';
    const label = variantChipLabel(ev);
    return '<button type="button" class="card-var-btn' + (isSel ? ' is-selected' : '') + (isSold ? ' is-soldout' : '') + '" data-pick-product="' + e(p.id) + '" data-pick-variant="' + e(ev.id) + '" title="' + e(label) + '">' + dot + '<span class="var-txt">' + e(label) + '</span></button>';
  }).join('');

  const moreBtn = extraCount > 0
    ? '<button type="button" class="card-var-more-btn" data-product="' + e(p.id) + '" data-variant="' + e(activeVar.id) + '">+' + extraCount + '</button>'
    : '';

  return '<div class="card-variant-picker">' +
    '<div class="card-var-group">' + typeTag + buttons + moreBtn + '</div>' +
  '</div>';
}

function cardHtml(p) {
  const activeVar = getActiveVariant(p);
  const photoUrl = activeVar?.image || p.image;
  const photo = photoUrl
    ? '<img src="' + e(photoUrl) + '" alt="' + e(p.name) + '" loading="lazy">'
    : '<span class="photo-placeholder">Foto belum tersedia</span>';
  const badgeList = [];
  if (newIds.has(p.id)) badgeList.push('<span class="badge-new">NEW</span>');
  const origPrice = Number(activeVar?.originalPrice ?? activeVar?.compareAtPrice ?? p.originalPrice ?? 0);
  if (activeVar?.promo || p.promo || (origPrice > 0 && activeVar?.price !== null && origPrice > activeVar.price)) {
    badgeList.push('<span class="badge-promo">PROMO</span>');
  }
  if (p.bestseller || Number(p.soldCount || 0) >= 10) {
    badgeList.push('<span class="badge-best">TERLARIS</span>');
  }
  const badge = badgeList.length ? '<div class="card-badges">' + badgeList.join('') + '</div>' : '';

  const live = activeVar && activeVar.available > 0;
  const isLowStock = live && activeVar.available <= 5;
  const priceLabel = activeVar && activeVar.price !== null ? money(activeVar.price) : 'Tanya harga';

  let stockHtml = '';
  let stockClass = 'stock';
  if (!live) {
    stockClass += ' empty-stock';
    stockHtml = 'Habis';
  } else if (isLowStock) {
    stockClass += ' low-stock';
    stockHtml = SVG_ALERT + '<span>Sisa ' + activeVar.available + '</span>';
  } else {
    stockHtml = SVG_CHECK + '<span>Tersedia (' + activeVar.available + ')</span>';
  }

  const canAdd = live && activeVar.price !== null;
  const specHint = formatSpecHint(p, activeVar);
  const waItemText = [
    'Halo Surya Jaya Sport, saya mau pesan / tanya stok:',
    '- ' + cartLabel(activeVar, p) + (activeVar?.price !== null ? ' (' + money(activeVar.price) + ')' : ''),
    'Apakah stoknya ready di toko?'
  ].join('\n');

  return '<article class="product' + (!live ? ' is-out-of-stock' : '') + '" data-card-id="' + e(p.id) + '">' +
    '<div class="product-media">' +
      '<button type="button" tabindex="-1" class="product-hit" data-product="' + e(p.id) + '" data-variant="' + e(activeVar?.id || '') + '" aria-label="Lihat ' + e(p.name) + '">' + badge + photo + '</button>' +
    '</div>' +
    '<div class="product-body">' +
      '<button type="button" tabindex="-1" class="product-text" data-product="' + e(p.id) + '" data-variant="' + e(activeVar?.id || '') + '">' +
        '<span class="product-cat-chip">' + formatCategoryBadge(p) + '</span>' +
        '<strong class="product-name">' + e(p.name) + '</strong>' +
        (specHint ? '<p class="product-spec-hint">' + e(specHint) + '</p>' : '') +
      '</button>' +
      cardVariantSelectorHtml(p, activeVar) +
      '<div class="card-price-row">' +
        '<span class="product-price">' + priceLabel + '</span>' +
        '<span class="' + stockClass + '">' + stockHtml + '</span>' +
      '</div>' +
      '<div class="product-card-actions">' +
        '<button type="button" class="btn-card-detail" data-product="' + e(p.id) + '" data-variant="' + e(activeVar?.id || '') + '">Detail</button>' +
        '<button type="button" class="btn-card-cart" data-quick-add="' + e(activeVar?.id || '') + '" data-quick-name="' + e(cartLabel(activeVar, p)) + '" ' + (!canAdd ? 'disabled' : '') + '>' +
          (canAdd ? SVG_CART + '<span>+ Keranjang</span>' : 'Stok Habis') +
        '</button>' +
        '<a class="btn-card-wa" href="' + wa(waItemText) + '" target="_blank" rel="noopener" title="Pesan / Tanya via WhatsApp" aria-label="Pesan ' + e(p.name) + ' via WhatsApp">' + SVG_WA + '</a>' +
      '</div>' +
    '</div>' +
  '</article>';
}

function bindGridEvents(grid) {
  buttonHandler(grid, '[data-product]', btn => openProduct(btn.dataset.product, btn.dataset.variant));
  buttonHandler(grid, '[data-pick-variant]', btn => {
    const pid = btn.dataset.pickProduct;
    const vid = btn.dataset.pickVariant;
    selectedCardVariants.set(pid, vid);
    const prod = products.find(item => item.id === pid);
    const cardEl = grid.querySelector('[data-card-id="' + CSS.escape(pid) + '"]');
    if (prod && cardEl) {
      cardEl.outerHTML = cardHtml(prod);
      bindGridEvents(grid);
    }
  });
  buttonHandler(grid, '[data-quick-add]', btn => {
    const vid = btn.dataset.quickAdd;
    const v = allVariants().find(x => x.id === vid);
    if (!v || !v.available) return notify('Stok varian ini sedang habis.');
    const max = Math.min(v.available, 99);
    const have = cart[vid] || 0;
    if (have >= max) return notify('Stok ' + btn.dataset.quickName + ' sudah maksimal di keranjang.');
    cart[vid] = have + 1;
    saveCart();
    notify('Masuk keranjang: ' + btn.dataset.quickName);
  });
}

const badmintonSubfilters = [
  { id: '', label: 'Semua Badminton', test: () => true },
  { id: 'raket', label: 'Raket', test: p => /\braket\b|astrox|nanoflare|arcsaber|windstorm|tectonic|halbertec|aeronaut|thruster|auraspeed/i.test(p.name) && !/\bgrip\b|\bsenar\b|\btas\b/i.test(p.name) },
  { id: 'senar', label: 'Senar', test: p => /\bsenar\b|bg66|bg65|exbolt|aerobite|n65|n68|ap64|ap66|vbs/i.test(p.name) },
  { id: 'grip', label: 'Grip', test: p => /\bgrip\b|ac102|overgrip/i.test(p.name) },
  { id: 'shuttlecock', label: 'Shuttlecock', test: p => /shuttle?cock|shutlecock|\bkok\b/i.test(p.name) },
  { id: 'tas', label: 'Tas', test: p => /\btas\b|\bbag\b|ransel|thermo/i.test(p.name) }
];

function pickCategory(category) {
  const allCats = [...new Set([...categories, ...products.map(p => p.category)])];
  const matched = allCats.find(c => c.toLowerCase() === String(category || '').toLowerCase());
  subFilter = '';
  filterSize = '';
  if (matched) {
    selected = matched;
    $('#search').value = '';
  } else {
    selected = 'Semua';
    $('#search').value = category || '';
  }
  renderCatalog();
  $('#katalog').scrollIntoView({ behavior: 'smooth' });
}

function renderCatalog() {
  if (!catalogLoaded) return;
  const tabs = $('#categories');
  const catalogCategories=[...new Set([...categories,...products.map(p=>p.category)])];
  tabs.innerHTML = catalogCategories.map(category=>'<button type="button" aria-pressed="'+(category===selected)+'">'+e(category)+'</button>').join('');
  buttonHandler(tabs,'button',btn=>{
    selected=btn.textContent;
    subFilter='';
    filterSize='';
    $('#search').value='';
    renderCatalog();
    [...tabs.querySelectorAll('button')].find(button=>button.textContent===selected)?.focus({preventScroll:true});
  });
  const scoped = products.filter(p=>selected==='Semua'||p.category===selected);
  const subBox = $('#subfilters');
  if (subBox) {
    if (selected === 'Badminton') {
      const availableSubs = badmintonSubfilters.filter(sf => !sf.id || scoped.some(p => p.variants.length && sf.test(p)));
      if (availableSubs.length > 2) {
        if (!availableSubs.some(sf => sf.id === subFilter)) subFilter = '';
        subBox.hidden = false;
        subBox.innerHTML = availableSubs.map(sf => '<button type="button" data-subfilter="'+e(sf.id)+'" aria-pressed="'+(sf.id===subFilter)+'">'+e(sf.label)+'</button>').join('');
        buttonHandler(subBox, '[data-subfilter]', btn => {
          subFilter = btn.dataset.subfilter;
          filterSize = '';
          renderCatalog();
        });
      } else {
        subFilter = '';
        subBox.hidden = true;
      }
    } else {
      subFilter = '';
      subBox.hidden = true;
    }
  }
  const activeSub = badmintonSubfilters.find(sf => sf.id === subFilter) || badmintonSubfilters[0];
  const subScoped = selected === 'Badminton' && subFilter ? scoped.filter(activeSub.test) : scoped;
  const sizes = [...new Set(subScoped.flatMap(p=>p.variants.map(v=>v.size)))].sort((a,b)=>a.localeCompare(b,'id',{numeric:true}));
  const filters = $('#filters');
  filters.innerHTML = (selected!=='Semua'&&sizes.length>1 ? '<select id="size-filter" aria-label="Filter ukuran atau varian"><option value="">Semua ukuran</option>'+sizes.map(size=>'<option'+(filterSize===size?' selected':'')+'>'+e(size)+'</option>').join('')+'</select>' : '')+'<button type="button" id="in-stock" aria-pressed="'+stockOnly+'">Stok tersedia</button>';
  if ($('#size-filter')) $('#size-filter').onchange = event=>{filterSize=event.target.value;renderCatalog();};
  $('#in-stock').onclick=()=>{stockOnly=!stockOnly;renderCatalog();};
  const text = $('#search').value.toLowerCase().trim();
  const prices = product => product.variants.filter(v=>v.price!==null).map(v=>v.price);
  const price = product => Math.min(...prices(product));
  let candidates = subScoped.filter(p=>p.variants.length&&productMatches(p,text)&&p.variants.some(v=>(!filterSize||v.size===filterSize)&&(!stockOnly||v.available>0)));
  const sort = $('#sort').value;
  if (sort==='name') candidates.sort((a,b)=>a.name.localeCompare(b.name,'id'));
  else if (sort==='new') candidates.sort((a,b)=>(Date.parse(b.created)||0)-(Date.parse(a.created)||0));
  else if (sort) candidates.sort((a,b)=>{
    const aPrice=price(a), bPrice=price(b);
    if (!Number.isFinite(aPrice) || !Number.isFinite(bPrice)) return Number(!Number.isFinite(aPrice))-Number(!Number.isFinite(bPrice));
    return (aPrice-bPrice)*(sort==='high'?-1:1);
  });
  const countEl = $('#catalog-count');
  if (countEl) {
    const label = text ? candidates.length + ' hasil' :
      selected === 'Semua' ? candidates.length + ' produk' :
      subFilter ? candidates.length + ' produk · ' + activeSub.label :
      candidates.length + ' produk · ' + selected;
    countEl.textContent = label;
  }
  const grid = $('#products');
  grid.setAttribute('aria-busy','false');
  grid.innerHTML = candidates.length ? candidates.map(cardHtml).join('') : '<p>Belum ada produk yang cocok.</p>';
  bindGridEvents(grid);
}

function openProduct(id, preselectedVariantId = '') {
  const product = products.find(item=>item.id===id||item.variants.some(v=>v.id===id));
  if (!product?.variants.length) return;
  const params = new URLSearchParams(location.search);
  const requestedVariant = preselectedVariantId || selectedCardVariants.get(product.id) || (id===params.get('produk') ? params.get('varian') : id===params.get('id') ? id : '');
  let variant = product.variants.find(v=>v.id===requestedVariant || (id!==product.id && v.id===id)) ||
    product.variants.find(v=>v.available&&(!filterSize||v.size===filterSize)) || product.variants[0];

  const { enriched, primaryType } = getVariantAxisInfo(product);
  const colors = [...new Map(product.variants.map(v=>[v.color,v])).values()];
  const models = [...new Map(enriched.filter(ev => ev._model).map(ev => [ev._model, ev])).values()];

  showDialog(product.name,'<div class="detail"><div><img id="detail-photo" alt="'+e(product.name)+'"><p id="detail-placeholder" class="photo-placeholder" hidden>Foto belum tersedia</p></div><div><p>'+e(product.description)+'</p><p class="detail-price" id="detail-price"></p><p class="stock" id="detail-stock" aria-live="polite"></p><fieldset id="model-fieldset" hidden><legend id="model-label">Model / Tipe</legend><div class="swatches" id="models"></div></fieldset><fieldset id="color-fieldset"><legend id="color-label">Warna</legend><div class="swatches" id="colors"></div></fieldset><fieldset id="size-fieldset"><legend id="size-label">Ukuran / varian</legend><div class="sizes" id="sizes"></div></fieldset><p class="spec-line" id="spec-line" hidden></p><div class="actions detail-actions"><button id="add" type="button" class="primary">'+SVG_CART+' Masukkan Keranjang</button><a class="btn wa" id="detail-wa" target="_blank" rel="noopener">'+(product.category==='Gitar & Aksesori'?'Tanya untuk Coba di Toko':'Tanya via WhatsApp')+'</a><button id="copy-product" type="button">Salin Link Produk</button></div></div></div>');

  const modelBox=$('#models');
  const colorBox=$('#colors');
  const sizeBox=$('#sizes');

  if (models.length > 1 || (models.length === 1 && primaryType === 'model')) {
    $('#model-fieldset').hidden = false;
    modelBox.innerHTML = models.map(ev => {
      const thumb = ev.image ? '<img class="swatch-photo" src="'+e(ev.image)+'" alt="">' : '';
      return '<button type="button" class="swatch" data-model="'+e(ev._model)+'">'+thumb+e(ev._model)+'</button>';
    }).join('');
  }

  colorBox.innerHTML=colors.map(v=>{
    const cm = normalizeColorMeta(v.color, v.swatch);
    const dot=cm.hex ? '<i style="background:'+cm.hex+'" aria-hidden="true"></i>' :
      v.image ? '<img class="swatch-photo" src="'+e(v.image)+'" alt="">' : '';
    return '<button type="button" class="swatch" data-color="'+e(v.color)+'">'+dot+e(cm.label || v.color)+'</button>';
  }).join('');
  if (colors.length===1 && (colors[0].color === 'Standar' || models.length > 1)) colorBox.closest('fieldset').hidden=true;

  let renderedColor;
  function link() {
    const url = new URL('/',location.origin);
    url.searchParams.set('produk',product.id);
    url.searchParams.set('varian',variant.id);
    return url.href;
  }
  function update() {
    selectedCardVariants.set(product.id, variant.id);
    const activeEnriched = enriched.find(ev => ev.id === variant.id) || enriched[0];
    const image=$('#detail-photo');
    const matchingPhoto=product.variants.find(v=>v.color===variant.color&&v.image)?.image;
    const photo=variant.image||matchingPhoto||product.image;
    if (photo) image.src=photo;
    image.hidden=!photo;
    $('#detail-placeholder').hidden=!!photo;
    image.alt=variant.name||product.name+' '+variantChipLabel(activeEnriched);
    $('#detail-price').textContent=variant.price===null?'Tanya harga':money(variant.price);
    const stock=$('#detail-stock');
    stock.textContent=variant.available ? 'Stok Tanjung Redeb: '+variant.available : 'Varian ini habis';
    stock.classList.toggle('empty-stock',!variant.available);
    stock.classList.toggle('low-stock',variant.available > 0 && variant.available <= 5);
    if (activeEnriched._model) $('#model-label').textContent='Model / Tipe · '+activeEnriched._model;
    $('#color-label').textContent='Warna · '+(normalizeColorMeta(variant.color, variant.swatch).label || variant.color);
    const specParts=[];
    if (activeEnriched._model) specParts.push('Model '+activeEnriched._model);
    if (colors.length===1&&variant.color!=='Standar') specParts.push('Warna '+variant.color);
    if (product.variants.filter(v=>v.color===variant.color).length===1&&variant.size!=='Standar') specParts.push('Ukuran '+variant.size);
    const specLine=$('#spec-line'); specLine.textContent=specParts.join(' · '); specLine.hidden=!specParts.length;
    $('#size-label').textContent='Ukuran / varian · '+variant.size;
    $('#detail-wa').href=wa('Halo Surya Jaya Sport, saya mau tanya '+cartLabel(variant,product)+'. '+link());
    $('#add').hidden=variant.price===null;
    $('#add').disabled=variant.available <= (cart[variant.id]||0) || (cart[variant.id]||0)>=99;

    for (const btn of modelBox.querySelectorAll('button')) {
      btn.setAttribute('aria-pressed', btn.dataset.model === activeEnriched._model);
    }
    for (const btn of colorBox.querySelectorAll('button')) {
      btn.setAttribute('aria-pressed', btn.dataset.color === variant.color);
    }
    if (renderedColor!==variant.color) {
      renderedColor=variant.color;
      const matching=product.variants.filter(v=>v.color===variant.color);
      sizeBox.closest('fieldset').hidden=matching.length===1 || models.length > 1;
      sizeBox.innerHTML=matching.map(v=>'<button type="button" data-id="'+e(v.id)+'" data-sold="'+!v.available+'" aria-label="'+e(v.size+(v.available?' tersedia':' habis'))+'">'+e(v.size)+'</button>').join('');
      buttonHandler(sizeBox,'button',btn=>{ variant=product.variants.find(v=>v.id===btn.dataset.id); update(); });
    }
    for (const btn of sizeBox.querySelectorAll('button')) btn.setAttribute('aria-pressed',btn.dataset.id===variant.id);
  }
  buttonHandler(modelBox,'button',btn=>{
    const chosenModel = btn.dataset.model;
    const target = enriched.find(ev => ev._model === chosenModel && ev.available > 0) || enriched.find(ev => ev._model === chosenModel);
    if (target) {
      variant = product.variants.find(v => v.id === target.id) || variant;
      update();
    }
  });
  buttonHandler(colorBox,'button',btn=>{
    if (btn.dataset.color===variant.color) return;
    const options=product.variants.filter(v=>v.color===btn.dataset.color);
    variant=options.find(v=>v.size===variant.size&&v.available)||options.find(v=>v.available)||options[0];
    update();
  });
  $('#add').onclick=()=>{
    if (variant.price===null || (cart[variant.id]||0)>=Math.min(variant.available,99)) return;
    cart[variant.id]=(cart[variant.id]||0)+1;
    saveCart();
    update();
    const activeEnriched = enriched.find(ev => ev.id === variant.id) || enriched[0];
    $('#detail-stock').textContent='Ditambahkan ke keranjang · '+variantChipLabel(activeEnriched);
  };
  $('#copy-product').onclick=async()=>{
    try { await navigator.clipboard.writeText(link()); $('#copy-product').textContent='Link disalin'; }
    catch { showDialog('Tautan Produk','<input aria-label="Tautan produk" readonly value="'+e(link())+'">'); }
  };
  update();
}

function cartLabel(variant,product) {
  if (!variant) return product?.name || '';
  const model = extractVariantModel(variant, product || {});
  const colorLabel = normalizeColorMeta(variant.color, variant.swatch).label || variant.color;
  const details=[model,colorLabel,variant.size,variant.code].filter((value, idx, arr)=>value&&value!=='Standar'&&arr.indexOf(value)===idx);
  return (variant.name||product.name)+(details.length?' ('+details.join(' / ')+')':'');
}

function openCart() {
  const variants = new Map(allVariants().map(variant=>[variant.id,variant]));
  const rows = Object.entries(cart).map(([id,qty])=>({id,qty,v:variants.get(id)}));
  const valid=rows.length&&rows.every(({v,qty})=>v&&v.price!==null&&qty<=v.available);
  const total=rows.reduce((sum,{v,qty})=>sum+(v?.price||0)*qty,0);
  const entries=rows.map(({id,qty,v})=>{
    const name=v?.name||'Produk tidak tersedia';
    const model = v ? extractVariantModel(v, v.product || {}) : '';
    const details=v ? [model,v.color,v.size].filter((value, idx, arr)=>value&&value!=='Standar'&&arr.indexOf(value)===idx).join(' / ') : '';
    const price=v?.price==null ? 'Tanya harga' : money(v.price);
    const warning=v&&qty>v.available ? 'Stok tersedia '+v.available : '';
    return `<div class="cart-row">
      <div><strong>${e(name)}</strong><br><small>${e([details,price].filter(Boolean).join(' · '))}</small>${warning?'<br><span class="error">'+warning+'</span>':''}</div>
      <input aria-label="Jumlah ${e(name)}" type="number" min="1" max="99" value="${qty}" data-qty="${e(id)}">
      <button type="button" data-remove="${e(id)}">Hapus</button>
      <div class="cart-remark"><label>Catatan <input data-note="${e(id)}" placeholder="Misal: tarikan 28 lbs / warna cadangan" maxlength="100" value="${e(cartNotes.get(id)||'')}"></label></div>
    </div>`;
  }).join('');
  const subtotal=rows.every(({v})=>v && v.price!==null) ? 'Subtotal barang '+money(total) : 'Toko mengonfirmasi harga barang';
  showDialog('Keranjang',rows.length ? entries+'<div class="cart-totals">'+subtotal+'</div><form class="form" id="checkout"><p class="quiet">Pengambilan langsung di toko <strong>Jl. Ahmad Yani 37, Berau</strong> (tidak melayani kirim). Bisa DP/transfer via WhatsApp agar barang disiapkan lebih dulu.</p><p class="error" role="alert">'+(!valid?'Periksa harga dan sesuaikan jumlah dengan stok.':'')+'</p>'+(valid?'<a id="send-wa" class="btn wa" target="_blank" rel="noopener">Kirim Pesanan ke WhatsApp</a>':'')+'</form>' : '<p>Keranjang masih kosong.</p><button class="primary" type="button" id="shop-more">Lanjut Belanja</button>');
  if (!rows.length) {
    $('#shop-more').onclick=()=>{dialog.close();location.hash='katalog';};
    return;
  }
  const refresh=()=>{
    saveCart();
    openCart();
  };
  buttonHandler(content,'[data-remove]',btn=>{
    delete cart[btn.dataset.remove];
    cartNotes.delete(btn.dataset.remove);
    refresh();
  });
  for (const qty of content.querySelectorAll('[data-qty]')) qty.onchange=()=>{
    cart[qty.dataset.qty]=Math.max(1,Math.min(99,Math.floor(Number(qty.value))||1));
    refresh();
  };
  function updateMessage() {
    const send=$('#send-wa');
    if (!send) return;
    const list=rows.map(({id,v,qty})=>{
      const note=cartNotes.get(id)?.trim();
      return '- '+cartLabel(v,v.product)+' × '+qty+(note?' — '+note:'');
    });
    send.href=wa(['Halo Surya Jaya Sport, saya mau pesan (Ambil di Toko):',...list,
      'Mohon konfirmasi stok dan totalnya.'].join('\n'));
  }
  for (const note of content.querySelectorAll('[data-note]')) note.oninput=()=>{
    cartNotes.set(note.dataset.note,note.value.slice(0,100));
    saveCart();
    updateMessage();
  };
  updateMessage();
}

function service() {
  showDialog('Pesan Pasang Senar','<form class="form" id="service"><label>Raket<input name="racket" placeholder="Contoh: Yonex Astrox 88D" required maxlength="100"></label><label>Senar<input name="string" placeholder="Contoh: Powermax Tectonic 65 TI / BG66" maxlength="80"></label><label>Tarikan (lbs)<input name="tension" type="number" min="10" max="45" placeholder="28"></label><button type="submit" class="wa">Hubungi Toko via WhatsApp</button></form>');
  formAction($('#service'),data=>{
    const parts=['Halo Surya Jaya Sport, saya ingin pesan pasang senar.', 'Raket: '+data.racket,
      data.string?'Senar: '+data.string:'',data.tension?'Tarikan: '+data.tension+' lbs':''];
    location.href=wa(parts.filter(Boolean).join('\n'));
  });
}

saveCart();
if ($('#store-reviews')) $('#store-reviews').innerHTML=renderGoogleMapsReviews();
$('#sort').onchange=renderCatalog;
$('#search').oninput=()=>{if(selected!=='Semua'||subFilter){selected='Semua';subFilter='';filterSize='';}renderCatalog();};
$('#search').onkeydown=event=>{if(event.key==='Enter')$('#katalog').scrollIntoView();};
const openCartHandler = async () => {
  try { await fetchCatalog(); openCart(); } catch (reason) { notify(reason.message); }
};
if ($('#cart-open')) $('#cart-open').onclick = openCartHandler;
if ($('#mobile-cart-open')) $('#mobile-cart-open').onclick = openCartHandler;
$('#service-open').onclick=service;

for (const link of document.querySelectorAll('[data-cat],[data-qcat]')) link.onclick=event=>{ event.preventDefault(); pickCategory(link.dataset.cat || link.dataset.qcat); };
for (const btn of document.querySelectorAll('[data-qsearch]')) btn.onclick=event=>{
  event.preventDefault();
  selected='Semua'; filterSize='';
  $('#search').value=btn.dataset.qsearch;
  renderCatalog();
  $('#katalog').scrollIntoView();
};
{
  const msgs=[...document.querySelectorAll('.promo-msg')];
  if (msgs.length>1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let i=0;
    setInterval(()=>{ msgs[i].classList.remove('is-on'); i=(i+1)%msgs.length; msgs[i].classList.add('is-on'); },4500);
  }
}

function openRequestedProduct() {
  const params=new URLSearchParams(location.search);
  const id=params.get('id')||params.get('produk')||params.get('varian');
  if (id) openProduct(id);
}

async function initStorefront() {
  try {
    const cached = JSON.parse(localStorage.getItem(catalogKey) || 'null');
    if (Array.isArray(cached) && cached.length) applyCatalog(cached, true);
  } catch {
    try { localStorage.removeItem(catalogKey); } catch {}
  }

  try {
    await fetchCatalog(true);
    openRequestedProduct();
  } catch (reason) {
    if (!catalogLoaded) {
      const grid = $('#products');
      if (grid) {
        grid.setAttribute('aria-busy', 'false');
        grid.innerHTML = '<p class="error">' + e(reason?.message || 'Katalog gagal dimuat. Silakan muat ulang halaman.') + '</p>';
      }
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initStorefront, { once: true });
} else {
  initStorefront();
}

document.addEventListener('visibilitychange',()=>{
  if (document.visibilityState==='visible'&&!dialog.open) fetchCatalog().catch(()=>{});
});
