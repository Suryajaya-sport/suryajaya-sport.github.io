// ==================== SJS SHARED STOREFRONT RENDERER (FRONTPAGE & ADMIN MODE PELANGGAN) ====================
export const LOW_STOCK_LIMIT = 5;
export const CATALOG_WA = "https://wa.me/6282320033333";
export const SENAR_SERVICE_NOTE = "Harga sudah termasuk jasa pasang senar.";
export const RAKET_UNSTRUNG_NOTE = "Harga belum termasuk senar.";

const CATEGORY_TAG_RE = /^\s*\[Kategori:\s*([^\]]+?)\]\s*/i;

export function extractExplicitCategory(desc) {
  const m = CATEGORY_TAG_RE.exec(String(desc || ""));
  return m ? m[1].trim() : "";
}

export function stripCategoryTag(desc) {
  return String(desc || "").replace(CATEGORY_TAG_RE, "").trim();
}

export function escHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

export function formatRp(n) {
  return "Rp " + Math.round(Number(n) || 0).toLocaleString("id-ID");
}


export function normalizeCatalogProduct(item) {
  const name = String(item.name || "").trim();
  if (item.code === "SJS-020" && /^memory shuttlecock merah$/i.test(name)) {
    return { ...item, name: "Memory Shuttlecock", catalogSearchAlias: "Memory Shuttlecock Biru" };
  }
  if (item.code === "SJS-029" && /^nams? shuttlecock$/i.test(name)) {
    return { ...item, name: "NAMS Shuttlecock", catalogSearchAlias: "Nam Shuttlecock" };
  }
  if (item.code === "SJS-036" && /^(catur jumbo|papan catur kayu jumbo xl)$/i.test(name)) {
    return {
      ...item,
      name: "Papan Catur Kayu Jumbo XL",
      catalogSearchAlias: "Catur Jumbo",
      catalogSpec: String(item.catalogSpec || "").trim() || "Ukuran papan 50 × 50 cm"
    };
  }
  if (item.code === "SJS-037" && /^catur besar$/i.test(name)) {
    return { ...item, name: "Papan Catur Kayu Besar", catalogSearchAlias: "Catur Besar" };
  }
  if (item.code === "SJS-038" && /^catur kecil$/i.test(name)) {
    return { ...item, name: "Papan Catur Kayu Kecil", catalogSearchAlias: "Catur kecil" };
  }
  if (item.code === "SJS-001" && /^raket anak termurah$/i.test(name)) {
    return { ...item, name: "Raket Badminton Anak Ekonomis", catalogSearchAlias: "Raket anak termurah" };
  }
  if (item.code === "SJS-002" && /^raket anak 70\s*ribu$/i.test(name)) {
    return { ...item, name: "Raket Badminton Anak Standar", catalogSearchAlias: "Raket Anak 70ribu" };
  }
  if (item.code === "SJS-010" && /^sepatu murah$/i.test(name)) {
    return { ...item, name: "Sepatu Olahraga Ekonomis", catalogSearchAlias: "Sepatu Murah" };
  }
  if (item.code === "SJS-051" && /^piala murah$/i.test(name)) {
    return { ...item, name: "Piala Kejuaraan / Trofi", catalogSearchAlias: "Piala Murah" };
  }
  if (item.code === "SJS-024" && /^nassau bola tenis$/i.test(name)) {
    return { ...item, name: "Nassau Bola Tenis" };
  }
  if (item.code === "SJS-065" && /^inova hitam shuttlecock$/i.test(name)) {
    return { ...item, name: "Inova Hitam Shuttlecock" };
  }
  return item;
}

export function safeHttpsUrl(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

export function thumbnailUrl(url, width = 360) {
  if (!url || !url.includes("/image/upload/")) return url;
  return url.replace("/image/upload/", `/image/upload/c_limit,w_${width},q_auto:eco,f_auto/`);
}

export const MUSIC_RE = /\b(gitar|guitar|ukulele|bass|capo|plektrum|musik|akustik|acoustic|klasik|classic|elektrik|electric|biola|violin|drum|stik\s*drum|cajon|jimbe|harmonika|tama|sonor|zildjian|yamaha\s*f|pyramid|d'?addario|orphee|ernie\s*ball|elixir|fender|nilon|nylon|kawat)\b/i;
export const BALL_ITEM_RE = /\b(futsal|bola|sepak|basket|voli|volley|football|soccer|molten|spalding|mikasa|nassau)\b/i;
export const BADMINTON_STRING_MODEL_RE = /\b(bg\s*\d{1,2}m?(?!\d)|nbg\s*\d{2,3}(?!\d)|exbolt|nanogy|aerobite|aerosonic|ultimax|tectonic\s*65|magnite\s*\d{2,3}|vbs\s*\d{2,3}(?!\d)|jp\s*\d{2,3}|no\.?\s*[157]\s*boost?)\b/i;
export const BADMINTON_BRAND_RE = /\b(badminton|bulutangkis|yonex|lining|li-ning|victor|felet|hi-?qua|maxbolt|hundred|kizuna|toalson|apacs|power\s*max|tectonic|flypower|mizuno|astec|hart|ebox|eagle|prochamps|pro\s*ace|ashaway|gosen|rs\b|reinforce|kawasaki|fleet|babolat)\b/i;
export const NOT_STRING_ITEM_RE = /\b(raket|racket|sepatu|baju|jersey|celana|tas|grip|kok|shuttlecock|kaos|net|piala|taping|bola|basket|futsal|voli|volley|sepak|molten|spalding|mikasa|catur|chess|pingpong|tenis|senapan|peluru|mimis|sepatu\s*roda|skate|deker|sarung\s*tangan|pompa|matras|dumbbell|barbel|skipping|pemasang)\b/i;

const KNOWN_BRANDS = [
  "Yonex", "Li-Ning", "Victor", "Felet", "Hi-Qua", "Maxbolt", "Hundred", "Kizuna",
  "Toalson", "Apacs", "Powermax", "Power Max", "Flypower", "Mizuno", "Astec", "Hart",
  "Ebox", "Eagle", "Prochamps", "Pro Ace", "Ashaway", "Gosen", "Reinforce Speed",
  "Kawasaki", "Fleet", "Babolat", "Specs", "Ortuseight", "Mills", "Nike", "Adidas",
  "Puma", "Joma", "Kelme", "Avo", "Finotti", "Molten", "Spalding", "Mikasa", "Nassau",
  "Kettler", "Speeds", "Tama", "Sonor", "Zildjian", "Yamaha", "Pyramid", "D'Addario",
  "Daddario", "Orphee", "Ernie Ball", "Elixir", "Fender", "Melody", "NAMS", "Memory"
];

export function detectProductBrand(item) {
  const explicit = String(item?.brand || "").trim();
  if (explicit) return explicit;
  const name = String(item?.name || "").trim();
  for (const b of KNOWN_BRANDS) {
    const escaped = b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(name)) {
      if (/^d'?addario$/i.test(b)) return "D'Addario";
      if (/^power\s*max$/i.test(b)) return "Powermax";
      return b;
    }
  }
  return "";
}

export function isSenarBadminton(item) {
  const name = String(item?.name || "").trim();
  const desc = String(item?.description || "").trim();
  const txt = [name, item?.category, desc].filter(Boolean).join(" ");
  if (MUSIC_RE.test(txt)) return false;
  if (BALL_ITEM_RE.test(txt)) return false;
  if (NOT_STRING_ITEM_RE.test(name)) return false;
  if (/\bsenar\s+(raket|badminton|bulutangkis)\b/i.test(name)) return true;
  const hasSenarWord = /\bsenar\b/i.test(name);
  const hasStringModel = BADMINTON_STRING_MODEL_RE.test(name);
  const hasBadmintonBrand = BADMINTON_BRAND_RE.test(txt);
  if (hasSenarWord && (hasStringModel || hasBadmintonBrand)) return true;
  if (hasStringModel && !hasSenarWord && !NOT_STRING_ITEM_RE.test(name)) return true;
  return false;
}


export function isRaketBadminton(item) {
  const name = String(item?.name || "").trim();
  const txt = [name, item?.category].filter(Boolean).join(" ");
  if (MUSIC_RE.test(txt) || BALL_ITEM_RE.test(txt)) return false;
  if (/(grip|tas|cover|sarung|pelindung|grommet|mata\s*itik|senar|kok|shuttlecock|net|sepatu|baju|jersey|celana|kaos|piala|taping|pemasang)/i.test(name)) return false;
  return /(raket|racket)/i.test(name);
}

export function matchesCatalogCategory(item, category) {
  if (category === "all") return true;
  const explicit = extractExplicitCategory(item?.description).toLowerCase();
  if (explicit) {
    if (category === "badminton") return explicit === "badminton";
    if (category === "ball") return explicit === "bola" || explicit === "futsal & bola";
    if (category === "shoes") return explicit === "sepatu";
    if (category === "jersey") return explicit === "jersey";
    if (category === "music") return explicit === "gitar & aksesori" || explicit === "musik";
    if (category === "chess") return explicit === "catur";
    if (category === "sport" || category === "accessory") return explicit === "aksesori" || explicit === "olahraga";
  }
  const name = String(item?.name || "");
  const shoes = /\b(sepatu|sandal)\b/i.test(name) && !/\b(kaos|kaus) kaki\b/i.test(name);
  const jersey = /\b(jersey|baju|kaos|kaus|celana|jaket)\b/i.test(name) && !/\b(kaos|kaus) kaki\b/i.test(name);
  if (category === "shoes") return shoes;
  if (category === "jersey") return jersey;
  const isPingpong = /\b(pingpong|tenis\s*meja)\b/i.test(name);
  const ball = !MUSIC_RE.test(name) && BALL_ITEM_RE.test(name);
  const badminton = !isPingpong && !ball && !MUSIC_RE.test(name) && (isSenarBadminton(item) || /\b(badminton|bulutangkis|raket|shuttlecock|kok|yonex|lining|li-ning|victor|felet|hi-?qua|maxbolt|hundred|kizuna|toalson|apacs|power\s*max|tectonic|flypower|mizuno|astec|hart|ebox|prochamps|ashaway|gosen|bg\s*\d{1,2}m?(?!\d)|nbg\s*\d{2,3}(?!\d)|exbolt|nanogy)\b/i.test(name));
  const music = MUSIC_RE.test(name) || (!badminton && !ball && /\bsenar\b/i.test(name));
  const chess = /\b(catur|chess)\b/i.test(name);
  if (category === "music") return music;
  if (category === "badminton") return badminton;
  if (category === "ball") return ball;
  if (category === "chess") return chess;
  if (category === "sport" || category === "accessory") return !music && !badminton && !ball && !chess && !shoes && !jersey;
  return false;
}

function catalogPhotoUrl(item) {
  const url = safeHttpsUrl(item?.imageUrl);
  if (!url) return "";
  const isAvoSock = item?.code === "SJS-033" || item?.variantGroup === "2YIkiT7eTSx1uS7pahLM";
  if (isAvoSock) {
    try {
      if (new URL(url).pathname.endsWith("/2YIkiT7eTSx1uS7pahLM-1795827552702.webp")) return "";
    } catch {}
  }
  return url;
}

export function productImageMarkup(item, extraClass = "", width = 360, eager = false) {
  const url = catalogPhotoUrl(item);
  const shortName = escHtml(String(item?.name || "Surya Jaya Sport").slice(0, 38));
  const altText = escHtml(item?.name ? `${item.name} - Surya Jaya Sport Berau` : "Foto produk Surya Jaya Sport Berau");
  if (url) {
    const cleanUrl = escHtml(url);
    return `<div class="${extraClass} relative overflow-hidden bg-white" style="position:relative;width:100%;aspect-ratio:4/3;overflow:hidden;background:#ffffff;"><img src="${cleanUrl}" data-orig-src="${cleanUrl}" alt="${altText}" loading="eager" decoding="async" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center center;display:block;opacity:1;visibility:visible;"></div>`;
  }
  return `<div class="${extraClass} relative overflow-hidden flex flex-col items-center justify-center p-3 text-center" style="position:relative;width:100%;aspect-ratio:4/3;background:linear-gradient(155deg,#f8fafc 0%,#e2e8f0 100%);border:1px solid #cbd5e1;">
    <img src="/sjs-home-mark.png" alt="Surya Jaya Sport" loading="eager" decoding="async" style="width:44px;height:44px;object-fit:contain;border-radius:10px;background:#fff;padding:4px;box-shadow:0 2px 6px rgba(15,23,42,.12);opacity:1;visibility:visible;">
    <span style="margin-top:6px;font-size:10px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#0f172a;">SURYA JAYA SPORT</span>
    <span style="margin-top:3px;font-size:11px;font-weight:700;line-height:1.25;color:#334155;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${shortName}</span>
  </div>`;
}

const COLOR_HEX = {
  hitam: "#1F2937", black: "#1F2937",
  putih: "#F3F4F6", white: "#F3F4F6",
  merah: "#D32F2F", red: "#D32F2F",
  biru: "#1E5FD0", blue: "#1E5FD0",
  "biru tua": "#003B7A", "biru navy": "#003B7A", navy: "#003B7A",
  "biru muda": "#38BDF8", sky: "#38BDF8", cyan: "#06B6D4",
  hijau: "#2E9E5B", green: "#2E9E5B",
  kuning: "#F4C20D", yellow: "#F4C20D",
  oranye: "#FF6B00", orange: "#FF6B00", jingga: "#FF6B00",
  abu: "#8A94A3", "abu-abu": "#8A94A3", grey: "#8A94A3", gray: "#8A94A3",
  cream: "#E8D8B8", krem: "#E8D8B8", beige: "#E8D8B8",
  pink: "#EC6FA6", ungu: "#7E57C2",
  coklat: "#8B5A2B", cokelat: "#8B5A2B", brown: "#8B5A2B",
  emas: "#C9A227", gold: "#C9A227",
  silver: "#C0C6CF", perak: "#C0C6CF"
};

export function colorHex(name) {
  return COLOR_HEX[String(name || "").trim().toLowerCase()] || "";
}

export function colorDotHtml(name, size = 16) {
  const hex = colorHex(name);
  if (!hex) return "";
  const label = escHtml(name);
  return `<span title="${label}" aria-hidden="true" style="display:inline-block;width:${size}px;height:${size}px;border-radius:50%;background:${hex};border:1px solid rgba(15,23,42,.28);flex:none"></span>`;
}

export function variantGroupKey(item) {
  if (item.variantGroup) return "g:" + String(item.variantGroup).trim();
  const name = String(item.name || "").trim().toLowerCase();
  const color = String(item.color || "").trim().toLowerCase();
  if (color && name.length > color.length + 3 && name.endsWith(" " + color)) {
    return "n:" + name.slice(0, -color.length).trim();
  }
  return "n:" + name;
}

export function variantShortLabel(item) {
  return [item.size, item.color].map(v => String(v || "").trim()).filter(Boolean).join(" · ") || item.code || "Standar";
}

export function getProductVariants(catalogList, item) {
  const key = variantGroupKey(item);
  const list = catalogList.filter(p => variantGroupKey(p) === key);
  return list.length > 1 ? list : [item];
}

export function groupCatalogProducts(list) {
  const groups = new Map();
  for (const item of list) {
    const key = variantGroupKey(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.values()].map(variants => {
    const primary = variants.find(v => v.id === v.variantGroup && Number(v.stock || 0) > 0 && catalogPhotoUrl(v))
      || variants.find(v => Number(v.stock || 0) > 0 && catalogPhotoUrl(v))
      || variants.find(v => catalogPhotoUrl(v))
      || variants.find(v => v.id === v.variantGroup && Number(v.stock || 0) > 0)
      || variants.find(v => Number(v.stock || 0) > 0)
      || variants[0];
    const totalStock = variants.reduce((s, v) => s + Math.max(0, Number(v.stock || 0)), 0);
    const prices = variants.filter(v => totalStock === 0 || Number(v.stock) > 0).map(v => Number(v.price || 0)).filter(p => p > 0);
    const minPrice = prices.length ? Math.min(...prices) : Number(primary.price || 0);
    const maxPrice = prices.length ? Math.max(...prices) : minPrice;
    return { primary, variants, totalStock, minPrice, maxPrice };
  });
}

export function isCatalogAssortment(item, variants) {
  return variants.length === 1 && !item.variantGroup && (
    /^(?:\[SJS-\d+\]\s*)?jersey olahraga$/i.test(String(item.name || "").trim())
  );
}

function productCodeLabel(item) {
  const code = String(item.code ?? "").trim();
  return code ? `Kode: ${code}` : "";
}

function productWhatsAppMessage(item, { soldOut, inquiry, includeVariant = false }) {
  const variant = includeVariant ? [item.size, item.color].filter(Boolean).join(" / ") : "";
  const details = [productCodeLabel(item), variant].filter(Boolean).join(" · ");
  const product = item.name + (details ? ` (${details})` : "");
  if (soldOut) return `Halo Surya Jaya Sport, kapan ${product} tersedia lagi?`;
  if (inquiry) return `Halo Surya Jaya Sport, berapa harga ${product} dan apakah stoknya tersedia?`;
  return `Halo Surya Jaya Sport, apakah ${product} tersedia?\nPilihan saya (ambil di toko / kirim): ...\nJika dikirim, kecamatan, kota/kabupaten, dan kode pos: ...\nMohon konfirmasi total dan ongkir jika dikirim.`;
}

function prefersPhotoSwatch(item) {
  return /\b(baju|kaos|jersey|jaket|celana|rok|sepatu|sandal|topi|tas|kaos\s*kaki)\b/i.test(String(item?.name || ""));
}

function variantSwatchButton(v, size = 24, photoFirst = false, activeId = "") {
  const label = escHtml(variantShortLabel(v));
  const out = Number(v.stock || 0) <= 0;
  const isActive = v.id === activeId;
  const photo = catalogPhotoUrl(v);
  const hex = photoFirst && photo ? "" : colorHex(v.color);
  const borderCss = isActive ? "2px solid #0f172a;box-shadow:0 0 0 2px #facc15;" : "1px solid rgba(100,116,139,.65);";
  const base = `display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:${hex ? "50%" : "6px"};border:${borderCss}overflow:hidden;padding:0;flex:none;background:${hex || "#ffffff"};color:#0f172a;font-size:9px;font-weight:800;cursor:pointer;${out ? "opacity:.45;" : ""}`;
  let inner = "";
  if (!hex && photo) {
    inner = `<img src="${escHtml(photo)}" alt="" loading="eager" decoding="async" style="width:100%;height:100%;object-fit:contain;display:block;">`;
  } else if (!hex) {
    const shortTag = escHtml(String(v.color || v.size || "V").trim().slice(0, 2).toUpperCase());
    inner = `<span>${shortTag}</span>`;
  }
  return `<button type="button" data-select-variant="${escHtml(v.id)}" class="sjs-swatch-btn${isActive ? " is-active" : ""}" aria-pressed="${isActive}" aria-label="Pilih varian ${label}${out ? ", stok habis" : ""}" title="${label}" style="${base}">${inner}</button>`;
}

export function buildCatalogCardHtml({ primary: item, variants, totalStock, minPrice, maxPrice }, index, { studio = false, compact = false, selectedId = "" } = {}) {
  const activeItem = (selectedId && variants.find(v => v.id === selectedId)) || item;
  const hasVariants = variants.length > 1;
  const isSpecificSelected = Boolean(selectedId && hasVariants);
  const effectiveStock = isSpecificSelected ? Math.max(0, Number(activeItem.stock || 0)) : totalStock;
  const outOfStock = effectiveStock <= 0;
  const inquiry = isCatalogAssortment(activeItem, variants);
  const limited = !outOfStock && effectiveStock < LOW_STOCK_LIMIT;

  const displayMin = isSpecificSelected ? Number(activeItem.price || 0) : minPrice;
  const displayMax = isSpecificSelected ? displayMin : maxPrice;
  const originalPrice = Number(activeItem.originalPrice || activeItem.compareAtPrice || 0);
  const hasDiscount = !inquiry && !outOfStock && originalPrice > displayMin && displayMin > 0;
  const discountPct = hasDiscount ? Math.round(((originalPrice - displayMin) / originalPrice) * 100) : 0;

  const priceLabel = inquiry
    ? "Tanya harga"
    : displayMin !== displayMax
      ? `Mulai ${formatRp(displayMin)}`
      : formatRp(displayMin);
  const msg = productWhatsAppMessage(activeItem, { soldOut: outOfStock, inquiry, includeVariant: !hasVariants || isSpecificSelected });
  const showSenarNote = isSenarBadminton(activeItem);
  const showRaketNote = isRaketBadminton(activeItem);
  const brand = detectProductBrand(activeItem);

  let topBadgeText = "";
  let topBadgeClass = "sjs-photo-badge";
  if (outOfStock) {
    topBadgeText = "Stok habis";
    topBadgeClass += " is-out";
  } else if (hasDiscount && discountPct >= 5) {
    topBadgeText = `-${discountPct}%`;
    topBadgeClass += " is-discount";
  } else if (limited) {
    topBadgeText = "Stok terbatas";
    topBadgeClass += " is-limited";
  } else if (activeItem.isNew || activeItem.featured) {
    topBadgeText = "Unggulan";
    topBadgeClass += " is-new";
  }

  const isJunkVariantLabel = lbl => {
    const clean = String(lbl || "").trim().toLowerCase();
    if (!clean) return true;
    if (/^(0\s*&\s*1|1\s*&\s*0|senua|semua|standar|default|n\/a|null|undefined)$/i.test(clean)) return true;
    return false;
  };
  const textVariants = hasVariants
    ? variants.filter(v => {
        const rawLbl = String(v.size || "").trim();
        if (!rawLbl || isJunkVariantLabel(rawLbl)) return false;
        return true;
      })
    : (String(activeItem.size || "").trim() && !isJunkVariantLabel(activeItem.size) ? [activeItem] : []);

  const sizeChipsHtml = textVariants.length > 0
    ? `<div class="sjs-variant-chips" role="group" aria-label="Pilihan ukuran atau tipe">${textVariants.slice(0, 6).map(v => {
        const rawSz = String(v.size || variantShortLabel(v)).trim();
        const lbl = escHtml(rawSz);
        const fullTitle = escHtml(variantShortLabel(v));
        const vOut = Number(v.stock || 0) <= 0;
        const isAct = v.id === activeItem.id;
        return `<button type="button" data-select-variant="${escHtml(v.id)}" aria-pressed="${isAct}" class="sjs-variant-chip${isAct ? " is-active" : ""}${vOut ? " is-out" : ""}" title="${fullTitle}${vOut ? " (Habis)" : ""}">${lbl}</button>`;
      }).join("")}${textVariants.length > 6 ? `<button type="button" data-view-product="${escHtml(activeItem.id)}" class="sjs-variant-chip">+${textVariants.length - 6}</button>` : ""}</div>`
    : "";

  const photoFirst = prefersPhotoSwatch(activeItem);
  const distinctColors = hasVariants ? variants.filter(v => Boolean(String(v.color || "").trim()) || Boolean(catalogPhotoUrl(v))) : [];
  const swatchRow = distinctColors.length > 1 && textVariants.length === 0
    ? `<div class="sjs-swatch-row" role="group" aria-label="Pilihan warna dan motif">${distinctColors.slice(0, 6).map(v => variantSwatchButton(v, 22, photoFirst, activeItem.id)).join("")}${distinctColors.length > 6 ? `<span class="text-[11px] font-bold text-slate-500">+${distinctColors.length - 6}</span>` : ""}</div>`
    : "";

  const hasVariantRow = Boolean(sizeChipsHtml || swatchRow);

  const stockLineHtml = outOfStock
    ? `<p class="sjs-card-stock is-out">Stok habis</p>`
    : inquiry
      ? `<p class="sjs-card-stock">Tanya harga &amp; stok via WA</p>`
      : limited
        ? `<p class="sjs-card-stock is-limited">Sisa ${effectiveStock} buah</p>`
        : `<p class="sjs-card-stock">Stok tersedia (${effectiveStock})</p>`;

  const primaryActionBtn = outOfStock
    ? `<button type="button" disabled class="shop-button sjs-btn-soldout"><i class="fa-solid fa-ban" aria-hidden="true"></i> Stok habis</button>`
    : inquiry ? ""
    : hasVariants && !isSpecificSelected
      ? `<button type="button" data-view-product="${escHtml(activeItem.id)}" class="shop-button shop-button-gold-cart"><i class="fa-solid fa-layer-group" aria-hidden="true"></i> Pilih Varian</button>`
      : `<button type="button" data-add-cart="${escHtml(activeItem.id)}" class="shop-button shop-button-gold-cart"><i class="fa-solid fa-cart-shopping" aria-hidden="true"></i> + Keranjang</button>`;

  const actions = outOfStock
    ? `<div class="catalog-card-actions is-soldout">
        ${primaryActionBtn}
        <a href="${CATALOG_WA}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener noreferrer" aria-label="Tanya ketersediaan ${escHtml(activeItem.name)} via WhatsApp" title="Tanya kapan tersedia lagi" class="shop-button shop-button-wa-icon"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i></a>
      </div>`
    : `<div class="catalog-card-actions">
        ${primaryActionBtn}
        <a href="${CATALOG_WA}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener noreferrer" aria-label="${inquiry ? "Tanya harga dan stok" : "Pesan"} ${escHtml(activeItem.name)} via WhatsApp" title="${inquiry ? "Tanya harga dan stok" : "Pesan via WhatsApp"}" class="shop-button shop-button-wa-icon${inquiry ? " col-span-2" : ""}"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i></a>
      </div>`;

  const variantIdsAttr = hasVariants ? ` data-variant-ids="${escHtml(variants.map(v => v.id).join(","))}"` : "";

  return `
  <article class="catalog-card ${studio ? "catalog-card-studio" : ""} ${outOfStock ? "is-out-of-stock" : ""}" data-card-index="${index}"${variantIdsAttr}>
    ${studio ? `<div class="catalog-studio-head">
      <span>Surya Jaya Sport</span>
      ${activeItem.code ? `<span class="catalog-card-sku" title="SKU: ${escHtml(activeItem.code)}">${escHtml(activeItem.code)}</span>` : ""}
    </div>` : ""}
    <div class="catalog-card-photo-wrap" data-view-product="${escHtml(activeItem.id)}" role="button" tabindex="0" aria-label="Lihat detail ${escHtml(activeItem.name)}">
      ${topBadgeText ? `<span class="${topBadgeClass}">${escHtml(topBadgeText)}</span>` : ""}
      ${productImageMarkup(activeItem, "catalog-card-photo", 400, index < 2)}
    </div>
    <div class="catalog-card-body">
      <div class="sjs-card-top">
        ${brand ? `<span class="sjs-card-brand">${escHtml(brand)}</span>` : ""}
        <h3 class="catalog-card-title" data-view-product="${escHtml(activeItem.id)}">${escHtml(activeItem.name)}</h3>
        ${!studio ? `<p class="sjs-card-code text-xs">${escHtml(productCodeLabel(activeItem))}</p>` : ""}
        ${hasVariantRow ? `<div class="sjs-card-variants">${sizeChipsHtml}${swatchRow}</div>` : ""}
        ${showSenarNote && !studio ? `<p class="senar-service-note"><i class="fa-solid fa-circle-check" aria-hidden="true"></i><span>${SENAR_SERVICE_NOTE}</span></p>` : ""}
        ${showRaketNote && !studio ? `<p class="senar-service-note is-unstrung"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><span>${RAKET_UNSTRUNG_NOTE}</span></p>` : ""}
      </div>
      <div class="catalog-card-bottom">
        <div class="catalog-card-facts">
          <div>
            ${studio && showSenarNote && !inquiry ? '<span class="catalog-studio-price-label">Termasuk pasang</span>' : ""}
            <div class="sjs-price-row">
              <p class="catalog-card-price">${priceLabel}</p>
              ${hasDiscount ? `<span class="sjs-original-price">${formatRp(originalPrice)}</span>` : ""}
            </div>
            ${stockLineHtml}
          </div>
          ${!compact ? `<button type="button" class="catalog-detail-link" data-view-product="${escHtml(activeItem.id)}" aria-haspopup="dialog" aria-label="Lihat detail ${escHtml(activeItem.name)}">Detail <span aria-hidden="true">→</span></button>` : ""}
        </div>
        ${actions}
      </div>
    </div>
  </article>`;
}

export function renderCustomerViewTemplate(container, { isAdminPreview = false, homepage = false } = {}) {
  if (!container) return;
  const adminBannerHtml = isAdminPreview ? `
    <div id="customerPreviewBanner" class="customer-preview-banner no-print" role="region" aria-label="Bar Pelanggan">
      <div class="flex flex-wrap items-center gap-3">
        <a href="#top" class="inline-flex items-center gap-2.5 text-white no-underline">
          <img src="sjs-mark-192.png" alt="Logo Surya Jaya Sport" width="38" height="38" class="w-9 h-9 rounded-xl bg-white p-1 object-contain">
          <div>
            <strong class="block text-sm font-extrabold uppercase tracking-wide text-white leading-tight">Surya Jaya Sport</strong>
            <span class="block text-[11px] font-semibold text-slate-300">Jl. Ahmad Yani 37, Berau · 08.00–21.00 WITA</span>
          </div>
        </a>
        <nav class="hidden md:flex items-center gap-1 bg-slate-900/80 border border-slate-700/80 rounded-full px-2 py-1 text-xs font-bold text-slate-200" aria-label="Menu pelanggan">
          <a href="#produk-unggulan" class="px-2.5 py-1 rounded-full hover:bg-slate-800 hover:text-amber-300">Unggulan</a>
          <a href="#kategori-unggulan" class="px-2.5 py-1 rounded-full hover:bg-slate-800 hover:text-amber-300">Kategori</a>
          <a href="#publicProductCatalog" class="px-2.5 py-1 rounded-full hover:bg-slate-800 hover:text-amber-300">Katalog</a>
          <a href="#cara-pesan" class="px-2.5 py-1 rounded-full hover:bg-slate-800 hover:text-amber-300">Cara Pesan</a>
          <a href="#lokasi-toko" class="px-2.5 py-1 rounded-full hover:bg-slate-800 hover:text-amber-300">Lokasi</a>
        </nav>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" id="openCatalogCart" class="shop-button shop-button-secondary !min-h-9 !py-1.5 !px-3 !text-xs">
          <i class="fa-solid fa-basket-shopping" aria-hidden="true"></i>
          <span>Keranjang</span>
          <span id="catalogCartCount" class="rounded-full bg-amber-400 text-slate-950 px-1.5 py-0.5 text-[11px] font-extrabold">0</span>
        </button>
        <a href="https://wa.me/6282320033333" target="_blank" rel="noopener noreferrer" class="shop-button shop-button-wa !min-h-9 !py-1.5 !px-3 !text-xs">
          <i class="fa-brands fa-whatsapp" aria-hidden="true"></i> 0823-200-33333
        </a>
        <button type="button" id="btnBannerBackToAdmin" class="shop-button shop-button-accent !min-h-9 !py-1.5 !px-3.5 !text-xs">
          <i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Kembali ke Admin
        </button>
      </div>
    </div>` : "";

  container.innerHTML = `
    ${adminBannerHtml}
    ${homepage ? "" : `
    <section class="shop-hero" aria-labelledby="catalogPageTitle">
      <div class="shop-hero-content">
        <p class="shop-eyebrow"><i class="fa-solid fa-store" aria-hidden="true"></i> Jl. Ahmad Yani 37, Tanjung Redeb, Berau · Sejak 1984</p>
        <h2 id="catalogPageTitle" tabindex="-1">Perlengkapan Olahraga<br><span class="shop-hero-accent">&amp; Alat Musik Berau</span></h2>
        <p class="text-[15px] text-slate-200 leading-relaxed">Raket badminton, shuttlecock, senar (gratis jasa pasang), bola futsal, catur, hingga aksesori gitar dengan harga jujur dan stok nyata langsung di toko kami.</p>
        <div class="shop-hero-actions pt-1">
          <a class="shop-button shop-button-accent" href="#publicProductCatalog">Jelajahi Katalog <i class="fa-solid fa-arrow-down" aria-hidden="true"></i></a>
          <a class="shop-button shop-button-wa" href="https://wa.me/6282320033333" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp text-base" aria-hidden="true"></i> Chat WhatsApp</a>
          <a class="shop-button shop-button-outline" href="#cara-pesan">Cara Pesan</a>
        </div>
        <div class="hero-trust-stats" aria-label="Statistik Kepercayaan Toko">
          <div class="hero-trust-stat"><span>✅</span><span>500+ Produk</span></div>
          <div class="hero-trust-stat"><span>✅</span><span>1000+ Pelanggan</span></div>
          <div class="hero-trust-stat"><span>✅</span><span>Buka Setiap Hari</span></div>
          <div class="hero-trust-stat"><span>✅</span><span>Toko Fisik Berau</span></div>
        </div>
      </div>
      <div class="hero-visual-stage">
        <figure class="hero-visual-card">
          <img src="hero-surya-jaya-sport.webp" alt="Koleksi Raket Badminton, Shuttlecock, dan Bola Futsal di Surya Jaya Sport Berau" width="600" height="450" fetchpriority="high">
          <figcaption class="hero-visual-caption">
            <div>
              <strong class="block text-xs font-extrabold text-white">Raket · Shuttlecock · Bola Futsal</strong>
              <span class="block text-[11px] font-semibold text-slate-300">Cek stok langsung &amp; ambil di toko</span>
            </div>
            <span class="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-extrabold shrink-0">08.00–21.00</span>
          </figcaption>
        </figure>
      </div>
    </section>
    `}

    <section class="flex flex-col gap-3" aria-label="Kenapa Belanja di Surya Jaya Sport">
      <div class="catalog-heading">
        <h2>Kenapa Belanja di Surya Jaya Sport</h2>
        <span class="text-xs font-bold text-slate-500">Katalog toko lokal Berau · Konfirmasi cepat lewat WhatsApp</span>
      </div>
      <div class="fun-highlights-strip">
        <div class="fun-highlight-pill">
          <span class="fun-highlight-icon is-navy"><i class="fa-solid fa-circle-check" aria-hidden="true"></i></span>
          <div>
            <strong class="block text-sm font-extrabold text-slate-900">Stok Toko</strong>
            <span class="text-xs font-semibold text-slate-600">Diperbarui berkala · konfirmasi via WhatsApp</span>
          </div>
        </div>
        <div class="fun-highlight-pill">
          <span class="fun-highlight-icon is-blue"><i class="fa-solid fa-feather-pointed" aria-hidden="true"></i></span>
          <div>
            <strong class="block text-sm font-extrabold text-slate-900">Gratis Pasang Senar</strong>
            <span class="text-xs font-semibold text-slate-600">Untuk semua senar badminton</span>
          </div>
        </div>
        <div class="fun-highlight-pill">
          <span class="fun-highlight-icon is-yellow"><i class="fa-solid fa-clock" aria-hidden="true"></i></span>
          <div>
            <strong class="block text-sm font-extrabold text-slate-900">Buka Setiap Hari</strong>
            <span class="text-xs font-semibold text-slate-600">Senin–Minggu 08.00–21.00 WITA</span>
          </div>
        </div>
        <div class="fun-highlight-pill">
          <span class="fun-highlight-icon is-green"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i></span>
          <div>
            <strong class="block text-sm font-extrabold text-slate-900">Bisa DP via WhatsApp</strong>
            <span class="text-xs font-semibold text-slate-600">Barang disiapkan, ambil di toko</span>
          </div>
        </div>
      </div>
    </section>

    <section id="produk-unggulan" class="flex flex-col gap-3" aria-labelledby="featuredProductsTitle">
      <div class="catalog-heading">
        <div>
          <h2 id="featuredProductsTitle" class="!text-[#facc15]">&#11088; Produk Unggulan &amp; Promo Pilihan</h2>
          <span class="text-xs font-bold text-slate-500">Produk unggulan pilihan Surya Jaya Sport Berau</span>
        </div>
        <a href="#publicProductCatalog" class="shop-button shop-button-secondary !min-h-10 !py-2 !px-4 !text-xs">Lihat Semua Produk <i class="fa-solid fa-arrow-down" aria-hidden="true"></i></a>
      </div>
      <div id="featuredProductsGrid" class="catalog-grid"></div>
      <div class="flex justify-center pt-1">
        <a href="#publicProductCatalog" class="shop-button shop-button-primary px-6"><i class="fa-solid fa-grid-2" aria-hidden="true"></i> Lihat Semua Produk</a>
      </div>
    </section>

    <section id="kategori-unggulan" class="flex flex-col gap-2.5" aria-label="Menu kategori cepat">
      <div class="catalog-heading">
        <h2>Kategori Pilihan</h2>
        <span class="text-xs font-bold text-slate-500">Klik kategori untuk menyaring produk</span>
      </div>
      <div id="quickCatGrid" class="quick-cat-grid">
        <button type="button" class="quick-cat-btn is-active" data-quick-cat="all">
          <span class="quick-cat-emoji" aria-hidden="true">🏅</span>
          <strong>Semua</strong>
        </button>
        <button type="button" class="quick-cat-btn" data-quick-cat="badminton">
          <span class="quick-cat-emoji" aria-hidden="true">🏸</span>
          <strong>Badminton</strong>
        </button>
        <button type="button" class="quick-cat-btn" data-quick-cat="ball">
          <span class="quick-cat-emoji" aria-hidden="true">⚽</span>
          <strong>Futsal</strong>
        </button>
        <button type="button" class="quick-cat-btn" data-quick-cat="chess">
          <span class="quick-cat-emoji" aria-hidden="true">♟</span>
          <strong>Catur</strong>
        </button>
        <button type="button" class="quick-cat-btn" data-quick-cat="music">
          <span class="quick-cat-emoji" aria-hidden="true">🎸</span>
          <strong>Musik</strong>
        </button>
        <button type="button" class="quick-cat-btn" data-quick-cat="sport">
          <span class="quick-cat-emoji" aria-hidden="true">🏓</span>
          <strong>Lainnya</strong>
        </button>
      </div>
    </section>

    <section id="publicProductCatalog" class="flex flex-col gap-4" aria-labelledby="productCatalogTitle">
      <div class="catalog-heading">
        <h2 id="productCatalogTitle">Katalog Produk</h2>
        <span class="text-xs font-bold text-slate-500">Harga dan stok dikonfirmasi oleh toko · Ketuk foto untuk melihat detail</span>
      </div>
      <div class="catalog-toolbar">
        <form id="catalogSearchForm" role="search" autocomplete="off" class="catalog-search-form">
          <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          <label for="catalogSearch" class="sr-only">Cari barang di katalog</label>
          <input type="search" id="catalogSearch" placeholder="Cari Yonex, Li-Ning, raket, senar, gitar..." autocomplete="off">
          <button type="button" id="btnClearCatalogSearch" class="hidden" aria-label="Hapus pencarian"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        </form>
        <div class="catalog-filter-row">
          <div id="catalogCategory" class="sr-only" role="radiogroup" aria-label="Kategori produk">
            <label><input type="radio" name="catalogCategory" value="all" checked><span>Semua</span></label>
            <label><input type="radio" name="catalogCategory" value="badminton"><span>Badminton</span></label>
            <label><input type="radio" name="catalogCategory" value="ball"><span>Futsal &amp; Bola</span></label>
            <label><input type="radio" name="catalogCategory" value="chess"><span>Catur</span></label>
            <label><input type="radio" name="catalogCategory" value="music"><span>Musik</span></label>
            <label><input type="radio" name="catalogCategory" value="sport"><span>Olahraga Lainnya</span></label>
          </div>
          <div class="flex flex-wrap items-center gap-2.5">
            <label class="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer select-none">
              <input type="checkbox" id="toggleShowOutOfStock" class="h-3.5 w-3.5 accent-blue-500">
              <span>Tampilkan produk habis</span>
            </label>
            <select id="catalogSort" aria-label="Urutkan produk" class="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700">
              <option value="default">Urutan default</option>
              <option value="price-asc">Harga: termurah</option>
              <option value="price-desc">Harga: termahal</option>
              <option value="name-asc">Nama: A–Z</option>
            </select>
            <p id="catalogResultCount" aria-live="polite"></p>
            <span id="catalogStockStatus" class="text-xs font-bold" role="status" hidden>Stok tersimpan · konfirmasi via WhatsApp</span>
          </div>
        </div>
      </div>
      <div id="productCatalogGrid" class="catalog-grid"><p class="catalog-empty" role="status">Katalog sedang dimuat…</p></div>
    </section>

    <section id="cara-pesan" class="flex flex-col gap-4" aria-labelledby="howToOrderTitle">
      <div class="catalog-heading">
        <h2 id="howToOrderTitle">Cara Pesan &amp; Pembayaran</h2>
        ${!homepage ? `<a class="shop-button shop-button-wa" href="https://wa.me/6282320033333" target="_blank" rel="noopener noreferrer">
          <i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Pesan lewat WhatsApp
        </a>` : ""}
      </div>
      <div class="howto-grid">
        <article class="howto-card">
          <div class="howto-icon-row"><span class="howto-step">1</span><span class="howto-icon-badge"><i class="fa-solid fa-basket-shopping" aria-hidden="true"></i></span></div>
          <h3>Pilih produk dan kirim pesanan</h3>
          <p>Pilih produk, varian, dan jumlah. Buka keranjang lalu tekan <strong>Kirim daftar ke WhatsApp</strong>. Untuk satu produk, bisa langsung tekan <strong>WhatsApp</strong>.</p>
        </article>
        <article class="howto-card">
          <div class="howto-icon-row"><span class="howto-step">2</span><span class="howto-icon-badge"><i class="fa-solid fa-truck" aria-hidden="true"></i></span></div>
          <h3>Pilih ambil di toko atau kirim</h3>
          <p>Untuk pengiriman, sebutkan <strong>kecamatan, kota/kabupaten, dan kode pos</strong>.</p>
        </article>
        <article class="howto-card">
          <div class="howto-icon-row"><span class="howto-step">3</span><span class="howto-icon-badge"><i class="fa-solid fa-wallet" aria-hidden="true"></i></span></div>
          <h3>Bayar setelah total dikonfirmasi</h3>
          <p>Bayar lewat <strong>transfer, QRIS, atau di toko</strong> setelah toko mengonfirmasi stok dan total.</p>
        </article>
      </div>
    </section>

    <section id="lokasi-toko" class="shop-location" aria-labelledby="shopLocationTitle">
      <div class="flex flex-col justify-between gap-4">
        <div class="space-y-2.5">
          <h2 id="shopLocationTitle">Kunjungi Toko Kami</h2>
          <address>
            <strong class="text-slate-900 text-base">Surya Jaya Sport</strong><br>
            Jl. Ahmad Yani 37, Tanjung Redeb, Berau, Kalimantan Timur<br>
            <span class="inline-flex items-center gap-1.5 mt-1 font-bold text-blue-900"><i class="fa-solid fa-clock text-blue-300" aria-hidden="true"></i> Buka setiap hari (Senin – Minggu): 08.00 – 21.00 WITA</span><br>
            Telp / WhatsApp: <a href="tel:+6282320033333" class="font-bold text-blue-700 underline">0823-200-33333</a>
          </address>
          <div class="rounded-2xl bg-blue-50 border border-blue-200 p-4 text-xs font-semibold text-blue-950 space-y-1">
            <p><i class="fa-solid fa-wallet text-blue-700 mr-1" aria-hidden="true"></i> <strong>Pembayaran di toko:</strong></p>
            <div class="pay-methods-grid" role="list" aria-label="Metode pembayaran yang diterima">
              <div class="pay-method-tile" role="listitem">
                <svg viewBox="0 0 36 26" fill="none" aria-hidden="true">
                  <rect width="36" height="26" rx="5" fill="#064E3B"/>
                  <rect x="3" y="5" width="30" height="16" rx="2.5" stroke="#34D399" stroke-width="1.5"/>
                  <circle cx="18" cy="13" r="3.5" fill="#34D399"/>
                  <circle cx="7.5" cy="13" r="1.2" fill="#A7F3D0"/>
                  <circle cx="28.5" cy="13" r="1.2" fill="#A7F3D0"/>
                </svg>
                <div><strong>Tunai</strong><span>Cash Rupiah</span></div>
              </div>
              <div class="pay-method-tile" role="listitem">
                <svg viewBox="0 0 36 26" fill="none" aria-hidden="true">
                  <rect width="36" height="26" rx="5" fill="#1E1B4B"/>
                  <path d="M18 4L29 9.5H7L18 4Z" fill="#818CF8"/>
                  <rect x="9" y="11" width="2.5" height="7" rx="1" fill="#C7D2FE"/>
                  <rect x="14.5" y="11" width="2.5" height="7" rx="1" fill="#C7D2FE"/>
                  <rect x="20" y="11" width="2.5" height="7" rx="1" fill="#C7D2FE"/>
                  <rect x="25.5" y="11" width="2.5" height="7" rx="1" fill="#C7D2FE"/>
                  <rect x="6.5" y="19.5" width="23" height="2.2" rx="1" fill="#818CF8"/>
                </svg>
                <div><strong>Transfer</strong><span>Antar Bank</span></div>
              </div>
              <div class="pay-method-tile" role="listitem">
                <svg viewBox="0 0 36 26" fill="none" aria-hidden="true">
                  <rect width="36" height="26" rx="5" fill="#172554"/>
                  <rect x="2" y="2" width="32" height="22" rx="4" stroke="#60A5FA" stroke-width="1.2"/>
                  <rect x="6" y="7" width="7" height="5" rx="1.2" fill="#FACC15"/>
                  <rect x="6" y="15.5" width="12" height="2" rx="1" fill="#93C5FD"/>
                  <rect x="21" y="15.5" width="8" height="2" rx="1" fill="#60A5FA"/>
                </svg>
                <div><strong>Debit Card</strong><span>EDC Semua Bank</span></div>
              </div>
              <div class="pay-method-tile" role="listitem">
                <svg viewBox="0 0 36 26" fill="none" aria-hidden="true">
                  <rect width="36" height="26" rx="5" fill="#1E293B"/>
                  <rect x="2" y="2" width="32" height="22" rx="4" stroke="#FACC15" stroke-width="1.2"/>
                  <rect x="2.5" y="6.5" width="31" height="4" fill="#0F172A"/>
                  <circle cx="24" cy="17.5" r="3" fill="#EF4444" fill-opacity="0.9"/>
                  <circle cx="27.5" cy="17.5" r="3" fill="#F59E0B" fill-opacity="0.9"/>
                  <rect x="6" y="16" width="10" height="2.5" rx="1" fill="#CBD5E1"/>
                </svg>
                <div><strong>Credit Card</strong><span>Visa / Mastercard</span></div>
              </div>
              <div class="pay-method-tile" role="listitem">
                <svg viewBox="0 0 36 26" fill="none" aria-hidden="true">
                  <rect width="36" height="26" rx="5" fill="#FFFFFF"/>
                  <rect x="6" y="4" width="8" height="8" rx="1.5" stroke="#0F172A" stroke-width="1.8"/>
                  <rect x="8.5" y="6.5" width="3" height="3" fill="#DC2626"/>
                  <rect x="22" y="4" width="8" height="8" rx="1.5" stroke="#0F172A" stroke-width="1.8"/>
                  <rect x="24.5" y="6.5" width="3" height="3" fill="#0F172A"/>
                  <rect x="6" y="14" width="8" height="8" rx="1.5" stroke="#0F172A" stroke-width="1.8"/>
                  <rect x="8.5" y="16.5" width="3" height="3" fill="#0F172A"/>
                  <path d="M17 5H19V11H17V5ZM17 14H22V16H19V22H17V14ZM24 14H30V17H27V22H24V14Z" fill="#0F172A"/>
                </svg>
                <div><strong>QRIS</strong><span>Scan Instan</span></div>
              </div>
            </div>
          </div>
        </div>
        ${!homepage ? `<div class="flex flex-wrap gap-2.5">
          <a class="shop-button shop-button-accent" href="https://www.google.com/maps/search/?api=1&amp;query=Surya+Jaya+Sport+Jl.+Ahmad+Yani+37+Tanjung+Redeb+Berau" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> Buka di Google Maps</a>
        </div>` : ""}
      </div>
      <div class="shop-map-frame">
        <iframe
          title="Peta lokasi Surya Jaya Sport Jl. Ahmad Yani 37, Tanjung Redeb, Berau"
          src="https://maps.google.com/maps?q=Surya+Jaya+Sport+Jl.+Ahmad+Yani+37+Tanjung+Redeb+Berau&amp;t=&amp;z=16&amp;ie=UTF8&amp;iwloc=&amp;output=embed"
          loading="lazy"
          referrerpolicy="no-referrer-when-downgrade"
          allowfullscreen>
        </iframe>
      </div>
    </section>

    ${renderGoogleMapsReviews()}
  `;
}

export function renderCustomerCatalogState({ publicCatalog, catalogLoadState, onRetry, onRendered, studioCards = false, compactCards = false, featuredLimit = 5, featuredPriority = () => 0, featuredCategories = [] }) {
  const grid = document.getElementById("productCatalogGrid");
  const search = document.getElementById("catalogSearch");
  if (!grid || !search) return;
  const q = search.value.trim().toLocaleLowerCase("id");
  document.getElementById("btnClearCatalogSearch")?.classList.toggle("hidden", !search.value);
  const category = document.querySelector("#catalogCategory input:checked")?.value || "all";

  if (catalogLoadState !== "ready") {
    grid.innerHTML = catalogLoadState === "error"
      ? `<div class="catalog-empty space-y-3" role="status"><p>Katalog gagal dimuat atau koneksi sedang lambat.</p><button type="button" id="btnRetryCatalog" class="shop-button shop-button-primary">Muat ulang katalog</button></div>`
      : `<div class="catalog-empty space-y-3" role="status"><p>Katalog sedang dimuat…</p><button type="button" id="btnRetryCatalog" class="shop-button shop-button-secondary">Muat ulang sekarang</button></div>`;
    if (onRetry) document.getElementById("btnRetryCatalog")?.addEventListener("click", onRetry);
    return;
  }

  for (const btn of document.querySelectorAll(".quick-cat-btn[data-quick-cat]")) {
    const active = btn.dataset.quickCat === category;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }

  const featuredSecEl = document.getElementById("produk-unggulan");
  const featuredGridEl = document.getElementById("featuredProductsGrid");
  const featuredPrimaryIds = new Set();
  if (featuredSecEl && featuredGridEl) {
    const allAvailable = groupCatalogProducts(publicCatalog).filter(g => g.totalStock > 0);
    const withPhoto = allAvailable.filter(g => Boolean(catalogPhotoUrl(g.primary)));
    const sortedAvailable = (withPhoto.length ? withPhoto : allAvailable)
      .slice()
      .sort((a, b) => (Boolean(b.primary.featured) - Boolean(a.primary.featured)) || featuredPriority(b.primary) - featuredPriority(a.primary) || b.totalStock - a.totalStock);
    const selectedGroups = new Set();
    for (const category of featuredCategories) {
      const match = sortedAvailable.find(g => !selectedGroups.has(g) && matchesCatalogCategory(g.primary, category));
      if (match) selectedGroups.add(match);
    }
    const featuredList = [...new Set([...selectedGroups, ...sortedAvailable])].slice(0, featuredLimit);
    if (false && featuredList.length && !q && category === "all") {
      featuredSecEl.hidden = false;
      featuredGridEl.innerHTML = featuredList.map((g, i) => buildCatalogCardHtml(g, i, { studio: studioCards, compact: compactCards })).join("");
      for (const g of featuredList) featuredPrimaryIds.add(g.primary.id);
    } else {
      featuredSecEl.hidden = true;
    }
  }

  const sortMode = document.getElementById("catalogSort")?.value || "default";
  const showOutOfStock = Boolean(document.getElementById("toggleShowOutOfStock")?.checked);
  const filteredRaw = publicCatalog.filter(item => {
    const hay = [item.name, item.catalogSearchAlias, item.code, item.size, item.color, item.catalogSpec, item.shortDescription, item.description].filter(Boolean).join(" ").toLocaleLowerCase("id");
    return (!q || hay.includes(q)) && matchesCatalogCategory(item, category);
  });
  let grouped = groupCatalogProducts(filteredRaw);
  if (featuredPrimaryIds.size > 0 && grouped.length > featuredPrimaryIds.size) {
    grouped = grouped.filter(g => !featuredPrimaryIds.has(g.primary.id));
  }
  if (!showOutOfStock) {
    grouped = grouped.filter(g => g.totalStock > 0);
  }
  grouped.sort((a, b) => (b.totalStock > 0) - (a.totalStock > 0));
  if (sortMode === "price-asc") grouped.sort((a, b) => a.minPrice - b.minPrice);
  else if (sortMode === "price-desc") grouped.sort((a, b) => b.maxPrice - a.maxPrice);
  else if (sortMode === "name-asc") grouped.sort((a, b) => String(a.primary.name || "").localeCompare(String(b.primary.name || ""), "id"));

  const countEl = document.getElementById("catalogResultCount");
  if (countEl) countEl.textContent = `${grouped.length} produk`;
  if (onRendered) onRendered(grouped);
  if (!grouped.length) {
    grid.innerHTML = `<p class="catalog-empty" role="status">Produk tidak ditemukan. Coba kata kunci lain, pilih kategori "Semua", atau centang "Tampilkan produk habis".</p>`;
    return;
  }
  grid.innerHTML = grouped.map((g, index) => buildCatalogCardHtml(g, index, { studio: studioCards, compact: compactCards })).join("");
}

export function openCustomerProductModal({ publicCatalog, id, onAddCart }) {
  const item = publicCatalog.find(p => p.id === id);
  if (!item) return;
  const variants = getProductVariants(publicCatalog, item);
  const stock = Math.max(0, Number(item.stock) || 0);
  const inquiry = isCatalogAssortment(item, variants);
  const msg = productWhatsAppMessage(item, { soldOut: stock === 0, inquiry, includeVariant: true });
  document.getElementById("catalogDetailTitle").textContent = item.name;
  if (typeof window.gtag === "function") {
    window.gtag("event", "view_item", { currency: "IDR", value: Number(item.price || 0), items: [{ item_id: item.code || item.id, item_name: item.name, price: Number(item.price || 0) }] });
  }
  const showSenarNote = isSenarBadminton(item);
  const showRaketNote = isRaketBadminton(item);
  const brand = detectProductBrand(item);
  const variantPickerHtml = variants.length > 1 ? `
    <div class="space-y-2 pt-1">
      <div class="flex items-center justify-between">
        <span class="text-xs font-extrabold uppercase tracking-wider text-slate-600">Pilih Varian (${variants.length})</span>
        <span class="text-xs font-bold text-blue-800">${escHtml(variantShortLabel(item))}</span>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
        ${variants.map(v => {
          const active = v.id === item.id;
          const vOut = Number(v.stock || 0) <= 0;
          return `<button type="button" data-pick-variant="${escHtml(v.id)}" class="flex items-center gap-2 p-1.5 rounded-xl border-2 text-left transition ${active ? "border-blue-400 bg-slate-800" : "border-slate-700 bg-slate-900 hover:border-blue-400"} ${vOut ? "opacity-55" : ""}">
            <div class="w-11 h-11 rounded-lg border border-slate-700 bg-white overflow-hidden shrink-0">${productImageMarkup(v, "w-full h-full object-contain", 140, true)}</div>
            <div class="min-w-0 flex-1">
              <span class="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 min-w-0">${colorDotHtml(v.color, 14)}<span class="truncate">${escHtml(variantShortLabel(v))}</span></span>
              <span class="block text-[11px] font-bold ${vOut ? "text-rose-600" : "catalog-variant-price"}">${vOut ? "Habis" : formatRp(v.price)}</span>
            </div>
          </button>`;
        }).join("")}
      </div>
    </div>` : "";
  document.getElementById("catalogDetailBody").innerHTML = `
    <div class="rounded-2xl border border-slate-100 bg-white overflow-hidden">${productImageMarkup(item, "aspect-[4/3] w-full", 720, true)}</div>
    <p class="text-xs font-mono font-bold text-blue-700">${escHtml([brand, item.code, item.size, item.color].filter(Boolean).join(" · "))}</p>
    ${variantPickerHtml}
    ${item.catalogSpec ? `<p class="text-sm font-bold text-slate-700">${escHtml(item.catalogSpec)}</p>` : ""}
    ${stripCategoryTag(item.description) ? `<p class="text-sm text-slate-600 leading-relaxed">${escHtml(stripCategoryTag(item.description))}</p>` : ""}
    ${showSenarNote ? `<p class="senar-service-note !text-xs !py-2 !px-3"><i class="fa-solid fa-circle-check" aria-hidden="true"></i><span>${SENAR_SERVICE_NOTE}</span></p>` : ""}
    ${showRaketNote ? `<p class="senar-service-note is-unstrung !text-xs !py-2 !px-3"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><span>${RAKET_UNSTRUNG_NOTE}</span></p>` : ""}
    <div class="flex items-center justify-between pt-2 border-t border-slate-100">
      <p class="text-2xl font-extrabold catalog-detail-price">${inquiry ? "Tanya harga" : formatRp(item.price)}</p>
      <span class="catalog-stock${stock > 0 && stock < LOW_STOCK_LIMIT ? " is-limited" : stock === 0 ? " is-out" : ""}">${stock === 1 ? "Stok terbatas · 1" : stock === 0 ? "Habis" : `Stok ${stock} pcs`}</span>
    </div>
    <div class="grid grid-cols-2 gap-2 pt-2">
      ${inquiry ? "" : `<button type="button" data-detail-add="${escHtml(item.id)}" ${Number(item.stock || 0) <= 0 ? "disabled" : ""} class="shop-button shop-button-primary"><i class="fa-solid ${Number(item.stock || 0) <= 0 ? "fa-ban" : "fa-plus"}" aria-hidden="true"></i> ${Number(item.stock || 0) <= 0 ? "Stok Habis" : "Keranjang"}</button>`}
      <a href="${CATALOG_WA}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener noreferrer" class="shop-button shop-button-wa${inquiry ? " col-span-2" : ""}"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> ${inquiry ? "Tanya Harga &amp; Stok" : "Tanya WA"}</a>
      <button type="button" data-copy-link="${escHtml(item.id)}" class="shop-button shop-button-secondary col-span-2"><i class="fa-solid fa-link text-blue-700" aria-hidden="true"></i> Salin Link Produk</button>
    </div>`;
  const dlg = document.getElementById("catalogProductModal");
  dlg.querySelectorAll("[data-pick-variant]").forEach(btn => {
    btn.addEventListener("click", () => openCustomerProductModal({ publicCatalog, id: btn.dataset.pickVariant, onAddCart }));
  });
  dlg.querySelector("[data-detail-add]")?.addEventListener("click", () => {
    onAddCart(item.id);
    dlg.close();
  });
  const copyBtn = dlg.querySelector("[data-copy-link]");
  copyBtn?.addEventListener("click", async () => {
    const shareUrl = `https://suryajayasport.com/produk/?id=${encodeURIComponent(item.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const inp = document.createElement("input");
      inp.value = shareUrl;
      document.body.appendChild(inp);
      inp.select();
      document.execCommand("copy");
      inp.remove();
    }
    copyBtn.innerHTML = `<i class="fa-solid fa-check text-emerald-600" aria-hidden="true"></i> Link Tersalin!`;
    setTimeout(() => {
      copyBtn.innerHTML = `<i class="fa-solid fa-link text-blue-700" aria-hidden="true"></i> Salin Link Produk`;
    }, 2000);
  });
  if (!dlg.open) dlg.showModal();
}


const GOOGLE_MAPS_REVIEWS_URL = "https://www.google.com/maps/place/Surya+Jaya+Sport/@2.1598127,117.4957366,17z/data=!4m8!3m7!1s0x320df5a43d97083f:0x925ad0c3539d4de0!8m2!3d2.1598127!4d117.4957366!9m1!1b1!16s%2Fg%2F11g6pyj1xm?entry=ttu&g_ep=EgoyMDI2MTEyMy4wIKXMDSoASAFQAw%3D%3D";

// Isi dengan angka asli dari Google Maps, contoh: { rating: 4.8, count: 120 }. Biarkan null jika belum ada.
const GOOGLE_MAPS_RATING = null;

const GOOGLE_MAPS_REVIEWS = [
  { author: "Efendy", rating: 5, summary: "Pelayanan bagus dan mendapat diskon saat membeli gitar." },
  { author: "sunarya", rating: 5, summary: "Harga terjangkau, kualitas barang bagus, dan pilihan perlengkapan renang cukup lengkap." },
  { author: "FRADIL GAMING", rating: 5, summary: "Berbelanja aksesori olahraga di Berau." }
];

export function renderGoogleMapsReviews() {
  const reviews = GOOGLE_MAPS_REVIEWS.filter(({ rating }) => rating === 4 || rating === 5);
  return `
    <section id="testimoni-pelanggan" class="flex flex-col gap-4" aria-labelledby="testimonialsTitle">
      <div class="catalog-heading">
        <div>
          <h2 id="testimonialsTitle">Ulasan Google Maps</h2>
          ${GOOGLE_MAPS_RATING ? `<p class="reviews-summary"><span class="testimonial-stars" aria-hidden="true">★</span>${escHtml(String(GOOGLE_MAPS_RATING.rating))}/5 <span class="quiet">· ${escHtml(String(GOOGLE_MAPS_RATING.count))} ulasan di Google</span></p>` : ''}
          <p class="text-xs font-bold text-slate-500">Ringkasan ulasan pilihan berbintang 4–5</p>
        </div>
        <a class="shop-button shop-button-secondary" href="${escHtml(GOOGLE_MAPS_REVIEWS_URL)}" target="_blank" rel="noopener noreferrer">Baca semua ulasan di Google Maps</a>
      </div>
      <div class="testimonials-grid">
        ${reviews.map(({ author, rating, summary }) => `
          <article class="testimonial-card">
            <div class="space-y-2">
              <span class="testimonial-stars" role="img" aria-label="${rating} dari 5 bintang">${"★".repeat(rating)}</span>
              <p class="text-sm text-slate-200 leading-relaxed">${escHtml(summary)}</p>
            </div>
            <strong class="text-xs font-extrabold text-white">${escHtml(author)}</strong>
          </article>
        `).join("")}
      </div>
    </section>
  `;
}


export function handleCardVariantSelect({ publicCatalog, triggerEl }) {
  const variantId = triggerEl?.dataset?.selectVariant;
  const card = triggerEl?.closest(".catalog-card");
  if (!variantId || !card) return false;

  const picked = publicCatalog.find(p => p.id === variantId);
  if (!picked) return false;

  const ids = String(card.dataset.variantIds || "").split(",").filter(Boolean);
  const variants = ids.length
    ? ids.map(id => publicCatalog.find(p => p.id === id)).filter(Boolean)
    : getProductVariants(publicCatalog, picked);
  if (!variants.length) return false;

  const vStock = Math.max(0, Number(picked.stock || 0));
  const vOut = vStock <= 0;
  const vPrice = Number(picked.price || 0);
  const vOrig = Number(picked.originalPrice || picked.compareAtPrice || 0);
  const hasDisc = !vOut && vOrig > vPrice && vPrice > 0;
  const discPct = hasDisc ? Math.round(((vOrig - vPrice) / vOrig) * 100) : 0;

  // 1. Perbarui foto produk / baju pada kartu
  const photoWrap = card.querySelector(".catalog-card-photo-wrap");
  if (photoWrap) {
    photoWrap.setAttribute("data-view-product", picked.id);
    const oldPhoto = photoWrap.querySelector(".catalog-card-photo");
    if (oldPhoto) {
      const tmp = document.createElement("div");
      tmp.innerHTML = productImageMarkup(picked, "catalog-card-photo", 400, true).trim();
      const nextPhoto = tmp.firstElementChild;
      if (nextPhoto) oldPhoto.replaceWith(nextPhoto);
    }
    const badgeEl = photoWrap.querySelector(".sjs-photo-badge");
    let nextBadgeText = "";
    let nextBadgeClass = "sjs-photo-badge";
    if (vOut) {
      nextBadgeText = "Stok habis";
      nextBadgeClass += " is-out";
    } else if (hasDisc && discPct >= 5) {
      nextBadgeText = `-${discPct}%`;
      nextBadgeClass += " is-discount";
    } else if (vStock < LOW_STOCK_LIMIT) {
      nextBadgeText = "Stok terbatas";
      nextBadgeClass += " is-limited";
    } else if (picked.isNew || picked.featured) {
      nextBadgeText = "Unggulan";
      nextBadgeClass += " is-new";
    }
    if (badgeEl) {
      badgeEl.textContent = nextBadgeText;
      badgeEl.className = nextBadgeClass;
      badgeEl.hidden = !nextBadgeText;
    }
  }

  // 2. Perbarui status aktif pada chip varian & swatch warna/motif
  card.querySelectorAll("[data-select-variant]").forEach(btn => {
    const active = btn.dataset.selectVariant === variantId;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
    if (btn.classList.contains("sjs-swatch-btn")) {
      btn.style.border = active ? "2px solid #0f172a" : "1px solid rgba(100,116,139,.55)";
      btn.style.boxShadow = active ? "0 0 0 2px #facc15" : "none";
    }
  });

  // 3. Perbarui kode, harga & stok pada kartu
  const codeEl = card.querySelector(".sjs-card-code");
  if (codeEl) codeEl.textContent = productCodeLabel(picked);
  const priceEl = card.querySelector(".catalog-card-price");
  if (priceEl && vPrice > 0) {
    priceEl.textContent = formatRp(vPrice);
  }
  const origEl = card.querySelector(".sjs-original-price");
  if (origEl) {
    if (hasDisc) {
      origEl.textContent = formatRp(vOrig);
      origEl.hidden = false;
    } else {
      origEl.hidden = true;
    }
  }
  const stockEl = card.querySelector(".sjs-card-stock");
  if (stockEl) {
    stockEl.classList.remove("is-out", "is-limited");
    if (vOut) {
      stockEl.textContent = "Stok habis";
      stockEl.classList.add("is-out");
    } else if (vStock < LOW_STOCK_LIMIT) {
      stockEl.textContent = `Sisa ${vStock} buah`;
      stockEl.classList.add("is-limited");
    } else {
      stockEl.textContent = `Stok tersedia (${vStock})`;
    }
  }

  // 4. Perbarui tombol aksi (+ Keranjang langsung untuk varian terpilih & link WA spesifik varian)
  const actionsWrap = card.querySelector(".catalog-card-actions");
  if (actionsWrap) {
    const inquiry = isCatalogAssortment(picked, variants);
    const msg = productWhatsAppMessage(picked, { soldOut: vOut, inquiry, includeVariant: true });
    const waLink = actionsWrap.querySelector('a[href*="wa.me"]');
    if (waLink) {
      waLink.href = `${CATALOG_WA}?text=${encodeURIComponent(msg)}`;
    }
    const primaryBtn = actionsWrap.querySelector("button");
    if (primaryBtn) {
      if (vOut) {
        primaryBtn.disabled = true;
        primaryBtn.removeAttribute("data-add-cart");
        primaryBtn.removeAttribute("data-view-product");
        primaryBtn.className = "shop-button sjs-btn-soldout";
        primaryBtn.innerHTML = `<i class="fa-solid fa-ban" aria-hidden="true"></i> Stok habis`;
      } else if (!inquiry) {
        primaryBtn.disabled = false;
        primaryBtn.setAttribute("data-add-cart", picked.id);
        primaryBtn.removeAttribute("data-view-product");
        primaryBtn.className = "shop-button shop-button-gold-cart";
        primaryBtn.innerHTML = `<i class="fa-solid fa-cart-shopping" aria-hidden="true"></i> + Keranjang`;
      } else {
        primaryBtn.disabled = false;
        primaryBtn.setAttribute("data-view-product", picked.id);
        primaryBtn.removeAttribute("data-add-cart");
        primaryBtn.className = "shop-button shop-button-gold-cart";
        primaryBtn.innerHTML = `<i class="fa-solid fa-layer-group" aria-hidden="true"></i> Tanya Pilihan`;
      }
    }
  }

  card.classList.toggle("is-out-of-stock", vOut);
  return true;
}
