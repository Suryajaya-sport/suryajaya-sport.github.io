import { readLegacyCatalog, publicCatalogKey } from "./sjs-preview-catalog.js?v=9";
import { renderGoogleMapsReviews } from "./sjs-storefront.js?v=home-21";

const $ = (selector, root = document) => root.querySelector(selector);
const dialog = $('#dialog');
const content = $('#dialog-content');
const categories = ['Semua','Badminton','Sepatu','Jersey','Gitar & Aksesori'];
const money = amount => 'Rp ' + new Intl.NumberFormat('id-ID').format(amount);
const e = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const wa = text => 'https://wa.me/6282320033333?text='+encodeURIComponent(text);
const cartKey = 'sjs-public-cart-v1';
const catalogKey = 'sjs-preview-public-catalog-v9';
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
  $('#cart-count').textContent = Object.values(cart).reduce((sum,qty)=>sum+qty,0);
}

function allVariants() {
  return products.flatMap(product=>product.variants.map(variant=>({...variant,product})));
}

let catalogRequest;
let lastRefresh=0;
function applyCatalog(next, cached) {
  products=next;
  catalogLoaded=true;
  $('#catalog-note').textContent=cached ? 'Menampilkan katalog tersimpan. Stok perlu dikonfirmasi.' : '';
  computeNew();
  renderCatalog();
  renderBestSellers();
  renderRoutineSlider();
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
  const source = [product.name,product.description,product.category,...product.variants.map(v=>[v.code,v.name,v.color,v.size].filter(Boolean).join(' '))].join(' ').toLowerCase();
  return text.split(/\s+/).every(word=>source.includes(word));
}


// ---------- kartu produk, Produk Terbaru, Quick Restock ----------
let newIds = new Set();
function computeNew() {
  const day = 864e5, recent = products.filter(p=>p.created && Date.now()-Date.parse(p.created) < 30*day);
  // Jika banyak barang tercatat baru sekaligus (mis. impor data), anggap tanggalnya tidak bermakna.
  newIds = recent.length && recent.length <= Math.max(12, products.length*0.25) ? new Set(recent.map(p=>p.id)) : new Set();
}
function cardColorOptions(p) {
  const map = new Map();
  for (const v of p.variants) {
    const key = String(v.color || 'Standar').trim();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        color: key,
        rep: v,
        available: v.available > 0,
        swatch: v.swatch,
        image: v.image
      });
    } else {
      if (v.available > 0) existing.available = true;
      if ((!existing.rep.available && v.available > 0) || (!existing.rep.image && v.image)) {
        existing.rep = v;
      }
      if (!existing.swatch && v.swatch) existing.swatch = v.swatch;
      if (!existing.image && v.image) existing.image = v.image;
    }
  }
  return [...map.values()];
}
function cardHtml(p) {
  const prices = p.variants.filter(v => v.price !== null).map(v => v.price);
  const low = Math.min(...prices);
  const firstAvail = p.variants.find(v => v.available > 0 && v.image) || p.variants.find(v => v.available > 0) || p.variants[0];
  const live = p.variants.some(v => v.available > 0);
  const prefix = prices.some(value => value !== low) ? 'Mulai ' : '';
  const priceLabel = Number.isFinite(low) ? prefix + money(low) : 'Tanya harga';
  const activeVariant = firstAvail || p.variants[0];
  const activeImg = (activeVariant && activeVariant.image) || p.image;
  const photo = activeImg
    ? '<img class="product-card-img" src="' + e(activeImg) + '" alt="' + e(p.name) + '" loading="lazy">'
    : '<span class="photo-placeholder">Foto belum tersedia</span>';
  const badge = newIds.has(p.id) ? '<span class="badge-new">NEW</span>' : '';

  const colorOptions = cardColorOptions(p);
  const hasRealColors = colorOptions.length > 1 || (colorOptions.length === 1 && colorOptions[0].color !== 'Standar' && Boolean(colorOptions[0].swatch));
  const activeColor = activeVariant ? String(activeVariant.color || 'Standar').trim() : 'Standar';
  let swatchesHtml = '';
  if (hasRealColors) {
    const shown = colorOptions.slice(0, 5);
    const extra = colorOptions.length > 5 ? '<span class="card-swatch-more">+' + (colorOptions.length - 5) + '</span>' : '';
    const dots = shown.map(opt => {
      const isAct = opt.color === activeColor;
      const isLight = /^#(f[0-9a-f]{5}|e[0-9a-f]{5}|ffffff)$/i.test(opt.swatch || '');
      const styleAttr = /^#[0-9a-f]{6}$/i.test(opt.swatch || '')
        ? ' style="background:' + opt.swatch + '"'
        : '';
      const inner = !styleAttr && opt.image
        ? '<img src="' + e(opt.image) + '" alt="" loading="lazy">'
        : (!styleAttr ? '<span class="card-swatch-fallback">' + e(opt.color.slice(0, 1).toUpperCase()) + '</span>' : '');
      return '<button type="button" class="card-swatch' + (isAct ? ' is-active' : '') + (!opt.available ? ' is-oos' : '') + (isLight ? ' is-light' : '') + '"' +
        ' data-swatch-product="' + e(p.id) + '" data-swatch-variant="' + e(opt.rep.id) + '" data-swatch-color="' + e(opt.color) + '"' +
        ' aria-label="Pilih warna ' + e(opt.color) + '" aria-pressed="' + (isAct ? 'true' : 'false') + '" title="' + e(opt.color) + '"' +
        styleAttr + '>' + inner + '</button>';
    }).join('');
    swatchesHtml = '<div class="product-swatches" role="group" aria-label="Pilihan warna">' +
      '<div class="product-swatch-dots">' + dots + extra + '</div>' +
      '<span class="product-swatch-label">' + e(activeColor) + '</span>' +
    '</div>';
  }

  const activeAvail = Boolean(activeVariant && activeVariant.available > 0);
  const activeHasPrice = Boolean(activeVariant && activeVariant.price !== null);
  const quickCartBtn = activeHasPrice
    ? '<button type="button" class="ph-cart" data-quick-add="' + e(activeVariant.id) + '" data-quick-name="' + e(p.name + (activeColor !== 'Standar' ? ' (' + activeColor + ')' : '')) + '"' + (!activeAvail ? ' disabled' : '') + '>' + (activeAvail ? '+ Keranjang' : 'Stok Habis') + '</button>'
    : '';

  return '<article class="product" data-card-product="' + e(p.id) + '">' +
    '<div class="product-media">' +
      '<button type="button" class="product-hit" data-product="' + e(p.id) + '" data-variant="' + e(activeVariant ? activeVariant.id : '') + '" aria-label="Lihat ' + e(p.name) + '">' + badge + photo + '</button>' +
    '</div>' +
    '<div class="product-body">' +
      '<div class="product-meta-row">' +
        '<span class="product-cat">' + e(p.category) + '</span>' +
        '<span class="stock ' + (!activeAvail ? 'empty-stock' : '') + '">' + (activeAvail ? '✓ Tersedia' : 'Habis') + '</span>' +
      '</div>' +
      '<button type="button" class="product-title-btn" data-product="' + e(p.id) + '" data-variant="' + e(activeVariant ? activeVariant.id : '') + '">' +
        '<strong class="product-name">' + e(p.name) + '</strong>' +
      '</button>' +
      swatchesHtml +
      '<span class="product-price">' + priceLabel + '</span>' +
      '<div class="product-actions">' +
        '<button type="button" class="ph-detail" data-product="' + e(p.id) + '" data-variant="' + e(activeVariant ? activeVariant.id : '') + '">Lihat Detail</button>' +
        quickCartBtn +
      '</div>' +
    '</div></article>';
}
function bestSellerCardHtml(p) {
  const prices=p.variants.filter(v=>v.price!==null).map(v=>v.price);
  const low=Math.min(...prices);
  const prefix=prices.some(value=>value!==low)?'Mulai ':'';
  const priceLabel=Number.isFinite(low)?prefix+money(low):'Tanya harga';
  const photo=p.image?'<img src="'+e(p.image)+'" alt="" loading="lazy">':'<span class="photo-placeholder">Foto belum tersedia</span>';
  return '<article class="bestseller-card">' +
    '<div class="bs-photo" data-product="'+e(p.id)+'" role="button" tabindex="0">'+photo+'</div>' +
    '<div class="bs-body">' +
      '<span class="product-cat">'+e(p.category)+'</span>' +
      '<strong class="bs-name">'+e(p.name)+'</strong>' +
      '<span class="bs-price">'+priceLabel+'</span>' +
      '<button type="button" class="bs-detail-btn" data-product="'+e(p.id)+'">Lihat Detail</button>' +
    '</div></article>';
}
function renderBestSellers() {
  const box=$('#terlaris'), grid=$('#bestseller-products');
  if (!box || !grid) return;
  const score = p => {
    let s = 0;
    if (p.image) s += 50;
    if (/yonex|victor|li-?ning|molten|mikasa|indocock|hi-?qua|memory|hundred/i.test(p.name)) s += 30;
    if (p.variants.length > 1) s += 15;
    s += Math.min(20, p.variants.reduce((a, v) => a + (v.available || 0), 0));
    return s;
  };
  const top = products.filter(p => p.variants.some(v => v.available > 0))
    .sort((a, b) => score(b) - score(a))
    .slice(0, 4);
  box.hidden = !top.length;
  grid.innerHTML = top.map(bestSellerCardHtml).join('');
  buttonHandler(grid, '[data-product]', btn => openProduct(btn.dataset.product));
}

const routineRe = /\bgrip\b|\bsenar\b|shuttle?cock|shutlecock|\bkok\b/i;
function renderRoutineSlider() {
  const box=$('#rutin'), slider=$('#routine-slider');
  if (!box || !slider) return;
  const items = products.filter(p => routineRe.test(p.name) && p.variants.some(v => v.available > 0))
    .sort((a, b) => (b.image ? 1 : 0) - (a.image ? 1 : 0) || a.name.localeCompare(b.name, 'id'))
    .slice(0, 14);
  box.hidden = !items.length;
  if (!items.length) return;
  slider.innerHTML = items.map(p => {
    const first = p.variants.find(v => v.available > 0) || p.variants[0];
    const priceLabel = first && first.price !== null ? money(first.price) : 'Tanya harga';
    const photo = p.image ? '<img src="'+e(p.image)+'" alt="" loading="lazy">' : '<span class="photo-placeholder">Foto</span>';
    return '<article class="routine-card">' +
      '<button type="button" class="routine-open" data-product="'+e(p.id)+'">' + photo +
      '<strong class="routine-name">'+e(p.name)+'</strong>' +
      '<span class="routine-price">'+priceLabel+'</span></button>' +
      '<button type="button" class="routine-add" data-routine-add="'+e(first.id)+'" data-routine-name="'+e(p.name)+'" '+(first.price===null?'disabled':'')+'>+ Tambah</button>' +
      '</article>';
  }).join('');
  buttonHandler(slider, '[data-product]', btn => openProduct(btn.dataset.product));
  buttonHandler(slider, '[data-routine-add]', btn => {
    const vid = btn.dataset.routineAdd;
    const v = allVariants().find(x => x.id === vid);
    if (!v || !v.available) return notify('Stok sedang habis.');
    const max = Math.min(v.available, 99);
    const have = cart[vid] || 0;
    if (have >= max) return notify('Stok '+btn.dataset.routineName+' sudah maksimal di keranjang.');
    cart[vid] = have + 1;
    saveCart();
    notify('Masuk keranjang: '+btn.dataset.routineName);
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
  buttonHandler(grid,'[data-product]',btn=>openProduct(btn.dataset.product, btn.dataset.variant || ''));
  buttonHandler(grid,'[data-swatch-variant]',btn=>{
    const card = btn.closest('.product');
    const pid = btn.dataset.swatchProduct;
    const vid = btn.dataset.swatchVariant;
    const pickedColor = btn.dataset.swatchColor || '';
    const product = products.find(item => item.id === pid);
    const variant = product?.variants.find(v => v.id === vid);
    if (!card || !product || !variant) return;

    // 1. Update status aktif pada swatch
    for (const b of card.querySelectorAll('[data-swatch-variant]')) {
      const act = b.dataset.swatchVariant === vid;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', act ? 'true' : 'false');
    }
    const labelEl = card.querySelector('.product-swatch-label');
    if (labelEl) labelEl.textContent = pickedColor;

    // 2. Ganti foto kartu sesuai varian terpilih
    const matchingPhoto = variant.image || product.variants.find(v => v.color === variant.color && v.image)?.image || product.image;
    const hitBtn = card.querySelector('.product-hit');
    if (hitBtn && matchingPhoto) {
      let imgEl = hitBtn.querySelector('img.product-card-img');
      if (imgEl) {
        imgEl.src = matchingPhoto;
        imgEl.alt = product.name + ' - ' + pickedColor;
      } else {
        const ph = hitBtn.querySelector('.photo-placeholder');
        if (ph) ph.remove();
        hitBtn.insertAdjacentHTML('beforeend', '<img class="product-card-img" src="' + e(matchingPhoto) + '" alt="' + e(product.name + ' - ' + pickedColor) + '" loading="lazy">');
      }
    }

    // 3. Perbarui harga & status stok
    const priceEl = card.querySelector('.product-price');
    if (priceEl) priceEl.textContent = variant.price === null ? 'Tanya harga' : money(variant.price);
    const stockEl = card.querySelector('.stock');
    const isAvail = variant.available > 0;
    if (stockEl) {
      stockEl.textContent = isAvail ? '✓ Tersedia' : 'Habis';
      stockEl.classList.toggle('empty-stock', !isAvail);
    }

    // 4. Sinkronkan target tombol Lihat Detail & + Keranjang ke varian terpilih
    for (const trigger of card.querySelectorAll('[data-product]')) {
      trigger.dataset.variant = variant.id;
    }
    const cartBtn = card.querySelector('[data-quick-add]');
    if (cartBtn) {
      cartBtn.dataset.quickAdd = variant.id;
      cartBtn.dataset.quickName = product.name + (pickedColor && pickedColor !== 'Standar' ? ' (' + pickedColor + ')' : '');
      cartBtn.disabled = !isAvail || variant.price === null;
      cartBtn.textContent = isAvail ? '+ Keranjang' : 'Stok Habis';
    }
  });
  buttonHandler(grid,'[data-quick-add]',btn=>{
    const vid = btn.dataset.quickAdd;
    const v = allVariants().find(x => x.id === vid);
    if (!v || !v.available) return notify('Stok sedang habis.');
    const max = Math.min(v.available, 99);
    const have = cart[vid] || 0;
    if (have >= max) return notify('Stok '+btn.dataset.quickName+' sudah maksimal di keranjang.');
    cart[vid] = have + 1;
    saveCart();
    notify('Masuk keranjang: '+btn.dataset.quickName);
  });
}

function openProduct(id, preferredVariantId = '') {
  const product = products.find(item=>item.id===id||item.variants.some(v=>v.id===id));
  if (!product?.variants.length) return;
  const params = new URLSearchParams(location.search);
  const requestedVariant = preferredVariantId || (id===params.get('produk') ? params.get('varian') : id===params.get('id') ? id : '');
  let variant = product.variants.find(v=>v.id===requestedVariant || (id!==product.id && v.id===id)) ||
    product.variants.find(v=>v.available&&(!filterSize||v.size===filterSize)) || product.variants[0];
  const colors = [...new Map(product.variants.map(v=>[v.color,v])).values()];
  showDialog(product.name,'<div class="detail"><div><img id="detail-photo" alt="'+e(product.name)+'"><p id="detail-placeholder" class="photo-placeholder" hidden>Foto belum tersedia</p></div><div><p>'+e(product.description)+'</p><p class="detail-price" id="detail-price"></p><p class="stock" id="detail-stock" aria-live="polite"></p><fieldset><legend id="color-label">Warna</legend><div class="swatches" id="colors"></div></fieldset><fieldset><legend id="size-label">Ukuran / varian</legend><div class="sizes" id="sizes"></div></fieldset><p class="spec-line" id="spec-line" hidden></p><div class="actions detail-actions"><button id="add" type="button" class="primary">Masukkan Keranjang</button><a class="btn wa" id="detail-wa" target="_blank" rel="noopener">'+(product.category==='Gitar & Aksesori'?'Tanya untuk Coba di Toko':'Tanya via WhatsApp')+'</a><button id="copy-product" type="button">Salin Link Produk</button></div></div></div>');
  const colorBox=$('#colors');
  const sizeBox=$('#sizes');
  colorBox.innerHTML=colors.map(v=>{
    const dot=/^#[0-9a-f]{6}$/i.test(v.swatch) ? '<i style="background:'+v.swatch+'" aria-hidden="true"></i>' :
      v.image ? '<img class="swatch-photo" src="'+e(v.image)+'" alt="">' : '';
    return '<button type="button" class="swatch" data-color="'+e(v.color)+'">'+dot+e(v.color)+'</button>';
  }).join('');
  if (colors.length===1) colorBox.closest('fieldset').hidden=true;
  let renderedColor;
  function link() {
    const url = new URL('/',location.origin);
    url.searchParams.set('produk',product.id);
    url.searchParams.set('varian',variant.id);
    return url.href;
  }
  function update() {
    const image=$('#detail-photo');
    const matchingPhoto=product.variants.find(v=>v.color===variant.color&&v.image)?.image;
    const photo=variant.image||matchingPhoto;
    if (photo) image.src=photo;
    image.hidden=!photo;
    $('#detail-placeholder').hidden=!!photo;
    image.alt=variant.name||product.name+' warna '+variant.color;
    $('#detail-price').textContent=variant.price===null?'Tanya harga':money(variant.price);
    const stock=$('#detail-stock');
    stock.textContent=variant.available ? 'Stok Tanjung Redeb '+variant.available : 'Varian ini habis';
    stock.classList.toggle('empty-stock',!variant.available);
    $('#color-label').textContent='Warna · '+variant.color;
    const specParts=[];
    if (colors.length===1&&variant.color!=='Standar') specParts.push('Warna '+variant.color);
    if (product.variants.filter(v=>v.color===variant.color).length===1&&variant.size!=='Standar') specParts.push('Ukuran '+variant.size);
    const specLine=$('#spec-line'); specLine.textContent=specParts.join(' · '); specLine.hidden=!specParts.length;
    $('#size-label').textContent='Ukuran / varian · '+variant.size;
    $('#detail-wa').href=wa('Halo Surya Jaya Sport, saya mau tanya '+cartLabel(variant,product)+'. '+link());
    $('#add').hidden=variant.price===null;
    $('#add').disabled=variant.available <= (cart[variant.id]||0) || (cart[variant.id]||0)>=99;
    for (const btn of colorBox.querySelectorAll('button')) btn.setAttribute('aria-pressed',btn.dataset.color===variant.color);
    if (renderedColor!==variant.color) {
      renderedColor=variant.color;
      const matching=product.variants.filter(v=>v.color===variant.color);
      sizeBox.closest('fieldset').hidden=matching.length===1;
      sizeBox.innerHTML=matching.map(v=>'<button type="button" data-id="'+e(v.id)+'" data-sold="'+!v.available+'" aria-label="'+e(v.size+(v.available?' tersedia':' habis'))+'">'+e(v.size)+'</button>').join('');
      buttonHandler(sizeBox,'button',btn=>{ variant=product.variants.find(v=>v.id===btn.dataset.id); update(); });
    }
    for (const btn of sizeBox.querySelectorAll('button')) btn.setAttribute('aria-pressed',btn.dataset.id===variant.id);
  }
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
    $('#detail-stock').textContent='Ditambahkan ke keranjang · '+variant.color+' / '+variant.size;
  };
  $('#copy-product').onclick=async()=>{
    try { await navigator.clipboard.writeText(link()); $('#copy-product').textContent='Link disalin'; }
    catch { showDialog('Tautan Produk','<input aria-label="Tautan produk" readonly value="'+e(link())+'">'); }
  };
  update();
}

function cartLabel(variant,product) {
  const details=[variant.color,variant.size,variant.code].filter(value=>value&&value!=='Standar');
  return (variant.name||product.name)+(details.length?' ('+details.join(' / ')+')':'');
}

function openCart(method='ambil') {
  const variants = new Map(allVariants().map(variant=>[variant.id,variant]));
  const rows = Object.entries(cart).map(([id,qty])=>({id,qty,v:variants.get(id)}));
  const valid=rows.length&&rows.every(({v,qty})=>v&&v.price!==null&&qty<=v.available);
  const total=rows.reduce((sum,{v,qty})=>sum+(v?.price||0)*qty,0);
  const entries=rows.map(({id,qty,v})=>{
    const name=v?.name||'Produk tidak tersedia';
    const details=v ? [v.color,v.size].filter(value=>value&&value!=='Standar').join(' / ') : '';
    const price=v?.price==null ? 'Tanya harga' : money(v.price);
    const warning=v&&qty>v.available ? 'Stok tersedia '+v.available : '';
    return `<div class="cart-row">
      <div><strong>${e(name)}</strong><br><small>${e([details,price].filter(Boolean).join(' · '))}</small>${warning?'<br><span class="error">'+warning+'</span>':''}</div>
      <input aria-label="Jumlah ${e(name)}" type="number" min="1" max="99" value="${qty}" data-qty="${e(id)}">
      <button type="button" data-remove="${e(id)}">Hapus</button>
      <div class="cart-remark"><label>Catatan <input data-note="${e(id)}" maxlength="100" value="${e(cartNotes.get(id)||'')}"></label></div>
    </div>`;
  }).join('');
  const subtotal=rows.every(({v})=>v && v.price!==null) ? 'Subtotal barang '+money(total) : 'Toko mengonfirmasi harga barang';
  showDialog('Keranjang',rows.length ? entries+'<div class="cart-totals">'+subtotal+'</div><form class="form" id="checkout"><label>Metode<select name="method"><option value="ambil">Ambil di Toko</option><option value="kirim">Kirim</option></select></label><p class="quiet">Toko akan mengonfirmasi stok, harga, dan ongkir melalui WhatsApp.</p><p class="error" role="alert">'+(!valid?'Periksa harga dan sesuaikan jumlah dengan stok.':'')+'</p>'+(valid?'<a id="send-wa" class="btn wa" target="_blank" rel="noopener">Pesan via WhatsApp</a>':'')+'</form>' : '<p>Keranjang masih kosong.</p><button class="primary" type="button" id="shop-more">Lanjut Belanja</button>');
  if (!rows.length) {
    $('#shop-more').onclick=()=>{dialog.close();location.hash='katalog';};
    return;
  }
  const form=$('#checkout');
  form.elements.method.value=method;
  const refresh=()=>{
    saveCart();
    openCart(form.elements.method.value);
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
    const shipping=form.elements.method.value==='kirim';
    const list=rows.map(({id,v,qty})=>{
      const note=cartNotes.get(id)?.trim();
      return '- '+cartLabel(v,v.product)+' × '+qty+(note?' — '+note:'');
    });
    send.href=wa(['Halo Surya Jaya Sport, saya mau pesan:',...list,
      'Metode: '+(shipping?'Kirim':'Ambil di Toko'),
      ...(shipping?['Kecamatan, kota/kabupaten, dan kode pos: ...']:[]),
      'Mohon konfirmasi stok dan totalnya.'].join('\n'));
  }
  form.elements.method.onchange=updateMessage;
  for (const note of content.querySelectorAll('[data-note]')) note.oninput=()=>{
    cartNotes.set(note.dataset.note,note.value.slice(0,100));
    saveCart();
    updateMessage();
  };
  updateMessage();
}

function service() {
  showDialog('Pesan Pasang Senar','<form class="form" id="service"><label>Raket<input name="racket" required maxlength="100"></label><label>Senar<input name="string" maxlength="80"></label><label>Tarikan (lbs)<input name="tension" type="number" min="10" max="45"></label><button type="submit" class="wa">Hubungi Toko via WhatsApp</button></form>');
  formAction($('#service'),data=>{
    const parts=['Halo, saya ingin pesan pasang senar.', 'Raket: '+data.racket,
      data.string?'Senar: '+data.string:'',data.tension?'Tarikan: '+data.tension+' lbs':''];
    location.href=wa(parts.filter(Boolean).join('\n'));
  });
}

saveCart();
if ($('#store-reviews')) $('#store-reviews').innerHTML=renderGoogleMapsReviews();
$('#sort').onchange=renderCatalog;
$('#search').oninput=()=>{if(selected!=='Semua'||subFilter){selected='Semua';subFilter='';filterSize='';}renderCatalog();};
$('#search').onkeydown=event=>{if(event.key==='Enter')$('#katalog').scrollIntoView();};
$('#cart-open').onclick=async()=>{
  try { await fetchCatalog(); openCart(); } catch (reason) { notify(reason.message); }
};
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

try {
  const cached=JSON.parse(localStorage.getItem(catalogKey)||'null');
  if (Array.isArray(cached) && cached.length) applyCatalog(cached,true);
} catch {}

try {
  await fetchCatalog();
  openRequestedProduct();
} catch (reason) {
  const grid=$('#products');
  grid.setAttribute('aria-busy','false');
  grid.innerHTML='<p class="error">'+e(reason.message)+'</p>';
}

document.addEventListener('visibilitychange',()=>{
  if (document.visibilityState==='visible'&&!dialog.open) fetchCatalog().catch(()=>{});
});
