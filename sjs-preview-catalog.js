import { normalizeCatalogProduct, isCatalogAssortment, extractExplicitCategory, stripCategoryTag } from "./sjs-storefront.js?v=home-24";

const FIREBASE_PROJECT = 'suryajayasport-3fd5e';
const FIREBASE_CATALOG = 'https://firestore.googleapis.com/v1/projects/'+FIREBASE_PROJECT+'/databases/(default)/documents/publicCatalog';

const catalogColors = {
  hitam:'#1f2937', putih:'#f3f4f6', merah:'#d32f2f', biru:'#1e5fd0',
  'biru tua':'#003b7a', navy:'#003b7a', hijau:'#2e9e5b', kuning:'#f4c20d',
  oranye:'#ff6b00', orange:'#ff6b00', abu:'#8a94a3', 'abu-abu':'#8a94a3',
  pink:'#ec6fa6', ungu:'#7e57c2', coklat:'#8b5a2b', cokelat:'#8b5a2b',
  emas:'#c9a227', silver:'#c0c6cf', perak:'#c0c6cf', natural:'#b5804e'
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
  const raw = String(rawCategory || '').trim();
  if (/^(Sepatu|Gitar & Aksesori|Musik|Jersey|Catur|Bola|Futsal & Bola|Badminton|Aksesori|Olahraga)$/i.test(raw)) {
    if (/^(gitar|musik)/i.test(raw)) return 'Gitar & Aksesori';
    if (/^(bola|futsal)/i.test(raw)) return 'Bola';
    if (/^(aksesori|olahraga)/i.test(raw)) return 'Aksesori';
    return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
  }
  const label = (String(name || '') + ' ' + String(description || '')).toLowerCase();
  if (isShoeProduct(name, description, size, rawCategory)) return 'Sepatu';
  if (/\b(gitar|guitar|ukulele|capo|kapo|plektrum|musik|akustik|biola|drum|harmonika|d'?addario|elixir|pyramid)\b/.test(label)) return 'Gitar & Aksesori';
  if (/\b(jersey|baju|kaos|kaus|celana|jaket)\b/.test(label)) return 'Jersey';
  if (/\b(catur|chess)\b/.test(label)) return 'Catur';
  if (/\b(voli|volley|basket|futsal|bola|sepak|mikasa|molten|spalding|nassau)\b/.test(label)) return 'Bola';
  if (/\b(raket|badminton|bulutangkis|shuttlecock|shutlecock|kok|grip|senar|yonex|victor|thruster|auraspeed|lining|li-ning|hundred|magnite|exbolt|ultimax|arcsaber|astrox|nanoflare|tectonic|felet|hi-?qua|maxbolt|apacs|flypower|bg\d{1,2})\b/.test(label)) return 'Badminton';
  return 'Aksesori';
}

const trailingColorRe = new RegExp('\\s+(' + Object.keys(catalogColors).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')$', 'i');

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
  const lower = name.toLowerCase();
  const colorSuffix = ' '+color.toLowerCase();
  const groupName = color && lower.length > colorSuffix.length+2 && lower.endsWith(colorSuffix)
    ? name.slice(0,-colorSuffix.length)
    : (color && group && trailingColorRe.test(name) ? name.replace(trailingColorRe, '') : name);
  const price = Number(get('price'));
  const rawCompare = Number(get('comparePrice') || get('originalPrice') || get('oldPrice') || get('hargaCoret') || get('priceBefore'));
  const comparePrice = Number.isSafeInteger(rawCompare) && Number.isSafeInteger(price) && rawCompare > price ? rawCompare : null;
  const stock = Number(get('stock'));
  const spec = get('size');
  const rawDesc = get('description');
  const explicitCat = extractExplicitCategory(rawDesc) || get('category');
  const cleanDesc = stripCategoryTag(rawDesc);
  return {
    id, name, group, groupName, alias:get('catalogSearchAlias'), code:get('code'), description:cleanDesc,
    category:legacyCategory(name, cleanDesc, spec, explicitCat), color:color || 'Standar', size:spec || 'Standar',
    swatch:catalogColors[color.toLowerCase()] || '', image:publicImage(get('imageUrl')),
    available:Number.isSafeInteger(stock) && stock>0 ? stock : 0,
    price:Number.isSafeInteger(price) && price>0 ? price : null,
    comparePrice,
    created:String(doc.createTime || '')
  };
}

export function normalizeLegacyCatalog(documents) {
  const rawItems = [];
  for (const document of documents) {
    const item = publicProduct(document);
    if (item) rawItems.push(item);
  }
  const normName = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  // Map group IDs and parent item IDs to a single canonical name key so parent + child + same-name color variants always merge
  const idToName = new Map();
  const groupToName = new Map();
  for (const item of rawItems) {
    const nk = normName(item.groupName);
    if (item.id && nk) idToName.set(item.id, nk);
    if (item.group && nk && !groupToName.has(item.group)) groupToName.set(item.group, nk);
  }
  const groups = new Map();
  for (const item of rawItems) {
    const nk = normName(item.groupName);
    const key = (item.group && (idToName.get(item.group) || groupToName.get(item.group))) || nk || ('id:' + item.id);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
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
      variants:items.map(({id,name,alias,code,color,size,swatch,image,available,price,comparePrice})=>({id,name,alias,code,color,size,swatch,image,available,price:inquiry?null:price,comparePrice:inquiry?null:comparePrice}))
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
