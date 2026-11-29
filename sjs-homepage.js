import { buildCatalogCardHtml, groupCatalogProducts, matchesCatalogCategory, safeHttpsUrl } from "./sjs-storefront.js?v=home-2";

const FAVORITES_KEY = "sjs-home-favorites-v1";

// Foto kategori asli yang sudah ada di repositori
const categoryVisuals = {
  badminton: { label: "Badminton", img: "/cat-badminton.webp" },
  ball: { label: "Bola & Futsal", img: "/cat-futsal-bola.webp" },
  music: { label: "Gitar & Musik", img: "/cat-musik.webp" },
  chess: { label: "Catur", img: "/cat-catur.webp" },
  sport: { label: "Olahraga Lain", img: "/cat-olahraga-lainnya.webp" },
  all: { label: "Semua", icon: "fa-solid fa-table-cells-large" }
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

  // Aktifkan indikator tab aktif pada Bottom Navigation Android
  const bottomNavItems = [...document.querySelectorAll(".home-bottom-nav [data-bnav]")];
  const setBottomNavActive = key => {
    for (const item of bottomNavItems) {
      item.classList.toggle("is-active", item.dataset.bnav === key);
    }
  };
  for (const item of bottomNavItems) {
    item.addEventListener("click", () => {
      if (item.dataset.bnav !== "keranjang") setBottomNavActive(item.dataset.bnav);
    });
  }

  // Pindahkan kolom pencarian ke header utama (56px premium)
  const search = document.getElementById("catalogSearchForm");
  document.getElementById("homeSearchSlot").append(search);
  document.getElementById("catalogSearch").placeholder = "Cari raket, senar, gitar, sepatu...";
  search.insertAdjacentHTML("beforeend", '<button class="home-search-submit" type="submit" aria-label="Cari produk"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></button>');

  // Trust Bar 4 Kolom ramping di bawah Hero
  const trust = root.querySelector('section[aria-label="Kenapa Belanja di Surya Jaya Sport"]');
  trust.classList.add("home-store-benefits");
  trust.innerHTML = `
    <div class="home-trust-grid">
      <div class="home-trust-item">
        <span class="home-trust-icon" aria-hidden="true"><i class="fa-solid fa-circle-check"></i></span>
        <div>
          <strong>Original</strong>
          <span>Stok nyata &amp; dicek langsung</span>
        </div>
      </div>
      <div class="home-trust-item">
        <span class="home-trust-icon" aria-hidden="true"><i class="fa-solid fa-feather-pointed"></i></span>
        <div>
          <strong>Pasang Senar</strong>
          <span>Gratis jasa pasang badminton</span>
        </div>
      </div>
      <div class="home-trust-item">
        <span class="home-trust-icon" aria-hidden="true"><i class="fa-solid fa-clock"></i></span>
        <div>
          <strong>08–21 WITA</strong>
          <span>Buka setiap hari Senin–Minggu</span>
        </div>
      </div>
      <a class="home-trust-item" href="#lokasi-toko">
        <span class="home-trust-icon" aria-hidden="true"><i class="fa-solid fa-store"></i></span>
        <div>
          <strong>Toko Berau</strong>
          <span>Ambil di toko, DP &amp; kirim WA</span>
        </div>
      </a>
    </div>`;

  // Urutan Mobile-First: Hero -> Trust -> Kategori -> Gratis Pasang Senar -> Produk Unggulan
  const categories = document.getElementById("kategori-unggulan");
  const featured = document.getElementById("produk-unggulan");
  featured.hidden = true;
  featured.before(categories);
  categories.querySelector(".catalog-heading span").outerHTML = '<a class="home-section-link" href="#publicProductCatalog">Lihat Semua <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>';

  const categoryRow = document.getElementById("quickCatGrid");
  const categoryButtons = new Map([...categoryRow.children].map(button => [button.dataset.quickCat, button]));
  for (const [key, meta] of Object.entries(categoryVisuals)) {
    const button = categoryButtons.get(key);
    if (!button) continue;
    const visual = button.querySelector(".quick-cat-emoji");
    if (meta.img) {
      visual.innerHTML = `<img src="${meta.img}" alt="" width="300" height="300" loading="lazy" decoding="async">`;
    } else if (meta.icon) {
      visual.innerHTML = `<i class="${meta.icon}" aria-hidden="true"></i>`;
    }
    button.querySelector("strong").textContent = meta.label;
    if (!button.querySelector("[data-cat-count]")) {
      const badge = document.createElement("span");
      badge.className = "quick-cat-count";
      badge.dataset.catCount = key;
      button.append(badge);
    }
    categoryRow.append(button);
  }

  // Sisipkan Banner Gratis Jasa Pasang Senar LANGSUNG SETELAH KATEGORI (sebelum Produk Unggulan)
  categories.insertAdjacentHTML("afterend", `
    <section id="promo-toko" class="home-promo" aria-labelledby="homePromoTitle">
      <div class="home-promo-left">
        <span class="home-promo-eyebrow">Keunggulan Surya Jaya Sport</span>
        <h2 id="homePromoTitle">Gratis Jasa Pasang Senar</h2>
        <p>Untuk setiap pembelian senar badminton di toko kami &mdash; Tanjung Redeb, Berau.</p>
        <a class="shop-button home-promo-btn" href="https://wa.me/6282320033333?text=Halo%20Surya%20Jaya%20Sport%2C%20saya%20ingin%20tanya%20senar%20badminton%20dan%20jasa%20pasang." target="_blank" rel="noopener noreferrer">Tanya Senar via WA <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
      </div>
      <div class="home-promo-perks">
        <div class="home-promo-perk">
          <i class="fa-solid fa-truck-fast" aria-hidden="true"></i>
          <strong>Ambil / Kirim</strong>
          <span>Area Berau &amp; sekitar</span>
        </div>
        <div class="home-promo-perk">
          <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
          <strong>Bisa DP via WA</strong>
          <span>Barang disiapkan</span>
        </div>
        <div class="home-promo-perk">
          <i class="fa-solid fa-tags" aria-hidden="true"></i>
          <strong>Harga Jujur</strong>
          <span>Sesuai katalog toko</span>
        </div>
      </div>
    </section>`);

  // Produk Unggulan -> Dual Banner -> Koleksi -> Favorit
  featured.querySelector(".catalog-heading").innerHTML =
    '<h2 id="featuredProductsTitle">Produk Terlaris &amp; Unggulan</h2><a class="home-section-link" href="#publicProductCatalog">Lihat Semua <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>';
  featured.querySelector(":scope > .flex.justify-center")?.remove();
  featured.insertAdjacentHTML("afterend", `
    <section id="koleksi-highlight" class="home-dual-banners" aria-label="Sorotan koleksi utama">
      <article class="home-feature-banner is-guitar">
        <img src="/sjs-berau-hero.jpg" alt="" width="1360" height="907" loading="lazy" decoding="async">
        <div class="home-feature-banner-body">
          <h3>Koleksi Gitar &amp; Musik</h3>
          <p>Temukan gitar, senar &amp; aksesori impianmu &mdash; mulai dari pemula hingga profesional.</p>
          <button type="button" class="shop-button shop-button-primary" data-open-collection="music">Lihat Koleksi <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
        </div>
      </article>
      <article class="home-feature-banner is-sport">
        <img src="/assets/badminton-banner.webp" alt="" width="910" height="472" loading="lazy" decoding="async">
        <div class="home-feature-banner-body">
          <h3>Perlengkapan Olahraga</h3>
          <p>Raket badminton, shuttlecock, bola futsal, catur &amp; kebutuhan gaya hidup aktif.</p>
          <button type="button" class="shop-button shop-button-primary" data-open-collection="badminton">Lihat Koleksi <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
        </div>
      </article>
    </section>

    <section id="koleksi-badminton" class="home-collection" aria-labelledby="homeBadmintonTitle">
      <div class="catalog-heading"><h2 id="homeBadmintonTitle">Produk Badminton</h2>
        <button type="button" class="home-section-link" data-open-collection="badminton">Lihat Semua <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
      </div>
      <div id="homeBadmintonGrid" class="catalog-grid" hidden></div>
    </section>
    <section id="koleksi-gitar" class="home-collection" aria-labelledby="homeGuitarTitle">
      <div class="catalog-heading"><h2 id="homeGuitarTitle">Koleksi Gitar &amp; Musik</h2>
        <button type="button" class="home-section-link" data-open-collection="music">Lihat Semua <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
      </div>
      <div id="homeGuitarGrid" class="catalog-grid" hidden></div>
    </section>
    <section id="homeFavorites" class="home-favorites" aria-labelledby="homeFavoritesTitle" hidden>
      <div class="catalog-heading"><h2 id="homeFavoritesTitle" tabindex="-1">Produk Favorit</h2><button type="button" id="closeHomepageFavorites" class="home-section-link">Tutup</button></div>
      <div id="homeFavoriteGrid" class="catalog-grid"></div>
    </section>`);

  // Testimoni Pelanggan: Slider Horizontal + Dot Indicator di Mobile
  const testimonials = document.getElementById("testimoni-pelanggan");
  document.getElementById("cara-pesan")?.before(testimonials);
  if (testimonials) {
    const tHeading = testimonials.querySelector("#testimonialsTitle");
    if (tHeading) tHeading.textContent = "Testimoni Pelanggan Berau";
    const tGrid = testimonials.querySelector(".testimonials-grid");
    const cards = [...testimonials.querySelectorAll(".testimonial-card")];
    for (const card of cards) {
      const authorEl = card.querySelector(":scope > strong");
      if (!authorEl) continue;
      const name = authorEl.textContent.trim();
      const initials = name.split(/\s+/).slice(0, 2).map(w => w[0] || "").join("").toUpperCase() || "SJ";
      const wrap = document.createElement("div");
      wrap.className = "home-review-author";
      wrap.innerHTML = `<span class="home-review-avatar" aria-hidden="true">${initials}</span><div><strong></strong><span>Pelanggan Berau · Google Maps</span></div>`;
      wrap.querySelector("strong").textContent = name;
      authorEl.replaceWith(wrap);
    }
    if (tGrid && cards.length > 1) {
      const dotsWrap = document.createElement("div");
      dotsWrap.className = "home-slider-dots";
      dotsWrap.setAttribute("aria-label", "Navigasi testimoni");
      const dots = cards.map((card, idx) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = "home-slider-dot" + (idx === 0 ? " is-active" : "");
        dot.setAttribute("aria-label", `Testimoni ${idx + 1}`);
        dot.addEventListener("click", () => {
          card.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
        });
        dotsWrap.append(dot);
        return dot;
      });
      tGrid.after(dotsWrap);
      tGrid.addEventListener("scroll", () => {
        const cardW = cards[0].offsetWidth + 12;
        if (cardW <= 0) return;
        const activeIdx = Math.max(0, Math.min(cards.length - 1, Math.round(tGrid.scrollLeft / cardW)));
        dots.forEach((d, i) => d.classList.toggle("is-active", i === activeIdx));
      }, { passive: true });
    }
  }

  // Interaksi Favorit & Koleksi
  const favorites = readFavorites();
  const mobileFavCount = document.getElementById("mobileFavCount");
  const syncFavoriteBadge = () => {
    if (!mobileFavCount) return;
    mobileFavCount.textContent = favorites.size;
    mobileFavCount.hidden = favorites.size === 0;
  };
  syncFavoriteBadge();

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
      favoritesSection.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById("homeFavoritesTitle").focus({ preventScroll: true });
    });
  }
  document.getElementById("closeHomepageFavorites").addEventListener("click", () => {
    favoritesSection.hidden = true;
    favoritesButtons.forEach(control => control.setAttribute("aria-expanded", "false"));
    setBottomNavActive("beranda");
    favoritesTrigger?.focus({ preventScroll: true });
  });
  for (const button of root.querySelectorAll("[data-open-collection]")) {
    button.addEventListener("click", () => {
      document.getElementById("catalogSearch").value = "";
      const targetBtn = categoryButtons.get(button.dataset.openCollection);
      if (targetBtn) targetBtn.click();
    });
  }
  root.addEventListener("click", event => {
    const button = event.target.closest("[data-favorite-product]");
    if (!button) return;
    const id = button.dataset.favoriteProduct;
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favorites])); } catch {}
    syncFavoriteBadge();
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

  function updateCategoryCounts(allGroups) {
    const available = allGroups.filter(g => g.totalStock > 0);
    const source = available.length ? available : allGroups;
    for (const key of Object.keys(categoryVisuals)) {
      const badge = categoryRow.querySelector(`[data-cat-count="${key}"]`);
      if (!badge) continue;
      const count = key === "all"
        ? source.length
        : source.filter(g => matchesCatalogCategory(g.primary, key)).length;
      badge.textContent = count > 0 ? `${count} produk` : "";
    }
  }

  function prepareCards(scope) {
    const isFeaturedGrid = scope === document.getElementById("featuredProductsGrid");
    for (const card of scope.querySelectorAll(".catalog-card")) {
      if (card.querySelector("[data-favorite-product]")) continue;
      const target = card.querySelector(".catalog-card-photo-wrap");
      frameProductPhoto(target);

      // Badge "Terlaris" di bagian Produk Unggulan
      if (isFeaturedGrid || card.closest("#featuredProductsGrid")) {
        const pill = document.createElement("span");
        pill.className = "home-featured-pill";
        pill.textContent = "Terlaris";
        target.prepend(pill);
      }

      // Label tombol keranjang ringkas & jelas
      const addBtn = card.querySelector("button[data-add-cart]:not([disabled])");
      if (addBtn) {
        addBtn.textContent = "+ Keranjang";
      }

      // Perbesar tombol WhatsApp di kartu: ikon WA + teks "WA" sejajar tinggi sama
      const waBtn = card.querySelector(".shop-button-wa-icon");
      if (waBtn) {
        waBtn.innerHTML = '<i class="fa-brands fa-whatsapp" aria-hidden="true"></i><span>WA</span>';
      }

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
        updateCategoryCounts(groups);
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
