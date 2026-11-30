import { normalizeCatalogProduct, isCatalogAssortment } from "./sjs-storefront.js?v=home-21";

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

function legacyCategory(name) {
  const label = name.toLowerCase();
  if (/\b(gitar|guitar|ukulele|capo|kapo|plektrum|musik|akustik|biola|drum|harmonika)\b/.test(label)) return 'Gitar & Aksesori';
  if (/\b(sepatu|sandal)\b/.test(label) && !/\b(kaos|kaus) kaki\b/.test(label)) return 'Sepatu';
  if (/\b(jersey|baju|kaos|kaus|celana|jaket)\b/.test(label)) return 'Jersey';
  if (/\b(catur|chess)\b/.test(label)) return 'Catur';
  if (/\b(voli|volley|basket|futsal|bola|sepak)\b/.test(label)) return 'Bola';
  if (/\b(raket|badminton|bulutangkis|shuttlecock|shutlecock|kok|grip|senar|yonex)\b/.test(label)) return 'Badminton';
  return 'Aksesori';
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
  const lower = name.toLowerCase();
  const colorSuffix = ' '+color.toLowerCase();
  const groupName = color && lower.length > colorSuffix.length+2 && lower.endsWith(colorSuffix)
    ? name.slice(0,-colorSuffix.length) : name;
  const price = Number(get('price'));
  const stock = Number(get('stock'));
  const spec = get('size');
  return {
    id, name, group, groupName, code:get('code'), description:get('description'),
    category:legacyCategory(name), color:color || 'Standar', size:spec || 'Standar',
    swatch:catalogColors[color.toLowerCase()] || '', image:publicImage(get('imageUrl')),
    available:Number.isSafeInteger(stock) && stock>0 ? stock : 0,
    price:Number.isSafeInteger(price) && price>0 ? price : null
  };
}

// Setiap barang di publicCatalog menjadi produk tersendiri (satu kartu, satu varian).
// Varian tidak lagi digabung berdasarkan nama atau variantGroup.
export function normalizeLegacyCatalog(documents) {
  const products = [];
  for (const document of documents) {
    const item = publicProduct(document);
    if (!item) continue;
    const inquiry = isCatalogAssortment(item,[item]);
    products.push({
      id:item.id, name:item.name, category:item.category, image:item.image,
      description:item.description, active:1,
      variants:[{id:item.id,name:item.name,code:item.code,color:item.color,size:item.size,swatch:item.swatch,image:item.image,available:item.available,price:inquiry?null:item.price}]
    });
  }
  return products.sort((a,b)=>a.name.localeCompare(b.name,'id') || a.variants[0].code.localeCompare(b.variants[0].code,'id'));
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
