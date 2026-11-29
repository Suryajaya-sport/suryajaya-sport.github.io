import {
  CATALOG_WA, formatRp, productImageMarkup, getProductVariants,
  isCatalogAssortment, colorHex, isSenarBadminton, isRaketBadminton,
  SENAR_SERVICE_NOTE, RAKET_UNSTRUNG_NOTE, variantShortLabel
} from "./sjs-storefront.js?v=home-20";

const colorKey = item => String(item.color || "").trim().toLocaleLowerCase("id");
const sizeLabel = item => String(item.size || "").trim();
const stockOf = item => Math.max(0, Math.floor(Number(item.stock) || 0));

export function openHomepageProductModal({ publicCatalog, id, onAddCart, quantityInCart }) {
  const initial = publicCatalog.find(item => item.id === id);
  if (!initial) return;

  const dialog = document.getElementById("catalogProductModal");
  document.getElementById("catalogDetailTitle").textContent = initial.name;
  const body = document.getElementById("catalogDetailBody");
  const variants = getProductVariants(publicCatalog, initial);
  const colors = new Map();
  for (const item of variants) {
    const key = colorKey(item);
    if (!colors.has(key)) colors.set(key, []);
    colors.get(key).push(item);
  }

  body.innerHTML = `
    <div class="home-product-detail">
      <div class="home-detail-image" data-detail-photo></div>
      <div class="home-detail-info">
        <p class="home-detail-description" data-detail-description></p>
        <p class="catalog-detail-price" data-detail-price></p>
        <p class="home-detail-stock" data-detail-stock aria-live="polite"></p>
        <p class="home-detail-note" data-detail-note hidden></p>
        <fieldset data-detail-color-picker>
          <legend data-detail-color-label>Warna</legend>
          <div class="home-detail-options" data-detail-colors></div>
        </fieldset>
        <fieldset data-detail-size-picker>
          <legend data-detail-size-label>Ukuran / varian</legend>
          <div class="home-detail-options" data-detail-sizes></div>
        </fieldset>
        <div class="home-detail-actions">
          <button type="button" class="shop-button shop-button-primary" data-detail-add>Masukkan Keranjang</button>
          <a class="shop-button shop-button-wa" target="_blank" rel="noopener noreferrer" data-detail-whatsapp>Tanya via WhatsApp</a>
          <button type="button" class="shop-button home-detail-copy" data-detail-copy>Salin Link Produk</button>
        </div>
        <label class="home-detail-share" hidden>Tautan produk<input type="url" readonly></label>
      </div>
    </div>`;
  const find = key => body.querySelector("[data-detail-" + key + "]");
  const photo = find("photo");
  const description = find("description");
  const price = find("price");
  const stock = find("stock");
  const note = find("note");
  const colorPicker = find("color-picker");
  const colorLabel = find("color-label");
  const colorButtons = find("colors");
  const sizePicker = find("size-picker");
  const sizeLegend = find("size-label");
  const sizeButtons = find("sizes");
  const add = find("add");
  const whatsapp = find("whatsapp");
  const copy = find("copy");
  const share = body.querySelector(".home-detail-share");
  let picked = initial;
  let controlsColor;

  colorPicker.hidden = colors.size===1 && !colorKey(initial);
  for (const [key, options] of colors) {
    const option = options[0];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "home-detail-option";
    button.dataset.color = key;
    const hex = colorHex(key);
    if (hex) {
      const dot = document.createElement("span");
      dot.className = "home-detail-swatch";
      dot.style.background = hex;
      dot.setAttribute("aria-hidden", "true");
      button.append(dot);
    } else if (key && options.some(item => item.imageUrl)) {
      const picture = options.find(item => item.imageUrl);
      button.insertAdjacentHTML("beforeend", productImageMarkup(picture, "home-detail-swatch-photo", 72));
    }
    button.append(String(option.color || "").trim() || "Standar");
    button.addEventListener("click", () => {
      if (colorKey(picked) === key) return;
      const size = sizeLabel(picked);
      picked = options.find(item => sizeLabel(item) === size && stockOf(item)>0)
        || options.find(item => stockOf(item)>0) || options[0];
      update();
    });
    colorButtons.append(button);
  }

  function shareUrl() {
    const url = new URL("/", location.origin);
    url.searchParams.set("id", picked.id);
    return url.href;
  }

  function updateStock(message) {
    const available = stockOf(picked);
    const inquiry = isCatalogAssortment(picked, variants) || !(Number(picked.price)>0);
    stock.textContent = message || (available ? `Stok Tanjung Redeb · ${available} pcs` : "Varian ini habis");
    stock.dataset.sold = String(!available);
    add.hidden = inquiry;
    add.disabled = !available || quantityInCart(picked.id)>=Math.min(available,99);
  }

  function update() {
    const key = colorKey(picked);
    photo.innerHTML = productImageMarkup(picked, "home-detail-photo", 720, true);
    description.textContent = [picked.catalogSpec, picked.description].filter(Boolean).join("\n");
    description.hidden = !description.textContent;
    price.textContent = isCatalogAssortment(picked, variants) || !(Number(picked.price)>0) ? "Tanya harga" : formatRp(picked.price);
    note.textContent = isSenarBadminton(picked) ? SENAR_SERVICE_NOTE : isRaketBadminton(picked) ? RAKET_UNSTRUNG_NOTE : "";
    note.hidden = !note.textContent;
    colorLabel.textContent = picked.color ? "Warna · "+picked.color : "Warna";
    sizeLegend.textContent = picked.size ? "Ukuran / varian · "+picked.size : "Ukuran / varian";
    const details = [picked.color, picked.size, picked.code].filter(Boolean).join(" / ");
    const text = `Halo Surya Jaya Sport, saya mau tanya ${picked.name}${details ? " ("+details+")" : ""}. ${shareUrl()}`;
    const url = new URL(CATALOG_WA);
    url.searchParams.set("text", text);
    whatsapp.href = url.href;
    whatsapp.textContent = /^gitar\b/i.test(picked.name) ? "Tanya untuk Coba di Toko" : "Tanya via WhatsApp";
    for (const button of colorButtons.children) button.setAttribute("aria-pressed", String(button.dataset.color === key));
    if (controlsColor !== key) {
      controlsColor = key;
      const options = colors.get(key);
      sizePicker.hidden = options.length===1 && !sizeLabel(options[0]);
      sizeButtons.replaceChildren();
      for (const option of options) {
        const label = sizeLabel(option) || (options.length>1 ? variantShortLabel(option) : "Standar");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "home-detail-option";
        button.dataset.pickVariant = option.id;
        button.dataset.sold = String(!stockOf(option));
        button.textContent = label;
        button.setAttribute("aria-label", label+(stockOf(option) ? " tersedia" : " habis"));
        button.addEventListener("click", () => { picked = option; update(); });
        sizeButtons.append(button);
      }
    }
    for (const button of sizeButtons.children) button.setAttribute("aria-pressed", String(button.dataset.pickVariant === picked.id));
    copy.textContent = "Salin Link Produk";
    share.hidden = true;
    updateStock();
  }

  add.addEventListener("click", () => {
    if (add.disabled || add.hidden || !onAddCart(picked.id)) return;
    updateStock("Ditambahkan ke keranjang");
  });
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(shareUrl());
      copy.textContent = "Link disalin";
    } catch {
      const input = share.querySelector("input");
      input.value = shareUrl();
      share.hidden = false;
      input.select();
    }
  });
  update();
  if (typeof window.gtag === "function") {
    window.gtag("event", "view_item", {currency:"IDR", value:Number(initial.price)||0,
      items:[{item_id:initial.code||initial.id,item_name:initial.name,price:Number(initial.price)||0}]});
  }
  if (!dialog.open) dialog.showModal();
}
