import { buildCatalogCardHtml, groupCatalogProducts, matchesCatalogCategory, safeHttpsUrl } from "./sjs-storefront.js?v=home-2";

const FAVORITES_KEY = "sjs-home-favorites-v1";
const categoryIcons = {
  badminton: "🏸",
  ball: "⚽",
  music: "🎸",
  sport: "🏋️",
  chess: "♞",
  all: "▦"
};

// Bounds use fractions of the original catalog images. A replacement image gets the default framing.
const productPhotoCrops = new Map([
  ["xuy10kaqzozht8in4u80.png", [.16, .18, .59, .85]], // Yonex Arcsaber
  ["sn0cmrqfredy2pq4vqme.png", [.06, .21, .62, .78]], // Sepak Bola Anak
  ["n824JQZqRNh4xRYme97s-1795841275359.webp", [.14, .33, .73, .62]], // Sepatu Bola Finotti
  ["GFkubvCSzAQnkXAGZ30i-1795761439219.webp", [.34, .44, .76, .96]], // Senar Gitar Melody
  ["xTSULFT9eCVZn5suPAYz-1795841319025.webp", [.35, .11, .70, .90]], // Isai Shuttlecock
  ["c0Agz9oUkw90yyRxi0z9-1795841820387.webp", [.24, .25, .72, .74]], // Voli Mikasa
  ["YYvx1Wp6PGoHyZDm7KSS-1795744735355.webp", [.37, .10, .78, .96]], // NAMS Shuttlecock
  ["tDahi4wC7dIh4vsbY9BZ-1795744755906.webp", [.37, .09, .76, .95]] // HI-QUA Shuttlecock
]);
const featuredPhotoNames = [...productPhotoCrops.keys()];

function imageFileName(url) {
  const source = safeHttpsUrl(url);
  return source ? new URL(source).pathname.split(/\/|%2f/i).pop() : "";
}

function featuredPriority(item) {
  const index = featuredPhotoNames.indexOf(imageFileName(item.imageUrl));
  return index === -1 ? 0 : featuredPhotoNames.length - index;
}

function frameProductPhoto(target) {
  const photo = target.querySelector(".catalog-card-photo");
  const img = photo?.querySelector("img");
  const crop = img && productPhotoCrops.get(imageFileName(img.src));
  if (!crop) return;
  const [left, top, right, bottom] = crop;
  const width = right - left;
  const height = bottom - top;
  const frameRatio = width / height / (4 / 3);
  const frame = document.createElement("div");
  frame.className = "home-photo-window";
  frame.style.width = Math.min(100, frameRatio * 100) + "%";
  frame.style.height = Math.min(100, 100 / frameRatio) + "%";
  img.style.width = 100 / width + "%";
  img.style.height = 100 / height + "%";
  img.style.left = -100 * left / width + "%";
  img.style.top = -100 * top / height + "%";
  photo.append(frame);
  frame.append(img);
}

function readFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    return new Set(Array.isArray(saved) ? saved.filter(id => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

export function setupHomepage({ rerender }) {
  const root = document.getElementById("customerViewRoot");
  const navigation = document.getElementById("homeNavigation");
  const menuButton = document.querySelector(".home-menu-toggle");
  const setMenuOpen = open => {
    navigation.dataset.open = String(open);
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute("aria-label", open ? "Tutup menu" : "Buka menu");
  };
  menuButton.addEventListener("click", () => setMenuOpen(navigation.dataset.open !== "true"));
  navigation.addEventListener("click", event => {
    if (event.target.closest("a")) setMenuOpen(false);
  });
  document.querySelector(".shop-header").addEventListener("keydown", event => {
    if (event.key === "Escape" && navigation.dataset.open === "true") {
      setMenuOpen(false);
      menuButton.focus();
    }
  });
  document.getElementById("openMobileCart").addEventListener("click", () => {
    document.getElementById("openCatalogCart").click();
  });
  const search = document.getElementById("catalogSearchForm");
  document.getElementById("homeSearchSlot").append(search);
  document.getElementById("catalogSearch").placeholder = "Cari produk (raket, gitar, sepatu...)";
  search.insertAdjacentHTML("beforeend", '<button class="home-search-submit" type="submit" aria-label="Cari produk"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></button>');

  const trust = root.querySelector('section[aria-label="Kenapa Belanja di Surya Jaya Sport"]');
  trust.classList.add("home-store-benefits");
  trust.innerHTML = `
    <h2>Kenapa Belanja di Surya Jaya?</h2>
    <ul class="home-benefit-list">
      <li><i class="fa-solid fa-circle-check" aria-hidden="true"></i> Info keaslian produk</li>
      <li><i class="fa-solid fa-tag" aria-hidden="true"></i> Harga di katalog</li>
      <li><i class="fa-solid fa-store" aria-hidden="true"></i> Toko lokal Berau</li>
      <li><a href="https://wa.me/6282320033333?text=Halo%20Surya%20Jaya%20Sport%2C%20apakah%20COD%20tersedia%20untuk%20alamat%20saya%3F" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-truck" aria-hidden="true"></i> Tanya opsi COD</a></li>
      <li><a href="https://wa.me/6282320033333" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> DP via WhatsApp</a></li>
    </ul>
    <p><a href="#lokasi-toko">Toko fisik di Tanjung Redeb.</a> Tanyakan pengiriman ke Sambaliung, Gunung Tabur, Teluk Bayur, Talisayan, dan sekitarnya.</p>`;
  const categories = document.getElementById("kategori-unggulan");
  const featured = document.getElementById("produk-unggulan");
  featured.hidden = true;
  featured.before(categories);
  categories.querySelector(".catalog-heading span").outerHTML = '<a class="home-section-link" href="#publicProductCatalog">Lihat katalog</a>';
  const categoryRow = document.getElementById("quickCatGrid");
  const categoryButtons = new Map([...categoryRow.children].map(button => [button.dataset.quickCat, button]));
  for (const [key, icon] of Object.entries(categoryIcons)) {
    const button = categoryButtons.get(key);
    button.querySelector(".quick-cat-emoji").textContent = icon;
    categoryRow.append(button);
  }
  categoryButtons.get("ball").querySelector("strong").textContent = "Bola & Futsal";
  categoryButtons.get("music").querySelector("strong").textContent = "Gitar & Musik";
  categoryButtons.get("sport").querySelector("strong").textContent = "Olahraga Lain";
  featured.querySelector(".catalog-heading").innerHTML =
    '<h2 id="featuredProductsTitle">Produk Unggulan</h2><a class="home-section-link" href="#publicProductCatalog">Lihat katalog</a>';
  featured.querySelector(":scope > .flex.justify-center").remove();
  featured.insertAdjacentHTML("afterend", `
    <section id="koleksi-badminton" class="home-collection" aria-labelledby="homeBadmintonTitle">
      <div class="catalog-heading"><h2 id="homeBadmintonTitle">Produk Badminton</h2>
        <button type="button" class="home-section-link" data-open-collection="badminton">Lihat semua</button>
      </div>
      <div id="homeBadmintonGrid" class="catalog-grid" hidden></div>
    </section>
    <section id="koleksi-gitar" class="home-collection" aria-labelledby="homeGuitarTitle">
      <div class="catalog-heading"><h2 id="homeGuitarTitle">Koleksi Gitar &amp; Musik</h2>
        <button type="button" class="home-section-link" data-open-collection="music">Lihat semua</button>
      </div>
      <div id="homeGuitarGrid" class="catalog-grid" hidden></div>
    </section>
    <section id="promo-toko" class="home-promo" aria-labelledby="homePromoTitle">
      <i class="fa-solid fa-gift" aria-hidden="true"></i>
      <div><h2 id="homePromoTitle">Gratis Jasa Pasang Senar</h2><p>Untuk pembelian senar badminton di Surya Jaya Sport.</p></div>
      <a class="shop-button" href="https://wa.me/6282320033333" target="_blank" rel="noopener noreferrer">Tanya Toko</a>
    </section>
    <section id="homeFavorites" class="home-favorites" aria-labelledby="homeFavoritesTitle" hidden>
      <div class="catalog-heading"><h2 id="homeFavoritesTitle" tabindex="-1">Produk Favorit</h2><button type="button" id="closeHomepageFavorites" class="home-section-link">Tutup</button></div>
      <div id="homeFavoriteGrid" class="catalog-grid"></div>
    </section>`);
  document.getElementById("lokasi-toko").before(document.getElementById("testimoni-pelanggan"));
  const favorites = readFavorites();
  const favoritesSection = document.getElementById("homeFavorites");
  const favoritesButtons = [...document.querySelectorAll("[data-open-favorites]")];
  let favoritesTrigger;
  for (const button of favoritesButtons) {
    button.setAttribute("aria-controls", favoritesSection.id);
    button.setAttribute("aria-expanded", "false");
    button.addEventListener("click", () => {
      favoritesTrigger = button;
      favoritesSection.hidden = false;
      favoritesButtons.forEach(control => control.setAttribute("aria-expanded", "true"));
      rerender();
      favoritesSection.scrollIntoView();
      document.getElementById("homeFavoritesTitle").focus({ preventScroll: true });
    });
  }
  document.getElementById("closeHomepageFavorites").addEventListener("click", () => {
    favoritesSection.hidden = true;
    favoritesButtons.forEach(control => control.setAttribute("aria-expanded", "false"));
    favoritesTrigger?.focus({ preventScroll: true });
  });
  for (const button of root.querySelectorAll("[data-open-collection]")) {
    button.addEventListener("click", () => {
      document.getElementById("catalogSearch").value = "";
      categoryButtons.get(button.dataset.openCollection).click();
    });
  }
  root.addEventListener("click", event => {
    const button = event.target.closest("[data-favorite-product]");
    if (!button) return;
    const id = button.dataset.favoriteProduct;
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favorites])); } catch {}
    if (favoritesSection.contains(button)) {
      rerender();
      document.getElementById("homeFavoritesTitle").focus({ preventScroll: true });
    } else {
      root.querySelectorAll("[data-favorite-product]").forEach(current => {
        current.setAttribute("aria-pressed", String(favorites.has(current.dataset.favoriteProduct)));
      });
      if (!favoritesSection.hidden) renderFavoriteGrid();
    }
  });

  let groups = [];
  let lastCatalog;
  const collectionGrids = {
    badminton: document.getElementById("homeBadmintonGrid"),
    music: document.getElementById("homeGuitarGrid")
  };
  const favoriteGrid = document.getElementById("homeFavoriteGrid");
  function prepareCards(scope) {
    for (const card of scope.querySelectorAll(".catalog-card")) {
      if (card.querySelector("[data-favorite-product]")) continue;
      const target = card.querySelector(".catalog-card-photo-wrap");
      frameProductPhoto(target);
      const title = card.querySelector(".catalog-card-title").textContent;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "home-favorite-button";
      button.dataset.favoriteProduct = target.dataset.viewProduct;
      button.setAttribute("aria-label", "Favorit: " + title);
      button.setAttribute("aria-pressed", String(favorites.has(button.dataset.favoriteProduct)));
      button.innerHTML = '<i class="fa-regular fa-heart" aria-hidden="true"></i><i class="fa-solid fa-heart" aria-hidden="true"></i>';
      target.after(button);
    }
  }

  function renderFavoriteGrid() {
    const selected = groups.filter(group => group.variants.some(item => favorites.has(item.id)));
    favoriteGrid.innerHTML = selected.length
      ? selected.map((group, index) => buildCatalogCardHtml(group, index, { compact: true })).join("")
      : '<p class="catalog-empty">Belum ada produk favorit di katalog ini. Ketuk ikon hati untuk menyimpan produk.</p>';
    prepareCards(favoriteGrid);
  }

  return {
    featuredPriority,
    renderCollections(catalog) {
      if (lastCatalog !== catalog) {
        lastCatalog = catalog;
        groups = groupCatalogProducts(catalog);
        for (const [category, grid] of Object.entries(collectionGrids)) {
          const available = groups.filter(group => group.totalStock > 0 && matchesCatalogCategory(group.primary, category));
          available.sort((a, b) => featuredPriority(b.primary) - featuredPriority(a.primary) || b.totalStock - a.totalStock);
          grid.hidden = available.length === 0;
          grid.innerHTML = available.slice(0, 4).map((group, index) => buildCatalogCardHtml(group, index, { compact: true })).join("");
        }
      }
      if (!favoritesSection.hidden) renderFavoriteGrid();
      for (const button of categoryButtons.values()) {
        button.setAttribute("aria-pressed", String(button.classList.contains("is-active")));
      }
      prepareCards(root);
    }
  };
}
