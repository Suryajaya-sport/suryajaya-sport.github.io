import { buildCatalogCardHtml, groupCatalogProducts, matchesCatalogCategory, safeHttpsUrl, thumbnailUrl } from "./sjs-storefront.js?v=home-1";

const FAVORITES_KEY = "sjs-home-favorites-v1";
const categoryIcons = {
  badminton: "fa-feather-pointed",
  ball: "fa-futbol",
  music: "fa-guitar",
  sport: "fa-dumbbell",
  chess: "fa-chess-knight",
  all: "fa-table-cells-large"
};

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
  trust.querySelector(".catalog-heading").remove();
  const categories = document.getElementById("kategori-unggulan");
  const featured = document.getElementById("produk-unggulan");
  featured.hidden = true;
  featured.before(categories);
  categories.querySelector(".catalog-heading span").outerHTML = '<a class="home-section-link" href="#publicProductCatalog">Lihat katalog</a>';
  const categoryRow = document.getElementById("quickCatGrid");
  const categoryButtons = new Map([...categoryRow.children].map(button => [button.dataset.quickCat, button]));
  for (const [key, icon] of Object.entries(categoryIcons)) {
    const button = categoryButtons.get(key);
    button.querySelector(".quick-cat-emoji").innerHTML = '<i class="fa-solid ' + icon + '" aria-hidden="true"></i>';
    categoryRow.append(button);
  }
  categoryButtons.get("ball").querySelector("strong").textContent = "Bola & Futsal";
  categoryButtons.get("music").querySelector("strong").textContent = "Gitar & Musik";
  categoryButtons.get("sport").querySelector("strong").textContent = "Olahraga Lain";
  featured.querySelector(".catalog-heading").innerHTML =
    '<h2 id="featuredProductsTitle">Produk Unggulan</h2><a class="home-section-link" href="#publicProductCatalog">Lihat katalog</a>';
  featured.querySelector(":scope > .flex.justify-center").remove();
  featured.insertAdjacentHTML("afterend", `
    <section id="promo-toko" class="home-promo" aria-labelledby="homePromoTitle">
      <i class="fa-solid fa-gift" aria-hidden="true"></i>
      <div><h2 id="homePromoTitle">Gratis Jasa Pasang Senar</h2><p>Untuk pembelian senar badminton di Surya Jaya Sport.</p></div>
      <a class="shop-button" href="https://wa.me/6282320033333" target="_blank" rel="noopener noreferrer">Tanya Toko</a>
    </section>
    <section id="koleksi-gitar" class="home-guitar" aria-labelledby="homeGuitarTitle">
      <div class="home-guitar-banner">
        <div><h2 id="homeGuitarTitle">Koleksi Gitar</h2><p>Telusuri gitar, senar, dan aksesori musik yang tersedia di katalog.</p>
          <button id="openGuitarCatalog" type="button" class="shop-button shop-button-primary">Lihat Koleksi</button></div>
      </div>
      <div id="homeGuitarGrid" class="catalog-grid" hidden></div>
    </section>
    <section id="homeFavorites" class="home-favorites" aria-labelledby="homeFavoritesTitle" hidden>
      <div class="catalog-heading"><h2 id="homeFavoritesTitle" tabindex="-1">Produk Favorit</h2><button type="button" id="closeHomepageFavorites" class="home-section-link">Tutup</button></div>
      <div id="homeFavoriteGrid" class="catalog-grid"></div>
    </section>`);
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
  document.getElementById("openGuitarCatalog").addEventListener("click", () => {
    document.getElementById("catalogSearch").value = "";
    categoryButtons.get("music").click();
  });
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
  const guitarGrid = document.getElementById("homeGuitarGrid");
  const favoriteGrid = document.getElementById("homeFavoriteGrid");
  function addFavoriteButtons(scope) {
    for (const card of scope.querySelectorAll(".catalog-card")) {
      if (card.querySelector("[data-favorite-product]")) continue;
      const target = card.querySelector(".catalog-card-photo-wrap");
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
      ? selected.map((group, index) => buildCatalogCardHtml(group, index)).join("")
      : '<p class="catalog-empty">Belum ada produk favorit di katalog ini. Ketuk ikon hati untuk menyimpan produk.</p>';
    addFavoriteButtons(favoriteGrid);
  }

  return {
    renderCollections(catalog) {
      if (lastCatalog !== catalog) {
        lastCatalog = catalog;
        groups = groupCatalogProducts(catalog);
        const guitarGroups = groups.filter(group => group.totalStock > 0 && matchesCatalogCategory(group.primary, "music"));
        guitarGroups.sort((a, b) => Number(Boolean(safeHttpsUrl(b.primary.imageUrl))) - Number(Boolean(safeHttpsUrl(a.primary.imageUrl))));
        guitarGrid.hidden = guitarGroups.length === 0;
        guitarGrid.innerHTML = guitarGroups.slice(0, 4).map((group, index) => buildCatalogCardHtml(group, index)).join("");
        for (const [key, button] of categoryButtons) {
          if (key === "all") continue;
          const sample = catalog.find(item => item.stock > 0 && safeHttpsUrl(item.imageUrl) && matchesCatalogCategory(item, key));
          const tile = button.querySelector(".quick-cat-emoji");
          tile.querySelector("img")?.remove();
          if (!sample) continue;
          const img = document.createElement("img");
          img.alt = "";
          img.loading = "lazy";
          img.decoding = "async";
          img.addEventListener("error", () => img.remove(), { once: true });
          img.src = thumbnailUrl(sample.imageUrl, 160);
          tile.append(img);
        }
      }
      if (!favoritesSection.hidden) renderFavoriteGrid();
      for (const button of categoryButtons.values()) {
        button.setAttribute("aria-pressed", String(button.classList.contains("is-active")));
      }
      addFavoriteButtons(root);
    }
  };
}
