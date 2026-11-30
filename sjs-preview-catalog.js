import { normalizeCatalogProduct, isCatalogAssortment } from "./sjs-storefront.js?v=home-21";

const FIREBASE_PROJECT = 'suryajayasport-3fd5e';
const FIREBASE_CATALOG = 'https://firestore.googleapis.com/v1/projects/'+FIREBASE_PROJECT+'/databases/(default)/documents/publicCatalog';

const catalogColors = {
  hitam:'#1f2937', black:'#1f2937',
  putih:'#f3f4f6', white:'#f3f4f6',
  merah:'#d32f2f', red:'#d32f2f', maroon:'#7f1d1d', marun:'#7f1d1d',
  biru:'#1e5fd0', blue:'#1e5fd0',
  'biru tua':'#003b7a', 'dark blue':'#003b7a', navy:'#003b7a',
  'biru muda':'#38bdf8', 'light blue':'#38bdf8', cyan:'#06b6d4', tosca:'#14b8a6', teal:'#0d9488',
  hijau:'#2e9e5b', green:'#2e9e5b', stabilo:'#a3e635', lime:'#84cc16',
  kuning:'#f4c20d', yellow:'#f4c20d',
  oranye:'#ff6b00', orange:'#ff6b00',
  abu:'#8a94a3', 'abu-abu':'#8a94a3', grey:'#8a94a3', gray:'#8a94a3',
  pink:'#ec6fa6', magenta:'#d946ef',
  ungu:'#7e57c2', purple:'#7e57c2',
  coklat:'#8b5a2b', cokelat:'#8b5a2b', brown:'#8b5a2b',
  krem:'#e7d7c1', cream:'#e7d7c1', beige:'#e7d7c1',
  emas:'#c9a227', gold:'#c9a227',
  silver:'#c0c6cf', perak:'#c0c6cf',
  natural:'#b5804e'
};

function publicValue(value) {
  return value?.stringValue ?? value?.integerValue ?? value?.doubleValue ?? '';
}

function publicImage(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

const shoeExcludeRe = /\b((kaos|kaus)\s*kaki|tali\s*sepatu|insol|insole|tas\s*sepatu|semir|raket|senar|grip|shuttle?cock|shutlecock|kok|jersey|baju|celana|jaket|gitar|guitar|bola|catur)\b/i;
const shoeKeywordRe = /\b(sepatu|sandal|shoes?|sneakers?|hy-?ultra|power\s*cushion|shb|aerus|eclipsion|comfort\s*z|strider|cascade|akayu|veloce|sonicage|metasala|lightspeed|accelerator|jogosala|catalyst|forte|barricade|court\s*ace|blade\s*pro|ultra\s*pro|ranger|halberd|saga|shadow\s*tour|cloud\s*stride)\b/i;
const shoeSizeRe = /^(?:eu\s*|uk\s*)?(?:3[5-9]|4[0-7])(?:\.5)?(?:\s*[-–/]\s*(?:3[5-9]|4[0-7]))?$/i;

function isShoeProduct(name, description = '', size = '', rawCategory = '') {
  if (/^sepatu$/i.test(String(rawCategory || '').trim())) return true;
  const text = (String(name || '') + ' ' + String(description || '')).toLowerCase();
  if (/\b((kaos|kaus)\s*kaki|tali\s*sepatu|insol|insole|tas\s*sepatu|semir)\b/.test(text)) return false;
  if (shoeKeywordRe.test(text)) return true;
  if (size && shoeSizeRe.test(String(size).trim()) && !shoeExcludeRe.test(text)) return true;
  return false;
}

function legacyCategory(name, description = '', size = '', rawCategory = '') {
  const label = String(name || '').toLowerCase();
  const rawCat = String(rawCategory || '').toLowerCase();
  const isSock = /\b(kaos|kaus)\s*kaki\b/.test(label);
  if (isShoeProduct(name, description, size, rawCategory)) return 'Sepatu';
  if (/\b(gitar|guitar|ukulele|capo|kapo|plektrum|musik|akustik|biola|drum|harmonika)\b/.test(label)) return 'Gitar & Aksesori';
  if (/\b(jersey|baju|kaos|kaus|celana|jaket)\b/.test(label) && !isSock) return 'Jersey';
  if (/\b(catur|chess)\b/.test(label)) return 'Catur';
  if (/\b(voli|volley|basket|futsal|bola|sepak)\b/.test(label) || /\b(futsal|bola|sepak|voli|basket)\b/.test(rawCat)) return 'Bola';
  if (/\b(raket|badminton|bulutangkis|shuttlecock|shutlecock|kok|grip|senar|yonex)\b/.test(label) || /\b(badminton|bulutangkis)\b/.test(rawCat)) return 'Badminton';
  return 'Aksesori';
}

function normalizeGroupName(name, color) {
  const clean = String(name || '').replace(/\s+/g, ' ').trim();
  const lower = clean.toLowerCase();
  const c = String(color || '').trim().toLowerCase();
  if (c && c !== 'standar') {
    const suffix = ' ' + c;
    if (lower.length > suffix.length + 2 && lower.endsWith(suffix)) {
      return clean.slice(0, -suffix.length).replace(/[\s\-–/]+$/, '').trim();
    }
  }
  return clean;
}

function publicProduct(doc) {
  const fields = doc.fields || {};
  const id = String(doc.name || '').split('/').pop();
  const publicFields = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, publicValue(value)]));
  const item = normalizeCatalogProduct({ ...publicFields, id });
  const get = key => String(item[key] ?? '').trim();
  const name = get('name');
  if (!id || !name) return null;
  const color = get('color');
  const group = get('variantGroup');
  const groupName = normalizeGroupName(name, color);
  const price = Number(get('price'));
  const stock = Number(get('stock'));
  const spec = get('size');
  return {
    id, name, group, groupName, code:get('code'), description:get('description'),
    category:legacyCategory(name, get('description'), spec, get('category')), color:color || 'Standar', size:spec || 'Standar',
    swatch:catalogColors[color.toLowerCase()] || '', image:publicImage(get('imageUrl')),
    available:Number.isSafeInteger(stock) && stock>0 ? stock : 0,
    price:Number.isSafeInteger(price) && price>0 ? price : null,
    created:String(doc.createTime || '')
  };
}

export function normalizeLegacyCatalog(documents) {
  const rawItems = [];
  for (const document of documents) {
    const item = publicProduct(document);
    if (item) rawItems.push(item);
  }

  // Union-Find: gabungkan item yang berbagi variantGroup ATAU memiliki groupName yang sama persis
  // agar varian tidak pecah menjadi kartu terpisah di halaman depan.
  const parent = rawItems.map((_, idx) => idx);
  const find = x => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const unite = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const byGroupId = new Map();
  const byNameKey = new Map();
  rawItems.forEach((item, idx) => {
    if (item.group) {
      const gk = item.group.toLowerCase();
      if (byGroupId.has(gk)) unite(byGroupId.get(gk), idx);
      else byGroupId.set(gk, idx);
    }
    const nk = item.groupName.replace(/\s+/g, ' ').trim().toLowerCase();
    if (nk.length >= 4) {
      if (byNameKey.has(nk)) unite(byNameKey.get(nk), idx);
      else byNameKey.set(nk, idx);
    }
  });

  const groups = new Map();
  rawItems.forEach((item, idx) => {
    const root = find(idx);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(item);
  });

  return [...groups.values()].map(items => {
    const primary = items.find(v=>v.id===v.group && v.available && v.image)
      || items.find(v=>v.available && v.image)
      || items.find(v=>v.image) || items.find(v=>v.available) || items[0];
    const id = primary.group || [...items].sort((a,b)=>a.id.localeCompare(b.id))[0].id;
    const inquiry = isCatalogAssortment(primary,items);
    return {
      id, name:primary.groupName, category:items.some(v=>v.category==='Sepatu') ? 'Sepatu' : primary.category, image:primary.image,
      description:primary.description, active:1,
      created:items.map(v=>v.created).filter(Boolean).sort().pop() || '',
      variants:items.map(({id,name,code,color,size,swatch,image,available,price})=>({id,name,code,color,size,swatch,image,available,price:inquiry?null:price}))
    };
  }).sort((a,b)=>a.name.localeCompare(b.name,'id'));
}

export async function readLegacyCatalog(apiKey, get = fetch) {
  const docs = [];
  let pageToken = '';
  for (let i=0; i<20; i++) {
    const url = new URL(FIREBASE_CATALOG);
    url.searchParams.set('pageSize','200');
    url.searchParams.set('key',apiKey);
    if (pageToken) url.searchParams.set('pageToken',pageToken);
    const res = await get(url,{signal:AbortSignal.timeout(6000),headers:{Accept:'application/json'}});
    if (!res.ok) throw new Error('Firestore HTTP '+res.status);
    const payload = await res.json();
    if (!payload || typeof payload!=='object' || (payload.documents && !Array.isArray(payload.documents))) throw new Error('Respons katalog tidak valid');
    docs.push(...(payload.documents || []));
    pageToken = typeof payload.nextPageToken==='string' ? payload.nextPageToken : '';
    if (!pageToken) return normalizeLegacyCatalog(docs);
  }
  throw new Error('Jumlah halaman katalog melebihi batas');
}

export const publicCatalogKey = "AIzaSyBFtI_lwLU7cDcioDE1GpgC0AjKPZ1mHag";
