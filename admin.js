    import {
      renderCustomerViewTemplate,
      renderCustomerCatalogState,
      openCustomerProductModal,
      extractExplicitCategory,
      stripCategoryTag
    } from "./sjs-storefront.js?v=home-24";

    function composeDescriptionWithCategory(cleanDesc, manualCat) {
      const desc = stripCategoryTag(cleanDesc);
      const cat = String(manualCat || "").trim();
      if (!cat) return desc.slice(0, 400);
      const prefix = `[Kategori: ${cat}] `;
      return (prefix + desc).trim().slice(0, 400);
    }

    // ==================== KONFIGURASI ====================
    const EMBEDDED_FIREBASE_CONFIG = {
      apiKey: "AIzaSyBFtI_lwLU7cDcioDE1GpgC0AjKPZ1mHag",
      authDomain: "suryajayasport-3fd5e.firebaseapp.com",
      projectId: "suryajayasport-3fd5e",
      storageBucket: "suryajayasport-3fd5e.firebasestorage.app",
      messagingSenderId: "501860315687",
      appId: "1:501860315687:web:3692f12c2b59a1e16d9402"
    };
    const APP_ID = "suryajayasport-3fd5e-app";
    const OWNER_UID = "ijWilxxrxRabwOX7KcndkuqrBOw1";
    const LOW_STOCK_LIMIT = 5;
    // Keluarga varian: sama dengan aturan katalog publik (variantGroup, atau nama yang sama tanpa akhiran warna).
    const invOpenGroups = new Set();
    function inventoryFamilyKey(item) {
      if (item.variantGroup) return "g:" + item.variantGroup;
      const name = String(item.name || "").trim().toLocaleLowerCase("id");
      const suffix = " " + String(item.color || "").trim().toLocaleLowerCase("id");
      const base = suffix.length > 1 && name.length > suffix.length + 2 && name.endsWith(suffix) ? name.slice(0, -suffix.length) : name;
      return "n:" + base;
    }
    const CLOUDINARY_CLOUD = "mhfuwzby";
    const CLOUDINARY_PRESET = "sjs_product_images";
    const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
    const COMPRESS_MAX_SIDE = 1200;
    const QRIS_DEFAULT_PAYLOAD = "00020101021126610016ID.CO.SHOPEE.WWW01189360091800225534680208225534680303UMI51440014ID.CO.QRIS.WWW0215ID10254610182080303UMI5204594553033605802ID5910Surya Jaya6005BERAU61057731162070703A0163046EE4";
    const QRIS_MERCHANT_TITLE = "SURYA JAYA SPORT";
    const QRIS_MERCHANT_NMID = "NMID: ID1025461018208 • A01";
    const CATALOG_WA = "https://wa.me/6282320033333";

    // ==================== IMPOR FIREBASE ====================
    const [appM, authM, fsM] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js")
    ]);
    const { doc, setDoc, addDoc, deleteDoc, onSnapshot, collection, getDocsFromServer, query, where, runTransaction } = fsM;

    const app = appM.getApps().length ? appM.getApps()[0] : appM.initializeApp(EMBEDDED_FIREBASE_CONFIG);
    const auth = authM.getAuth(app);
    const db = fsM.getFirestore(app);

    // ==================== STATE ====================
    let isAdmin = false;
    let shopName = "Surya Jaya Sport";
    let inventory = [];
    let publicCatalog = [];
    let catalogLoadState = "loading";
    let transactions = [];
    let cancelledTransactions = [];
    let purchases = [];
    const books = { expenses: [], cashClosings: [] };
    let savedQrisPayload = QRIS_DEFAULT_PAYLOAD;
    let costCodeDigits = "";
    let geminiApiKey = "";
    let selectedDateStr = todayStr();
    let currentViewMode = "day";
    let selectedPaymentMethod = "Cash";
    let saleFormSaving = false;
    let saleSaveInProgress = false;
    let deleteTargetId = null;
    let deleteTargetType = null;
    let deleteInProgress = false;
    let activeQrProduct = null;
    let lastStickerCanvas = null;
    let html5QrScanner = null;
    let isScannerRunning = false;
    let toastTimer = null;
    let adminUnsubscribers = [];
    let saleItemRowNumber = 0;
    let pendingPosterBlob = null;
      if (document.getElementById("invCropTop")) { document.getElementById("invCropTop").value = "0"; document.getElementById("invCropTopVal").textContent = "0%"; }
      if (document.getElementById("invCropBottom")) { document.getElementById("invCropBottom").value = "0"; document.getElementById("invCropBottomVal").textContent = "0%"; }
    const catalogCart = new Map();
    const CART_KEY = "sjs-catalog-cart-v1";
    const salePaymentMethods = new Set(["Cash", "QRIS", "Kartu", "Transfer", "Split", "Bon"]);
    const activeInventory = () => inventory.filter(item => !item.archivedAt);

    // ==================== UTILITAS ====================
    function todayStr() {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Makassar" }).format(new Date());
    }
    function shiftDate(str, days) {
      const [y, m, d] = str.split("-").map(Number);
      return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
    }
    function parseLocalDate(str) {
      const [y, m, d] = str.split("-").map(Number);
      return new Date(y, m - 1, d);
    }
    function esc(s) {
      return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }
    function csvCell(v) {
      let s = String(v ?? "");
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    }
    function rp(n) { return "Rp " + Number(n || 0).toLocaleString("id-ID"); }
    function assistantKey(v) {
      return String(v || "").normalize("NFKC").toLocaleLowerCase("id").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    }
    function formatItemLabel(item) {
      return `${item.code ? `[${item.code}] ` : ""}${item.name || ""}`;
    }
    function formatDropdownOption(item) {
      const varian = [item.size, item.color].filter(Boolean).join("/");
      return `${formatItemLabel(item)}${varian ? ` (${varian})` : ""} - ${rp(item.price)}`;
    }
    function paths(...segments) {
      return ["artifacts", APP_ID, "public", "data", ...segments];
    }
    function sjsConfirm(message, title = "Konfirmasi Tindakan") {
      return new Promise(resolve => {
        const dlg = document.getElementById("sjsConfirmDialog");
        if (!dlg) return resolve(false);
        document.getElementById("sjsConfirmTitle").textContent = title;
        document.getElementById("sjsConfirmMessage").textContent = message;
        const okBtn = document.getElementById("sjsConfirmOk");
        const cancelBtn = document.getElementById("sjsConfirmCancel");
        const cleanup = result => {
          okBtn.removeEventListener("click", onOk);
          cancelBtn.removeEventListener("click", onCancel);
          dlg.removeEventListener("cancel", onCancel);
          if (dlg.open) dlg.close();
          resolve(result);
        };
        const onOk = () => cleanup(true);
        const onCancel = () => cleanup(false);
        okBtn.addEventListener("click", onOk);
        cancelBtn.addEventListener("click", onCancel);
        dlg.addEventListener("cancel", onCancel);
        dlg.showModal();
      });
    }

    function showToast(msg) {
      const dialogStatus = document.querySelector("dialog[open] [data-dialog-status]");
      if (dialogStatus) { dialogStatus.textContent = msg; return; }
      const toast = document.getElementById("toast");
      document.getElementById("toastMessage").textContent = msg;
      toast.classList.remove("hidden");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.add("hidden"), 3200);
    }
    function updateSyncStatus(online, text) {
      document.getElementById("syncStatusText").textContent = text;
      document.getElementById("syncStatusDot").className =
        "w-2.5 h-2.5 rounded-full shrink-0 " + (online ? "bg-emerald-300" : "bg-amber-300");
    }
    function setShopName(name) {
      shopName = name;
      document.getElementById("shopNameDisplay").textContent = name;
      document.getElementById("footerShopName").textContent = name;
    }
    function paymentMethodLabel(m) { return m === "Cash" ? "Tunai" : m === "Split" ? "Split (Campuran)" : m === "Bon" ? "Bon (Belum Lunas)" : m || "Belum tercatat"; }

    // ==================== KOMPRESI & UNGGAH FOTO ====================
    function isCanvasReadBlocked() {
      try {
        const t = document.createElement("canvas");
        t.width = 2; t.height = 2;
        const g = t.getContext("2d");
        g.fillStyle = "#123456";
        g.fillRect(0, 0, 2, 2);
        const px = g.getImageData(0, 0, 1, 1).data;
        return Math.abs(px[0] - 0x12) > 4 || Math.abs(px[1] - 0x34) > 4 || Math.abs(px[2] - 0x56) > 4;
      } catch {
        return true;
      }
    }

    async function compressImage(file, maxSide = COMPRESS_MAX_SIDE, quality = 0.8) {
      if (isCanvasReadBlocked()) return file;
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close?.();
      const webp = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", quality));
      if (webp && webp.type === "image/webp") return webp;
      return await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
    }

    async function uploadProductImage(file, itemId) {
      if (!file.type.startsWith("image/")) throw new Error("File harus berupa foto.");
      if (file.size > MAX_UPLOAD_BYTES) throw new Error("Ukuran foto maksimal 5 MB.");
      const blob = await compressImage(file);
      const ext = blob.type === "image/webp" ? "webp" : "jpg";
      const formData = new FormData();
      formData.append("file", blob, `${itemId}.${ext}`);
      formData.append("upload_preset", CLOUDINARY_PRESET);
      formData.append("folder", "products");
      formData.append("public_id", `${itemId}-${Date.now()}`);
      const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`, { method: "POST", body: formData });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.secure_url) {
        throw new Error(result.error?.message || "Upload foto ke Cloudinary gagal.");
      }
      return { imageUrl: result.secure_url, imagePath: result.public_id };
    }

    function thumbnailUrl(url, width = 160) {
      if (!url || !url.includes("/image/upload/")) return url;
      return url.replace("/image/upload/", `/image/upload/c_fit,w_${width},q_auto,f_auto/`);
    }
    function safeHttpsUrl(url) {
      const raw = String(url || "").trim();
      if (!raw) return "";
      try {
        const parsed = new URL(raw);
        return parsed.protocol === "https:" ? parsed.href : "";
      } catch {
        return "";
      }
    }
    function productImageUrl(item) {
      return safeHttpsUrl(item?.imageUrl);
    }
    function productImageMarkup(item, extraClass = "", width = 160, eager = false) {
      const url = productImageUrl(item);
      if (url) {
        return `<div class="${extraClass} relative overflow-hidden bg-white"><img src="${esc(thumbnailUrl(url, width))}" alt="${esc(item?.name || "Foto produk")}" loading="${eager ? "eager" : "lazy"}" class="h-full w-full object-contain bg-white"></div>`;
      }
      const cat = typeof detectProductCategoryLabel === "function" ? detectProductCategoryLabel(item || {}) : { label: "Olahraga" };
      const shortName = esc(String(item?.name || "Surya Jaya Sport").slice(0, 34));
      return `<div class="${extraClass} relative overflow-hidden flex flex-col items-center justify-center p-2.5 text-center text-white" style="background:linear-gradient(135deg,#0b2566 0%,#1d5fd6 62%,#38bdf8 100%)">
        <span class="px-2 py-0.5 rounded-full bg-white/90 text-slate-900 text-[9px] font-extrabold tracking-wide uppercase">${esc(cat.label)}</span>
        <span class="mt-1.5 font-extrabold text-xs leading-tight drop-shadow">${shortName}</span>
        ${item?.code ? `<span class="mt-1 font-mono text-[9px] text-amber-300 font-bold">${esc(item.code)}</span>` : ""}
      </div>`;
    }

    // ==================== GENERATOR POSTER KATALOG OTOMATIS (ALA SENAR EXBOLT 65) ====================
    function loadImageCors(src) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });
    }

    function cutoutWhiteBg(sourceImg, cropTopPct = 0, cropBottomPct = 0) {
      const sw = sourceImg.naturalWidth || sourceImg.width || 1;
      const sh = sourceImg.naturalHeight || sourceImg.height || 1;
      const sy = Math.round(sh * Math.max(0, Math.min(0.4, cropTopPct)));
      const ey = Math.round(sh * (1 - Math.max(0, Math.min(0.4, cropBottomPct))));
      const ch = Math.max(1, ey - sy);
      const tmp = document.createElement("canvas");
      tmp.width = sw; tmp.height = ch;
      const tctx = tmp.getContext("2d");
      tctx.drawImage(sourceImg, 0, sy, sw, ch, 0, 0, sw, ch);
      if (isCanvasReadBlocked()) return tmp;
      const idata = tctx.getImageData(0, 0, sw, ch);
      const d = idata.data;
      const visited = new Uint8Array(sw * ch);
      const q = new Int32Array(sw * ch);
      let head = 0, tail = 0;

      const isNearWhite = idx => {
        const r = d[idx], g = d[idx + 1], b = d[idx + 2], a = d[idx + 3];
        if (a < 20) return true;
        const minC = Math.min(r, g, b), maxC = Math.max(r, g, b);
        return minC >= 224 && (maxC - minC) <= 24;
      };
      const push = (x, y) => {
        const p = y * sw + x;
        if (visited[p] || !isNearWhite(p * 4)) return;
        visited[p] = 1;
        q[tail++] = p;
      };
      for (let x = 0; x < sw; x++) { push(x, 0); push(x, ch - 1); }
      for (let y = 0; y < ch; y++) { push(0, y); push(sw - 1, y); }
      while (head < tail) {
        const p = q[head++];
        d[p * 4 + 3] = 0;
        const x = p % sw, y = (p - x) / sw;
        if (x > 0) push(x - 1, y);
        if (x + 1 < sw) push(x + 1, y);
        if (y > 0) push(x, y - 1);
        if (y + 1 < ch) push(x, y + 1);
      }
      let minX = sw, minY = ch, maxX = 0, maxY = 0;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < sw; x++) {
          const p = y * sw + x;
          const a = d[p * 4 + 3];
          if (a > 0) {
            const nearBg = (x > 0 && visited[p - 1]) || (x + 1 < sw && visited[p + 1]) || (y > 0 && visited[p - sw]) || (y + 1 < ch && visited[p + sw]);
            if (nearBg) {
              const lum = (d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2]) / 3;
              if (lum > 200) d[p * 4 + 3] = Math.round(a * Math.max(0, (245 - lum) / 45));
            }
            if (d[p * 4 + 3] > 20) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
      }
      tctx.putImageData(idata, 0, 0);
      if (maxX <= minX || maxY <= minY) return tmp;
      const out = document.createElement("canvas");
      out.width = maxX - minX + 1;
      out.height = maxY - minY + 1;
      out.getContext("2d").drawImage(tmp, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
      return out;
    }

    function categoryFeatureBadges(itemMeta) {
      const cat = typeof detectProductCategoryLabel === "function" ? detectProductCategoryLabel(itemMeta || {}).key : "sport";
      if (cat === "badminton") return [["★", "Kualitas", "Pilihan"], ["✓", "Nyaman", "Dipakai"], ["◆", "Siap Main", "di Lapangan"]];
      if (cat === "ball") return [["★", "Bahan", "Awet"], ["✓", "Kontrol", "Mantap"], ["◆", "Siap", "Tanding"]];
      if (cat === "chess") return [["★", "Papan", "Praktis"], ["✓", "Bidak", "Rapi"], ["◆", "Standar", "Bermain"]];
      if (cat === "music") return [["★", "Suara", "Jernih"], ["✓", "Mudah", "Dipasang"], ["◆", "Awet", "Dipakai"]];
      return [["★", "Produk", "Pilihan"], ["✓", "Kualitas", "Terjaga"], ["◆", "Stok Siap", "di Berau"]];
    }

    async function drawProductPosterToCanvas(c, itemMeta, sourceFileOrUrl = null, opts = {}) {
      c.width = 800; c.height = 800;
      const ctx = c.getContext("2d");
      const withTouch = opts.withTouch !== false;

      // 1. Vibrant stadium-sky studio background
      const bg = ctx.createLinearGradient(0, 0, 0, 800);
      bg.addColorStop(0, "#0b3ba8");
      bg.addColorStop(0.28, "#2563eb");
      bg.addColorStop(0.58, "#dbeafe");
      bg.addColorStop(0.76, "#f8fafc");
      bg.addColorStop(1, "#cbd5e1");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 800, 800);

      // Stadium bokeh lights along upper arena
      if (withTouch) {
        const lights = [[80, 215, 42], [175, 228, 34], [320, 225, 28], [670, 220, 38], [745, 232, 30], [580, 200, 22]];
        for (const [lx, ly, lr] of lights) {
          const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, lr);
          lg.addColorStop(0, "rgba(255,255,255,0.92)");
          lg.addColorStop(0.45, "rgba(186,230,253,0.45)");
          lg.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = lg;
          ctx.beginPath(); ctx.arc(lx, ly, lr, 0, Math.PI * 2); ctx.fill();
        }
      }

      // Glossy floor shadow ellipse under product
      const floorY = withTouch ? 612 : 665;
      const floor = ctx.createRadialGradient(400, floorY, 25, 400, floorY, 320);
      floor.addColorStop(0, "rgba(15, 23, 42, 0.22)");
      floor.addColorStop(0.65, "rgba(30, 58, 138, 0.08)");
      floor.addColorStop(1, "rgba(30, 58, 138, 0)");
      ctx.fillStyle = floor;
      ctx.beginPath();
      ctx.ellipse(400, floorY, 320, 40, 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. Top-left signature wave: royal blue + yellow accent + white wave
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(435, 0);
      ctx.bezierCurveTo(360, 115, 200, 195, 0, 235);
      ctx.closePath();
      const blueWave = ctx.createLinearGradient(0, 0, 435, 220);
      blueWave.addColorStop(0, "#1d4ed8");
      blueWave.addColorStop(1, "#2563eb");
      ctx.fillStyle = blueWave;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(355, 0); ctx.lineTo(410, 0);
      ctx.bezierCurveTo(345, 95, 235, 165, 105, 198);
      ctx.lineTo(80, 185);
      ctx.bezierCurveTo(210, 150, 310, 85, 355, 0);
      ctx.closePath();
      ctx.fillStyle = "#facc15";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(372, 0);
      ctx.bezierCurveTo(315, 98, 185, 175, 0, 198);
      ctx.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.restore();

      // Brand mark (uses real sjs-mark.png from same origin, with vector fallback)
      let drewMark = false;
      try {
        const markImg = await loadImageCors("sjs-mark.png");
        ctx.drawImage(markImg, 18, 22, 74, 88);
        drewMark = true;
      } catch {}
      if (!drewMark) {
        ctx.save();
        ctx.fillStyle = "#1d4ed8";
        ctx.beginPath(); ctx.arc(64, 44, 11, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#1d4ed8"; ctx.lineWidth = 8; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(28, 116); ctx.quadraticCurveTo(78, 86, 62, 58); ctx.stroke();
        ctx.strokeStyle = "#dc2626"; ctx.lineWidth = 6.5;
        ctx.beginPath(); ctx.moveTo(24, 64); ctx.quadraticCurveTo(48, 60, 56, 72); ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.font = "italic 900 33px Arial, sans-serif";
      ctx.fillStyle = "#1d4ed8";
      ctx.fillText("SURYA JAYA", 98, 66);
      ctx.font = "italic 900 33px Arial, sans-serif";
      ctx.fillStyle = "#dc2626";
      ctx.fillText("SPORT", 142, 102);
      ctx.font = "italic 700 15.5px Arial, sans-serif";
      ctx.fillStyle = "#1e40af";
      ctx.fillText("Sport for a Better Life", 84, 130);
      ctx.restore();

      // 3. Top-right slanted crimson banner (Grip Biasa style) + yellow underline
      const rawName = String(itemMeta?.name || "Produk").trim();
      ctx.save();
      ctx.translate(580, 96);
      ctx.rotate(-0.045);
      drawRoundedRect(ctx, -190, -36, 380, 74, 24);
      const rGrad = ctx.createLinearGradient(-190, -36, 190, 38);
      rGrad.addColorStop(0, "#b91c1c");
      rGrad.addColorStop(0.5, "#dc2626");
      rGrad.addColorStop(1, "#991b1b");
      ctx.fillStyle = rGrad;
      ctx.shadowColor = "rgba(15,23,42,0.34)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-145, 50);
      ctx.quadraticCurveTo(0, 38, 150, 48);
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#facc15";
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      const bannerText = rawName.slice(0, 24);
      const bFont = bannerText.length > 18 ? 28 : (bannerText.length > 13 ? 35 : 44);
      ctx.font = `italic 900 ${bFont}px Arial, sans-serif`;
      ctx.fillText(bannerText, 0, Math.round(bFont * 0.34));
      ctx.restore();

      // 4. Center product photo (cutout floating or framed)
      let photoImg = null;
      if (sourceFileOrUrl instanceof Blob) {
        photoImg = await createImageBitmap(sourceFileOrUrl);
      } else if (typeof sourceFileOrUrl === "string" && safeHttpsUrl(sourceFileOrUrl)) {
        try { photoImg = await loadImageCors(sourceFileOrUrl); } catch {}
      }

      if (photoImg) {
        const removeWhite = opts.removeWhiteBg !== false;
        const cropTop = Number(opts.cropTopPct || 0);
        const cropBottom = Number(opts.cropBottomPct || 0);
        const centerY = withTouch ? 452 : 462;
        const maxH = withTouch ? 365 : 445;

        if (removeWhite) {
          const cut = cutoutWhiteBg(photoImg, cropTop, cropBottom);
          const maxW = 680;
          const sc = Math.min(maxW / cut.width, maxH / cut.height);
          const dw = Math.round(cut.width * sc), dh = Math.round(cut.height * sc);
          const dx = Math.round(400 - dw / 2), dy = Math.round(centerY - dh / 2);
          ctx.save();
          ctx.shadowColor = "rgba(15, 23, 42, 0.30)";
          ctx.shadowBlur = 22;
          ctx.shadowOffsetY = 14;
          ctx.drawImage(cut, dx, dy, dw, dh);
          ctx.restore();

          // 5. Zoom-in detail callout circle + pointer line (Grip Biasa style)
          if (withTouch && cut.width >= 60 && cut.height >= 60) {
            const zoomCx = 582, zoomCy = 258, zoomR = 72;
            const srcPtX = dx + Math.round(dw * 0.32), srcPtY = dy + Math.round(dh * 0.28);
            ctx.save();
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(srcPtX, srcPtY); ctx.lineTo(srcPtX + 48, zoomCy); ctx.lineTo(zoomCx - zoomR, zoomCy); ctx.stroke();
            ctx.strokeStyle = "#1d4ed8"; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(srcPtX, srcPtY); ctx.lineTo(srcPtX + 48, zoomCy); ctx.lineTo(zoomCx - zoomR, zoomCy); ctx.stroke();
            ctx.fillStyle = "#1d4ed8"; ctx.beginPath(); ctx.arc(srcPtX, srcPtY, 7, 0, Math.PI * 2); ctx.fill();
            ctx.lineWidth = 3; ctx.strokeStyle = "#ffffff"; ctx.stroke();

            ctx.save();
            ctx.beginPath(); ctx.arc(zoomCx, zoomCy, zoomR, 0, Math.PI * 2); ctx.clip();
            ctx.fillStyle = "#ffffff"; ctx.fillRect(zoomCx - zoomR, zoomCy - zoomR, zoomR * 2, zoomR * 2);
            const cropSide = Math.min(cut.width, cut.height) * 0.44;
            ctx.drawImage(cut, Math.max(0, cut.width * 0.12), Math.max(0, cut.height * 0.08), cropSide, cropSide, zoomCx - zoomR, zoomCy - zoomR, zoomR * 2, zoomR * 2);
            ctx.restore();

            ctx.beginPath(); ctx.arc(zoomCx, zoomCy, zoomR, 0, Math.PI * 2);
            ctx.lineWidth = 6; ctx.strokeStyle = "#facc15"; ctx.stroke();
            ctx.beginPath(); ctx.arc(zoomCx, zoomCy, zoomR + 4, 0, Math.PI * 2);
            ctx.lineWidth = 2.5; ctx.strokeStyle = "#ffffff"; ctx.stroke();
            ctx.restore();
          }
        } else {
          const iw = photoImg.width || photoImg.naturalWidth || 1;
          const ih = photoImg.height || photoImg.naturalHeight || 1;
          const maxW = 500;
          const sc = Math.min(maxW / iw, maxH / ih);
          const dw = Math.round(iw * sc), dh = Math.round(ih * sc);
          const dx = Math.round(400 - dw / 2), dy = Math.round(centerY - dh / 2);
          ctx.save();
          drawRoundedRect(ctx, dx - 12, dy - 12, dw + 24, dh + 24, 26);
          ctx.fillStyle = "#ffffff";
          ctx.shadowColor = "rgba(15, 23, 42, 0.2)";
          ctx.shadowBlur = 26;
          ctx.shadowOffsetY = 12;
          ctx.fill();
          ctx.restore();
          ctx.save();
          drawRoundedRect(ctx, dx, dy, dw, dh, 18);
          ctx.clip();
          ctx.drawImage(photoImg, dx, dy, dw, dh);
          ctx.restore();
        }
        photoImg.close?.();
      } else {
        ctx.save();
        drawRoundedRect(ctx, 185, 245, 430, 380, 28);
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(15, 23, 42, 0.18)";
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 10;
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = "#1e3a8a";
        ctx.font = "900 34px Arial, sans-serif";
        ctx.textAlign = "center";
        wrapText(ctx, rawName, 400, 400, 360, 44, 3);
        ctx.fillStyle = "#047857";
        ctx.font = "900 30px Arial, sans-serif";
        if (Number(itemMeta?.price) > 0) ctx.fillText(rp(itemMeta.price), 400, 550);
        ctx.textAlign = "left";
      }

      // 6. Three bottom feature badges (Grip Biasa style)
      if (withTouch) {
        const badges = categoryFeatureBadges(itemMeta);
        const pillW = 228, pillH = 62, gap = 22, startX = 36, pillY = 666;
        badges.forEach(([ico, l1, l2], idx) => {
          const px = startX + idx * (pillW + gap);
          drawRoundedRect(ctx, px + 18, pillY + 4, pillW - 18, pillH - 8, 27);
          const pGrad = ctx.createLinearGradient(px, pillY, px, pillY + pillH);
          pGrad.addColorStop(0, "#1e3a8a");
          pGrad.addColorStop(1, "#0f172a");
          ctx.fillStyle = pGrad;
          ctx.shadowColor = "rgba(15,23,42,0.28)";
          ctx.shadowBlur = 10;
          ctx.shadowOffsetY = 4;
          ctx.fill();
          ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#ffffff";
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(px + 32, pillY + pillH / 2, 27, 0, Math.PI * 2);
          ctx.fillStyle = "#facc15";
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#ffffff";
          ctx.stroke();
          ctx.fillStyle = "#0f172a";
          ctx.font = "900 22px Arial, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(ico, px + 32, pillY + pillH / 2 + 8);

          ctx.textAlign = "left";
          ctx.fillStyle = "#ffffff";
          ctx.font = "italic 800 18px Arial, sans-serif";
          ctx.fillText(l1, px + 68, pillY + 28);
          ctx.fillText(l2, px + 68, pillY + 49);
        });
      }

      // 7. Bottom blue & red curved swoosh ribbons
      ctx.beginPath();
      ctx.moveTo(0, 752);
      ctx.quadraticCurveTo(250, 796, 580, 784);
      ctx.lineTo(800, 768);
      ctx.lineTo(800, 800);
      ctx.lineTo(0, 800);
      ctx.closePath();
      ctx.fillStyle = "#1d4ed8";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(220, 800);
      ctx.quadraticCurveTo(540, 786, 800, 744);
      ctx.lineTo(800, 774);
      ctx.quadraticCurveTo(560, 802, 300, 800);
      ctx.closePath();
      ctx.fillStyle = "#dc2626";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(220, 797);
      ctx.quadraticCurveTo(540, 783, 800, 741);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();

      return c;
    }

    async function renderProductPosterBlob(itemMeta, sourceFileOrUrl = null, opts = {}) {
      if (isCanvasReadBlocked()) {
        throw new Error("Firefox memblokir ekspor kanvas (gambar jadi putih). Izinkan 'Extract canvas data' di bilah alamat Firefox atau gunakan Chrome/Edge.");
      }
      const c = document.createElement("canvas");
      await drawProductPosterToCanvas(c, itemMeta, sourceFileOrUrl, opts);
      const webp = await new Promise(resolve => c.toBlob(resolve, "image/webp", 0.86));
      if (webp && webp.type === "image/webp") return webp;
      return await new Promise(resolve => c.toBlob(resolve, "image/jpeg", 0.86));
    }


    // ==================== GENERATOR POSTER AI (GEMINI IMAGE API) ====================
    async function blobToBase64(blob) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || "").split(",")[1] || "");
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }

    async function sourceToInlinePart(sourceFileOrUrl) {
      let blob = null;
      if (sourceFileOrUrl instanceof Blob) {
        blob = sourceFileOrUrl;
      } else if (typeof sourceFileOrUrl === "string" && safeHttpsUrl(sourceFileOrUrl)) {
        const res = await fetch(sourceFileOrUrl);
        if (res.ok) blob = await res.blob();
      }
      if (!blob) return null;
      const b64 = await blobToBase64(blob);
      return b64 ? { inlineData: { mimeType: blob.type || "image/jpeg", data: b64 } } : null;
    }

    async function generateAiPosterBlob(itemMeta, sourceFileOrUrl = null) {
      const apiKey = String(geminiApiKey || "").trim();
      if (!apiKey) {
        throw new Error("Gemini API Key belum diatur. Buka 'Seragamkan poster' lalu simpan API Key Anda.");
      }
      const name = String(itemMeta?.name || "Produk Olahraga").trim();
      const code = String(itemMeta?.code || "SJS").trim();
      const cat = typeof detectProductCategoryLabel === "function" ? detectProductCategoryLabel(itemMeta || {}).label : "Olahraga";
      const desc = String(itemMeta?.description || "").trim();

      const parts = [];
      const prodPart = await sourceToInlinePart(sourceFileOrUrl).catch(() => null);
      if (prodPart) parts.push(prodPart);
      try {
        const markRes = await fetch("sjs-mark.png");
        if (markRes.ok) {
          const markPart = await sourceToInlinePart(await markRes.blob());
          if (markPart) parts.push(markPart);
        }
      } catch {}

      const prompt = [
        `Create a polished 1:1 square commercial retail product catalog poster in Indonesian for sports shop "SURYA JAYA SPORT" (tagline: "Sport for a Better Life").`,
        `Product Name: "${name}" (SKU: ${code}, Category: ${cat}${desc ? ", Info: " + desc : ""}).`,
        prodPart
          ? `Use the exact product from the first reference image: cleanly isolate the product with NO white box, NO supplier/marketplace watermarks or logos, and NO extra supplier text. Re-light it with crisp 3D studio lighting and realistic soft glossy floor reflection.`
          : `Create a crisp, realistic 3D studio product illustration of "${name}" centered on a glossy reflective floor.`,
        `Exact visual layout to match our catalog style:`,
        `1) Top-left corner: curved white wave with a vibrant yellow and royal-blue swoosh border containing the Surya Jaya Sport logo mark (from the second reference image if provided), bold italic blue "SURYA JAYA", bold italic red "SPORT", and small blue italic "Sport for a Better Life".`,
        `2) Top-right corner: dynamic slightly slanted bold crimson-red capsule banner with crisp white border and subtle yellow underline showing the product title "${name}" in bold white italic lettering (or stacked bold navy outlined text + red capsule for long names).`,
        `3) Background: vibrant sky-blue athletic stadium/arena studio background with soft glowing bokeh stadium lights at upper mid-height and a bright clean light-blue reflective floor below.`,
        `4) Right-side upper detail callout: a circular yellow-and-white-bordered zoom-in detail loupe with a thin white-and-blue pointer line pointing to the product's key texture/detail.`,
        `5) Bottom row (above the bottom stripe): three clean horizontal dark-navy capsule pills with white borders, each with a yellow circular custom icon on the left and short 2-line white italic Indonesian benefit text specific to "${name}" (no prices, no phone numbers).`,
        `6) Very bottom edge: sleek curved royal-blue and crimson-red swoosh accent ribbons.`,
        `Output ONLY a crisp, clean, spelling-accurate 1:1 square poster image.`
      ].join(" ");
      parts.push({ text: prompt });

      const body = JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { responseModalities: ["IMAGE", "TEXT"] }
      });

      const models = ["gemini-nano-banana-2.1", "gemini-2.5-flash-image"];
      let lastErr = "Gagal menghubungi Gemini API.";
      for (const model of models) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            const msg = data?.error?.message || `HTTP ${res.status}`;
            lastErr = `[${model}] ${msg}`;
            if (res.status === 401 || res.status === 403) break;
            continue;
          }
          const cands = data.candidates || [];
          for (const cand of cands) {
            for (const part of cand?.content?.parts || []) {
              const imgData = part.inlineData || part.inline_data;
              if (imgData?.data) {
                const mime = imgData.mimeType || imgData.mime_type || "image/png";
                const bin = atob(imgData.data);
                const bytes = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                return new Blob([bytes], { type: mime });
              }
            }
          }
          lastErr = `[${model}] Gemini tidak mengembalikan gambar.`;
        } catch (e) {
          lastErr = `[${model}] ${e.message || String(e)}`;
        }
      }
      throw new Error(lastErr);
    }

    async function uploadBlobToCloudinary(blob, itemId) {
      const ext = blob.type === "image/webp" ? "webp" : "jpg";
      const formData = new FormData();
      formData.append("file", blob, `${itemId}.${ext}`);
      formData.append("upload_preset", CLOUDINARY_PRESET);
      formData.append("folder", "products");
      formData.append("public_id", `${itemId}-${Date.now()}`);
      const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`, { method: "POST", body: formData });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.secure_url) {
        throw new Error(result.error?.message || "Upload foto ke Cloudinary gagal.");
      }
      return { imageUrl: result.secure_url, imagePath: result.public_id };
    }

    // ==================== SIMPAN BARANG ====================
    let invSaveInProgress = false;
    async function saveInventoryItem() {
      if (!isAdmin) return showToast("Masuk sebagai pemilik terlebih dahulu.");
      if (invSaveInProgress) return;
      const editId = document.getElementById("editInvId").value.trim();
      const name = document.getElementById("invName").value.trim();
      let code = document.getElementById("invCode").value.trim();
      const stockRaw = document.getElementById("invStock").value.trim();
      const stock = stockRaw === "" ? NaN : Number(stockRaw);
      const cost = parseIdrNum(document.getElementById("invCost").value);
      const price = parseIdrNum(document.getElementById("invPrice").value);
      const manualCat = document.getElementById("invCategory")?.value.trim() || "";
      const rawDescription = stripCategoryTag(document.getElementById("invDescription").value.trim());
      const description = composeDescriptionWithCategory(rawDescription, manualCat);
      const imageFile = document.getElementById("invImageFile").files?.[0] || null;

      const errName = !name;
      const errStock = stockRaw === "" || !Number.isSafeInteger(stock) || stock < 0;
      const errPrice = !(price > 0);
      setInvFieldError("invName", "invErrName", errName);
      setInvFieldError("invStock", "invErrStock", errStock);
      setInvFieldError("invPrice", "invErrPrice", errPrice);
      if (errName || errStock || errPrice) {
        const firstId = errName ? "invName" : errStock ? "invStock" : "invPrice";
        const el = document.getElementById(firstId);
        if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus(); }
        return showToast("Lengkapi kolom wajib yang bertanda merah.");
      }
      if (!code) code = nextAutoCode();
      if (inventory.some(i => i.id !== editId && String(i.code || "").trim().toLowerCase() === code.toLowerCase())) return showToast("Kode barang sudah dipakai barang lain.");
      if (rawDescription.length > 380 || description.length > 400) return showToast("Deskripsi maksimal 380 karakter.");

      const sizeVal = document.getElementById("invSize").value.trim();
      const colorVal = document.getElementById("invColor").value.trim();
      const autoDesc = description;

      const itemId = editId || doc(collection(db, ...paths("inventory"))).id;
      const oldItem = inventory.find(i => i.id === itemId);
      const itemData = {
        code, name,
        size: sizeVal,
        color: colorVal,
        stock, cost, price, description: autoDesc,
        imageUrl: oldItem?.imageUrl || "",
        imagePath: oldItem?.imagePath || "",
        updatedAt: new Date().toISOString()
      };

      invSaveInProgress = true;
      try {
        if (imageFile) {
          showToast("Mengunggah foto produk...");
          const uploaded = await uploadProductImage(imageFile, itemId);
          itemData.imageUrl = uploaded.imageUrl;
          itemData.imagePath = uploaded.imagePath;
        }
        const invRef = doc(db, ...paths("inventory", itemId));
        const publicRef = doc(db, "publicCatalog", itemId);
        await runTransaction(db, async tx => {
          const current = await tx.get(invRef);
          const published = await tx.get(publicRef);
          if (editId && !current.exists()) throw new Error("Barang sudah dihapus. Muat ulang daftar stok.");
          const patch = { ...itemData };
          if (current.exists()) {
            const saved = current.data();
            const previousStock = Number(saved.stock || 0);
            const delta = editId ? stock - previousStock : 0;
            patch.stock = editId ? stock : previousStock;
            if (!imageFile && !itemData.imageUrl) { patch.imageUrl = saved.imageUrl || ""; patch.imagePath = saved.imagePath || ""; }
            if (delta) {
              patch.stockEdits = [...(Array.isArray(saved.stockEdits) ? saved.stockEdits.slice(-29) : []),
                { date: todayStr(), createdAt: patch.updatedAt, delta }];
            }
          }
          tx.set(invRef, patch, { merge: true });
          if (published.exists()) tx.set(publicRef, publicProductData(patch));
        });
        // Varian hanya dibuat/diperbarui jika pengguna secara eksplisit mengisi baris varian di #invVariantsList
        let savedVariants = 0;
        const vRows = [...document.querySelectorAll("#invVariantsList .inv-variant-row")];
        const validVarRows = vRows.filter(vr => {
          const hasSz = Boolean(vr.querySelector(".var-size")?.value.trim());
          const hasCl = Boolean(vr.querySelector(".var-color")?.value.trim());
          const hasSt = Number(vr.querySelector(".var-stock")?.value || 0) > 0;
          const hasPr = parseIdrNum(vr.querySelector(".var-price")?.value) > 0;
          return hasSz || hasCl || hasSt || hasPr;
        });
        const isMainPublished = publicCatalog.some(p => p.id === itemId);

        if (validVarRows.length > 0) {
          const groupId = oldItem?.variantGroup || itemId;
          if (oldItem?.variantGroup !== groupId) {
            await setDoc(doc(db, ...paths("inventory", itemId)), { variantGroup: groupId }, { merge: true });
            if (isMainPublished) {
              await setDoc(doc(db, "publicCatalog", itemId), publicProductData({ ...itemData, variantGroup: groupId }), { merge: true });
            }
          }

          const usedCodes = new Set(inventory.map(i => String(i.code || "").trim().toLowerCase()));
          usedCodes.add(code.toLowerCase());
          const allocCode = (idx) => {
            const suffix = idx < 26 ? String.fromCharCode(65 + idx) : String(idx + 1);
            let cand = `${code}-${suffix}`;
            let seq = 2;
            while (usedCodes.has(cand.toLowerCase())) { cand = `${code}-${suffix}${seq++}`; }
            usedCodes.add(cand.toLowerCase());
            return cand;
          };

          for (let vi = 0; vi < validVarRows.length; vi++) {
            const vr = validVarRows[vi];
            const existingId = vr.dataset.varId || "";
            const vId = existingId || doc(collection(db, ...paths("inventory"))).id;
            const vCode = vr.dataset.existingCode || allocCode(vi);
            const vSize = vr.querySelector(".var-size")?.value.trim() || "";
            const vColor = vr.querySelector(".var-color")?.value.trim() || "";
            const vStock = Math.max(0, Math.trunc(Number(vr.querySelector(".var-stock")?.value) || 0));
            const vPrice = parseIdrNum(vr.querySelector(".var-price")?.value) || price;

            let vImgUrl = vr.dataset.clearPhoto === "1" ? (itemData.imageUrl || "") : (vr.dataset.existingImgUrl || itemData.imageUrl || "");
            let vImgPath = vr.dataset.clearPhoto === "1" ? (itemData.imagePath || "") : (vr.dataset.existingImgPath || itemData.imagePath || "");
            const vFile = vr.querySelector(".var-photo-input")?.files?.[0] || null;
            if (vFile) {
              showToast(`Mengunggah foto varian ${vi + 1}/${validVarRows.length}...`);
              const upVar = await uploadProductImage(vFile, vId);
              vImgUrl = upVar.imageUrl;
              vImgPath = upVar.imagePath;
            }

            const vData = {
              code: vCode,
              name,
              size: vSize,
              color: vColor,
              stock: vStock,
              cost,
              price: vPrice,
              description: autoDesc,
              imageUrl: vImgUrl,
              imagePath: vImgPath,
              variantGroup: groupId,
              updatedAt: new Date().toISOString()
            };
            await setDoc(doc(db, ...paths("inventory", vId)), vData, { merge: true });
            if (isMainPublished) {
              await setDoc(doc(db, "publicCatalog", vId), publicProductData(vData));
            }
            savedVariants++;
          }
        }

        for (const remId of removedVariantIds) {
          await archiveOrRestore(remId, true);
        }
        removedVariantIds = [];
        resetInvForm();
        document.getElementById("invEntryCard").close();
        showToast(savedVariants > 0 ? `Barang & ${savedVariants} varian berhasil disimpan.` : "Barang berhasil disimpan.");
      } catch (err) {
        console.error(err);
        showToast("Gagal menyimpan: " + (err.message || "kesalahan tidak diketahui"));
      } finally {
        invSaveInProgress = false;
      }
    }

    function buildAutoProductDescription(item) {
      const name = String(item?.name || "").trim();
      const spec = [item?.size, item?.color].map(v => String(v || "").trim()).filter(Boolean).join(", ");
      const catInfo = detectProductCategoryLabel({ name, description: "" });
      if (isSenarBadminton({ name, description: "" })) {
        return `${name}${spec ? ` (${spec})` : ""} senar badminton tersedia di Surya Jaya Sport Jl. Ahmad Yani 37, Tanjung Redeb, Berau.`.slice(0, 400);
      }
      return `${name}${spec ? ` (${spec})` : ""} kategori ${catInfo.label} tersedia di Surya Jaya Sport Jl. Ahmad Yani 37, Tanjung Redeb, Berau.`.slice(0, 400);
    }

    function publicProductData(item) {
      const vg = String(item.variantGroup || "").trim().slice(0, 120);
      return {
        name: String(item.name || "").slice(0, 160),
        code: String(item.code || "").slice(0, 80),
        size: String(item.size || "").slice(0, 40),
        color: String(item.color || "").slice(0, 60),
        price: Math.max(0, Number(item.price) || 0),
        stock: Math.max(0, Math.trunc(Number(item.stock) || 0)),
        imageUrl: productImageUrl(item).slice(0, 2048),
        description: String(item.description || "").slice(0, 400),
        ...(vg ? { variantGroup: vg } : {})
      };
    }

    function nextAutoCode() {
      const nums = inventory.map(i => /^SJS-(\d+)$/i.exec(String(i.code || "").trim())?.[1]).filter(Boolean).map(Number);
      return "SJS-" + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, "0");
    }
    function setInvFieldError(inputId, errId, isErr) {
      const inp = document.getElementById(inputId);
      const err = document.getElementById(errId);
      if (inp) {
        inp.setAttribute("aria-invalid", String(isErr));
        inp.classList.toggle("border-red-500", isErr);
        inp.classList.toggle("bg-red-50", isErr);
      }
      if (err) err.classList.toggle("hidden", !isErr);
    }
    function downloadBrandedLabelPng(itemObj) {
      renderQrLabel(itemObj);
      if (!lastStickerCanvas) return;
      const a = document.createElement("a");
      a.href = lastStickerCanvas.toDataURL("image/png");
      a.download = `label-${itemObj.code || "SJS"}.png`;
      a.click();
    }
    let removedVariantIds = [];
    function updateInvVariantCodes() {
      const base = document.getElementById("invCode")?.value.trim() || nextAutoCode();
      const rows = [...document.querySelectorAll("#invVariantsList .inv-variant-row")];
      rows.forEach((row, idx) => {
        const existingCode = row.dataset.existingCode || "";
        const suffix = idx < 26 ? String.fromCharCode(65 + idx) : String(idx + 1);
        const vCode = existingCode || `${base}-${suffix}`;
        row.dataset.varCode = vCode;
        const badge = row.querySelector(".var-code-badge");
        if (badge) badge.textContent = vCode;
      });
    }
    function updateInvQrPreview() {
      const box = document.getElementById("invCodeQrPreview");
      const code = document.getElementById("invCode")?.value.trim() || nextAutoCode();
      const hintEl = document.getElementById("invAutoCodeHint");
      const txtEl = document.getElementById("invQrCodeText");
      if (hintEl) hintEl.textContent = nextAutoCode();
      if (txtEl) txtEl.textContent = code;
      const exEl = document.getElementById("invVariantExampleCode");
      if (exEl) exEl.textContent = `${code}-A`;
      updateInvVariantCodes();
      if (!box) return;
      try {
        box.innerHTML = SjsQR.toSvg(code, 60, 1);
        box.title = "Pratinjau QR: " + code;
      } catch {
        box.innerHTML = "";
      }
    }
    function downloadInvQrPng() {
      const code = document.getElementById("invCode")?.value.trim() || nextAutoCode();
      const name = document.getElementById("invName")?.value.trim() || "Barang Baru";
      const price = parseIdrNum(document.getElementById("invPrice")?.value);
      const cost = parseIdrNum(document.getElementById("invCost")?.value);
      const size = document.getElementById("invSize")?.value.trim() || "";
      const color = document.getElementById("invColor")?.value.trim() || "";
      downloadBrandedLabelPng({ code, name, price, cost, size, color });
    }
    function updateInvProfitPreview() {
      const el = document.getElementById("invProfitPreview");
      if (!el) return;
      const cost = parseIdrNum(document.getElementById("invCost")?.value);
      const price = parseIdrNum(document.getElementById("invPrice")?.value);
      if (!(price > 0) || cost <= 0) {
        el.style.cssText = "background:#F8FAFC;border:1px solid #CBD5E1;color:#475569";
        el.className = "rounded-xl px-3.5 py-2 text-xs font-semibold";
        el.textContent = price > 0 ? "Laba per unit: — (isi harga modal untuk menghitung laba & margin)" : "Laba per unit: — (isi harga modal & harga jual)";
        return;
      }
      const profit = price - cost;
      const pct = Math.round((profit / price) * 100);
      const markupPct = Math.round((profit / cost) * 100);
      if (profit < 0) {
        el.style.cssText = "background:#FEE2E2;border:1px solid #FCA5A5;color:#991B1B";
        el.className = "rounded-xl px-3.5 py-2 text-xs font-extrabold";
        el.textContent = `⚠ Harga jual di bawah modal (rugi ${rp(Math.abs(profit))}/unit) — periksa kembali harga!`;
      } else if (markupPct > 300) {
        el.style.cssText = "background:#FEF3C7;border:1px solid #FCD34D;color:#92400E";
        el.className = "rounded-xl px-3.5 py-2 text-xs font-extrabold";
        el.textContent = `⚠ Peringatan: markup di atas modal mencapai ${markupPct}% (untung ${rp(profit)}/unit, margin ${pct}%) — cek kemungkinan salah ketik nominal!`;
      } else {
        el.style.cssText = "background:#DCFCE7;border:1px solid #86EFAC;color:#166534";
        el.className = "rounded-xl px-3.5 py-2 text-xs font-bold";
        el.textContent = `✓ Laba per unit: ${rp(profit)} (margin ${pct}%)`;
      }
    }
    function updateInvVariantSummary() {
      const badge = document.getElementById("invVariantTotalBadge");
      if (!badge) return;
      const mainStock = Math.max(0, Math.trunc(Number(document.getElementById("invStock")?.value) || 0));
      const rows = [...document.querySelectorAll("#invVariantsList .inv-variant-row")];
      if (!rows.length) {
        badge.textContent = `Utama saja (${mainStock} pcs)`;
        return;
      }
      const varStock = rows.reduce((s, r) => s + Math.max(0, Math.trunc(Number(r.querySelector(".var-stock")?.value) || 0)), 0);
      badge.textContent = `1 utama + ${rows.length} varian · Total ${mainStock + varStock} pcs`;
    }
    function refreshInvOptionDatalists() {
      const mergeList = (id, defaults, field) => {
        const dl = document.getElementById(id);
        if (!dl) return;
        const set = new Set(defaults);
        for (const it of inventory) {
          const v = String(it[field] || "").trim();
          if (v) set.add(v);
        }
        dl.innerHTML = [...set].map(v => `<option value="${esc(v)}"></option>`).join("");
      };
      mergeList("invSizeOptions", ["24 lbs","27 lbs","30 lbs","Size 4","Size 5","38","39","40","41","42","43","44","45","S","M","L","XL","XXL","Isi 6","Isi 12","Standar"], "size");
      mergeList("invColorOptions", ["Hitam","Putih","Biru","Navy","Merah","Kuning","Hijau","Abu-abu","Oranye","Ungu","Emas"], "color");
    }
    function addInvVariantRow(prefill = null) {
      const data = (prefill && !(prefill instanceof Event)) ? prefill : null;
      const list = document.getElementById("invVariantsList");
      if (!list) return;
      const row = document.createElement("div");
      row.className = "inv-variant-row";
      row.dataset.varId = data?.id || "";
      row.dataset.existingCode = data?.code || "";
      row.dataset.existingImgUrl = data?.imageUrl || "";
      row.dataset.existingImgPath = data?.imagePath || "";
      row.dataset.clearPhoto = "0";
      const hasExistingPhoto = Boolean(data?.imageUrl);
      row.innerHTML = `
        <div class="inv-editor-section-header">
          <span class="inline-flex items-center gap-1.5 text-xs font-bold">
            <i class="fa-solid fa-qrcode text-slate-500" aria-hidden="true"></i>
            <span>QR:</span>
            <strong class="var-code-badge inv-publication-badge"></strong>
          </span>
          <div class="flex items-center gap-1.5">
            <button type="button" class="btn-var-qr inv-editor-button"><i class="fa-solid fa-download mr-1" aria-hidden="true"></i>Unduh QR</button>
            <button type="button" class="btn-rm-var inv-editor-button inv-editor-button-danger" title="Hapus varian">− Hapus</button>
          </div>
        </div>
        <div class="inv-editor-fields">
          <label class="inv-editor-label">Ukuran            <input type="text" list="invSizeOptions" maxlength="40" placeholder="Ukuran" value="${esc(data?.size || "")}" class="var-size sm:col-span-3 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-semibold">          </label>
          <label class="inv-editor-label">Warna            <input type="text" list="invColorOptions" maxlength="60" placeholder="Warna" value="${esc(data?.color || "")}" class="var-color sm:col-span-3 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-semibold">          </label>
          <label class="inv-editor-label">Stok (pcs)            <input type="number" min="0" step="1" inputmode="numeric" value="${Number(data?.stock ?? 0)}" placeholder="Stok" class="var-stock sm:col-span-2 px-2 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-bold text-center tabular-nums">          </label>
          <label class="inv-editor-label">Harga jual (Rp)            <input type="text" inputmode="numeric" autocomplete="off" placeholder="Harga" value="${esc(data?.price ? fmtIdrInput(data.price) : "")}" class="var-price sm:col-span-4 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-bold tabular-nums">          </label>
        </div>
        <div class="inv-editor-section-header">
          <div class="flex items-center gap-2 min-w-0">
            <img class="var-photo-thumb ${hasExistingPhoto ? "" : "hidden"} w-9 h-9 object-contain rounded-lg border border-slate-200 bg-white shrink-0" src="${hasExistingPhoto ? esc(data.imageUrl) : ""}" alt="Foto varian">
            <span class="var-photo-label inv-editor-help">${hasExistingPhoto ? "Foto varian tersimpan" : "Foto varian (opsional, ikut foto utama jika kosong)"}</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <label class="inv-editor-button">
              <i class="fa-solid fa-camera text-[10px]" aria-hidden="true"></i><span class="var-photo-btn-txt">${hasExistingPhoto ? "Ganti" : "Foto Varian"}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" class="var-photo-input sr-only">
            </label>
            <button type="button" class="btn-var-photo-clear ${hasExistingPhoto ? "" : "hidden"} inv-editor-button inv-editor-button-danger" title="Hapus foto varian">×</button>
          </div>
        </div>
      `;
      const varPhotoInp = row.querySelector(".var-photo-input");
      const varPhotoThumb = row.querySelector(".var-photo-thumb");
      const varPhotoLbl = row.querySelector(".var-photo-label");
      const varPhotoBtnTxt = row.querySelector(".var-photo-btn-txt");
      const varPhotoClear = row.querySelector(".btn-var-photo-clear");
      varPhotoInp?.addEventListener("change", e => {
        const f = e.target.files?.[0];
        if (f) {
          row.dataset.clearPhoto = "0";
          if (varPhotoThumb) { varPhotoThumb.src = URL.createObjectURL(f); varPhotoThumb.classList.remove("hidden"); }
          if (varPhotoLbl) varPhotoLbl.textContent = f.name;
          if (varPhotoBtnTxt) varPhotoBtnTxt.textContent = "Ganti";
          varPhotoClear?.classList.remove("hidden");
        }
      });
      varPhotoClear?.addEventListener("click", () => {
        row.dataset.clearPhoto = "1";
        row.dataset.existingImgUrl = "";
        row.dataset.existingImgPath = "";
        if (varPhotoInp) varPhotoInp.value = "";
        if (varPhotoThumb) { varPhotoThumb.src = ""; varPhotoThumb.classList.add("hidden"); }
        if (varPhotoLbl) varPhotoLbl.textContent = "Foto varian dihapus (akan ikut foto utama)";
        if (varPhotoBtnTxt) varPhotoBtnTxt.textContent = "Foto Varian";
        varPhotoClear.classList.add("hidden");
      });
      row.querySelector(".var-price")?.addEventListener("input", e => { e.target.value = fmtIdrInput(e.target.value); });
      row.querySelector(".var-stock")?.addEventListener("input", updateInvVariantSummary);
      row.querySelector(".btn-var-qr")?.addEventListener("click", () => {
        const vCode = row.dataset.varCode || "SJS-VAR";
        const baseName = document.getElementById("invName")?.value.trim() || "Barang";
        const vSize = row.querySelector(".var-size")?.value.trim() || "";
        const vColor = row.querySelector(".var-color")?.value.trim() || "";
        const vPrice = parseIdrNum(row.querySelector(".var-price")?.value) || parseIdrNum(document.getElementById("invPrice")?.value);
        const vCost = parseIdrNum(document.getElementById("invCost")?.value);
        downloadBrandedLabelPng({ code: vCode, name: baseName, price: vPrice, cost: vCost, size: vSize, color: vColor });
      });
      row.querySelector(".btn-rm-var")?.addEventListener("click", () => {
        if (row.dataset.varId) removedVariantIds.push(row.dataset.varId);
        row.remove();
        updateInvVariantCodes();
        updateInvVariantSummary();
      });
      list.appendChild(row);
      updateInvVariantCodes();
      updateInvVariantSummary();
    }
    function setInvImagePreview(srcUrl, labelText) {
      const wrap = document.getElementById("invImagePreviewWrap");
      const img = document.getElementById("invImagePreview");
      const lbl = document.getElementById("invImagePreviewLabel");
      const btnTxt = document.getElementById("invPickPhotoText");
      if (srcUrl && img) {
        img.src = srcUrl;
        img.classList.remove("hidden");
        if (wrap) wrap.classList.remove("hidden");
        if (lbl) lbl.textContent = labelText || "Pratinjau foto siap disimpan";
        if (btnTxt) btnTxt.textContent = "Ganti Foto";
      } else {
        if (img) { img.src = ""; img.classList.add("hidden"); }
        if (wrap) wrap.classList.add("hidden");
        if (lbl) lbl.textContent = "";
        if (btnTxt) btnTxt.textContent = "Tambah Foto";
      }
    }
    function resetInvForm() {
      removedVariantIds = [];
      ["editInvId", "invName", "invCode", "invSize", "invColor", "invStock", "invCost", "invPrice", "invDescription"]
        .forEach(id => document.getElementById(id).value = "");
      if (document.getElementById("invCategory")) document.getElementById("invCategory").value = "";
      document.getElementById("invImageFile").value = "";
      pendingPosterBlob = null;
      setInvImagePreview("", "");
      document.getElementById("btnCancelInvEdit").classList.add("hidden");
      document.getElementById("btnSaveInvText").textContent = "Simpan barang & buat QR";
      document.getElementById("inventoryEntryTitle").textContent = "Tambah barang";
      document.getElementById("invStockLabel").textContent = "Stok awal (pcs)";
      document.getElementById("invStockHelp").textContent = "Isi 0 jika belum ada stok.";
      const vSec = document.getElementById("invVariantsSection");
      if (vSec) vSec.hidden = false;
      const vList = document.getElementById("invVariantsList");
      if (vList) vList.innerHTML = "";
      refreshInvOptionDatalists();
      setInvFieldError("invName", "invErrName", false);
      setInvFieldError("invStock", "invErrStock", false);
      setInvFieldError("invPrice", "invErrPrice", false);
      updateInvQrPreview();
      updateInvProfitPreview();
      updateInvVariantSummary();
    }
    function editInventoryItem(id) {
      if (!isAdmin) return;
      const item = inventory.find(i => i.id === id);
      if (!item) return;
      resetInvForm();
      document.getElementById("editInvId").value = item.id;
      document.getElementById("invCode").value = item.code || "";
      document.getElementById("invName").value = item.name || "";
      document.getElementById("invSize").value = item.size || "";
      document.getElementById("invColor").value = item.color || "";
      document.getElementById("invStock").value = item.stock || 0;
      document.getElementById("invCost").value = fmtIdrInput(item.cost || 0);
      document.getElementById("invPrice").value = fmtIdrInput(item.price || 0);
      const explicitCat = extractExplicitCategory(item.description || "");
      if (document.getElementById("invCategory")) {
        const normCat = /^(gitar|musik)/i.test(explicitCat) ? "Gitar & Aksesori"
          : /^(bola|futsal)/i.test(explicitCat) ? "Bola"
          : /^(aksesori|olahraga)/i.test(explicitCat) ? "Aksesori"
          : explicitCat;
        document.getElementById("invCategory").value = normCat || "";
      }
      document.getElementById("invDescription").value = stripCategoryTag(item.description || "");
      if (item.imageUrl) setInvImagePreview(item.imageUrl, "Foto produk tersimpan");
      document.getElementById("btnCancelInvEdit").classList.remove("hidden");
      document.getElementById("btnSaveInvText").textContent = "Simpan perubahan";
      document.getElementById("inventoryEntryTitle").textContent = "Ubah barang";
      document.getElementById("invStockLabel").textContent = "Stok saat ini (pcs)";
      document.getElementById("invStockHelp").textContent = "Isi 0 jika stok habis.";
      const vSec = document.getElementById("invVariantsSection");
      if (vSec) vSec.hidden = false;
      const familyKey = inventoryFamilyKey(item);
      const siblings = activeInventory().filter(i =>
        i.id !== item.id && (
          (item.variantGroup && i.variantGroup === item.variantGroup) ||
          i.variantGroup === item.id ||
          inventoryFamilyKey(i) === familyKey
        )
      );
      for (const sib of siblings) addInvVariantRow(sib);
      updateInvQrPreview();
      updateInvProfitPreview();
      updateInvVariantSummary();
      openDialog("invEntryCard");
    };

    // ==================== PENJUALAN ====================
    function saleInventoryQuantities(items) {
      const q = new Map();
      for (const item of items || []) {
        if (!item.inventoryId) continue;
        const qty = Number(item.qty);
        if (!Number.isSafeInteger(qty) || qty < 1) throw new Error("Jumlah barang tidak valid.");
        q.set(item.inventoryId, (q.get(item.inventoryId) || 0) + qty);
      }
      return q;
    }

    async function saveSaleAndUpdateStock(txData, replacementFor = "") {
      if (!isAdmin) throw new Error("Masuk sebagai pemilik untuk mencatat penjualan.");
      if (!salePaymentMethods.has(txData.paymentMethod)) throw new Error("Pilih cara bayar.");
      if (isMonthLocked(String(txData.date || todayStr()).slice(0, 7))) throw new Error(`Bulan ${String(txData.date || todayStr()).slice(0, 7)} sudah dikunci tutup buku.`);
      if (saleSaveInProgress) throw new Error("Penjualan sedang disimpan, tunggu sebentar.");
      saleSaveInProgress = true;
      try {
        const createdBy = ownerActor();
        const quantities = saleInventoryQuantities(txData.items);
        const transactionRef = doc(collection(db, ...paths("transactions")));
        const originalRef = replacementFor ? doc(db, ...paths("transactions", replacementFor)) : null;
        const sale = await runTransaction(db, async tx => {
          if (originalRef) {
            const original = await tx.get(originalRef);
            if (!original.exists() || !original.data().cancelledAt) throw new Error("Nota asal harus dibatalkan dulu.");
            if (original.data().replacementSaleId) throw new Error("Nota ini sudah punya pengganti.");
          }
          const stockById = new Map();
          for (const [id, qty] of quantities) {
            const snap = await tx.get(doc(db, ...paths("inventory", id)));
            if (!snap.exists()) throw new Error("Barang sudah tidak ada di stok. Pilih ulang.");
            const cur = snap.data();
            if (cur.archivedAt) throw new Error((cur.name || "Barang") + " diarsipkan. Pilih barang aktif.");
            const stock = Number(cur.stock || 0);
            if (stock < qty) throw new Error(`Stok ${cur.name || "barang"} tersisa ${Math.max(0, stock)} pcs.`);
            const pubRef = doc(db, "publicCatalog", id);
            const pub = await tx.get(pubRef);
            stockById.set(id, { stock, cost: Number(cur.cost || 0), pubRef, published: pub.exists() });
          }
          const items = txData.items.map(item => {
            const cost = item.inventoryId ? stockById.get(item.inventoryId).cost : Number(item.cost || 0);
            return { ...item, cost, subtotal: item.price * item.qty };
          });
          const grossOmset = items.reduce((s, i) => s + i.subtotal, 0);
          const discount = Math.min(grossOmset, Math.max(0, Math.round(Number(txData.discount || 0))));
          const totalOmset = grossOmset - discount;
          const totalModal = items.reduce((s, i) => s + i.cost * i.qty, 0);
          const record = { ...txData, createdBy, items, ...(discount > 0 ? { discount } : {}), totalOmset, totalModal, totalProfit: totalOmset - totalModal,
            ...(replacementFor ? { replacesSaleId: replacementFor } : {}) };
          tx.set(transactionRef, record);
          if (originalRef) tx.update(originalRef, { replacementSaleId: transactionRef.id });
          for (const [id, qty] of quantities) {
            const s = stockById.get(id);
            const stock = s.stock - qty;
            tx.update(doc(db, ...paths("inventory", id)), { stock, updatedAt: new Date().toISOString() });
            if (s.published) tx.update(s.pubRef, { stock });
          }
          return record;
        });
        return { ...sale, id: transactionRef.id };
      } finally {
        saleSaveInProgress = false;
      }
    }

    function ownerActor() {
      const user = auth.currentUser;
      if (!isAdmin || !user) throw new Error("Masuk kembali sebagai pemilik.");
      return { uid: user.uid, name: String(user.displayName || user.email || "Pemilik").slice(0, 160) };
    }

    async function cancelSaleAndRestoreStock(id, reason) {
      if (!isAdmin) throw new Error("Masuk sebagai pemilik.");
      const cancellationReason = reason.trim();
      if (!cancellationReason || cancellationReason.length > 160) throw new Error("Isi alasan pembatalan (maks 160 karakter).");
      const cancelledBy = ownerActor();
      const saleRef = doc(db, ...paths("transactions", id));
      const cancelledAt = new Date().toISOString();
      return runTransaction(db, async tx => {
        const sale = await tx.get(saleRef);
        if (!sale.exists()) throw new Error("Transaksi tidak ditemukan.");
        const data = sale.data();
        if (isMonthLocked(String(data.date || "").slice(0, 7))) throw new Error(`Bulan ${String(data.date || "").slice(0, 7)} sudah dikunci tutup buku.`);
        if (data.cancelledAt) return { alreadyCancelled: true };
        const restores = [];
        for (const [invId, qty] of saleInventoryQuantities(data.items)) {
          const ref = doc(db, ...paths("inventory", invId));
          const cur = await tx.get(ref);
          if (!cur.exists()) throw new Error("Pembatalan gagal: barang sudah dihapus dari stok.");
          const pubRef = doc(db, "publicCatalog", invId);
          const pub = await tx.get(pubRef);
          restores.push({ ref, pubRef, published: pub.exists(), stock: Number(cur.data().stock || 0) + qty });
        }
        for (const r of restores) {
          tx.update(r.ref, { stock: r.stock, updatedAt: cancelledAt });
          if (r.published) tx.update(r.pubRef, { stock: r.stock });
        }
        tx.update(saleRef, { cancelledAt, cancellationReason, cancelledBy });
        return { alreadyCancelled: false };
      });
    }

    function renderSaleRows() {
      const container = document.getElementById("saleItemsContainer");
      // Keep empty cart clean until user picks an item or clicks + Barang Bebas
      calculateSaleTotals();
    }

    function parseIdrNum(val) {
      const digits = String(val ?? "").replace(/[^\d]/g, "");
      return digits ? Number(digits) : 0;
    }
    function parseNullableIdr(val) {
      const digits = String(val ?? "").replace(/[^\d]/g, "");
      return digits === "" ? null : Number(digits);
    }
    function fmtIdrInput(val) {
      if (val == null || val === "") return "";
      const n = parseIdrNum(val);
      return n > 0 ? n.toLocaleString("id-ID") : "";
    }
    function titleCase(s) {
      return String(s || "").trim().replace(/\s+/g, " ")
        .toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
    }
    function validateFreeItem(item) {
      const errors = [];
      const warnings = [];
      if (!item.name || !item.name.trim()) errors.push("Isi nama barang dulu.");
      if (!(item.price > 0)) errors.push("Isi harga jual dulu.");
      if (!(item.qty >= 1)) errors.push("Jumlah minimal 1.");
      if (item.cost != null && item.price > 0 && item.cost > item.price) {
        warnings.push("Modal lebih besar dari harga jual. Cek lagi, mungkin salah ketik.");
      }
      return { ok: errors.length === 0, errors, warnings };
    }

    function posCategoryEmoji(itemOrName) {
      const obj = typeof itemOrName === "string" ? { name: itemOrName } : (itemOrName || {});
      const catKey = detectProductCategoryLabel(obj).key;
      return catKey === "badminton" ? "🏸" : catKey === "ball" ? "⚽" : catKey === "shoes" ? "👟" : catKey === "jersey" ? "👕" : catKey === "chess" ? "♟️" : catKey === "music" ? "🎸" : "🏅";
    }

    function isConfirmedCartRow(r) { return r.dataset.draft !== "1"; }
    function mergeOrAddInventoryItem(item) {
      const rows = [...document.querySelectorAll("#saleItemsContainer > div")];
      const existing = rows.find(r => r.dataset.invId === item.id
        && !(r.querySelector(".item-note-input")?.value || "").trim()
        && parseIdrNum(r.querySelector(".item-price-input")?.value) === Number(item.price || 0));
      if (existing) {
        const qtyInput = existing.querySelector(".item-qty");
        qtyInput.value = (parseInt(qtyInput.value, 10) || 1) + 1;
        calculateSaleTotals();
        return existing;
      }
      const row = addSaleItemRow(item);
      calculateSaleTotals();
      return row;
    }
    function addSaleItemRow(prefill = null) {
      const container = document.getElementById("saleItemsContainer");
      if (container && (!prefill || (!prefill.id && !prefill.name))) {
        const existingEmpty = [...container.children].find(r => {
          if (r.dataset.draft !== "1" || r.dataset.invId) return false;
          const nm = (r.querySelector(".item-name-input")?.value || "").trim();
          return !nm && !parseIdrNum(r.querySelector(".item-price-input")?.value);
        });
        if (existingEmpty) {
          const d = existingEmpty.querySelector(".item-edit-drawer");
          if (d) d.hidden = false;
          existingEmpty.querySelector(".item-name-input")?.focus();
          return existingEmpty;
        }
      }
      const row = document.createElement("div");
      row.className = "pos-cart-item-card space-y-2.5";
      row.dataset.invId = prefill?.id || "";
      if (!prefill || (!prefill.id && !prefill.name)) row.dataset.draft = "1";
      const key = "sale-item-" + ++saleItemRowNumber;
      const prefillLabel = prefill ? (prefill.id ? formatItemLabel(prefill) : String(prefill.name || "")) : "";
      const isPrefilled = Boolean(prefill && (prefill.id || prefill.name));
      const catIcon = prefill?.id ? posCategoryEmoji(prefill) : "📦";
      row.innerHTML = `
        <div class="space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="item-row-num hidden">1</span>
              <span class="item-cat-icon text-base leading-none shrink-0" aria-hidden="true">${catIcon}</span>
              <p class="item-summary-title font-bold text-sm text-slate-900 truncate">${esc(cleanDisplayItemName(prefillLabel || "Barang baru"))}</p>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" class="btn-toggle-row-edit w-8 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 hover:text-slate-900 inline-flex items-center justify-center transition" title="Ubah harga, satuan, atau catatan"><i class="fa-solid fa-pen text-[11px]" aria-hidden="true"></i></button>
              <button type="button" class="btn-remove-row w-8 h-8 rounded-lg bg-slate-50 hover:bg-red-50 border border-slate-200 hover:border-red-200 text-slate-500 hover:text-red-600 inline-flex items-center justify-center transition" title="Hapus barang"><i class="fa-regular fa-trash-can text-xs" aria-hidden="true"></i></button>
            </div>
          </div>
          <div class="flex items-center justify-between gap-2 pt-0.5">
            <div class="min-w-0 leading-snug">
              <p class="item-summary-sub text-xs font-medium text-slate-500 tabular-nums">1x @ ${rp(prefill?.price || 0)}</p>
              <span class="item-mode-badge block text-[11px] font-semibold mt-0.5 ${prefill?.id ? "text-emerald-700" : "text-slate-600"}">${prefill?.id ? `Stok ${Number(prefill.stock || 0)}` : "Manual"}</span>
            </div>
            <div class="flex items-center gap-2.5 shrink-0">
              <div class="item-top-qty-wrap inline-flex items-center gap-2" ${isPrefilled ? "" : "hidden"}>
                <span class="text-[11px] font-semibold text-slate-400 uppercase tracking-wide hidden sm:inline">Qty</span>
                <div class="inline-flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden shadow-2xs">
                  <button type="button" class="btn-inline-minus w-9 h-9 bg-white hover:bg-slate-100 font-bold text-sm text-slate-800 transition" aria-label="Kurangi jumlah">−</button>
                  <span class="item-inline-qty px-2.5 text-xs font-bold text-slate-900 tabular-nums border-x border-slate-200 leading-9">1</span>
                  <button type="button" class="btn-inline-plus w-9 h-9 bg-white hover:bg-slate-100 font-bold text-sm text-slate-800 transition" aria-label="Tambah jumlah">+</button>
                </div>
              </div>
              <input type="hidden" value="1" class="item-qty">
              <span class="item-subtotal font-extrabold text-base text-slate-950 tabular-nums min-w-[86px] text-right">${rp(prefill?.price || 0)}</span>
            </div>
          </div>
        </div>
        <div class="item-edit-drawer rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-2" ${isPrefilled ? "hidden" : ""}>
          <div class="flex items-center gap-2">
            <div class="sale-entry-thumbnail shrink-0 ${prefill?.id ? "w-8 h-8" : "hidden"}">${prefill?.id ? productImageMarkup(prefill, "h-8 w-8 rounded-lg border border-slate-200", 120, true) : ""}</div>
            <input type="text" id="${key}" list="inventoryDatalist" autocomplete="off" class="item-name-input min-w-0 flex-1 h-9 px-2.5 border border-slate-300 rounded-lg bg-white font-semibold !text-sm text-slate-900" placeholder="Pilih stok atau ketik nama barang..." value="${esc(prefillLabel)}">
          </div>
          <div class="grid grid-cols-2 gap-2 items-start">
            <div>
              <label class="block text-[11px] font-bold text-slate-600 mb-0.5">Harga Jual</label>
              <input type="text" inputmode="numeric" autocomplete="off" class="item-price-input w-full h-11 px-2.5 border border-slate-300 rounded-lg bg-white font-extrabold tabular-nums !text-lg text-slate-900" placeholder="0" value="${esc(fmtIdrInput(prefill?.price))}">
            </div>
            <div class="item-cost-wrap sjs-owner-only-stat" ${prefill?.id ? "hidden" : ""}>
              <label class="block text-[11px] font-medium text-slate-400 mb-0.5">Modal <span class="opt">(opsional)</span></label>
              <input type="text" inputmode="numeric" autocomplete="off" class="item-cost-input w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-slate-100/70 focus:bg-white font-medium tabular-nums !text-sm text-slate-600 placeholder:text-slate-400" placeholder="Kosongkan jika tidak tahu" value="${esc(fmtIdrInput(prefill?.cost))}">
            </div>
          </div>
          <p class="item-inline-err f-warn hidden"></p>
          <div class="flex flex-wrap sm:flex-nowrap items-end gap-2">
            <div class="shrink-0">
              <label class="block text-[11px] font-bold text-slate-600 mb-0.5">Jumlah</label>
              <div class="flex items-center gap-1.5">
                <div class="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
                  <button type="button" class="btn-drawer-minus w-8 h-9 bg-white hover:bg-slate-100 font-bold text-sm text-slate-800 transition" aria-label="Kurangi jumlah">−</button>
                  <span class="item-drawer-qty px-3 text-xs font-bold text-slate-900 tabular-nums border-x border-slate-200 leading-9">1</span>
                  <button type="button" class="btn-drawer-plus w-8 h-9 bg-white hover:bg-slate-100 font-bold text-sm text-slate-800 transition" aria-label="Tambah jumlah">+</button>
                </div>
                <select class="item-unit-select h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800" aria-label="Satuan">
                  <option value="Pcs">Pcs</option>
                  <option value="Set">Set</option>
                  <option value="Pak">Pak</option>
                  <option value="Lusin">Lusin</option>
                </select>
              </div>
            </div>
            <div class="flex-1 min-w-[150px]">
              <label class="block text-[11px] font-bold text-slate-600 mb-0.5">Catatan <span class="opt">(opsional)</span></label>
              <input type="text" class="item-note-input w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800" placeholder="Layanan / varian..." maxlength="80">
            </div>
          </div>
          <div class="f-foot !mt-1 !pt-1.5">
            <div class="flex-1 space-y-1 min-w-0">
              <p class="item-cost-warn f-warn hidden">⚠ Modal lebih besar dari harga jual. Cek lagi, mungkin salah ketik.</p>
              <p class="item-free-stock-note f-info" ${prefill?.id ? "hidden" : ""}>Barang manual tidak mengurangi stok gudang.</p>
            </div>
            <button type="button" class="btn-close-row-edit btn-done !min-h-[42px] !px-5 shrink-0">✓ Tambah ke Keranjang</button>
          </div>
        </div>`;
      container.appendChild(row);

      const nameInput = row.querySelector(".item-name-input");
      const costInput = row.querySelector(".item-cost-input");
      const priceInput = row.querySelector(".item-price-input");
      const qtyInput = row.querySelector(".item-qty");
      const preview = row.querySelector(".sale-entry-thumbnail");
      const drawer = row.querySelector(".item-edit-drawer");
      if (!isPrefilled) nameInput.focus();

      const handleSelect = (collapseOnMatch = false) => {
        const val = nameInput.value.trim().toLowerCase();
        const match = activeInventory().find(inv => formatDropdownOption(inv).toLowerCase() === val
          || formatItemLabel(inv).toLowerCase() === val
          || (inv.code && inv.code.toLowerCase() === val));
        if (match) {
          if (row.dataset.invId !== match.id) {
            row.dataset.invId = match.id;
            row.removeAttribute("data-draft");
            nameInput.value = formatItemLabel(match);
            priceInput.value = fmtIdrInput(match.price);
            costInput.value = fmtIdrInput(match.cost || 0);
          const costWrap = row.querySelector(".item-cost-wrap");
          if (costWrap) costWrap.hidden = true;
          const freeNote = row.querySelector(".item-free-stock-note");
          if (freeNote) freeNote.hidden = true;
            preview.className = "sale-entry-thumbnail shrink-0 w-9 h-9";
            preview.innerHTML = productImageMarkup(match, "h-9 w-9 rounded-lg border border-slate-200", 120, true);
          if (collapseOnMatch) syncDrawerVis(false);
          }
        } else {
          if (row.dataset.invId) {
            row.dataset.invId = "";
            row.dataset.draft = "1";
            preview.innerHTML = "";
            preview.className = "sale-entry-thumbnail shrink-0 hidden";
          }
          costInput.value = costInput.value || "";
          const costWrap = row.querySelector(".item-cost-wrap");
          if (costWrap) costWrap.hidden = false;
          const freeNote = row.querySelector(".item-free-stock-note");
          if (freeNote) freeNote.hidden = false;
        }
        calculateSaleTotals();
      };
      const formatNumField = (inp) => {
        inp.value = fmtIdrInput(inp.value);
        calculateSaleTotals();
      };
      nameInput.addEventListener("input", () => handleSelect(false));
      nameInput.addEventListener("change", () => handleSelect(true));
      nameInput.addEventListener("blur", () => {
        if (!row.dataset.invId && nameInput.value.trim()) {
          nameInput.value = titleCase(nameInput.value);
          calculateSaleTotals();
        }
      });
      costInput.addEventListener("input", () => formatNumField(costInput));
      priceInput.addEventListener("input", () => formatNumField(priceInput));
      row.querySelector(".item-note-input")?.addEventListener("input", calculateSaleTotals);
      row.querySelector(".item-unit-select")?.addEventListener("change", calculateSaleTotals);
      const topQtyWrap = row.querySelector(".item-top-qty-wrap");
      const syncDrawerVis = (open) => {
        if (drawer) drawer.hidden = !open;
        if (topQtyWrap) topQtyWrap.hidden = open;
        if (open) {
          const doneBtn = row.querySelector(".btn-close-row-edit");
          if (doneBtn) doneBtn.textContent = row.dataset.draft === "1" ? "✓ Tambah ke Keranjang" : "✓ Simpan";
        }
      };
      row.querySelector(".btn-toggle-row-edit")?.addEventListener("click", () => {
        syncDrawerVis(Boolean(drawer?.hidden));
      });
      row.querySelector(".btn-close-row-edit")?.addEventListener("click", () => {
        if (!row.dataset.invId) {
          const nm = (nameInput.value || "").trim();
          const price = parseIdrNum(priceInput.value);
          const qty = Math.max(0, parseInt(qtyInput.value, 10) || 0);
          const freeCost = parseNullableIdr(costInput.value);
          const vRes = validateFreeItem({ name: nm, price, cost: freeCost, qty });
          row.dataset.validated = "1";
          if (!vRes.ok) { calculateSaleTotals(); return; }
        }
        row.removeAttribute("data-draft");
        syncDrawerVis(false);
      });
      const stepQty = (delta) => {
        qtyInput.value = Math.max(1, (parseInt(qtyInput.value, 10) || 1) + delta);
        calculateSaleTotals();
      };
      row.querySelector(".btn-inline-minus")?.addEventListener("click", () => stepQty(-1));
      row.querySelector(".btn-inline-plus")?.addEventListener("click", () => stepQty(1));
      row.querySelector(".btn-drawer-minus")?.addEventListener("click", () => stepQty(-1));
      row.querySelector(".btn-drawer-plus")?.addEventListener("click", () => stepQty(1));
      row.querySelector(".btn-remove-row").addEventListener("click", () => {
        row.remove();
        calculateSaleTotals();
      });
      row.addEventListener("focusout", () => {
        setTimeout(() => {
          if (!row.isConnected || row.dataset.draft !== "1" || row.dataset.invId) return;
          if (row.contains(document.activeElement)) return;
          const nm = (nameInput.value || "").trim();
          if (!nm && !parseIdrNum(priceInput.value)) { row.remove(); calculateSaleTotals(); }
        }, 0);
      });
      calculateSaleTotals();
      return row;
    }

    function calculateSaleTotals() {
      let total = 0, profit = 0, itemLines = 0, totalQty = 0;
      for (const row of document.querySelectorAll("#saleItemsContainer > div")) {
        const nm = (row.querySelector(".item-name-input")?.value || "").trim();
        const price = parseIdrNum(row.querySelector(".item-price-input")?.value);
        const qtyInput = row.querySelector(".item-qty");
        const qty = Math.max(0, parseInt(qtyInput?.value, 10) || 0);
        const inv = activeInventory().find(i => i.id === row.dataset.invId);
        const freeCost = inv ? Number(inv.cost || 0) : parseNullableIdr(row.querySelector(".item-cost-input")?.value);
        const cost = freeCost ?? 0;
        const rowValid = row.dataset.draft === "1" ? false : (inv ? (nm && qty > 0) : validateFreeItem({ name: nm, price, cost: freeCost, qty }).ok);
        if (rowValid) {
          itemLines++;
          totalQty += qty;
          total += price * qty;
          if (inv || freeCost != null) profit += (price - cost) * qty;
        }
        row.querySelector(".item-subtotal").textContent = rp(price * qty);
        const numBadge = row.querySelector(".item-row-num");
        if (numBadge) numBadge.textContent = String(itemLines || 1);
        const inlineQtyEl = row.querySelector(".item-inline-qty");
        if (inlineQtyEl) inlineQtyEl.textContent = String(qty);
        const drawerQtyEl = row.querySelector(".item-drawer-qty");
        if (drawerQtyEl) drawerQtyEl.textContent = String(qty);
        const titleEl = row.querySelector(".item-summary-title");
        const subEl = row.querySelector(".item-summary-sub");
        const unitStr = row.querySelector(".item-unit-select")?.value || "Pcs";
        const noteStr = (row.querySelector(".item-note-input")?.value || "").trim();
        const iconEl = row.querySelector(".item-cat-icon");
        if (iconEl) iconEl.textContent = inv ? posCategoryEmoji(inv) : "📦";
        if (titleEl) titleEl.textContent = cleanDisplayItemName(nm || "Barang baru") + (noteStr ? ` (${noteStr})` : "");
        if (subEl) {
          subEl.textContent = `${qty}${unitStr !== "Pcs" ? " " + unitStr : "x"} @ ${rp(price)}`;
        }
        const nInpLive = row.querySelector(".item-name-input");
        if (nInpLive && nm) nInpLive.classList.remove("invalid");
        const pInpLive = row.querySelector(".item-price-input");
        if (pInpLive) {
          const invalidPrice = Boolean(nm) && price <= 0;
          pInpLive.classList.toggle("invalid", invalidPrice);
          pInpLive.classList.toggle("border-rose-500", invalidPrice);
          pInpLive.classList.toggle("bg-rose-50", invalidPrice);
        }
        const cInpLive = row.querySelector(".item-cost-input");
        const cWarn = row.querySelector(".item-cost-warn");
        const lossCost = !inv && freeCost != null && price > 0 && freeCost > price;
        if (cInpLive) {
          cInpLive.classList.toggle("border-red-500", lossCost);
          cInpLive.classList.toggle("bg-red-50", lossCost);
        }
        if (cWarn) cWarn.classList.toggle("hidden", !lossCost);
        const inlineErrEl = row.querySelector(".item-inline-err");
        if (inlineErrEl) {
          if (!inv) {
            const vRes = validateFreeItem({ name: nm, price, cost: freeCost, qty });
            const showErr = row.dataset.validated === "1" && !vRes.ok;
            inlineErrEl.textContent = showErr ? ("⚠ " + vRes.errors[0]) : "";
            inlineErrEl.classList.toggle("hidden", !showErr);
          } else {
            inlineErrEl.classList.add("hidden");
          }
        }
        const badge = row.querySelector(".item-mode-badge");
        if (badge) {
          if (inv) {
            const st = Number(inv.stock || 0);
            if (qty > st) {
              badge.textContent = `⚠ Melebihi stok (tersisa ${st})`;
              badge.className = "item-mode-badge font-extrabold text-rose-700";
            } else if (st < LOW_STOCK_LIMIT) {
              badge.textContent = `Stok ${st} ⚠`;
              badge.className = "item-mode-badge block text-[11px] font-bold mt-0.5 text-amber-700";
            } else {
              badge.textContent = `Stok ${st}`;
              badge.className = "item-mode-badge block text-[11px] font-semibold mt-0.5 text-emerald-700";
            }
          } else {
            badge.textContent = "Manual";
            badge.className = "item-mode-badge block text-[11px] font-semibold mt-0.5 text-slate-600";
          }
        }
      }
      const discType = document.getElementById("inputSaleDiscountType")?.value || "rp";
      const rawDisc = Math.max(0, Number(document.getElementById("inputSaleDiscount")?.value) || 0);
      const calcDisc = discType === "pct" ? Math.round(total * Math.min(100, rawDisc) / 100) : Math.round(rawDisc);
      const discount = Math.min(total, calcDisc);
      const netTotal = Math.max(0, total - discount);
      const netProfit = profit - discount;
      currentSaleTotalAmount = netTotal;
      document.getElementById("previewTotalOmset").textContent = rp(netTotal);
      const rightTotEl = document.getElementById("previewTotalOmsetRight");
      if (rightTotEl) rightTotEl.textContent = rp(netTotal);
      const rightSubEl = document.getElementById("posTotalSubtotalHint");
      if (rightSubEl) rightSubEl.textContent = discount > 0 ? `Subtotal ${rp(total)} − Diskon ${rp(discount)}` : "";
      document.getElementById("previewTotalProfit").textContent = rp(netProfit);
      const subLine = document.getElementById("previewSubtotalLine");
      if (subLine) subLine.textContent = discount > 0 ? `Subtotal ${rp(total)} − Diskon ${rp(discount)}` : `Subtotal ${rp(total)}`;
      const metaEl = document.getElementById("posCartCountMeta");
      if (metaEl) metaEl.textContent = `${itemLines} Item · ${totalQty} Pcs`;
      const splitCash = Math.max(0, Math.round(Number(document.getElementById("inputSplitCash")?.value) || 0));
      const splitRemEl = document.getElementById("posSplitRemainVal");
      if (splitRemEl) splitRemEl.textContent = rp(Math.max(0, netTotal - splitCash));
      const emptyHint = document.getElementById("posCartEmptyHint");
      const itemsCont = document.getElementById("saleItemsContainer");
      const confirmedCount = itemsCont ? [...itemsCont.children].filter(r => r.dataset.draft !== "1").length : 0;
      if (emptyHint) emptyHint.hidden = confirmedCount > 0 || itemLines > 0 || (itemsCont && itemsCont.children.length > 0);
      renderSalePayment();
    }

    let currentSaleTotalAmount = 0;
    let cashReceivedAmount = 0;
      let cashShortWarned = false;
    let cashFeedbackTimer = null;
    function flashCashFeedback(label) {
      const recEl = document.getElementById("posCashReceivedText");
      const pill = document.getElementById("posCashFeedbackPill");
      if (recEl) {
        recEl.classList.remove("sjs-cash-pop");
        void recEl.offsetWidth;
        recEl.classList.add("sjs-cash-pop");
      }
      if (pill && label) {
        pill.textContent = label;
        pill.classList.remove("hidden");
        clearTimeout(cashFeedbackTimer);
        cashFeedbackTimer = setTimeout(() => pill.classList.add("hidden"), 1100);
      }
    }
    function updateSmartCashPills() {
      const total = currentSaleTotalAmount || 0;
      const b50 = document.getElementById("posSmartCash50");
      const b100 = document.getElementById("posSmartCash100");
      const rowEl = document.getElementById("posSmartCashRow");
      if (!b50 || !b100) return;
      const hasTotal = total > 0;
      if (rowEl) rowEl.style.display = hasTotal ? "" : "none";
      b50.disabled = !hasTotal;
      b100.disabled = !hasTotal;
      if (!hasTotal) return;
      const next50 = Math.ceil(total / 50000) * 50000;
      const next100 = Math.ceil(total / 100000) * 100000;
      b50.dataset.cashSetSmart = String(next50);
      b50.textContent = "Terima Rp" + (next50 / 1000) + "rb";
      b100.dataset.cashSetSmart = String(next100);
      b100.textContent = "Terima Rp" + (next100 / 1000) + "rb";
      b100.style.display = (next50 === next100) ? "none" : "";
    }
    function updateCashCalcUI() {
      const panel = document.getElementById("posCashCalcPanel");
      if (!panel) return;
      panel.hidden = false;
      const recEl = document.getElementById("posCashReceivedText");
      const chgEl = document.getElementById("posCashChangeText");
      const lblEl = document.getElementById("posCashChangeLabel");
      const boxEl = document.getElementById("posCashChangeBox");
      if (recEl) recEl.textContent = rp(cashReceivedAmount);
      const recInp = document.getElementById("posCashReceivedInput");
      if (recInp && document.activeElement !== recInp) recInp.value = cashReceivedAmount > 0 ? ("Rp " + Number(cashReceivedAmount).toLocaleString("id-ID")) : "";
      const diff = cashReceivedAmount - currentSaleTotalAmount;
      const recFrame = document.querySelector(".pos-received-frame");
      if (recFrame) {
        recFrame.classList.remove("filled", "short", "short-pending", "enough");
        if (cashReceivedAmount > 0) recFrame.classList.add("filled");
      }
      if (selectedPaymentMethod !== "Cash" || currentSaleTotalAmount <= 0 || cashReceivedAmount <= 0) {
        if (lblEl) lblEl.textContent = "KEMBALIAN";
        if (chgEl) chgEl.textContent = rp(0);
        if (boxEl) { boxEl.classList.add("is-idle"); boxEl.classList.remove("is-change", "is-short", "is-short-pending"); }
        cashShortWarned = false;
      } else if (diff < 0) {
        if (lblEl) lblEl.textContent = "STATUS PEMBAYARAN";
        if (chgEl) chgEl.textContent = "Kurang " + rp(Math.abs(diff));
        if (boxEl) {
          boxEl.classList.remove("is-change", "is-idle");
          if (cashShortWarned) { boxEl.classList.add("is-short"); boxEl.classList.remove("is-short-pending"); }
          else { boxEl.classList.add("is-short-pending"); boxEl.classList.remove("is-short"); }
        }
        if (recFrame) {
          if (cashShortWarned) { recFrame.classList.add("short"); recFrame.classList.remove("short-pending"); }
          else { recFrame.classList.add("short-pending"); recFrame.classList.remove("short"); }
        }
      } else {
        if (lblEl) lblEl.textContent = "KEMBALIAN";
        if (chgEl) chgEl.textContent = rp(diff);
        if (boxEl) { boxEl.classList.add("is-change"); boxEl.classList.remove("is-short", "is-idle", "is-short-pending"); }
        cashShortWarned = false;
        if (recFrame) recFrame.classList.add("enough");
      }
      updateSmartCashPills();
    }

    function renderPosQuickFavorites() {
      const bar = document.getElementById("posQuickFavBar");
      const wrap = document.getElementById("posQuickFavWrap");
      if (!bar || !wrap) { renderPosQuickAccess(); return; }
      const active = activeInventory().filter(i => Number(i.stock || 0) > 0);
      if (!active.length) { wrap.hidden = true; return; }
      wrap.hidden = false;
      const freq = new Map();
      for (const tx of transactions) {
        for (const it of (tx.items || [])) {
          if (it.inventoryId) freq.set(it.inventoryId, (freq.get(it.inventoryId) || 0) + Number(it.qty || 1));
        }
      }
      const ranked = active.slice().sort((a, b) => (freq.get(b.id) || 0) - (freq.get(a.id) || 0) || Number(b.stock || 0) - Number(a.stock || 0)).slice(0, 7);
      bar.innerHTML = ranked.slice(0, 6).map(it => {
        const shortName = cleanDisplayItemName(it.name || "");
        const catKey = detectProductCategoryLabel(it).key;
        const icon = catKey === "badminton" ? "🏸" : catKey === "ball" ? "⚽" : catKey === "chess" ? "♟️" : catKey === "music" ? "🎸" : "🏅";
        const priceStr = "Rp" + Number(it.price || 0).toLocaleString("id-ID");
        const imgUrl = productImageUrl(it);
        const thumb = imgUrl
          ? `<img src="${esc(thumbnailUrl(imgUrl, 96))}" alt="" loading="lazy" class="pos-fav-pro-thumb">`
          : `<span class="pos-fav-pro-thumb pos-fav-pro-thumb--emoji" aria-hidden="true">${icon}</span>`;
        return `<button type="button" data-quick-fav-id="${esc(it.id)}" title="${esc(it.name)} · ${rp(it.price)} (stok ${Number(it.stock || 0)})" class="pos-fav-pro-card">
          ${thumb}
          <span class="pos-fav-pro-text">
            <span class="pos-fav-pro-name">${esc(shortName)}</span>
            <span class="pos-fav-pro-price">${esc(priceStr)}</span>
          </span>
        </button>`;
      }).join("");
      renderPosQuickAccess();
    }

    let activeQuickAccessCat = "all";
    function renderPosQuickAccess() {
      const listEl = document.getElementById("posQuickAccessList");
      const cntEl = document.getElementById("posQuickAccessCount");
      if (!listEl) return;
      const freq = new Map();
      for (const tx of transactions) {
        for (const it of (tx.items || [])) {
          if (it.inventoryId) freq.set(it.inventoryId, (freq.get(it.inventoryId) || 0) + Number(it.qty || 1));
        }
      }
      const items = activeInventory()
        .filter(it => activeQuickAccessCat === "all" || matchesCatalogCategory(it, activeQuickAccessCat))
        .sort((a, b) => (Number(b.stock || 0) > 0) - (Number(a.stock || 0) > 0) || (freq.get(b.id) || 0) - (freq.get(a.id) || 0) || String(a.name || "").localeCompare(String(b.name || ""), "id"));
      if (cntEl) cntEl.textContent = `${items.length} item`;
      if (!items.length) {
        listEl.innerHTML = `<p class="text-xs text-slate-400 py-6 text-center">Belum ada barang di kategori ini.</p>`;
        return;
      }
      listEl.innerHTML = items.map(it => {
        const st = Number(it.stock || 0);
        const catKey = detectProductCategoryLabel(it).key;
        const icon = catKey === "badminton" ? "🏸" : catKey === "ball" ? "⚽" : catKey === "chess" ? "♟️" : catKey === "music" ? "🎸" : "🏅";
        const stDot = st <= 0 ? "🔴 Habis" : st < 5 ? `🔴 Stok ${st}` : st <= 10 ? `🟡 Stok ${st}` : `🟢 Stok ${st}`;
        const stCls = st <= 0 ? "text-rose-700" : st < 5 ? "text-rose-700" : st <= 10 ? "text-amber-700" : "text-emerald-700";
        return `<button type="button" data-qa-pick="${esc(it.id)}" class="pos-qa-tile ${st <= 0 ? "opacity-55" : ""}" title="${esc(it.name)} · ${rp(it.price)}">
          <div class="flex items-start justify-between gap-1.5 w-full">
            <span class="text-xs font-extrabold text-slate-900 leading-snug line-clamp-2">${icon} ${esc(it.name)}</span>
            <span class="text-xs font-extrabold text-blue-900 tabular-nums shrink-0">${esc(shortRpTick(it.price).replace("Rp ", ""))}</span>
          </div>
          <div class="flex items-center justify-between gap-1.5 w-full text-[10px] font-bold">
            <span class="${stCls}">${stDot}</span>
            <span class="font-mono text-slate-400">${esc(it.code || "")}</span>
          </div>
        </button>`;
      }).join("");
    }

    function updatePosLiveStats() {
      const omEl = document.getElementById("posStatOmsetToday");
      if (!omEl) return;
      const today = todayStr();
      const todaySales = transactions.filter(t => t.date === today);
      const omset = todaySales.reduce((s, t) => s + Number(t.totalOmset || 0), 0);
      const pcs = todaySales.reduce((s, t) => s + (Array.isArray(t.items) ? t.items.reduce((a, it) => a + Number(it.qty || 0), 0) : 0), 0);
      const avgNota = todaySales.length > 0 ? Math.round(omset / todaySales.length) : 0;
      const lowItems = activeInventory().filter(i => Number(i.stock || 0) < LOW_STOCK_LIMIT)
        .sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0));
      const omShort = omset >= 1000 ? shortRpTick(omset).replace("Rp ", "Rp").replace(" rb", "rb").replace(" jt", "jt") : rp(omset).replace("Rp ", "Rp");
      omEl.textContent = omShort;
      omEl.title = "Omzet hari ini: " + rp(omset);
      const txEl = document.getElementById("posStatTxToday");
      const pcsEl = document.getElementById("posStatPcsToday");
      const avgEl = document.getElementById("posStatAvgToday");
      const avgSub = document.getElementById("posStatAvgSub");
      const lwEl = document.getElementById("posStatLowStock");
      const lwNames = document.getElementById("posStatLowStockNames");
      if (txEl) txEl.textContent = todaySales.length + " Nota";
      if (pcsEl) pcsEl.textContent = pcs + " pcs terjual";
      if (avgEl) avgEl.textContent = rp(avgNota);
      if (avgSub) avgSub.textContent = `${todaySales.length} transaksi · ${pcs} barang`;
      if (lwEl) lwEl.textContent = String(lowItems.length);
      if (lwNames) {
        const preview = lowItems.slice(0, 3).map(i => String(i.name || "").split(" ").slice(0, 2).join(" ")).join(", ");
        lwNames.textContent = lowItems.length ? `${preview}${lowItems.length > 3 ? "…" : ""}` : "Semua stok aman";
        lwNames.title = lowItems.map(i => `${i.name} (${Number(i.stock || 0)} pcs)`).join(" · ");
      }
      renderPosQuickFavorites();
      renderPosRecentCustomers();
      renderPosRecentTransactions();
      try { renderDashboard(); } catch (e) { console.error("renderDashboard", e); }
    }

    function renderPosRecentCustomers() {
      const bar = document.getElementById("posRecentCustomersBar");
      if (!bar) return;
      const seen = new Set();
      const recent = [];
      for (const tx of transactions.slice().sort((a, b) => String(b.createdAt || b.date || "").localeCompare(String(a.createdAt || a.date || "")))) {
        const c = String(tx.customer || "").trim();
        if (c && !/^(pelanggan\s+umum|umum)$/i.test(c) && !seen.has(c.toLowerCase())) {
          seen.add(c.toLowerCase());
          recent.push(c);
          if (recent.length >= 6) break;
        }
      }
      if (!recent.length) { bar.hidden = true; bar.innerHTML = ""; return; }
      bar.hidden = false;
      bar.innerHTML = `<span class="font-extrabold text-slate-500">Pelanggan terakhir:</span>` + recent.map(c =>
        `<button type="button" data-pick-customer="${esc(c)}" class="px-2 py-0.5 rounded-full bg-slate-100 hover:bg-blue-100 border border-slate-200 text-slate-700 hover:text-blue-900 font-bold">${esc(c)}</button>`
      ).join("");
    }

    function renderPosRecentTransactions() {
      const wrap = document.getElementById("posRecentTxList");
      if (!wrap) return;
      const today = todayStr();
      const recent = transactions
        .filter(t => t.date === today)
        .slice()
        .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
        .slice(0, 5);
      if (!recent.length) {
        wrap.innerHTML = `<p class="py-2 text-slate-400 font-semibold">Belum ada transaksi hari ini.</p>`;
        return;
      }
      wrap.innerHTML = recent.map(tx => {
        const items = tx.items || [];
        const firstName = items.length ? cleanDisplayItemName(items[0].name) + (items.length > 1 ? ` +${items.length - 1} lainnya` : "") : "Transaksi";
        const tm = formatWitaTime(tx.createdAt);
        const id = esc(tx.id);
        return `<div class="py-2 flex items-center justify-between gap-2">
          <div class="min-w-0 flex-1 flex items-baseline gap-1.5">
            <span class="font-extrabold text-slate-800 truncate min-w-0">✅ ${esc(firstName)}</span>
            <span class="shrink-0 font-extrabold text-blue-900 tabular-nums">${esc(shortRpTick(tx.totalOmset))}</span>
            <span class="shrink-0 text-[12px] font-semibold text-slate-500">${esc(receiptNumber(tx))}${tm ? " · " + esc(tm) : ""} · ${esc(paymentMethodLabel(tx.paymentMethod || "Cash"))}</span>
          </div>
          <div class="tx-actions shrink-0">
            <button type="button" class="tx-actions-btn" data-tx-menu="${id}" aria-label="Aksi transaksi" aria-expanded="false" aria-haspopup="true">⋮</button>
            <div class="tx-actions-menu" hidden>
              <button type="button" data-pos-reprint="${id}" class="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 font-extrabold text-[11px]"><i class="fa-solid fa-print mr-1" aria-hidden="true"></i>Nota</button>
              <button type="button" data-pos-wa-rcpt="${id}" class="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-extrabold text-[11px]"><i class="fa-brands fa-whatsapp mr-1" aria-hidden="true"></i>WA</button>
              <button type="button" data-pos-void="${id}" title="Hapus / Batalkan transaksi ini (stok otomatis kembali)" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-extrabold text-[11px] inline-flex items-center gap-1"><i class="fa-regular fa-trash-can" aria-hidden="true"></i>Hapus</button>
            </div>
          </div>
        </div>`;
      }).join("");
    }

    document.addEventListener("click", (e) => {
      const el = e.target instanceof Element ? e.target : null;
      const toggle = el ? el.closest("[data-tx-menu]") : null;
      const menus = document.querySelectorAll(".tx-actions-menu");
      if (!toggle) { menus.forEach((m) => { m.hidden = true; }); return; }
      const menu = toggle.parentElement ? toggle.parentElement.querySelector(".tx-actions-menu") : null;
      const willOpen = !!(menu && menu.hidden);
      menus.forEach((m) => { m.hidden = true; });
      if (menu && willOpen) menu.hidden = false;
      toggle.setAttribute("aria-expanded", String(willOpen));
    });

    function selectSalePayment(method) {
      selectedPaymentMethod = salePaymentMethods.has(method) ? method : "";
      cashShortWarned = false;
      renderSalePayment();
    }
    function hasSaleItems() {
      for (const row of document.querySelectorAll("#saleItemsContainer > div")) {
        const nm = (row.querySelector(".item-name-input")?.value || "").trim();
        const qt = Number(row.querySelector(".item-qty")?.value || 0);
        if (nm && qt > 0) return true;
      }
      return false;
    }
    function isCashShort() {
      return selectedPaymentMethod === "Cash" && currentSaleTotalAmount > 0 && cashReceivedAmount < currentSaleTotalAmount;
    }
    function getPosSaveState() {
      const rows = [...document.querySelectorAll("#saleItemsContainer > div")];
      if (!rows.some(r => r.dataset.draft !== "1")) {
        return { enabled: false, message: "Tambahkan minimal 1 barang untuk menyimpan penjualan." };
      }
      for (const row of rows) {
        if (row.dataset.draft === "1") continue;
        const inv = activeInventory().find(i => i.id === row.dataset.invId);
        const nm = (row.querySelector(".item-name-input")?.value || "").trim();
        const price = parseIdrNum(row.querySelector(".item-price-input")?.value);
        const qty = parseInt(row.querySelector(".item-qty")?.value, 10) || 0;
        if (!inv) {
          const v = validateFreeItem({ name: nm, price, cost: parseNullableIdr(row.querySelector(".item-cost-input")?.value), qty });
          if (!v.ok) return { enabled: false, message: `${nm || "Barang baru"}: ${v.errors[0]}` };
        } else if (qty < 1 || price <= 0) {
          return { enabled: false, message: `${nm || "Barang"}: Isi harga jual & jumlah dulu.` };
        }
      }
      if (!salePaymentMethods.has(selectedPaymentMethod)) {
        return { enabled: false, message: "Pilih cara bayar untuk menyimpan penjualan." };
      }
      if (isCashShort()) {
        return { enabled: false, message: `Uang kurang ${rp(currentSaleTotalAmount - cashReceivedAmount)}.` };
      }
      return { enabled: true, message: "" };
    }
    function renderSalePayment() {
      const hasAnyRowPre = [...document.querySelectorAll("#saleItemsContainer > div")].some(r => r.dataset.draft !== "1");
      if (!hasAnyRowPre) selectedPaymentMethod = "";
      else if (!salePaymentMethods.has(selectedPaymentMethod)) selectedPaymentMethod = "Cash";
      const okPay = salePaymentMethods.has(selectedPaymentMethod);
      for (const b of document.querySelectorAll(".pay-option-btn")) {
        b.setAttribute("aria-pressed", String(b.dataset.pay === selectedPaymentMethod));
      }
      const saveState = getPosSaveState();
      const hasAnyRow = [...document.querySelectorAll("#saleItemsContainer > div")].some(r => r.dataset.draft !== "1");
      const hintEl = document.getElementById("salePaymentHint");
      if (hintEl) {
        hintEl.textContent = saveState.message;
        hintEl.hidden = !hasAnyRow || saveState.enabled;
      }
      const topBadge = document.getElementById("salePaymentTopBadge");
      if (topBadge) topBadge.hidden = okPay || !hasAnyRow;
      const payBox = document.getElementById("posPaySectionBox");
      if (payBox) payBox.classList.toggle("border-amber-300", !okPay);
      const canSave = saveState.enabled && !saleFormSaving;
      const btnSave = document.getElementById("btnSaveTx");
      const btnSavePrint = document.getElementById("btnSaveAndPrintTx");
      if (btnSave) {
        btnSave.disabled = !canSave;
        btnSave.setAttribute("aria-disabled", String(!canSave));
        btnSave.classList.toggle("is-disabled", !canSave);
      }
      if (btnSavePrint) {
        btnSavePrint.disabled = !canSave;
        btnSavePrint.setAttribute("aria-disabled", String(!canSave));
        btnSavePrint.classList.toggle("is-disabled", !canSave);
      }
      const splitPanel = document.getElementById("posSplitBonPanel");
      if (splitPanel) {
        const isSplitOrBon = selectedPaymentMethod === "Split" || selectedPaymentMethod === "Bon";
        splitPanel.classList.toggle("hidden", !isSplitOrBon);
        const pLbl = document.getElementById("posSplitPrimaryLbl");
        const rLbl = document.getElementById("posSplitRemainLbl");
        if (selectedPaymentMethod === "Bon") {
          if (pLbl) pLbl.textContent = "DP / Dibayar (Rp)";
          if (rLbl) rLbl.textContent = "Sisa Tagihan (Bon)";
        } else {
          if (pLbl) pLbl.textContent = "Bayar Tunai (Rp)";
          if (rLbl) rLbl.textContent = "Sisa QRIS / Transfer";
        }
      }
      const setSectionDisabled = (el, disabled) => {
        if (!el) return;
        el.querySelectorAll("button, input, select").forEach(c => { c.disabled = disabled; });
      };
      const cashWrap = document.getElementById("posCashOnlyWrap");
      if (cashWrap) cashWrap.hidden = (selectedPaymentMethod !== "Cash");
      if (cashWrap) setSectionDisabled(cashWrap, !hasAnyRow);
      const paySec = document.getElementById("posPaySectionBox");
      if (paySec) setSectionDisabled(paySec, !hasAnyRow);
      const saveActs = document.getElementById("posSaveActionsSticky");
      if (saveActs) setSectionDisabled(saveActs, !hasAnyRow);
      updateCashCalcUI();
    }

    const POS_HELD_KEY = "sjs-pos-held-carts-v1";
    let heldSales = [];
    try { heldSales = JSON.parse(localStorage.getItem(POS_HELD_KEY) || "[]"); if (!Array.isArray(heldSales)) heldSales = []; } catch { heldSales = []; }
    function saveHeldSalesStorage() {
      try { localStorage.setItem(POS_HELD_KEY, JSON.stringify(heldSales)); } catch {}
    }
    function renderHeldSalesBar() {
      const lbl = document.getElementById("btnHoldSaleLabel");
      if (lbl) lbl.innerHTML = heldSales.length ? `Tangguhkan (${heldSales.length})` : `Tangguhkan<span class="pos-kbd-hint"> (F3)</span>`;
      const bar = document.getElementById("posHeldTabsBar");
      if (!bar) return;
      if (!heldSales.length) { bar.hidden = true; bar.innerHTML = ""; return; }
      bar.hidden = false;
      const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
      bar.innerHTML = `<span class="text-[11px] font-extrabold text-amber-900 mr-1"><i class="fa-solid fa-pause mr-1" aria-hidden="true"></i>Tertunda (${heldSales.length}):</span>` + heldSales.map((h, idx) => {
        const draftLbl = `Draft ${letters[idx] || (idx + 1)}`;
        const custTag = h.customer ? ` (${esc(h.customer)})` : "";
        return `<span class="inline-flex items-center rounded-full bg-white border border-amber-300 overflow-hidden shadow-xs">
          <button type="button" data-resume-hold="${idx}" class="px-2.5 py-1 text-[11px] font-extrabold text-amber-950 hover:bg-amber-100">${draftLbl}${custTag} · ${h.items.length} item (${esc(shortRpTick(h.total))})</button>
          <button type="button" data-drop-hold="${idx}" title="Hapus ${draftLbl}" class="px-1.5 py-1 text-[11px] font-extrabold text-rose-600 hover:bg-rose-50 border-l border-amber-200">&times;</button>
        </span>`;
      }).join("");
    }
    function holdCurrentSale() {
      const rows = [...document.querySelectorAll("#saleItemsContainer > div")];
      const items = rows.map(r => ({
        invId: r.dataset.invId || "",
        name: (r.querySelector(".item-name-input")?.value || "").trim(),
        price: parseIdrNum(r.querySelector(".item-price-input")?.value),
        cost: parseIdrNum(r.querySelector(".item-cost-input")?.value),
        qty: Math.max(1, Number(r.querySelector(".item-qty")?.value || 1))
      })).filter(it => it.name);
      if (!items.length) return showToast("Keranjang masih kosong, tidak ada yang bisa di-Hold.");
      heldSales.push({
        heldAt: new Date().toISOString(),
        customer: document.getElementById("inputCustomer")?.value || "",
        note: document.getElementById("inputSaleNote")?.value || "",
        discount: document.getElementById("inputSaleDiscount")?.value || "0",
        discountType: document.getElementById("inputSaleDiscountType")?.value || "rp",
        paymentMethod: selectedPaymentMethod || "",
        total: currentSaleTotalAmount,
        items
      });
      saveHeldSalesStorage();
      resetSaleDraft();
      renderHeldSalesBar();
      showToast(`Transaksi disimpan ke Hold #${heldSales.length}.`);
    }
    function resumeHeldSale(idx) {
      const h = heldSales[idx];
      if (!h) return;
      heldSales.splice(idx, 1);
      saveHeldSalesStorage();
      document.getElementById("saleItemsContainer").replaceChildren();
      for (const it of h.items) {
        const inv = it.invId ? activeInventory().find(i => i.id === it.invId) : null;
        const row = addSaleItemRow(inv || { name: it.name, price: it.price, cost: it.cost });
        row.querySelector(".item-price-input").value = fmtIdrInput(it.price);
        if (!inv) row.querySelector(".item-cost-input").value = fmtIdrInput(it.cost);
        row.querySelector(".item-qty").value = it.qty;
      }
      if (document.getElementById("inputCustomer")) document.getElementById("inputCustomer").value = h.customer || "";
      if (document.getElementById("inputSaleNote")) document.getElementById("inputSaleNote").value = h.note || "";
      if (document.getElementById("inputSaleDiscountType")) document.getElementById("inputSaleDiscountType").value = h.discountType || "rp";
      if (document.getElementById("inputSaleDiscount")) document.getElementById("inputSaleDiscount").value = h.discount || "0";
      selectSalePayment(h.paymentMethod || "Cash");
      calculateSaleTotals();
      renderHeldSalesBar();
      showToast("Transaksi Hold dilanjutkan.");
    }

    function resetSaleDraft() {
      document.getElementById("replacementSaleNotice").hidden = true;
      document.getElementById("inputCustomer").value = "";
      if (document.getElementById("inputSaleNote")) document.getElementById("inputSaleNote").value = "";
      if (document.getElementById("inputSaleDiscount")) document.getElementById("inputSaleDiscount").value = "0";
      if (document.getElementById("inputSaleDiscountType")) document.getElementById("inputSaleDiscountType").value = "rp";
      document.getElementById("inputDate").value = todayStr();
      document.getElementById("saleItemsContainer").replaceChildren();
      cashReceivedAmount = 0;
      const pad = document.getElementById("posCashNumpad");
      if (pad) pad.hidden = true;
      const padBtn = document.getElementById("btnToggleCashNumpad");
      if (padBtn) padBtn.setAttribute("aria-expanded", "false");
      selectSalePayment("Cash");
      updateSaleDateSummary();
      calculateSaleTotals();
    }
    function updateSaleDateSummary() {
      const date = document.getElementById("inputDate").value || todayStr();
      document.getElementById("saleDateSummary").textContent = "· " + (date === todayStr() ? "Hari ini" : date);
    }

    async function saveSale(printAfterSave) {
      if (!isAdmin) return showToast("Masuk ke akun pemilik terlebih dahulu.");
      if (!salePaymentMethods.has(selectedPaymentMethod)) return showToast("Pilih cara bayar sebelum menyimpan.");
      if (isCashShort()) {
        cashShortWarned = true;
        updateCashCalcUI();
        return showToast(`⚠ Uang diterima kurang ${rp(currentSaleTotalAmount - cashReceivedAmount)} dari total bayar.`);
      }
      if (selectedPaymentMethod === "Bon") {
        const custInput = document.getElementById("inputCustomer");
        if (!custInput || !custInput.value.trim()) {
          const det = custInput ? custInput.closest("details") : null;
          if (det) det.open = true;
          if (custInput) { custInput.scrollIntoView({ behavior: "smooth", block: "center" }); custInput.focus(); }
          return showToast("Isi nama pelanggan dulu — Bon adalah utang.");
        }
      }
      const itemsToSave = [];
      for (const row of document.querySelectorAll("#saleItemsContainer > div")) {
        if (row.dataset.draft === "1") continue;
        const invId = row.dataset.invId;
        const inv = activeInventory().find(i => i.id === invId);
        const typedName = row.querySelector(".item-name-input").value.trim();
        const qty = Number(row.querySelector(".item-qty").value);
        const price = parseIdrNum(row.querySelector(".item-price-input")?.value);
        const rawManualCost = parseNullableIdr(row.querySelector(".item-cost-input")?.value);
        const manualCost = rawManualCost == null ? null : Math.max(0, Math.round(rawManualCost));
        const nameInp = row.querySelector(".item-name-input");
        const priceInp = row.querySelector(".item-price-input");
        const drawerEl = row.querySelector(".item-edit-drawer");
        if (!inv && !typedName) {
          if (drawerEl) drawerEl.hidden = false;
          if (nameInp) { nameInp.classList.add("invalid"); nameInp.scrollIntoView({ behavior: "smooth", block: "center" }); nameInp.focus(); }
          showToast("Isi nama barang terlebih dahulu.");
          return;
        }
        if (nameInp) nameInp.classList.remove("invalid");
        if (!Number.isSafeInteger(qty) || qty < 1) return showToast("Jumlah minimal 1 pcs.");
        if (!Number.isSafeInteger(price) || price <= 0) {
          if (drawerEl) drawerEl.hidden = false;
          if (priceInp) { priceInp.classList.add("invalid", "border-rose-500", "bg-rose-50"); priceInp.scrollIntoView({ behavior: "smooth", block: "center" }); priceInp.focus(); }
          return showToast(`Harga jual "${typedName || "barang"}" harus lebih dari Rp 0.`);
        }
        if (priceInp) priceInp.classList.remove("invalid", "border-rose-500", "bg-rose-50");
        const itemUnit = String(row.querySelector(".item-unit-select")?.value || "Pcs");
        const itemNote = String(row.querySelector(".item-note-input")?.value || "").trim().slice(0, 80);
        const displayItemName = inv ? formatItemLabel(inv) : typedName.slice(0, 160);
        const metaTags = [];
        if (itemUnit && itemUnit !== "Pcs") metaTags.push(itemUnit);
        if (itemNote) metaTags.push(itemNote);
        const finalItemName = metaTags.length ? `${displayItemName} (${metaTags.join(" · ")})` : displayItemName;
        if (inv) {
          itemsToSave.push({ inventoryId: invId, name: finalItemName, qty, price, cost: Number(inv.cost || 0), imageUrl: inv.imageUrl || "" });
        } else {
          itemsToSave.push({ inventoryId: "", isCustom: true, name: finalItemName, qty, price, cost: manualCost == null ? price : manualCost, costUnknown: manualCost == null, imageUrl: "" });
        }
      }
      if (!itemsToSave.length) return showToast("Tambahkan minimal 1 barang.");

      const txDate = document.getElementById("inputDate").value || todayStr();
      const grossTotal = itemsToSave.reduce((s, i) => s + Number(i.price || 0) * Number(i.qty || 0), 0);
      const saleDiscType = document.getElementById("inputSaleDiscountType")?.value || "rp";
      const rawSaleDisc = Math.max(0, Number(document.getElementById("inputSaleDiscount")?.value) || 0);
      const saleDiscount = Math.min(grossTotal, saleDiscType === "pct" ? Math.round(grossTotal * Math.min(100, rawSaleDisc) / 100) : Math.round(rawSaleDisc));
      const rawSaleNote = String(document.getElementById("inputSaleNote")?.value || "").trim();
      const cashierName = String(document.getElementById("inputCashierName")?.value || "").trim();
      const splitPaid = Math.max(0, Math.round(Number(document.getElementById("inputSplitCash")?.value) || 0));
      const netEst = Math.max(0, grossTotal - saleDiscount);
      const noteParts = [];
      if (rawSaleNote) noteParts.push(rawSaleNote);
      if (selectedPaymentMethod === "Split") noteParts.push(`Split: Tunai ${rp(splitPaid)} + Non-tunai ${rp(Math.max(0, netEst - splitPaid))}`);
      if (selectedPaymentMethod === "Bon") noteParts.push(`BON: DP ${rp(splitPaid)} · Sisa ${rp(Math.max(0, netEst - splitPaid))}`);
      if (cashierName) noteParts.push(`Kasir: ${cashierName}`);
      const saleNote = noteParts.join(" | ").slice(0, 200);
      const cashRecVal = selectedPaymentMethod === "Cash" && cashReceivedAmount > 0 ? cashReceivedAmount : 0;
      const cashChgVal = cashRecVal > 0 ? Math.max(0, cashRecVal - netEst) : 0;
      const txData = {
        date: txDate,
        customer: document.getElementById("inputCustomer").value.trim() || "Pelanggan Umum",
        ...(cashierName ? { cashier: cashierName } : {}),
        ...(saleNote ? { note: saleNote } : {}),
        ...(saleDiscount > 0 ? { discount: saleDiscount } : {}),
        ...(cashRecVal > 0 ? { cashReceived: cashRecVal, cashChange: cashChgVal } : {}),
        paymentMethod: selectedPaymentMethod,
        items: itemsToSave,
        createdAt: new Date().toISOString()
      };
      saleFormSaving = true;
      renderSalePayment();
      try {
        const saved = await saveSaleAndUpdateStock(txData, "");
        selectedDateStr = txDate;
        document.getElementById("bookDatePicker").value = txDate;
        resetSaleDraft();
        showToast("Penjualan tersimpan. No. nota " + receiptNumber(saved));
        if (printAfterSave) {
          showReceiptPreview(saved);
          if (window.SjsPrinterXS80BT?.isAutoPrintEnabled?.()) {
            window.cetakStrukXS80BT(saved);
          }
        }
      } catch (err) {
        showToast(err.message || "Gagal menyimpan transaksi.");
      } finally {
        saleFormSaving = false;
        renderSalePayment();
      }
    }

    // ==================== NOTA & LAPORAN ====================
    function receiptNumber(tx) { return "TRX-" + String(tx.id).slice(-6).toUpperCase(); }
    function cleanDisplayItemName(name) { return String(name || "Barang").replace(/^\s*\[?[A-Z]{2,5}-\d+\]?\s*[-·:]?\s*/i, "").trim() || String(name || "Barang").trim(); }
    let topProductsSortMode = localStorage.getItem("sjs-top-prod-sort") || "qty";
    let hourlyChartMetric = localStorage.getItem("sjs-hourly-metric") || "omset";
    function formatWitaTime(iso) {
      if (!iso) return "";
      const dt = new Date(iso);
      if (isNaN(dt)) return "";
      return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Makassar", hour: "2-digit", minute: "2-digit", hour12: false }).format(dt) + " WITA";
    }
    function fmtReceiptDate(dateStr, isoStr) {
      const baseDate = String(dateStr || "").trim();
      const tm = formatWitaTime(isoStr);
      if (!baseDate) return tm || "";
      return tm ? `${baseDate} ${tm}` : baseDate;
    }
    function buildReceiptHtml(tx) {
      const txItems = tx.items || [];
      const totalPcs = txItems.reduce((sum, it) => sum + Number(it.qty || 0), 0);
      const dtStr = fmtReceiptDate(tx.date, tx.createdAt);
      const cashierStr = tx.cashier || "Admin";
      const payLabel = paymentMethodLabel(tx.paymentMethod || "Cash");
      const totalOmset = Number(tx.totalOmset || 0);
      const cashRec = Number(tx.cashReceived || 0);
      const cashChg = Number(tx.cashChange ?? Math.max(0, cashRec - totalOmset));
      const items = txItems.map(it => {
        const qty = Number(it.qty || 0), price = Number(it.price || 0);
        return `<div class="rc-item"><div class="rc-name">${esc(it.name)}</div><div class="rc-line"><span>${qty} x ${Number(price).toLocaleString("id-ID")}</span><span>${Number(it.subtotal ?? price * qty).toLocaleString("id-ID")}</span></div></div>`;
      }).join("");
      const paySummaryHtml = cashRec > 0
        ? `<div class="rc-line"><span>TUNAI</span><span>Rp${cashRec.toLocaleString("id-ID")}</span></div><div class="rc-line"><span>KEMBALIAN</span><span>Rp${cashChg.toLocaleString("id-ID")}</span></div>`
        : `<div class="rc-line"><span>${esc(payLabel.toUpperCase())}</span><span>Rp${totalOmset.toLocaleString("id-ID")}</span></div>`;
      return `<div class="rcpt">
        <div class="rc-center">
          <div class="rc-shop">${esc(shopName)}</div>
          <div class="rc-sub">Toko Olahraga &amp; Alat Musik</div>
          <div class="rc-sub">Jl. Ahmad Yani 37, Berau</div>
          <div class="rc-sub">WA 0823-200-33333</div>
        </div>
        <hr class="rc-hr">
        <div class="rc-meta">
          <div class="rc-line"><span>No Nota    : ${esc(receiptNumber(tx))}</span><span></span></div>
          <div class="rc-line"><span>Tanggal    : ${esc(dtStr)}</span><span></span></div>
          <div class="rc-line"><span>Kasir      : ${esc(cashierStr)}</span><span></span></div>
          <div class="rc-line"><span>Pembeli    : ${esc(tx.customer || "Pelanggan Umum")}</span><span></span></div>
          <div class="rc-line"><span>Pembayaran : ${esc(payLabel)}</span><span></span></div>
          ${tx.note ? `<div class="rc-line"><span>Catatan    : ${esc(tx.note)}</span><span></span></div>` : ""}
        </div>
        ${tx.cancelledAt ? '<div class="rc-center rc-void">*** NOTA DIBATALKAN ***</div>' : ""}
        <hr class="rc-hr">
        ${items}
        <hr class="rc-hr">
        <div class="rc-meta">
          <div class="rc-line"><span>Item</span><span>${totalPcs} pcs</span></div>
          ${Number(tx.discount || 0) > 0 ? `<div class="rc-line"><span>Diskon</span><span>-Rp${Number(tx.discount).toLocaleString("id-ID")}</span></div>` : ""}
          <div class="rc-line rc-total" style="margin-top:4px"><span>TOTAL BAYAR</span><span>Rp${totalOmset.toLocaleString("id-ID")}</span></div>
          ${paySummaryHtml}
        </div>
        <hr class="rc-hr">
        <div class="rc-footnote">
          <div class="rc-footnote-title">CATATAN &amp; KETENTUAN</div>
          <ul>
            <li>Periksa kembali barang dan jumlah pembelian sebelum meninggalkan toko.</li>
            <li>Barang yang sudah dibeli tidak dapat ditukar atau dikembalikan, kecuali terdapat kesalahan toko atau cacat produksi.</li>
            <li>Simpan nota ini sebagai bukti pembelian dan klaim garansi (jika berlaku).</li>
          </ul>
        </div>
        <hr class="rc-hr">
        <div class="rc-center rc-thanks" style="margin-top:8px">Terima kasih atas kepercayaan Anda</div>
        <div class="rc-center rc-sub" style="margin-top:12px">WhatsApp:</div>
        <div class="rc-center rc-meta">0823-200-33333</div>
        <div class="rc-center rc-sub" style="margin-top:12px">suryajayasport.com</div>
      </div>`;
    }
    let lastPreviewedReceiptTx = null;
    // Dipakai modul printer thermal (admin.html) agar thermal mencetak gambar yang sama dengan pratinjau.
    window.__sjsRenderReceiptPng = (tx, opts) => renderReceiptPngDataUrl(tx, opts);
    function formatWhatsAppReceiptText(tx) {
      const lines = (tx.items || []).map(it => `• ${cleanDisplayItemName(it.name)} (${it.qty}x) = ${rp(it.subtotal ?? it.price * it.qty)}`).join("\n");
      const discLine = Number(tx.discount || 0) > 0 ? `\nDiskon: −${rp(tx.discount)}` : "";
      const noteLine = tx.note ? `\nCatatan: ${tx.note}` : "";
      return `*STRUK ${shopName.toUpperCase()}*\nNota: ${receiptNumber(tx)}\nTanggal: ${tx.date}\n${lines}${discLine}\n----------------\n*Total: ${rp(tx.totalOmset)}* (${paymentMethodLabel(tx.paymentMethod || "Cash")})${noteLine}\nTerima kasih telah berbelanja di ${shopName}!`;
    }
    function dataUrlToBlob(dataUrl) {
      const parts = String(dataUrl || "").split(",");
      const bstr = atob(parts[1] || "");
      const arr = new Uint8Array(bstr.length);
      for (let i = 0; i < bstr.length; i++) arr[i] = bstr.charCodeAt(i);
      return new Blob([arr], { type: "image/png" });
    }
    // opts (opsional, dipakai thermal): width = lebar logis tata letak, pad = margin kiri-kanan,
    // outWidth = lebar piksel gambar akhir (tata letak digambar langsung di resolusi ini, tanpa dikecilkan).
    function renderReceiptPngDataUrl(tx, opts = {}) {
      const W = opts.width || 680, pad = opts.pad ?? 40, innerW = W - pad * 2;
      const S = opts.outWidth ? opts.outWidth / W : 1;
      const tmp = document.createElement("canvas");
      const tctx = tmp.getContext("2d");
      const wrapLines = (text, font, maxW) => {
        tctx.font = font;
        const words = String(text || "").split(/\s+/);
        const out = [];
        let cur = "";
        for (const w of words) {
          const test = cur ? cur + " " + w : w;
          if (tctx.measureText(test).width > maxW && cur) { out.push(cur); cur = w; }
          else cur = test;
        }
        if (cur) out.push(cur);
        return out.length ? out : [""];
      };

      const txItems = tx.items || [];
      const totalPcs = txItems.reduce((s, it) => s + Number(it.qty || 0), 0);
      const dtStr = fmtReceiptDate(tx.date, tx.createdAt);
      const cashierStr = tx.cashier || "Admin";
      const payLabel = paymentMethodLabel(tx.paymentMethod || "Cash");
      const totalOmset = Number(tx.totalOmset || 0);
      const cashRec = Number(tx.cashReceived || 0);
      const cashChg = Number(tx.cashChange ?? Math.max(0, cashRec - totalOmset));

      const fontMono = '22px ui-monospace, "Courier New", monospace';
      const fontBold = 'bold 22px ui-monospace, "Courier New", monospace';
      const fontTotal = 'bold 26px ui-monospace, "Courier New", monospace';
      const fontSub = '20px ui-monospace, "Courier New", monospace';

      const itemBlocks = txItems.map(it => {
        const qty = Number(it.qty || 0), price = Number(it.price || 0);
        const lines = wrapLines(it.name || "-", fontBold, innerW);
        return { lines, left: `${qty} x ${Number(price).toLocaleString("id-ID")}`, right: Number(it.subtotal ?? price * qty).toLocaleString("id-ID") };
      });

      const fontKet = '18px ui-monospace, "Courier New", monospace';
      const ketBullets = [
        "- Periksa kembali barang dan jumlah pembelian sebelum meninggalkan toko.",
        "- Barang yang sudah dibeli tidak dapat ditukar atau dikembalikan, kecuali terdapat kesalahan toko atau cacat produksi.",
        "- Simpan nota ini sebagai bukti pembelian dan klaim garansi (jika berlaku)."
      ];
      const ketWrapped = ketBullets.map(b => wrapLines(b, fontKet, innerW));
      const ketHeight = 34 + ketWrapped.reduce((s, lines) => s + lines.length * 22 + 8, 0) + 20;

      let H = 200; // header
      H += 170; // meta 5 lines + divider
      if (tx.note) H += 28;
      if (tx.cancelledAt) H += 34;
      H += 30;
      for (const b of itemBlocks) H += b.lines.length * 28 + 32;
      H += 106; // Item + TOTAL BAYAR + 1 payment line + divider
      if (Number(tx.discount || 0) > 0) H += 30;
      if (cashRec > 0) H += 28; // extra line for KEMBALIAN
      H += 128 + 46 + ketHeight; // CATATAN & KETENTUAN + footer lega + bottom pad

      const canvas = document.createElement("canvas");
      canvas.width = Math.round(W * S); canvas.height = Math.round(H * S);
      const ctx = canvas.getContext("2d");
      ctx.scale(S, S);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1;
      ctx.strokeRect(8.5, 8.5, W - 17, H - 17);

      let y = 54;
      const centerText = (txt, font, color = "#000000") => {
        ctx.font = font; ctx.fillStyle = color; ctx.textAlign = "center";
        ctx.fillText(txt, W / 2, y);
      };
      const leftText = (txt, font, color = "#0f172a") => {
        ctx.font = font; ctx.fillStyle = color; ctx.textAlign = "left";
        ctx.fillText(txt, pad, y);
      };
      const rowText = (l, r, fontL, fontR, colorL = "#0f172a", colorR = "#000000") => {
        ctx.font = fontL; ctx.fillStyle = colorL; ctx.textAlign = "left";
        ctx.fillText(l, pad, y);
        ctx.font = fontR; ctx.fillStyle = colorR; ctx.textAlign = "right";
        ctx.fillText(r, W - pad, y);
      };
      const dashRule = () => {
        ctx.save();
        ctx.strokeStyle = "#475569"; ctx.lineWidth = 2; ctx.setLineDash([9, 7]);
        ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke();
        ctx.restore();
      };

      centerText(shopName.toUpperCase(), 'bold 30px ui-monospace, "Courier New", monospace', "#000000"); y += 30;
      centerText("Toko Olahraga & Alat Musik", fontSub, "#334155"); y += 26;
      centerText("Jl. Ahmad Yani 37, Berau", fontSub, "#334155"); y += 26;
      centerText("WA 0823-200-33333", fontSub, "#334155"); y += 24;
      dashRule(); y += 32;

      leftText(`No Nota    : ${receiptNumber(tx)}`, fontBold); y += 28;
      leftText(`Tanggal    : ${dtStr}`, fontMono); y += 28;
      leftText(`Kasir      : ${cashierStr}`, fontMono); y += 28;
      leftText(`Pembeli    : ${tx.customer || "Pelanggan Umum"}`, fontMono); y += 28;
      leftText(`Pembayaran : ${payLabel}`, fontBold); y += 28;
      if (tx.note) { leftText(`Catatan    : ${String(tx.note).slice(0, 32)}`, fontMono); y += 28; }
      if (tx.cancelledAt) {
        ctx.strokeStyle = "#000"; ctx.lineWidth = 2; ctx.strokeRect(pad, y - 20, innerW, 34);
        centerText("*** NOTA DIBATALKAN ***", fontBold, "#000"); y += 34;
      }
      dashRule(); y += 30;

      for (const b of itemBlocks) {
        for (const ln of b.lines) { leftText(ln, fontBold, "#000000"); y += 28; }
        rowText(b.left, b.right, fontMono, fontBold, "#334155", "#000000");
        y += 32;
      }
      dashRule(); y += 30;

      rowText("Item", `${totalPcs} pcs`, fontMono, fontBold); y += 30;
      if (Number(tx.discount || 0) > 0) {
        rowText("Diskon", `-Rp${Number(tx.discount).toLocaleString("id-ID")}`, fontMono, fontBold, "#334155", "#be123c"); y += 30;
      }
      rowText("TOTAL BAYAR", `Rp${totalOmset.toLocaleString("id-ID")}`, fontTotal, fontTotal, "#000000", "#000000"); y += 34;
      if (cashRec > 0) {
        rowText("TUNAI", `Rp${cashRec.toLocaleString("id-ID")}`, fontMono, fontBold); y += 28;
        rowText("KEMBALIAN", `Rp${cashChg.toLocaleString("id-ID")}`, fontMono, fontBold, "#047857", "#047857"); y += 28;
      } else {
        rowText(payLabel.toUpperCase(), `Rp${totalOmset.toLocaleString("id-ID")}`, fontMono, fontBold); y += 28;
      }
      y += 4;
      dashRule(); y += 30;

      leftText("CATATAN & KETENTUAN", 'bold 19px ui-monospace, "Courier New", monospace', "#000000"); y += 26;
      for (const lines of ketWrapped) {
        for (const ln of lines) { leftText(ln, fontKet, "#334155"); y += 22; }
        y += 8;
      }
      y += 4;
      dashRule(); y += 30;
      centerText("Terima kasih atas kepercayaan Anda", fontBold); y += 40;
      centerText("WhatsApp:", fontSub, "#334155"); y += 26;
      centerText("0823-200-33333", fontMono); y += 40;
      centerText("suryajayasport.com", fontSub, "#334155");

      return canvas.toDataURL("image/png");
    }
    function downloadReceiptPng(tx) {
      const dataUrl = renderReceiptPngDataUrl(tx);
      if (!dataUrl) return showToast("Gagal membuat gambar nota.");
      const blob = dataUrlToBlob(dataUrl);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `nota-${receiptNumber(tx)}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      showToast(`Gambar nota ${receiptNumber(tx)} diunduh.`);
    }
    function sendReceiptImageWhatsApp(tx) {
      let dataUrl = "";
      try { dataUrl = renderReceiptPngDataUrl(tx); } catch (err) { console.error(err); }
      if (!dataUrl) return showToast("Gagal membuat gambar nota.");
      const blob = dataUrlToBlob(dataUrl);
      const fileName = `nota-${receiptNumber(tx)}.png`;
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: `Nota ${shopName} ${receiptNumber(tx)}` }).catch(() => {});
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      showReceiptPreview(tx, `✅ File ${fileName} sudah diunduh. Klik kanan gambar di bawah → Salin Gambar (Copy Image), lalu tempel (Ctrl+V) di chat WhatsApp.`);
      if (navigator.clipboard && window.ClipboardItem) {
        navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]).then(() => {
          const b = document.getElementById("receiptWaHelpBanner");
          if (b) b.textContent = `✅ Gambar nota disalin ke Clipboard & diunduh (${fileName}). Buka WhatsApp lalu tekan Ctrl+V untuk mengirim!`;
        }).catch(() => {});
      }
      window.open("https://web.whatsapp.com/", "_blank", "noopener");
    }
    function showReceiptPreview(tx, waBannerMsg = "") {
      lastPreviewedReceiptTx = tx;
      window.__sjsLastReceiptTx = tx;
      const body = document.getElementById("receiptPreviewBody");
      const banner = document.getElementById("receiptWaHelpBanner");
      if (banner) {
        if (waBannerMsg) { banner.textContent = waBannerMsg; banner.classList.remove("hidden"); }
        else { banner.textContent = ""; banner.classList.add("hidden"); }
      }
      let pngUrl = "";
      try { pngUrl = renderReceiptPngDataUrl(tx); } catch (err) { console.error("PNG receipt err:", err); }
      if (pngUrl) {
        body.innerHTML = `<div class="space-y-2 text-center">
          <img src="${pngUrl}" alt="Nota ${esc(receiptNumber(tx))}" class="mx-auto max-w-full bg-white shadow-[0_6px_20px_-8px_rgba(15,23,42,0.28)]">
          <p class="text-[10px] font-normal text-slate-400">Tip PC: Klik kanan gambar nota &rarr; <span class="font-medium">Salin Gambar</span>, lalu tempel (<span class="font-medium">Ctrl+V</span>) di WhatsApp.</p>
        </div>`;
      } else {
        body.innerHTML = buildReceiptHtml(tx);
      }
      document.getElementById("receiptPreviewModal").classList.remove("hidden");
    }
    function buildReportHtml() {
      const rows = reportSales().slice().sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
      let omset = 0, modal = 0, profit = 0, qty = 0;
      const pay = { Cash: [0, 0], QRIS: [0, 0], Kartu: [0, 0], Transfer: [0, 0] };
      for (const tx of rows) {
        omset += Number(tx.totalOmset || 0);
        modal += Number(tx.totalModal || 0);
        profit += Number(tx.totalProfit || 0);
        for (const it of tx.items || []) qty += Number(it.qty || 0);
        const m = tx.paymentMethod || "Cash";
        if (pay[m]) { pay[m][0]++; pay[m][1] += Number(tx.totalOmset || 0); }
      }
      const margin = omset > 0 ? (profit / omset * 100).toFixed(1).replace(".", ",") + "%" : "0%";
      const title = currentViewMode === "day"
        ? parseLocalDate(selectedDateStr).toLocaleDateString("id-ID", { dateStyle: "full" })
        : "Seluruh Riwayat Penjualan";
      const printedTime = formatWitaTime(new Date().toISOString());
      const lines = rows.map((tx, idx) => `<tr>
        <td class="r">${idx + 1}</td>
        <td class="mono">${esc(receiptNumber(tx))}</td>
        <td>${esc(tx.date)}<br><span style="font-size:9.5px;color:#475569">${esc(formatWitaTime(tx.createdAt))}</span></td>
        <td>${esc(tx.customer || "Pelanggan Umum")}</td>
        <td>${(tx.items || []).map(it => `${esc(it.name)} <span style="color:#475569">(${Number(it.qty || 0)} × ${rp(it.price)})</span>`).join("<br>")}</td>
        <td>${esc(paymentMethodLabel(tx.paymentMethod || "Cash"))}</td>
        <td class="r">${rp(tx.totalOmset)}</td>
        <td class="r">${rp(tx.totalModal)}</td>
        <td class="r"><strong>${rp(tx.totalProfit)}</strong></td>
      </tr>`).join("") || `<tr><td colspan="9" style="text-align:center;padding:14px">Tidak ada penjualan pada periode ini.</td></tr>`;
      const payRows = Object.entries(pay).map(([k, v]) => {
        const pct = omset > 0 ? (v[1] / omset * 100).toFixed(1).replace(".", ",") + "%" : "0%";
        return `<tr><td>${esc(paymentMethodLabel(k))}</td><td class="r">${v[0]}x</td><td class="r">${pct}</td><td class="r"><strong>${rp(v[1])}</strong></td></tr>`;
      }).join("");
      return `
        <div class="rpt-head">
          <div>
            <h1>${esc(shopName)}</h1>
            <p class="rpt-sub">Laporan Penjualan Resmi · Jl. Ahmad Yani 37, Tanjung Redeb, Berau · WA 0823-200-33333</p>
          </div>
          <div class="rpt-meta">
            <div><strong>Periode:</strong> ${esc(title)}</div>
            <div><strong>Dicetak:</strong> ${esc(todayStr())}${printedTime ? " · " + esc(printedTime) : ""}</div>
          </div>
        </div>
        <div class="rpt-kpis">
          <div class="rpt-kpi"><span>Total Omzet</span><strong>${rp(omset)}</strong></div>
          <div class="rpt-kpi"><span>Harga Pokok (HPP)</span><strong>${rp(modal)}</strong></div>
          <div class="rpt-kpi"><span>Laba Kotor (${margin})</span><strong>${rp(profit)}</strong></div>
          <div class="rpt-kpi"><span>Volume Penjualan</span><strong>${rows.length} Trx · ${qty} Pcs</strong></div>
        </div>
        <table>
          <thead><tr><th class="r">No</th><th>No. Nota</th><th>Tanggal</th><th>Pembeli</th><th>Rincian Barang</th><th>Bayar</th><th class="r">Total</th><th class="r">Modal</th><th class="r">Untung</th></tr></thead>
          <tbody>${lines}</tbody>
          <tfoot><tr><th colspan="6">TOTAL KESELURUHAN</th><th class="r">${rp(omset)}</th><th class="r">${rp(modal)}</th><th class="r">${rp(profit)}</th></tr></tfoot>
        </table>
        <table style="width:360px">
          <thead><tr><th>Metode Pembayaran</th><th class="r">Jumlah</th><th class="r">Porsi</th><th class="r">Total Omzet</th></tr></thead>
          <tbody>${payRows}</tbody>
        </table>
        <div class="rpt-foot">
          <span>Dokumen internal ${esc(shopName)}</span>
          <span>suryajayasport.com</span>
        </div>`;
    }
    async function printMode(mode, html) {
      if (mode === "receipt") document.getElementById("receiptPrintSheet").innerHTML = html;
      if (mode === "report") {
        const sheet = document.getElementById("reportPrintSheet");
        sheet.style.zoom = "1";
        sheet.innerHTML = html || buildReportHtml();
        document.body.dataset.print = mode;
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const maxPrintPx = 1015;
        const h = sheet.scrollHeight || 0;
        // Jika hanya sedikit lebih tinggi dari 1 halaman A4, perkecil halus agar pas 1 halaman.
        // Jika laporan panjang (mis. Semua Hari), biarkan mengalir ke beberapa halaman tanpa terpotong.
        if (h > maxPrintPx && h <= maxPrintPx * 1.35) {
          sheet.style.zoom = Math.max(0.74, maxPrintPx / h).toFixed(3);
        } else {
          sheet.style.zoom = "1";
        }
      }
      if (mode === "sticker") {
        if (!lastStickerCanvas) return;
        const img = new Image();
        img.alt = "";
        img.src = lastStickerCanvas.toDataURL("image/png");
        try { await img.decode(); } catch {}
        document.getElementById("stickerPrintSheet").replaceChildren(img);
      }
      document.body.dataset.print = mode;
      const done = () => { delete document.body.dataset.print; window.removeEventListener("afterprint", done); };
      window.addEventListener("afterprint", done);
      setTimeout(() => window.print(), 100);
    }
    function printReceiptNow() { return printMode("receipt", document.getElementById("receiptPreviewBody").innerHTML); }
    function openReceiptModal(id) {
      const tx = transactions.find(t => t.id === id);
      if (tx) showReceiptPreview(tx);
    };

    // ==================== RENDER: KATALOG PUBLIK ====================
    const MUSIC_RE = /\b(gitar|guitar|ukulele|bass|capo|plektrum|musik|akustik|acoustic|klasik|classic|elektrik|electric|biola|violin|drum|stik\s*drum|cajon|jimbe|harmonika|tama|sonor|zildjian|yamaha\s*f|pyramid|d'?addario|orphee|ernie\s*ball|elixir|fender|nilon|nylon|kawat)\b/i;
    const BALL_ITEM_RE = /\b(futsal|bola|sepak|basket|voli|volley|football|soccer|molten|spalding|mikasa|nassau)\b/i;
    const BADMINTON_STRING_MODEL_RE = /\b(bg\s*\d{1,2}m?(?!\d)|nbg\s*\d{2,3}(?!\d)|exbolt|nanogy|aerobite|aerosonic|ultimax|tectonic\s*65|vbs\s*\d{2,3}(?!\d)|no\.?\s*[157]\s*boost?)\b/i;
    const BADMINTON_BRAND_RE = /\b(badminton|bulutangkis|raket|shuttlecock|kok|yonex|lining|li-ning|victor|felet|hi-?qua|maxbolt|hundred|kizuna|toalson|apacs|power\s*max|tectonic|flypower|mizuno|astec|hart|ebox|eagle|prochamps|pro\s*ace|ashaway|gosen|rs\b|reinforce|kawasaki|fleet|babolat|bg\s*\d{1,2}m?(?!\d)|nbg\s*\d{2,3}(?!\d)|exbolt|nanogy|aerobite|aerosonic|ultimax|vbs\s*\d{2,3}(?!\d))\b/i;
    const NOT_STRING_ITEM_RE = /\b(raket|racket|sepatu|baju|jersey|celana|tas|grip|kok|shuttlecock|kaos|net|piala|taping|bola|basket|futsal|voli|volley|sepak|molten|spalding|mikasa|catur|chess|pingpong|tenis|senapan|peluru|mimis|sepatu\s*roda|skate|deker|sarung\s*tangan|pompa|matras|dumbbell|barbel|skipping)\b/i;

    function isSenarBadminton(item) {
      const name = String(item?.name || "").trim();
      const txt = [item?.name, item?.category, item?.description].filter(Boolean).join(" ");
      if (MUSIC_RE.test(txt)) return false;
      if (BALL_ITEM_RE.test(txt)) return false;
      if (/\bsenar\s+(raket|badminton|bulutangkis)\b/i.test(name)) return true;
      if (NOT_STRING_ITEM_RE.test(name)) return false;
      const hasSenarWord = /\bsenar\b/i.test(name);
      const isModelOnly = BADMINTON_STRING_MODEL_RE.test(name);
      if (isModelOnly) return true;
      if (hasSenarWord) {
        return BADMINTON_BRAND_RE.test(txt) || /^senar\b/i.test(name);
      }
      return false;
    }

    function matchesCatalogCategory(item, category) {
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
      const badminton = !isPingpong && !ball && !MUSIC_RE.test(name) && (isSenarBadminton(item) || /\b(badminton|bulutangkis|raket|shuttlecock|kok|yonex|lining|li-ning|victor|thruster|auraspeed|felet|hi-?qua|maxbolt|hundred|magnite|kizuna|toalson|apacs|power\s*max|tectonic|flypower|mizuno|astec|hart|ebox|prochamps|ashaway|gosen|bg\s*\d{1,2}m?(?!\d)|nbg\s*\d{2,3}(?!\d)|exbolt|nanogy)\b/i.test(name));
      const music = MUSIC_RE.test(name) || (!badminton && !ball && /\bsenar\b/i.test(name));
      const chess = /\b(catur|chess)\b/i.test(name);
      if (category === "music") return music;
      if (category === "badminton") return badminton;
      if (category === "ball") return ball;
      if (category === "chess") return chess;
      if (category === "sport" || category === "accessory") return !music && !badminton && !ball && !chess && !shoes && !jersey;
      return false;
    }
    const SENAR_SERVICE_NOTE = "Harga tercantum sudah termasuk jasa pasang senar.";
    const isSenarItem = isSenarBadminton;
    function getProductDisplayDescription(item) {
      const base = stripCategoryTag(item?.description || "");
      if (!isSenarItem(item)) return base;
      if (/jasa\s+pasang\s+senar/i.test(base)) return base;
      return base ? `${base} · ${SENAR_SERVICE_NOTE}` : SENAR_SERVICE_NOTE;
    }

    function renderProductCatalog() {
      renderCustomerCatalogState({ publicCatalog, catalogLoadState });
    }

    // ==================== KERANJANG KATALOG ====================
    function saveCart() {
      try { sessionStorage.setItem(CART_KEY, JSON.stringify([...catalogCart])); } catch {}
    }
    function restoreCart() {
      try {
        const saved = JSON.parse(sessionStorage.getItem(CART_KEY) || "[]");
        for (const [id, line] of saved) {
          if (typeof id === "string" && Number.isSafeInteger(line?.qty)) {
            catalogCart.set(id, { qty: Math.min(99, Math.max(1, line.qty)), note: String(line.note || "").slice(0, 100) });
          }
        }
      } catch {}
    }
    function cartProducts() {
      const byId = new Map(publicCatalog.map(p => [p.id, p]));
      return [...catalogCart].map(([id, line]) => ({ id, line, item: byId.get(id) }));
    }
    function updateCartSummary() {
      const lines = cartProducts();
      document.getElementById("catalogCartCount").textContent = lines.length;
      const total = lines.reduce((s, { item, line }) => s + (Number(item?.price) || 0) * line.qty, 0);
      document.getElementById("catalogCartTotal").textContent = lines.length ? `Perkiraan total: ${rp(total)}` : "";
      const link = document.getElementById("catalogCartWhatsApp");
      const canSend = lines.length > 0 && lines.every(({ item, line }) => item && Number(item.stock) > 0 && line.qty > 0);
      link.classList.toggle("hidden", !canSend);
      if (!canSend) { link.removeAttribute("href"); return; }
      const text = ["Halo Surya Jaya Sport, saya mau cek stok:",
        ...lines.map(({ item, line }, i) => `${i + 1}. ${item.name}${item.code ? ` (${item.code})` : ""} × ${line.qty}${line.note ? ` — ${line.note}` : ""}`),
        `Perkiraan total: ${rp(total)}. Apakah stoknya tersedia?`].join("\n");
      link.href = CATALOG_WA + "?" + new URLSearchParams({ text });
    }
    function renderCart() {
      const lines = cartProducts();
      document.getElementById("catalogCartLines").innerHTML = lines.length
        ? lines.map(({ id, line, item }) => `
          <div class="rounded-2xl border border-slate-200 p-3.5" data-cart-line="${esc(id)}">
            <div class="flex items-start justify-between gap-2">
              <div><p class="font-bold">${esc(item?.name || "Barang tidak tersedia")}</p>
              <p class="text-sm text-slate-600">${esc(item?.code || "")} ${item ? "· " + rp(item.price) : ""}</p></div>
              <button type="button" data-remove-cart="${esc(id)}" class="px-2.5 py-1.5 rounded-lg text-sm font-bold text-rose-700 hover:bg-rose-50">Hapus</button>
            </div>
            <div class="mt-2.5 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
              <label class="text-xs font-bold text-slate-600">Jumlah<input data-cart-qty type="number" min="1" max="99" value="${line.qty}" class="mt-1 w-full rounded-xl border border-slate-300 p-2 font-bold"></label>
              <label class="text-xs font-bold text-slate-600">Varian / catatan<input data-cart-note maxlength="100" value="${esc(line.note)}" class="mt-1 w-full rounded-xl border border-slate-300 p-2"></label>
            </div>
          </div>`).join("")
        : `<p class="rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">Keranjang masih kosong.</p>`;
      updateCartSummary();
    }

    // ==================== RENDER: STOK ====================
    let activePosCat = "all";
    let posShowPhotos = localStorage.getItem("sjs-pos-show-photos") === "1";
    function syncPosPhotoToggleBtn() {
      const btn = document.getElementById("btnTogglePosPhotos");
      if (!btn) return;
      btn.setAttribute("aria-pressed", String(posShowPhotos));
      btn.innerHTML = posShowPhotos
        ? '<i class="fa-regular fa-eye-slash" aria-hidden="true"></i><span>Sembunyikan Foto</span>'
        : '<i class="fa-regular fa-image" aria-hidden="true"></i><span>Tampilkan Foto</span>';
    }

    function renderPosCatalog() {
      const grid = document.getElementById("posCatalogGrid");
      if (!grid) return;
      syncPosPhotoToggleBtn();
      grid.classList.toggle("is-compact", !posShowPhotos);
      const q = (document.getElementById("posCatalogSearch")?.value || "").trim().toLocaleLowerCase("id");
      const list = activeInventory().filter(item => {
        const hay = [item.name, item.code, item.size, item.color].filter(Boolean).join(" ").toLocaleLowerCase("id");
        return (!q || hay.includes(q)) && matchesCatalogCategory(item, activePosCat);
      }).sort((a, b) => (Number(b.stock || 0) > 0) - (Number(a.stock || 0) > 0) || String(a.name || "").localeCompare(String(b.name || ""), "id"));
      if (!list.length) {
        grid.innerHTML = `<p class="col-span-full text-center text-sm text-slate-500 py-8">Tidak ada barang yang cocok.</p>`;
        return;
      }
      grid.innerHTML = list.map(item => {
        const st = Number(item.stock || 0);
        const cls = st <= 0 ? "out" : st < 5 ? "crit" : st <= 10 ? "mid" : "ok";
        const dot = st < 5 ? "🔴" : st <= 10 ? "🟡" : "🟢";
        const label = st <= 0 ? "🔴 Habis" : `${dot} ${st} pcs`;
        if (!posShowPhotos) {
          return `<button type="button" class="pos-card is-compact ${st <= 0 ? "opacity-60" : ""}" data-pos-add="${esc(item.id)}">
            <div class="flex items-center justify-between gap-1.5 w-full">
              <span class="pos-card-code">${esc(item.code || "-")}</span>
              <span class="pos-stock-pill ${cls}">${label}</span>
            </div>
            <span class="pos-card-name">${esc(item.name)}</span>
            <div class="flex items-center justify-between gap-1.5 w-full mt-auto pt-1">
              <span class="pos-card-price !pt-0">${rp(item.price)}</span>
              ${isSenarItem(item) ? `<span class="text-[9px] font-bold text-blue-800 bg-blue-50 border border-blue-200 rounded px-1 py-0.5">+Pasang</span>` : ""}
            </div>
          </button>`;
        }
        return `<button type="button" class="pos-card ${st <= 0 ? "opacity-60" : ""}" data-pos-add="${esc(item.id)}">
          <div class="pos-card-thumb">
            <span class="pos-stock-pill ${cls}">${label}</span>
            ${productImageMarkup(item, "h-full w-full p-1.5 bg-white", 260)}
          </div>
          <div class="pos-card-body">
            <span class="pos-card-code">${esc(item.code || "-")}</span>
            <span class="pos-card-name">${esc(item.name)}</span>
            <span class="pos-card-price">${rp(item.price)}</span>
            ${isSenarItem(item) ? `<span class="text-[10px] font-bold text-blue-800 bg-blue-50 border border-blue-200 rounded px-1.5 py-0.5 self-start">Termasuk jasa pasang</span>` : ""}
          </div>
        </button>`;
      }).join("");
    }

    function detectProductCategoryLabel(item) {
      if (matchesCatalogCategory(item, "badminton")) return { key: "badminton", label: "Badminton", cls: "sjs-cat-badge is-badminton" };
      if (matchesCatalogCategory(item, "ball")) return { key: "ball", label: "Bola", cls: "sjs-cat-badge is-ball" };
      if (matchesCatalogCategory(item, "shoes")) return { key: "shoes", label: "Sepatu", cls: "sjs-cat-badge is-shoes" };
      if (matchesCatalogCategory(item, "jersey")) return { key: "jersey", label: "Jersey", cls: "sjs-cat-badge is-jersey" };
      if (matchesCatalogCategory(item, "music")) return { key: "music", label: "Gitar & Aksesori", cls: "sjs-cat-badge is-music" };
      if (matchesCatalogCategory(item, "chess")) return { key: "chess", label: "Catur", cls: "sjs-cat-badge is-chess" };
      return { key: "accessory", label: "Aksesori", cls: "sjs-cat-badge is-accessory" };
    }

    function populateStockSelect(selectId, searchQuery = "", preferId = "") {
      const sel = document.getElementById(selectId);
      if (!sel) return;
      const prev = preferId || sel.value;
      const q = String(searchQuery || "").trim().toLocaleLowerCase("id");
      const list = activeInventory().filter(i => {
        const hay = [i.code, i.name, i.size, i.color].filter(Boolean).join(" ").toLocaleLowerCase("id");
        return !q || hay.includes(q);
      }).sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "id"));
      sel.innerHTML = list.length
        ? list.map(i => `<option value="${esc(i.id)}">${esc(i.code || "-")} — ${esc(i.name)} (sisa ${Number(i.stock || 0)} pcs)</option>`).join("")
        : `<option value="">Barang tidak ditemukan</option>`;
      if (prev && list.some(i => i.id === prev)) sel.value = prev;
    }

    function syncRestockPricing(source = "item") {
      const item = activeInventory().find(i => i.id === document.getElementById("restockItem")?.value);
      const qtyEl = document.getElementById("restockQty");
      const unitEl = document.getElementById("restockUnitCost");
      const totalEl = document.getElementById("restockTotal");
      if (!qtyEl || !unitEl || !totalEl) return;
      if (source === "item" && item) {
        unitEl.value = Number(item.cost || 0);
      }
      const qty = Math.max(0, Number(qtyEl.value) || 0);
      const unit = Math.max(0, Number(unitEl.value) || 0);
      if (source === "total") {
        const tot = Math.max(0, Number(totalEl.value) || 0);
        if (qty > 0) unitEl.value = Math.round(tot / qty);
      } else {
        totalEl.value = qty > 0 ? Math.round(qty * unit) : "";
      }
    }

    function syncStockOutBadge() {
      const badge = document.getElementById("stockOutCurrentBadge");
      const item = activeInventory().find(i => i.id === document.getElementById("stockOutItem")?.value);
      if (!badge) return;
      const st = item ? Number(item.stock || 0) : 0;
      badge.textContent = item ? `Sisa stok saat ini: ${st} pcs` : "Sisa: -";
      badge.className = "text-xs font-extrabold px-2.5 py-0.5 rounded-full " + (st <= 0 ? "bg-rose-100 text-rose-800" : st < LOW_STOCK_LIMIT ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800");
    }

    function openRestockFor(id = "") {
      if (!isAdmin) return;
      const searchEl = document.getElementById("restockSearch");
      if (searchEl) searchEl.value = "";
      populateStockSelect("restockItem", "", id);
      document.getElementById("restockQty").value = "1";
      document.getElementById("restockSupplier").value = "";
      document.getElementById("restockInvoice").value = "";
      syncRestockPricing("item");
      openDialog("restockCard");
    }

    function openStockOutFor(id = "") {
      if (!isAdmin) return;
      const searchEl = document.getElementById("stockOutSearch");
      if (searchEl) searchEl.value = "";
      populateStockSelect("stockOutItem", "", id);
      document.getElementById("stockOutQty").value = "1";
      document.getElementById("stockOutNote").value = "";
      syncStockOutBadge();
      openDialog("stockOutCard");
    }

    async function saveStockOut() {
      if (!isAdmin) return showToast("Masuk ke akun pemilik terlebih dahulu.");
      const id = document.getElementById("stockOutItem").value;
      const qty = Number(document.getElementById("stockOutQty").value);
      const reason = document.getElementById("stockOutReason").value || "Koreksi Opname";
      const note = document.getElementById("stockOutNote").value.trim();
      const item = activeInventory().find(i => i.id === id);
      if (!item) return showToast("Pilih barang terlebih dahulu.");
      if (!Number.isSafeInteger(qty) || qty < 1) return showToast("Jumlah keluar minimal 1 pcs.");

      const invRef = doc(db, ...paths("inventory", id));
      const pubRef = doc(db, "publicCatalog", id);
      const nowIso = new Date().toISOString();
      try {
        await runTransaction(db, async tx => {
          const cur = await tx.get(invRef);
          const pub = await tx.get(pubRef);
          if (!cur.exists()) throw new Error("Barang tidak ditemukan.");
          const saved = cur.data();
          const curStock = Number(saved.stock || 0);
          if (curStock < qty) throw new Error(`Stok "${saved.name}" hanya tersisa ${curStock} pcs.`);
          const newStock = curStock - qty;
          const edits = Array.isArray(saved.stockEdits) ? saved.stockEdits.slice(-49) : [];
          edits.push({ date: todayStr(), createdAt: nowIso, delta: -qty, type: "out", reason, note, stockAfter: newStock });
          tx.update(invRef, { stock: newStock, stockEdits: edits, updatedAt: nowIso });
          if (pub.exists()) tx.update(pubRef, { stock: newStock });
        });
        document.getElementById("stockOutCard").close();
        recordQrActivity("out"); showToast(`Stok "${item.name}" dikurangi -${qty} pcs (${reason}).`);
      } catch (err) {
        showToast("Gagal mencatat barang keluar: " + (err.message || "kesalahan"));
      }
    }

    function openStockCard(id) {
      const item = inventory.find(i => i.id === id);
      if (!item) return;
      const cat = detectProductCategoryLabel(item);
      document.getElementById("stockCardTitle").textContent = `Kartu Stok — ${formatItemLabel(item)}`;
      document.getElementById("stockCardSummary").innerHTML = `
        <div class="rounded-xl bg-slate-50 border border-slate-200 p-3"><span class="text-[11px] font-bold text-slate-500 uppercase">Sisa Stok</span><strong class="block text-xl font-extrabold text-slate-900 mt-0.5">${Number(item.stock || 0)} Pcs</strong></div>
        <div class="rounded-xl bg-slate-50 border border-slate-200 p-3"><span class="text-[11px] font-bold text-slate-500 uppercase">Kategori</span><strong class="block text-sm font-extrabold text-slate-900 mt-1">${esc(cat.label)}</strong></div>
        <div class="rounded-xl bg-slate-50 border border-slate-200 p-3"><span class="text-[11px] font-bold text-slate-500 uppercase">Harga Beli</span><strong class="block text-base font-extrabold text-slate-900 mt-1 tabular-nums">${rp(item.cost || 0)}</strong></div>
        <div class="rounded-xl bg-emerald-50 border border-emerald-200 p-3"><span class="text-[11px] font-bold text-emerald-800 uppercase">Harga Jual</span><strong class="block text-base font-extrabold text-emerald-900 mt-1 tabular-nums">${rp(item.price || 0)}</strong></div>`;

      const events = [];
      for (const p of purchases) {
        if (p.inventoryId !== item.id) continue;
        events.push({
          date: p.date || "",
          sortKey: p.createdAt || p.date || "",
          kind: "Masuk",
          badgeCls: "bg-emerald-100 text-emerald-900",
          delta: +Number(p.qty || 0),
          desc: [p.supplier ? "Supplier: " + p.supplier : "Pembelian stok", p.invoice ? "Nota: " + p.invoice : "", p.unitCost ? "@" + rp(p.unitCost) : ""].filter(Boolean).join(" · ")
        });
      }
      for (const tx of transactions) {
        for (const it of tx.items || []) {
          if (it.inventoryId !== item.id) continue;
          events.push({
            date: tx.date || "",
            sortKey: tx.createdAt || tx.date || "",
            kind: "Terjual",
            badgeCls: "bg-blue-100 text-blue-900",
            delta: -Number(it.qty || 0),
            desc: `${receiptNumber(tx)} · ${tx.customer || "Pelanggan Umum"} (${paymentMethodLabel(tx.paymentMethod || "Cash")})`
          });
        }
      }
      for (const ed of Array.isArray(item.stockEdits) ? item.stockEdits : []) {
        const d = Number(ed.delta || 0);
        if (!d) continue;
        const isOut = ed.type === "out" || d < 0;
        events.push({
          date: ed.date || "",
          sortKey: ed.createdAt || ed.date || "",
          kind: ed.type === "out" ? "Keluar" : "Koreksi",
          badgeCls: isOut ? "bg-rose-100 text-rose-900" : "bg-amber-100 text-amber-900",
          delta: d,
          desc: [ed.reason || "Penyesuaian stok manual", ed.note || ""].filter(Boolean).join(" — ")
        });
      }

      // Sort newest first & compute running ending balance backwards from current stock
      events.sort((a, b) => String(b.sortKey).localeCompare(String(a.sortKey)));
      let running = Number(item.stock || 0);
      const tbody = document.getElementById("stockCardBody");
      tbody.innerHTML = events.length
        ? events.map(ev => {
            const after = running;
            running -= ev.delta;
            const deltaText = (ev.delta > 0 ? "+" : "") + ev.delta + " pcs";
            const deltaCls = ev.delta > 0 ? "text-emerald-700" : "text-rose-700";
            return `<tr>
              <td class="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-700">${esc(ev.date || "-")}</td>
              <td class="py-2.5 px-3"><span class="inline-block px-2 py-0.5 rounded-full text-[11px] font-extrabold ${ev.badgeCls}">${esc(ev.kind)}</span></td>
              <td class="py-2.5 px-3 text-slate-700">${esc(ev.desc)}</td>
              <td class="py-2.5 px-3 text-right font-extrabold tabular-nums ${deltaCls}">${deltaText}</td>
              <td class="py-2.5 px-3 text-right font-extrabold text-slate-900 tabular-nums">${after} pcs</td>
            </tr>`;
          }).join("")
        : `<tr><td colspan="5" class="py-8 text-center text-slate-500">Belum ada riwayat mutasi untuk produk ini.</td></tr>`;
      openDialog("stockCardDialog");
    }

    let inventorySort = { key: "", dir: "asc" };
    const selectedQrQty = new Map();
    function updateBatchQrCount() {
      let totalLabels = 0;
      for (const q of selectedQrQty.values()) totalLabels += Math.max(1, Number(q) || 1);
      const span = document.getElementById("batchQrCount");
      const btn = document.getElementById("btnBatchPrintQr");
      const pbtn = document.getElementById("btnPreviewBatchQr");
      if (span) span.textContent = selectedQrQty.size ? `${selectedQrQty.size} item · ${totalLabels} label` : "0";
      if (btn) btn.disabled = selectedQrQty.size === 0;
      if (pbtn) pbtn.disabled = selectedQrQty.size === 0;
    }

    function updateInventorySortUI() {
      document.querySelectorAll("#inventoryTableHeadRow [data-inv-sort]").forEach(btn => {
        const active = btn.dataset.invSort === inventorySort.key;
        btn.classList.toggle("is-active", active);
        const icon = btn.querySelector("[data-sort-icon]");
        if (icon) {
          icon.className = active
            ? (inventorySort.dir === "asc" ? "fa-solid fa-sort-up text-[11px]" : "fa-solid fa-sort-down text-[11px]")
            : "fa-solid fa-sort text-[11px] opacity-40";
        }
      });
      const sel = document.getElementById("inventorySortSelect");
      if (sel) sel.value = inventorySort.key ? `${inventorySort.key}-${inventorySort.dir}` : "default";
    }

    function compareInventoryItems(a, b, key, dir) {
      let cmp = 0;
      if (key === "name") {
        cmp = String(a.name || "").localeCompare(String(b.name || ""), "id", { sensitivity: "base", numeric: true });
      } else if (key === "category") {
        cmp = detectProductCategoryLabel(a).label.localeCompare(detectProductCategoryLabel(b).label, "id", { sensitivity: "base" });
      } else if (key === "cost") {
        cmp = Number(a.cost || 0) - Number(b.cost || 0);
      } else if (key === "price") {
        cmp = Number(a.price || 0) - Number(b.price || 0);
      } else if (key === "stock") {
        cmp = Number(a.stock || 0) - Number(b.stock || 0);
      } else if (key === "profit") {
        cmp = (Number(a.price || 0) - Number(a.cost || 0)) - (Number(b.price || 0) - Number(b.cost || 0));
      }
      if (dir === "desc") cmp = -cmp;
      if (cmp !== 0) return cmp;
      return String(a.name || "").localeCompare(String(b.name || ""), "id", { sensitivity: "base", numeric: true });
    }


    let activeInvSubTab = sessionStorage.getItem("sjs-inv-subtab") === "analytics" ? "analytics" : "list";
    function switchInventorySubTab(tab) {
      activeInvSubTab = tab === "analytics" ? "analytics" : "list";
      try { sessionStorage.setItem("sjs-inv-subtab", activeInvSubTab); } catch {}
      const showAnalytics = activeInvSubTab === "analytics";
      const prioEl = document.getElementById("stockTodayPriorityCard");
      const chartsEl = document.getElementById("inventoryCharts");
      const listEl = document.getElementById("inventoryListPanel");
      if (prioEl) prioEl.hidden = !showAnalytics;
      if (chartsEl) chartsEl.hidden = !showAnalytics;
      if (listEl) listEl.hidden = showAnalytics;
      document.querySelectorAll("#invSubTabs [data-inv-subtab]").forEach(btn => {
        btn.setAttribute("aria-selected", String(btn.dataset.invSubtab === activeInvSubTab));
      });
    }

    // Tab Laporan Bulanan (Pembukuan): Ringkasan / Analisis / Pajak.
    let activeBooksTab = "ringkasan";
    try { const savedBooksTab = sessionStorage.getItem("sjs-books-tab"); if (savedBooksTab === "analisis" || savedBooksTab === "pajak") activeBooksTab = savedBooksTab; } catch {}
    function switchBooksTab(tab) {
      activeBooksTab = tab === "analisis" ? "analisis" : tab === "pajak" ? "pajak" : "ringkasan";
      try { sessionStorage.setItem("sjs-books-tab", activeBooksTab); } catch {}
      const map = { ringkasan: "booksTabRingkasan", analisis: "booksTabAnalisis", pajak: "booksTabPajak" };
      for (const [key, id] of Object.entries(map)) {
        const el = document.getElementById(id);
        if (el) el.hidden = key !== activeBooksTab;
      }
      document.querySelectorAll("#booksMenu [data-books-tab]").forEach(btn => {
        btn.setAttribute("aria-selected", String(btn.dataset.booksTab === activeBooksTab));
      });
      if (activeBooksTab === "analisis") {
        requestAnimationFrame(() => Object.values(charts).forEach(c => { try { c.resize(); } catch {} }));
      }
    }

    // Diekspos ke window agar onclick inline pada tab Pembukuan tetap jalan walau init wireEvents belum/ tidak mencapai binding.
    window.switchBooksTab = switchBooksTab;

    function updateBackupSummaryCards() {
      try {
        const lastRaw = localStorage.getItem("sjs-manual-backup-last") || localStorage.getItem("sjs-auto-backup-last") || localStorage.getItem("sjs-last-manual-backup-at") || localStorage.getItem("sjs-last-auto-backup-at") || "";
        const lastEl = document.getElementById("backupCardLastDate");
        const lastCard = lastEl?.closest("div");
        if (lastEl) {
          if (lastRaw) {
            const d = new Date(lastRaw);
            lastEl.textContent = isNaN(d) ? lastRaw.slice(0, 10) : d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
            lastEl.className = "text-xl font-extrabold text-emerald-700 mt-1";
            if (lastCard) lastCard.style.cssText = "";
          } else {
            lastEl.textContent = "⚠ Belum Pernah Backup";
            lastEl.className = "text-lg font-extrabold text-amber-700 mt-1";
            if (lastCard) lastCard.style.cssText = "";
          }
        }
        const activeCount = activeInventory().length || inventory.length || 0;
        const txCount = transactions.length || 0;
        const prodEl = document.getElementById("backupCardProductCount");
        if (prodEl) prodEl.textContent = String(activeCount);
        const txEl = document.getElementById("backupCardTxCount");
        if (txEl) txEl.textContent = String(txCount);
        const sizeEl = document.getElementById("backupCardFileSize");
        if (sizeEl) {
          const approxBytes = JSON.stringify({ inventory, transactions, purchases, expenses: books.expenses, cashClosings: books.cashClosings }).length;
          sizeEl.textContent = approxBytes > 1048576
            ? (approxBytes / 1048576).toFixed(2).replace(".", ",") + " MB"
            : approxBytes > 100
              ? Math.max(1, Math.round(approxBytes / 1024)) + " KB"
              : "0 KB";
        }
        const volRows = [
          { label: "Produk di Stok (Aktif & Arsip)", count: inventory.length, sub: `${activeInventory().length} aktif`, color: "#065F46" },
          { label: "Katalog Publik Terbit", count: publicCatalog.length, sub: "tampil di website", color: "#0D9488" },
          { label: "Nota Penjualan", count: transactions.length + cancelledTransactions.length, sub: `${transactions.length} sah`, color: "#1D4ED8" },
          { label: "Nota Kulakan / Restok", count: purchases.length, sub: "riwayat stok masuk", color: "#D97706" },
          { label: "Catatan Uang Keluar & Mutasi", count: books.expenses.length, sub: "biaya & setor bank", color: "#7C3AED" },
          { label: "Tutup Kas Harian", count: books.cashClosings.length, sub: "rekonsiliasi laci", color: "#059669" }
        ];
        const totalVol = volRows.reduce((s, r) => s + r.count, 0);
        const badgeTot = document.getElementById("badgeBackupTotal");
        if (badgeTot) badgeTot.textContent = `${totalVol.toLocaleString("id-ID")} Data`;
        const volWrap = document.getElementById("svgBackupVolumeWrap");
        if (volWrap) {
          const mx = Math.max(1, ...volRows.map(r => r.count));
          volWrap.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">` + volRows.map(r => {
            const w = r.count > 0 ? Math.max(8, Math.round((r.count / mx) * 100)) : 0;
            return `<div class="uikit-row">
              <div class="uikit-row-head">
                <span class="uikit-row-label">${esc(r.label)}</span>
                <span class="uikit-row-val tabular-nums">${r.count.toLocaleString("id-ID")} <span class="text-[10px] font-semibold text-slate-400">(${esc(r.sub)})</span></span>
              </div>
              <div class="uikit-bar-track"><div class="uikit-bar-fill" style="width:${w}%; background:${r.color}"></div></div>
            </div>`;
          }).join("") + `</div>`;
        }
      } catch {}
    }

    function renderInventory() {
      try { updatePosLiveStats(); } catch (e) { console.error("updatePosLiveStats", e); }
      try { renderInventoryCharts(); } catch (e) { console.error("renderInventoryCharts", e); }
      try { updateBackupSummaryCards(); } catch (e) { console.error("updateBackupSummaryCards", e); }
      try { updateInventorySortUI(); } catch (e) { console.error("updateInventorySortUI", e); }
      const q = document.getElementById("invSearchInput").value.trim().toLocaleLowerCase("id");
      const missingOnly = document.getElementById("invMissingPhotoOnly").checked;
      const catFilter = document.getElementById("inventoryCategoryFilter")?.value || "all";
      const follow = document.getElementById("inventoryFollowUp").value;
      const published = new Set(publicCatalog.map(p => p.id));
      const listed = follow === "archived" ? inventory.filter(i => i.archivedAt) : activeInventory();
      const filtered = listed.filter(item => {
        const stock = Number(item.stock || 0);
        const hay = [item.name, item.code, item.size, item.color].filter(Boolean).join(" ").toLocaleLowerCase("id");
        return (!q || hay.includes(q))
          && (!missingOnly || !productImageUrl(item))
          && (catFilter === "all" || matchesCatalogCategory(item, catFilter))
          && (follow !== "low" || stock < LOW_STOCK_LIMIT)
          && (follow !== "out" || stock <= 0)
          && (follow !== "unpublished" || !published.has(item.id))
          && (follow !== "no-price" || !(Number(item.price) > 0));
      });
      if (inventorySort.key) {
        filtered.sort((a, b) => compareInventoryItems(a, b, inventorySort.key, inventorySort.dir));
      }

      document.getElementById("inventoryCatalogStatus").textContent =
        `${published.size} barang terbit · ${activeInventory().filter(i => !published.has(i.id)).length} belum terbit`;
      document.getElementById("invMissingPhotoCount").textContent = `(${inventory.filter(i => !i.archivedAt && !productImageUrl(i)).length})`;
      document.getElementById("inventoryResultCount").textContent = `${filtered.length} dari ${listed.length} barang`;

      let units = 0, asset = 0, low = 0;
      for (const item of activeInventory()) {
        const stock = Math.max(0, Number(item.stock || 0));
        units += stock;
        asset += stock * Number(item.cost || 0);
        if (stock < LOW_STOCK_LIMIT) low++;
      }
      const navBadge = document.getElementById("navStockBadge");
      if (navBadge) { navBadge.textContent = activeInventory().length + " aktif"; navBadge.title = activeInventory().length + " produk aktif di katalog · " + low + " menipis"; }
      const alertSubBadge = document.getElementById("invAnalyticsAlertBadge");
      if (alertSubBadge) alertSubBadge.textContent = low > 0 ? `${low} menipis` : "Aman";
      switchInventorySubTab(activeInvSubTab);
      document.getElementById("invTotalTypes").textContent = activeInventory().length + " Aktif";
      document.getElementById("invTotalUnits").textContent = units + " Pcs";
      document.getElementById("invTotalAsset").textContent = rp(asset);
      document.getElementById("invLowStockCount").textContent = low + " Barang";
      document.getElementById("invEmptyState").classList.toggle("hidden", filtered.length > 0);

      populateStockSelect("restockItem", document.getElementById("restockSearch")?.value || "");
      populateStockSelect("stockOutItem", document.getElementById("stockOutSearch")?.value || "");
      syncStockOutBadge();

      document.getElementById("inventoryDatalist").innerHTML = activeInventory().map(i => `<option value="${esc(formatDropdownOption(i))}"></option>`).join("");
      renderPosCatalog();

      const tbody = document.getElementById("inventoryTableBody");
      const cards = document.getElementById("inventoryMobileList");
      tbody.innerHTML = "";
      cards.innerHTML = "";
      const buildItem = (item, groupKey, open) => {
        const vLabel = [item.color, item.size].filter(v => v && v !== "Standar").join(" / ");
        const titleText = groupKey ? (vLabel || item.code || item.name) : item.name;
        const stock = Number(item.stock || 0);
        const cost = Number(item.cost || 0), price = Number(item.price || 0);
        const badge = stock <= 0 ? "is-empty" : stock < LOW_STOCK_LIMIT ? "is-low" : "";
        const stockLabelText = stock <= 0 ? "Habis · 0 pcs" : stock < LOW_STOCK_LIMIT ? `Menipis · ${stock} pcs` : `${stock} pcs`;
        const profitVal = price - cost;
        const profitClass = profitVal < 0 ? "inv-profit is-negative" : "inv-profit";
        const publicationClass = item.archivedAt ? "is-archived" : published.has(item.id) ? "is-published" : "is-draft";
        const status = item.archivedAt ? "Diarsipkan" : published.has(item.id) ? "Terbit" : "Belum terbit";
        const catalogBadges = `
          <span class="inv-publication-badge ${publicationClass}">${status}</span>
          ${productImageUrl(item) ? "" : '<span class="inv-publication-badge is-draft">Belum ada foto</span>'}`;
        const cat = detectProductCategoryLabel(item);
        const id = esc(item.id);
        const quickMove = isAdmin && !item.archivedAt ? `
          <button type="button" data-quick-in="${id}" title="Barang masuk (+)" class="px-2 py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-extrabold text-xs">+ Masuk</button>
          ` : "";
        const editBtns = isAdmin ? `
          
          <div class="inv-more-wrap">
            <button type="button" data-inv-more-btn aria-expanded="false" aria-label="Aksi lainnya untuk ${esc(item.name)}" title="Aksi lainnya" class="inv-more-btn">⋮</button>
            <div class="inv-more-menu" hidden>
              <button type="button" data-quick-out="${id}"><i class="fa-solid fa-arrow-right-from-bracket text-rose-400 w-4 text-center"></i><span>Keluar</span></button> <button type="button" data-edit-item="${id}"><i class="fa-solid fa-pen-to-square text-emerald-600 w-4 text-center"></i><span>Ubah</span></button> <button type="button" data-share-wa="${id}"><i class="fa-brands fa-whatsapp text-emerald-400 w-4 text-center"></i><span>WhatsApp</span></button>
              <button type="button" data-qr-item="${id}"><i class="fa-solid fa-qrcode text-amber-400 w-4 text-center"></i><span>Cetak QR</span></button> <button type="button" data-stock-card="${id}"><i class="fa-solid fa-clock-rotate-left text-amber-400 w-4 text-center"></i><span>Riwayat</span></button>
              ${item.archivedAt
                ? `<button type="button" data-restore-item="${id}"><i class="fa-solid fa-rotate-left text-emerald-600 w-4 text-center"></i><span>Pulihkan</span></button>`
                : `<button type="button" data-archive-item="${id}" class="is-danger"><i class="fa-solid fa-box-archive w-4 text-center"></i><span>Hapus / Arsip</span></button>`}
            </div>
          </div>` : "";

        const row = document.createElement("tr");
        row.className = "hover:bg-emerald-50/60 transition-colors" + (groupKey ? " inv-child-row" + (open ? "" : " hidden") : "");
        if (groupKey) { row.dataset.invChildOf = groupKey; row.style.background = "rgba(148,163,184,.08)"; }
        row.innerHTML = `
          <td class="py-3 px-3" ${groupKey ? 'style="padding-left:2.25rem"' : ""}>
            <div class="flex items-center gap-2.5">
              <div class="flex flex-col items-center gap-1 shrink-0"><input type="checkbox" data-qr-select="${id}" ${selectedQrQty.has(item.id) ? "checked" : ""} aria-label="Pilih ${esc(item.name)} untuk cetak QR" class="h-4 w-4 rounded border-slate-300 cursor-pointer">${selectedQrQty.has(item.id) ? `<input type="number" min="1" max="50" value="${selectedQrQty.get(item.id)}" data-qr-qty="${id}" title="Jumlah label QR" class="w-11 px-1 py-0.5 text-[11px] font-extrabold text-center border border-emerald-300 rounded-md bg-emerald-50">` : ""}</div>
              ${productImageMarkup(item, "w-12 h-12 rounded-xl border border-slate-200 shrink-0", 140)}
              <div class="min-w-0">
                <p class="font-extrabold text-slate-900 leading-snug">${esc(titleText)}</p>
                <p class="inv-list-meta">${esc(item.code || "Tanpa SKU")}</p>
                <div class="inv-list-badges">${catalogBadges}</div>
              </div>
            </div>
          </td>
          <td class="py-3 px-3 whitespace-nowrap"><span class="${cat.cls}">${esc(cat.label)}</span></td>
          <td class="py-3 px-3 text-right tabular-nums text-slate-600 whitespace-nowrap">${rp(cost)}</td>
          <td class="py-3 px-3 text-right font-extrabold inv-list-price tabular-nums whitespace-nowrap">${rp(price)}</td>
          <td class="py-3 px-3 text-center whitespace-nowrap">
            <button type="button" data-stock-card="${id}" title="Lihat Kartu Stok" class="inv-stock-badge stock-indicator ${badge} cursor-pointer hover:ring-2 hover:ring-amber-400 transition">${stockLabelText} <i class="fa-solid fa-clock-rotate-left ml-1 text-[10px] opacity-75"></i></button>
          </td>
          <td class="py-3 px-3 text-right tabular-nums whitespace-nowrap ${profitClass}">${rp(profitVal)}</td>
          <td class="py-3 px-3 text-center whitespace-nowrap">
            <div class="inline-flex items-center gap-1">${quickMove}${editBtns}</div>
          </td>`;
        tbody.appendChild(row);

        const card = document.createElement("div");
        card.className = "workspace-record inv-list-card" + (groupKey && !open ? " hidden" : "");
        if (groupKey) { card.dataset.invChildOf = groupKey; card.style.marginLeft = "1rem"; }
        card.innerHTML = `
          <div class="inv-list-card-heading">
            <div class="flex flex-col items-center gap-1 shrink-0"><input type="checkbox" data-qr-select="${id}" ${selectedQrQty.has(item.id) ? "checked" : ""} aria-label="Pilih ${esc(item.name)} untuk cetak QR" class="h-4 w-4 rounded border-slate-300 cursor-pointer">${selectedQrQty.has(item.id) ? `<input type="number" min="1" max="50" value="${selectedQrQty.get(item.id)}" data-qr-qty="${id}" title="Jumlah label QR" class="w-11 px-1 py-0.5 text-[11px] font-extrabold text-center border border-emerald-300 rounded-md bg-emerald-50">` : ""}</div>
            ${productImageMarkup(item, "w-14 h-14 rounded-2xl border border-slate-200 shrink-0", 140)}
            <div class="min-w-0 flex-1">
              <p class="font-extrabold break-words leading-snug">${esc(titleText)}</p>
              <p class="inv-list-meta">${esc(item.code || "Tanpa SKU")} · ${esc(cat.label)}</p>
              <div class="inv-list-badges">${catalogBadges}</div>
            </div>
            <button type="button" data-stock-card="${id}" title="Lihat Kartu Stok" class="inv-stock-badge stock-indicator ${badge} inv-list-card-stock">${stockLabelText}</button>
          </div>
          <div class="inv-list-prices">
            <div>Modal<br><strong class="tabular-nums">${rp(cost)}</strong></div>
            <div>Jual<br><strong class="inv-list-price tabular-nums">${rp(price)}</strong></div>
            <div>Untung<br><strong class="${profitClass} tabular-nums">${rp(profitVal)}</strong></div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">${quickMove}${editBtns}</div>`;
        cards.appendChild(card);
      };

      const buildGroupHead = (members, key, open) => {
        const primary = members.find(m => m.id === m.variantGroup) || members[0];
        const id = esc(primary.id);
        const totalStock = members.reduce((sum, m) => sum + Math.max(0, Number(m.stock || 0)), 0);
        const prices = members.map(m => Number(m.price || 0));
        const costs = members.map(m => Number(m.cost || 0));
        const same = list => list.every(v => v === list[0]);
        const priceTxt = same(prices) ? rp(prices[0]) : "Mulai " + rp(Math.min(...prices));
        const costTxt = same(costs) ? rp(costs[0]) : "Mulai " + rp(Math.min(...costs));
        const profitTxt = same(prices) && same(costs) ? rp(prices[0] - costs[0]) : "Beragam";
        const lowCount = members.filter(m => Number(m.stock || 0) < LOW_STOCK_LIMIT).length;
        const badge = totalStock <= 0 ? "is-empty" : lowCount ? "is-low" : "";
        const stockTxt = totalStock <= 0 ? "Habis · 0 pcs" : `${totalStock} pcs`;
        const stockTitle = lowCount ? `${lowCount} varian menipis atau habis` : "Total semua varian";
        const status = published.has(primary.id) ? "Terbit" : "Belum terbit";
        const statusCls = published.has(primary.id) ? "is-published" : "is-draft";
        const cat = detectProductCategoryLabel(primary);
        const selCount = members.filter(m => selectedQrQty.has(m.id)).length;
        const allSel = selCount === members.length;
        const someSel = selCount > 0 && selCount < members.length;
        const memberIds = members.map(m => m.id).join(",");
        const groupCb = `<div class="flex flex-col items-center gap-1 shrink-0"><input type="checkbox" data-qr-select-group="${esc(key)}" data-qr-members="${esc(memberIds)}" ${allSel ? "checked" : ""} aria-label="Pilih semua varian ${esc(primary.name)} untuk cetak QR" class="h-4 w-4 rounded border-slate-300 cursor-pointer"></div>`;
        const toggle = `<button type="button" data-inv-group-toggle="${esc(key)}" aria-expanded="${open}" class="inv-editor-button" style="min-height:0;padding:.2rem .55rem"><span class="inv-caret" aria-hidden="true">${open ? "▾" : "▸"}</span> ${members.length} varian</button>`;
        const variantBtn = isAdmin ? `<button type="button" data-inv-group-toggle="${esc(key)}" aria-expanded="${open}" title="Atur varian" class="px-2 py-1.5 rounded-lg bg-teal-100 hover:bg-teal-200 text-teal-900 font-extrabold text-xs whitespace-nowrap"><span class="inv-caret" aria-hidden="true">${open ? "▾" : "▸"}</span> Atur Varian</button>` : "";
        const editBtn = isAdmin ? `<div class="inv-more-wrap"><button type="button" data-inv-more-btn aria-expanded="false" aria-label="Aksi lainnya untuk ${esc(primary.name)} dan variannya" title="Aksi lainnya" class="inv-more-btn">⋮</button><div class="inv-more-menu" hidden><button type="button" data-edit-item="${id}"><i class="fa-solid fa-pen-to-square text-emerald-600 w-4 text-center"></i><span>Ubah</span></button> <button type="button" data-qr-item="${id}"><i class="fa-solid fa-qrcode text-amber-400 w-4 text-center"></i><span>Cetak QR</span></button> <button type="button" data-stock-card="${id}"><i class="fa-solid fa-clock-rotate-left text-amber-400 w-4 text-center"></i><span>Riwayat</span></button></div></div>` : "";
        const row = document.createElement("tr");
        row.className = "hover:bg-emerald-50/60 transition-colors";
        row.innerHTML = `
          <td class="py-3 px-3">
            <div class="flex items-center gap-2.5">
              ${groupCb}
              ${productImageMarkup(primary, "w-12 h-12 rounded-xl border border-slate-200 shrink-0", 140)}
              <div class="min-w-0">
                <p class="font-extrabold text-slate-900 leading-snug">${esc(primary.name)}</p>
                <p class="inv-list-meta">${esc(primary.code || "Tanpa SKU")} · ${members.length} varian</p>
                <div class="inv-list-badges"><span class="inv-publication-badge ${statusCls}">${status}</span> ${toggle}</div>
              </div>
            </div>
          </td>
          <td class="py-3 px-3 whitespace-nowrap"><span class="${cat.cls}">${esc(cat.label)}</span></td>
          <td class="py-3 px-3 text-right tabular-nums text-slate-600 whitespace-nowrap">${costTxt}</td>
          <td class="py-3 px-3 text-right font-extrabold inv-list-price tabular-nums whitespace-nowrap">${priceTxt}</td>
          <td class="py-3 px-3 text-center whitespace-nowrap"><span class="inv-stock-badge stock-indicator ${badge}" title="${stockTitle}">${stockTxt}</span></td>
          <td class="py-3 px-3 text-right tabular-nums whitespace-nowrap">${profitTxt}</td>
          <td class="py-3 px-3 text-center whitespace-nowrap"><div class="inline-flex items-center gap-1">${variantBtn}${editBtn}</div></td>`;
        const gcbRow = row.querySelector("[data-qr-select-group]");
        if (gcbRow) gcbRow.indeterminate = someSel;
        tbody.appendChild(row);
        const card = document.createElement("div");
        card.className = "workspace-record inv-list-card";
        card.innerHTML = `
          <div class="inv-list-card-heading">
            ${groupCb}
            ${productImageMarkup(primary, "w-14 h-14 rounded-2xl border border-slate-200 shrink-0", 140)}
            <div class="min-w-0 flex-1">
              <p class="font-extrabold break-words leading-snug">${esc(primary.name)}</p>
              <p class="inv-list-meta">${esc(primary.code || "Tanpa SKU")} · ${esc(cat.label)}</p>
              <div class="inv-list-badges"><span class="inv-publication-badge ${statusCls}">${status}</span></div>
            </div>
            <span class="inv-stock-badge stock-indicator ${badge} inv-list-card-stock" title="${stockTitle}">${stockTxt}</span>
          </div>
          <div class="inv-list-prices">
            <div>Modal<br><strong class="tabular-nums">${costTxt}</strong></div>
            <div>Jual<br><strong class="inv-list-price tabular-nums">${priceTxt}</strong></div>
            <div>Untung<br><strong class="tabular-nums">${profitTxt}</strong></div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">${toggle}${editBtn}</div>`;
        const gcbCard = card.querySelector("[data-qr-select-group]");
        if (gcbCard) gcbCard.indeterminate = someSel;
        cards.appendChild(card);
      };

      const famMap = new Map();
      for (const it of filtered) {
        const k = inventoryFamilyKey(it);
        if (!famMap.has(k)) famMap.set(k, []);
        famMap.get(k).push(it);
      }
      const doneFam = new Set();
      for (const it of filtered) {
        const key = inventoryFamilyKey(it);
        const members = famMap.get(key);
        if (members.length < 2) { buildItem(it); continue; }
        if (doneFam.has(key)) continue;
        doneFam.add(key);
        const open = Boolean(q) || invOpenGroups.has(key);
        buildGroupHead(members, key, open);
        for (const m of members) buildItem(m, key, open);
      }
      for (const btn of document.querySelectorAll("[data-inv-group-toggle]")) {
        btn.onclick = () => {
          const key = btn.dataset.invGroupToggle;
          const open = btn.getAttribute("aria-expanded") !== "true";
          if (open) invOpenGroups.add(key); else invOpenGroups.delete(key);
          for (const el of document.querySelectorAll("[data-inv-child-of]")) if (el.dataset.invChildOf === key) el.classList.toggle("hidden", !open);
          for (const b of document.querySelectorAll("[data-inv-group-toggle]")) if (b.dataset.invGroupToggle === key) {
            b.setAttribute("aria-expanded", String(open));
            const caret = b.querySelector(".inv-caret"); if (caret) caret.textContent = open ? "▾" : "▸";
          }
        };
      }
    }

    // ==================== RENDER: PENJUALAN ====================
    function reportSales() {
      const q = document.getElementById("searchInput").value.trim().toLocaleLowerCase("id");
      const payment = document.getElementById("filterPayment").value;
      return transactions.filter(tx => {
        if (currentViewMode === "day" && tx.date !== selectedDateStr) return false;
        if (payment !== "all" && (tx.paymentMethod || "Cash") !== payment) return false;
        return !q || (tx.items || []).some(i => String(i.name || "").toLocaleLowerCase("id").includes(q));
      }).sort((a, b) => new Date(b.createdAt || b.date) - new Date(a.createdAt || a.date));
    }

    function renderTransactions() {
      updatePosLiveStats();
      updateBackupSummaryCards();
      const rows = reportSales();
      let omset = 0, modal = 0, profit = 0, qty = 0;
      const pay = { Cash: [0, 0], QRIS: [0, 0], Kartu: [0, 0], Transfer: [0, 0] };
      for (const tx of rows) {
        omset += Number(tx.totalOmset || 0);
        modal += Number(tx.totalModal || 0);
        profit += Number(tx.totalProfit || 0);
        for (const it of tx.items || []) qty += Number(it.qty || 0);
        const m = tx.paymentMethod || "Cash";
        if (pay[m]) { pay[m][0]++; pay[m][1] += Number(tx.totalOmset || 0); }
      }
      document.getElementById("totalOmset").textContent = rp(omset);
      document.getElementById("totalModal").textContent = rp(modal);
      document.getElementById("totalUntung").textContent = rp(profit);
      document.getElementById("totalTerjual").textContent = qty + " Pcs";
      document.getElementById("totalTransaksi").textContent = rows.length + " Transaksi";
      document.getElementById("avgTransaksi").textContent = rp(rows.length ? Math.round(omset / rows.length) : 0);
      document.getElementById("grossMarginPct").textContent = omset > 0 ? (profit / omset * 100).toFixed(1).replace(".", ",") + "%" : "0%";
      document.getElementById("recordCountBadge").textContent = rows.length + " Transaksi";
      for (const [k, id] of [["Cash", "Cash"], ["QRIS", "Qris"], ["Kartu", "Card"], ["Transfer", "Transfer"]]) {
        document.getElementById("pay" + id).textContent = rp(pay[k][1]);
        document.getElementById("count" + id).textContent = pay[k][0] + "x";
      }
      document.getElementById("activeBookTitle").textContent = currentViewMode === "day"
        ? parseLocalDate(selectedDateStr).toLocaleDateString("id-ID", { dateStyle: "full" })
        : "Seluruh Catatan Penjualan";
      document.getElementById("activeBookBadge").textContent = currentViewMode === "day" ? "Buku Harian" : "Semua Hari";
      document.getElementById("emptyState").classList.toggle("hidden", rows.length > 0);

      const tbody = document.getElementById("transactionTableBody");
      const mobile = document.getElementById("transactionMobileList");
      tbody.innerHTML = "";
      mobile.innerHTML = "";
      const payBadgeStyle = {
        Cash: "bg-emerald-100 text-emerald-900 border border-emerald-200",
        QRIS: "bg-violet-100 text-violet-900 border border-violet-200",
        Kartu: "bg-amber-100 text-amber-900 border border-amber-200",
        Transfer: "bg-teal-100 text-teal-900 border border-teal-200"
      };
      for (const tx of rows) {
        const items = tx.items?.length ? tx.items : [{ name: "-", qty: 0, price: 0, subtotal: 0 }];
        const rs = items.length > 1 ? ` rowspan="${items.length}"` : "";
        const rawMethod = tx.paymentMethod || "Cash";
        const pm = esc(paymentMethodLabel(rawMethod));
        const pmClass = payBadgeStyle[rawMethod] || "bg-slate-100 text-slate-800";
        const id = esc(tx.id);
        const timeStr = formatWitaTime(tx.createdAt);
        const custParts = [];
        if (tx.customer && tx.customer !== "Pelanggan Umum") {
          custParts.push(`<span class="inline-block text-[11px] font-semibold text-slate-600"><i class="fa-regular fa-user mr-1"></i>${esc(tx.customer)}</span>`);
        }
        if (Number(tx.discount || 0) > 0) {
          custParts.push(`<span class="inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold">Diskon -${rp(tx.discount)}</span>`);
        }
        if (tx.note) {
          custParts.push(`<span class="inline-block text-[11px] font-semibold text-blue-700"><i class="fa-regular fa-note-sticky mr-1"></i>${esc(tx.note)}</span>`);
        }
        const custBadge = custParts.length ? `<div class="mt-1 flex flex-wrap items-center gap-1.5">${custParts.join("")}</div>` : "";
        const firstIt = items[0];
        const extraItems = items.slice(1);
        const tr = document.createElement("tr");
        tr.className = "hover:bg-blue-50/60 border-b border-slate-100 transition-colors";
        const extraHtml = extraItems.length ? `
          <div>
            <button type="button" data-tx-expand class="tx-expand-btn">+${extraItems.length} barang lain <i class="fa-solid fa-chevron-down text-[9px]"></i></button>
            <div class="tx-extra-items" hidden>
              ${extraItems.map(ex => `<div class="flex items-center justify-between gap-2 text-xs">
                <span class="font-semibold text-slate-200">${esc(cleanDisplayItemName(ex.name))} <span class="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-bold">${Number(ex.qty || 0)}×</span></span>
                <span class="tabular-nums text-slate-300">${rp(ex.subtotal ?? ex.price * ex.qty)}</span>
              </div>`).join("")}
            </div>
          </div>` : "";
        tr.innerHTML = `
          <td class="py-3 px-3 align-top whitespace-nowrap">
            <span class="inline-block px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-bold">${esc(receiptNumber(tx))}</span>
            <div class="text-xs font-bold text-slate-700 mt-1">${esc(tx.date)}${timeStr ? ` <span class="text-slate-400 font-semibold">· ${esc(timeStr)}</span>` : ""}</div>
            ${custBadge}
          </td>
          <td class="py-3 px-3 align-top font-bold text-slate-900">
            <div>${esc(cleanDisplayItemName(firstIt.name))} <span class="inline-block ml-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-xs font-extrabold">${Number(firstIt.qty || 0)}×</span>${(firstIt.isCustom || !firstIt.inventoryId) ? `<span class="inline-block ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold">Luar Stok</span>` : ""}</div>
            ${extraHtml}
          </td>
          <td class="py-3 px-3 align-top text-right tabular-nums text-slate-600">${rp(firstIt.price)}</td>
          <td class="py-3 px-3 align-top text-right font-extrabold text-slate-900 tabular-nums">${rp(tx.totalOmset)}</td>
          <td class="py-3 px-3 text-center align-middle"><span class="inline-block px-2.5 py-1 rounded-full text-xs font-extrabold ${pmClass}">${pm}</span></td>
          <td class="py-3 px-3 text-right align-middle tabular-nums text-slate-600">${rp(tx.totalModal)}</td>
          <td class="py-3 px-3 text-right align-middle tabular-nums tx-profit-highlight">${rp(tx.totalProfit)}</td>
          <td class="py-3 px-3 text-center align-middle no-print">
            <div class="inline-flex items-center gap-1.5">
              <button type="button" data-receipt-tx="${id}" title="Lihat & cetak nota" class="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-1"><i class="fa-solid fa-print"></i><span>Nota</span></button>
              ${isAdmin ? `<span class="h-5 w-px bg-slate-200 mx-0.5" aria-hidden="true"></span><button type="button" data-cancel-tx="${id}" title="Batalkan transaksi (butuh konfirmasi & alasan)" class="w-8 h-8 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 inline-flex items-center justify-center"><i class="fa-solid fa-ban"></i></button>` : ""}
            </div>
          </td>`;
        tbody.appendChild(tr);
        const card = document.createElement("div");
        card.className = "workspace-record";
        card.innerHTML = `
          <div class="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div>
              <span class="inline-block px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-bold">${esc(receiptNumber(tx))}</span>
              <span class="ml-1.5 text-xs font-bold text-slate-500">${esc(tx.date)}${timeStr ? " · " + esc(timeStr) : ""}</span>
            </div>
            <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold ${pmClass}">${pm}</span>
          </div>
          ${custBadge}
          <div class="space-y-1">
            <div class="flex justify-between gap-2 text-sm"><span class="font-bold text-slate-800">${esc(cleanDisplayItemName(firstIt.name))} <span class="text-slate-500 font-semibold">${Number(firstIt.qty || 0)}×</span></span><span class="font-extrabold tabular-nums">${rp(firstIt.subtotal ?? firstIt.price * firstIt.qty)}</span></div>
            ${extraHtml}
          </div>
          <div class="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-100 p-2.5 text-center text-xs">
            <div><span class="text-slate-500">Total</span><strong class="block text-slate-900 font-extrabold mt-0.5 tabular-nums">${rp(tx.totalOmset)}</strong></div>
            <div><span class="text-slate-500">Modal</span><strong class="block text-slate-700 font-bold mt-0.5 tabular-nums">${rp(tx.totalModal)}</strong></div>
            <div><span class="text-slate-500">Untung</span><strong class="block mt-0.5 tabular-nums tx-profit-highlight">${rp(tx.totalProfit)}</strong></div>
          </div>
          <div class="flex gap-2 pt-1">
            <button type="button" data-receipt-tx="${id}" class="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs"><i class="fa-solid fa-print mr-1"></i>Lihat &amp; Cetak Nota</button>
            ${isAdmin ? `<button type="button" data-cancel-tx="${id}" class="px-3.5 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 font-bold text-xs">Batalkan</button>` : ""}
          </div>`;
        mobile.appendChild(card);
      }
      renderSalesCharts(rows);
    }

    // ==================== DASHBOARD VELORA ====================
    let dashHourMode = "hari";
    let dashWired = false;
    const VDASH = { teal: "#0d9488", gold: "#eab308", purple: "#8b5cf6", dark: "#0D423F", purpleLt: "#C4B5FD", red: "#BE123C", grey: "#cbd5e1", ink: "#0f172a", muted: "#64748b" };
    const VDASH_DAY_ABBR = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

    function dashCompactRp(v) {
      const n = Number(v) || 0;
      const abs = Math.abs(n);
      if (abs >= 1e6) return (n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "jt";
      if (abs >= 1e3) return Math.round(n / 1e3).toLocaleString("id-ID") + "rb";
      return "Rp " + Math.round(n).toLocaleString("id-ID");
    }
    function dashRp(v) {
      const c = dashCompactRp(v);
      return c.startsWith("Rp ") ? c : "Rp " + c;
    }
    function dashNiceMax(v) {
      const n = Math.max(0, Number(v) || 0);
      if (n <= 0) return 500000;
      const steps = [100000, 250000, 500000, 1000000, 2500000, 5000000, 10000000, 25000000, 50000000, 100000000, 250000000, 500000000];
      for (const s of steps) if (n <= s) return s;
      return Math.ceil(n / 50000000) * 50000000;
    }
    function dashWitaHour(iso) {
      if (!iso) return null;
      const dt = new Date(iso);
      if (isNaN(dt)) return null;
      const h = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Makassar", hour: "2-digit", hour12: false }).format(dt);
      return Number(h) % 24;
    }
    function dashDayAbbrev(dateStr) {
      const parts = String(dateStr || "").split("-").map(Number);
      if (parts.length < 3 || !parts[0]) return "";
      return VDASH_DAY_ABBR[new Date(parts[0], parts[1] - 1, parts[2]).getDay()];
    }
    function dashItemCategory(item) {
      const name = String(item?.name || "");
      if (/\b(pingpong|tenis\s*meja)\b/i.test(name)) return { key: "pingpong", label: "Pingpong" };
      const c = detectProductCategoryLabel(item);
      return { key: c.key, label: c.label };
    }
    function dashTxCategory(tx) {
      const items = Array.isArray(tx.items) ? tx.items : [];
      if (!items.length) return { key: "sport", label: "Olahraga" };
      let best = items[0], bestVal = -1;
      for (const it of items) {
        const val = Number(it.subtotal ?? (Number(it.price || 0) * Number(it.qty || 0))) || 0;
        if (val > bestVal) { bestVal = val; best = it; }
      }
      return dashItemCategory(best);
    }
    function dashDayStats(dateStr) {
      const rows = transactions.filter(t => t.date === dateStr);
      const omset = rows.reduce((s, t) => s + Number(t.totalOmset || 0), 0);
      const pcs = rows.reduce((s, t) => s + (Array.isArray(t.items) ? t.items.reduce((a, it) => a + Number(it.qty || 0), 0) : 0), 0);
      return { rows, omset, count: rows.length, pcs };
    }
    function dashSpark(values, baseColor, title) {
      const vals = (values || []).map(v => Math.max(0, Number(v) || 0));
      if (!vals.length) return "";
      const mx = Math.max(1, ...vals);
      let peak = 0;
      vals.forEach((v, i) => { if (v > vals[peak]) peak = i; });
      const bars = vals.map((v, i) => {
        const pct = v > 0 ? Math.max(16, Math.round((v / mx) * 100)) : 5;
        const col = (i === peak && v > 0) ? "#ffffff" : baseColor;
        return `<span style="height:${pct}%;background:${col}"></span>`;
      }).join("");
      return `<div class="vdash-spark" aria-hidden="true"${title ? ` title="${esc(title)}"` : ""}>${bars}</div>`;
    }
    function dashInitials(name) {
      const words = String(name || "").trim().split(/\s+/).filter(Boolean);
      if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
      const w = words[0] || "?";
      const first = (w[0] || "?").toUpperCase();
      const rest = w.slice(1);
      const cons = rest.match(/[bcdfghjklmnpqrstvwxz]/i);
      if (cons) return first + cons[0].toLowerCase();
      return first + (rest[0] || "").toLowerCase();
    }
    function buildDashLollipop(buckets, opts) {
      const o = opts || {};
      const high = Number(o.high || 500000), mid = Number(o.mid || 100000);
      const values = buckets.map(b => Math.max(0, Number(b.value) || 0));
      const niceMax = dashNiceMax(Math.max(0, ...values));
      const W = 720, H = 252, padL = 58, padR = 18, padT = 38, padB = 30;
      const plotW = W - padL - padR, plotH = H - padT - padB;
      const baseY = padT + plotH;
      const yAt = v => padT + plotH * (1 - (niceMax ? v / niceMax : 0));
      const xAt = i => padL + plotW * (buckets.length === 1 ? 0.5 : i / (buckets.length - 1));
      const tier = v => v <= 0 ? "zero" : v >= high ? "high" : v >= mid ? "mid" : "low";
      const tierColor = t => t === "high" ? VDASH.teal : t === "mid" ? VDASH.gold : t === "low" ? VDASH.purple : VDASH.grey;
      const grid = [0, niceMax / 2, niceMax].map(v => {
        const y = yAt(v);
        return `<line x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="4 4"/>` +
          `<text x="${padL - 10}" y="${y + 4}" text-anchor="end" font-size="12" font-weight="700" fill="#64748b">${v === 0 ? "0" : esc(dashCompactRp(v))}</text>`;
      }).join("");
      let maxIdx = 0;
      values.forEach((v, i) => { if (v > values[maxIdx]) maxIdx = i; });
      const showLabel = i => (buckets.length <= 14) || (i % 5 === 0) || (i === buckets.length - 1);
      const points = buckets.map((b, i) => {
        const v = values[i], t = tier(v), col = tierColor(t), x = xAt(i), y = yAt(v);
        const stem = v > 0 ? `<line x1="${x}" x2="${x}" y1="${baseY}" y2="${y}" stroke="${col}" stroke-width="3" stroke-linecap="round"/>` : "";
        const dotR = v > 0 ? 7 : 5;
        return `${stem}<circle cx="${x}" cy="${y}" r="${dotR}" fill="${col}" stroke="#ffffff" stroke-width="2"><title>${esc(b.label)} · ${esc(dashRp(v))}</title></circle>`;
      }).join("");
      let tip = "";
      if (values[maxIdx] > 0) {
        const label = `Rp ${dashCompactRp(values[maxIdx])} · Puncak`;
        const w = label.length * 7.6 + 26;
        const cx = Math.max(padL + w / 2, Math.min(W - padR - w / 2, xAt(maxIdx)));
        const ty = Math.max(4, yAt(values[maxIdx]) - 40);
        tip = `<g><rect x="${(cx - w / 2).toFixed(1)}" y="${ty}" width="${w.toFixed(1)}" height="26" rx="13" fill="${VDASH.dark}"/><text x="${cx.toFixed(1)}" y="${ty + 17}" text-anchor="middle" font-size="12.5" font-weight="800" fill="#ffffff">${esc(label)}</text></g>`;
      }
      const xlabels = buckets.map((b, i) => showLabel(i)
        ? `<text x="${xAt(i)}" y="${H - 8}" text-anchor="middle" font-size="12" font-weight="700" fill="#64748b">${esc(b.label)}</text>` : "").join("");
      return `<svg viewBox="0 0 ${W} ${H}" class="vdash-chart-svg" role="img" aria-label="Grafik penjualan">${grid}${points}${tip}${xlabels}</svg>`;
    }
    function buildDashTickGauge(pct, label) {
      const total = 48;
      const p = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
      const filled = Math.round((p / 100) * total);
      const cx = 150, cy = 148, r = 102;
      let ticks = "";
      for (let i = 0; i < total; i++) {
        const deg = 190 - (i * 200) / (total - 1);
        const rad = (deg * Math.PI) / 180;
        const x1 = cx + (r - 15) * Math.cos(rad), y1 = cy - (r - 15) * Math.sin(rad);
        const x2 = cx + r * Math.cos(rad), y2 = cy - r * Math.sin(rad);
        const col = i < filled ? VDASH.teal : "#d7e5e3";
        ticks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="5" stroke-linecap="round"/>`;
      }
      return `<svg viewBox="0 0 300 168" class="vdash-gauge-svg" role="img" aria-label="Kesehatan stok ${p} persen">${ticks}` +
        `<text x="${cx}" y="${cy - 16}" text-anchor="middle" font-size="34" font-weight="900" fill="#0f172a">${p}%</text>` +
        `<text x="${cx}" y="${cy + 8}" text-anchor="middle" font-size="13" font-weight="700" fill="#64748b">${esc(label)}</text></svg>`;
    }
    function buildDashWeekBars(days) {
      const values = days.map(d => Math.max(0, Number(d.value) || 0));
      const niceMax = dashNiceMax(Math.max(0, ...values));
      const W = 720, H = 252, padL = 58, padR = 18, padT = 38, padB = 30;
      const plotW = W - padL - padR, plotH = H - padT - padB;
      const baseY = padT + plotH;
      const yAt = v => padT + plotH * (1 - (niceMax ? v / niceMax : 0));
      const slotW = plotW / days.length;
      const barW = Math.min(64, slotW * 0.6);
      const grid = [0, niceMax / 2, niceMax].map(v => {
        const y = yAt(v);
        return `<line x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="4 4"/>` +
          `<text x="${padL - 10}" y="${y + 4}" text-anchor="end" font-size="12" font-weight="700" fill="#64748b">${v === 0 ? "0" : esc(dashCompactRp(v))}</text>`;
      }).join("");
      const bars = days.map((d, i) => {
        const v = values[i];
        const x = padL + slotW * i + (slotW - barW) / 2;
        const y = yAt(v);
        const h = Math.max(0, baseY - y);
        const col = d.isToday ? VDASH.dark : VDASH.purpleLt;
        return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="10" fill="${col}"><title>${esc(d.label)} · ${esc(dashRp(v))}</title></rect>`;
      }).join("");
      const todayIdx = days.findIndex(d => d.isToday);
      let tip = "";
      if (todayIdx >= 0) {
        const v = values[todayIdx];
        const label = dashRp(v);
        const w = label.length * 8 + 26;
        const cx = padL + slotW * todayIdx + slotW / 2;
        const tx = Math.max(padL + w / 2, Math.min(W - padR - w / 2, cx));
        const ty = Math.max(4, yAt(v) - 38);
        tip = `<g><rect x="${(tx - w / 2).toFixed(1)}" y="${ty}" width="${w.toFixed(1)}" height="26" rx="13" fill="${VDASH.dark}"/><text x="${tx.toFixed(1)}" y="${ty + 17}" text-anchor="middle" font-size="12.5" font-weight="800" fill="#ffffff">${esc(label)}</text></g>`;
      }
      const xlabels = days.map((d, i) => `<text x="${(padL + slotW * i + slotW / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="12" font-weight="700" fill="#64748b">${esc(d.label)}</text>`).join("");
      return `<svg viewBox="0 0 ${W} ${H}" class="vdash-chart-svg" role="img" aria-label="Grafik omzet 7 hari">${grid}${bars}${tip}${xlabels}</svg>`;
    }
    function renderDashHourly() {
      const wrap = document.getElementById("dashHourly");
      if (!wrap) return;
      const today = todayStr();
      let buckets = [], big = 0, bigLabel = "", cmp = null, cmpLabel = "", cmpZeroLabel = "", high = 500000, mid = 100000, legend = null, sub = "";
      if (dashHourMode === "minggu") {
        const days = [];
        for (let d = 6; d >= 0; d--) days.push(shiftDate(today, -d));
        buckets = days.map(ds => ({ label: dashDayAbbrev(ds), value: dashDayStats(ds).omset }));
        big = buckets.reduce((s, b) => s + b.value, 0);
        bigLabel = "7 hari terakhir";
        const prevDays = [];
        for (let d = 13; d >= 7; d--) prevDays.push(shiftDate(today, -d));
        cmp = prevDays.reduce((s, ds) => s + dashDayStats(ds).omset, 0);
        cmpLabel = "dari 7 hari sebelumnya";
        cmpZeroLabel = "7 hari lalu Rp 0";
        high = 5000000; mid = 1000000;
        legend = ["Di atas Rp 5jt", "Rp 1–5jt", "Di bawah Rp 1jt"];
        sub = "Nilai nota 7 hari terakhir";
      } else if (dashHourMode === "bulan") {
        const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)), dom = Number(today.slice(8, 10));
        buckets = [];
        for (let d = 1; d <= dom; d++) {
          const ds = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          buckets.push({ label: String(d), value: dashDayStats(ds).omset });
        }
        big = buckets.reduce((s, b) => s + b.value, 0);
        bigLabel = "bulan ini";
        const pm = m === 1 ? 12 : m - 1, py = m === 1 ? y - 1 : y;
        let prev = 0;
        for (let d = 1; d <= dom; d++) {
          const ds = `${py}-${String(pm).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          prev += dashDayStats(ds).omset;
        }
        cmp = prev;
        cmpLabel = "dari bulan lalu";
        cmpZeroLabel = "Bulan lalu Rp 0";
        high = 5000000; mid = 1000000;
        legend = ["Di atas Rp 5jt", "Rp 1–5jt", "Di bawah Rp 1jt"];
        sub = "Nilai nota bulan ini";
      } else {
        const st = dashDayStats(today);
        const byHour = {};
        for (const tx of st.rows) {
          const h = dashWitaHour(tx.createdAt);
          if (h == null) continue;
          byHour[h] = (byHour[h] || 0) + Number(tx.totalOmset || 0);
        }
        buckets = [];
        for (let h = 9; h <= 20; h++) buckets.push({ label: String(h).padStart(2, "0") + ".00", value: byHour[h] || 0 });
        big = st.omset;
        bigLabel = "hari ini";
        cmp = dashDayStats(shiftDate(today, -1)).omset;
        cmpLabel = "dari kemarin";
        cmpZeroLabel = "Kemarin Rp 0";
        high = 500000; mid = 100000;
        legend = ["Di atas Rp 500rb", "Rp 100–500rb", "Di bawah Rp 100rb"];
        sub = "Nilai nota yang masuk hari ini";
      }
      let chip = "";
      if (cmp != null) {
        if (cmp > 0 && big !== cmp) {
          const pct = ((big - cmp) / cmp) * 100;
          const up = pct > 0;
          chip = `<span class="vdash-chip ${up ? "is-up" : "is-down"}">${up ? "↗" : "↘"} ${up ? "+" : ""}${pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}% ${esc(cmpLabel)}</span>`;
        } else if (cmp === 0 && big > 0) {
          chip = `<span class="vdash-chip is-up">↗ ${esc(cmpZeroLabel)}</span>`;
        }
      }
      const subEl = document.querySelector("#dashHourlyCard .vdash-card-title p");
      if (subEl) subEl.textContent = sub;
      wrap.innerHTML = `
        <div class="vdash-bigrow">
          <span class="vdash-big">${esc(dashRp(big))}</span>
          <span class="vdash-big-sub">${esc(bigLabel)}</span>
          ${chip}
        </div>
        <div class="vdash-legend">
          <span><i style="background:${VDASH.teal}"></i>${esc(legend[0])}</span>
          <span><i style="background:${VDASH.gold}"></i>${esc(legend[1])}</span>
          <span><i style="background:${VDASH.purple}"></i>${esc(legend[2])}</span>
        </div>
        ${buildDashLollipop(buckets, { high, mid })}`;
      document.querySelectorAll("#dashHourToggle button").forEach(b => b.classList.toggle("is-active", b.dataset.dashMode === dashHourMode));
    }
    function renderDashboard() {
      const root = document.getElementById("viewDashboard");
      if (!root) return;
      const today = todayStr();
      const st = dashDayStats(today);
      const yest = dashDayStats(shiftDate(today, -1));
      const items = activeInventory();
      const activeCount = items.length;
      const lowItems = items.filter(i => Number(i.stock || 0) < LOW_STOCK_LIMIT);
      const lowCount = lowItems.length;
      const amanCount = activeCount - lowCount;
      const criticalCount = items.filter(i => Number(i.stock || 0) <= 3).length;
      const totalUnits = items.reduce((s, i) => s + Math.max(0, Number(i.stock || 0)), 0);
      const healthPct = activeCount ? Math.round((amanCount / activeCount) * 100) : 0;
      const avgNota = st.count > 0 ? Math.round(st.omset / st.count) : 0;

      const last7 = [];
      for (let d = 6; d >= 0; d--) {
        const ds = shiftDate(today, -d);
        const s = dashDayStats(ds);
        last7.push({ date: ds, omset: s.omset, count: s.count, pcs: s.pcs });
      }
      const lowestStockVals = items.slice().sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0)).slice(0, 7).map(i => Number(i.stock || 0));

      let kpiDelta = "";
      if (yest.omset > 0 && st.omset !== yest.omset) {
        const pct = ((st.omset - yest.omset) / yest.omset) * 100;
        kpiDelta = pct > 0 ? `↗ +${pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}% dari kemarin` : `↘ ${pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}% dari kemarin`;
      } else if (yest.omset === 0 && st.omset > 0) {
        kpiDelta = "Kemarin Rp 0";
      } else {
        kpiDelta = st.count ? "Sama seperti kemarin" : "Belum ada transaksi";
      }

      const kpiEl = document.getElementById("dashKpi");
      if (kpiEl) kpiEl.innerHTML = `
        <div class="vdash-kpi">
          <div class="vdash-kpi-top"><span>Omzet hari ini</span></div>
          <div class="vdash-kpi-mid"><div><div class="vdash-kpi-val">${esc(dashRp(st.omset))}</div><div class="vdash-kpi-sub">${esc(kpiDelta)}</div></div>${dashSpark(last7.map(d => d.omset), "rgba(255,255,255,.45)", "Omzet 7 hari terakhir")}</div>
        </div>
        <div class="vdash-kpi">
          <div class="vdash-kpi-top"><span>Transaksi</span></div>
          <div class="vdash-kpi-mid"><div><div class="vdash-kpi-val">${st.count}</div><div class="vdash-kpi-sub">nota hari ini</div></div>${dashSpark(last7.map(d => d.count), "rgba(255,255,255,.45)", "Transaksi 7 hari terakhir")}</div>
        </div>
        <div class="vdash-kpi">
          <div class="vdash-kpi-top"><span><i class="fa-solid fa-box" aria-hidden="true"></i>Stok aktif</span><span class="vdash-kpi-chip">${totalUnits} pcs</span></div>
          <div class="vdash-kpi-mid"><div><div class="vdash-kpi-val">${activeCount}</div><div class="vdash-kpi-sub">barang</div></div>${dashSpark(last7.map(d => d.pcs), "rgba(255,255,255,.45)", "Barang terjual 7 hari terakhir")}</div>
        </div>
        <div class="vdash-kpi">
          <div class="vdash-kpi-top"><span><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>Stok menipis</span><span class="vdash-kpi-chip ${criticalCount > 0 ? "is-red" : ""}">${criticalCount} sisa ≤ 3</span></div>
          <div class="vdash-kpi-mid"><div><div class="vdash-kpi-val">${lowCount}</div><div class="vdash-kpi-sub">perlu restok</div></div>${dashSpark(lowestStockVals, "rgba(255,255,255,.45)", "Stok 7 barang terendah")}</div>
        </div>`;

      renderDashHourly();

      const subHealth = document.getElementById("dashStockHealthSub");
      if (subHealth) subHealth.textContent = `${activeCount} barang aktif`;
      const healthEl = document.getElementById("dashStockHealth");
      if (healthEl) healthEl.innerHTML = `
        ${buildDashTickGauge(healthPct, `${amanCount} dari ${activeCount} aman`)}
        <div class="vdash-mint-strip">
          <div class="vdash-strip-cell"><span class="vdash-strip-label"><i style="background:${VDASH.teal}"></i>Aman</span><strong>${amanCount}</strong></div>
          <div class="vdash-strip-cell"><span class="vdash-strip-label"><i style="background:${VDASH.gold}"></i>Menipis</span><strong>${lowCount}</strong></div>
          <div class="vdash-strip-cell"><span class="vdash-strip-label"><i style="background:${VDASH.red}"></i>Sisa ≤ 3</span><strong>${criticalCount}</strong></div>
        </div>`;

      const lowest = items.slice().sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0)).slice(0, 4);
      const restockEl = document.getElementById("dashRestock");
      if (restockEl) {
        restockEl.innerHTML = `
        <div class="vdash-restock-stats">
          <div class="vdash-restock-stat"><strong>${criticalCount} / ${activeCount}</strong><span>Sisa 3 atau kurang</span></div>
          <div class="vdash-restock-stat"><strong>${lowCount}</strong><span>Di bawah batas minimum</span></div>
        </div>
        <div class="vdash-restock-list">
          ${lowest.length ? lowest.map(it => {
            const stk = Number(it.stock || 0);
            const pct = stk <= 0 ? 3 : Math.max(8, Math.min(100, Math.round((stk / LOW_STOCK_LIMIT) * 100)));
            return `<div class="vdash-restock-row">
              <div class="vdash-restock-name"><span>${esc(it.name)}</span><strong>${stk}</strong></div>
              <div class="vdash-bar-track vdash-bar-track-dark"><div class="vdash-bar-fill" style="width:${pct}%;background:linear-gradient(90deg,${VDASH.purple},${VDASH.teal})"></div></div>
            </div>`;
          }).join("") : `<p class="vdash-empty-light">Belum ada barang aktif.</p>`}
        </div>
        <div class="vdash-restock-foot">
          <div class="vdash-restock-pill">
            <span class="vdash-warn-dot">!</span>
            <div><strong>${lowCount ? `${lowCount} barang menipis` : "Semua stok aman"}</strong><span>${lowCount ? "Cek sebelum akhir pekan" : "Tidak ada barang menipis"}</span></div>
          </div>
          <button type="button" class="vdash-restock-btn" data-dash-open-stock>Buka stok</button>
        </div>`;
        restockEl.querySelector("[data-dash-open-stock]")?.addEventListener("click", () => {
          const followSel = document.getElementById("inventoryFollowUp");
          if (followSel && lowCount > 0) followSel.value = "low";
          switchInventorySubTab("list");
          switchWorkspace("inventory");
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      }

      const notaEl = document.getElementById("dashNota");
      if (notaEl) {
        if (!st.count) {
          notaEl.innerHTML = `<p class="vdash-empty">Belum ada nota hari ini.</p>`;
        } else {
          const catCount = new Map();
          for (const tx of st.rows) {
            const c = dashTxCategory(tx);
            const cur = catCount.get(c.key) || { label: c.label, count: 0 };
            cur.count += 1;
            catCount.set(c.key, cur);
          }
          const ranked = [...catCount.values()].sort((a, b) => b.count - a.count);
          const top = ranked.slice(0, 3);
          const rest = ranked.slice(3).reduce((s, c) => s + c.count, 0);
          const segs = [...top, ...(rest ? [{ label: "Lainnya", count: rest }] : [])];
          const segColors = [VDASH.teal, VDASH.gold, VDASH.red, "#64748b"];
          const totals = st.rows.map(t => Number(t.totalOmset || 0));
          const maxNota = Math.max(...totals), minNota = Math.min(...totals);
          notaEl.innerHTML = `
            <div class="vdash-nota-count"><strong>${st.count}</strong> nota selesai</div>
            <div class="vdash-stack">${segs.map((s, i) => `<div class="vdash-stack-seg" style="width:${(s.count / st.count * 100).toFixed(1)}%;background:${segColors[i]}" title="${esc(s.label)}: ${s.count} nota"></div>`).join("")}</div>
            <div class="vdash-stack-legend">${segs.map((s, i) => `<div class="vdash-stack-item"><span class="vdash-strip-label"><i style="background:${segColors[i]}"></i>${esc(s.label)}</span><strong>${s.count}</strong></div>`).join("")}</div>
            <div class="vdash-mint-strip">
              <div class="vdash-strip-cell"><span class="vdash-strip-label">Rata-rata nota</span><strong>${esc(dashRp(avgNota))}</strong></div>
              <div class="vdash-strip-cell"><span class="vdash-strip-label">Terbesar</span><strong>${esc(dashRp(maxNota))}</strong></div>
              <div class="vdash-strip-cell"><span class="vdash-strip-label">Terkecil</span><strong>${esc(dashRp(minNota))}</strong></div>
            </div>`;
        }
      }

      const recentEl = document.getElementById("dashRecent");
      const recentSub = document.getElementById("dashRecentSub");
      if (recentSub) {
        const cashCount = st.rows.filter(t => (t.paymentMethod || "Cash") === "Cash").length;
        recentSub.textContent = st.count
          ? (cashCount === st.count ? "Hari ini · semua tunai" : `Hari ini · ${cashCount} tunai · ${st.count - cashCount} non-tunai`)
          : "Hari ini · belum ada transaksi";
      }
      if (recentEl) {
        const recent = st.rows.slice().sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))).slice(0, 5);
        if (!recent.length) {
          recentEl.innerHTML = `<p class="vdash-empty">Belum ada transaksi hari ini.</p>`;
        } else {
          const avatars = [
            { bg: "#EDE9FE", fg: "#6D28D9" },
            { bg: "#CCFBF1", fg: "#0F766E" },
            { bg: "#FEF3C7", fg: "#92400E" },
            { bg: "#FFE4E6", fg: "#BE123C" }
          ];
          recentEl.innerHTML = recent.map((tx, idx) => {
            const itemsTx = Array.isArray(tx.items) ? tx.items : [];
            const rawFirst = itemsTx.length ? cleanDisplayItemName(itemsTx[0].name) : "Transaksi";
            const dispName = itemsTx.length > 1 ? `${rawFirst} +${itemsTx.length - 1} lainnya` : rawFirst;
            const tm = formatWitaTime(tx.createdAt);
            const av = avatars[idx % avatars.length];
            return `<div class="vdash-tx-row">
              <span class="vdash-tx-ava" style="background:${av.bg};color:${av.fg}">${esc(dashInitials(rawFirst))}</span>
              <div class="vdash-tx-main"><strong>${esc(dispName)}</strong><span>${esc(tm || tx.date)}</span></div>
              <strong class="vdash-tx-amt">${esc(dashRp(tx.totalOmset))}</strong>
            </div>`;
          }).join("");
        }
      }

      const weekEl = document.getElementById("dashWeek");
      if (weekEl) {
        const days = last7.map(d => ({ label: dashDayAbbrev(d.date), value: d.omset, isToday: d.date === today }));
        const total7 = days.reduce((s, d) => s + d.value, 0);
        weekEl.innerHTML = `
          <div class="vdash-legend">
            <span><i style="background:${VDASH.dark}"></i>Hari ini</span>
            <span><i style="background:${VDASH.purpleLt}"></i>Hari sebelumnya</span>
          </div>
          ${buildDashWeekBars(days)}
          ${total7 === 0 ? `<p class="vdash-empty">Belum ada transaksi 7 hari terakhir.</p>` : ""}`;
      }

      if (!dashWired) {
        dashWired = true;
        document.querySelectorAll("#dashHourToggle button").forEach(b => {
          b.addEventListener("click", () => {
            dashHourMode = b.dataset.dashMode || "hari";
            renderDashHourly();
          });
        });
      }
    }

    // ==================== MESIN GRAFIS SVG FIGMA (100% TAJAM & ANTI-KOSONG) ====================
    function shortRpTick(v) {
      const n = Number(v) || 0;
      const abs = Math.abs(n);
      if (abs >= 1e9) return (n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " M";
      if (abs >= 1e6) return (n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " jt";
      if (abs >= 1e3) return Math.round(n / 1e3).toLocaleString("id-ID") + " rb";
      return "Rp " + Math.round(n);
    }

    function buildUiKitProgressRows(rows, maxVal) {
      const mx = Math.max(1, Number(maxVal) || 1);
      return `<div class="space-y-2">` + rows.map(r => {
        const pct = Math.max(r.val > 0 ? 6 : 0, Math.min(100, Math.round((r.val / mx) * 100)));
        return `<div class="uikit-row">
          <div class="uikit-row-head">
            <span class="uikit-row-label">${esc(r.label)}</span>
            <span class="uikit-row-val">${esc(r.display || rp(r.val))}</span>
          </div>
          <div class="uikit-bar-track"><div class="uikit-bar-fill" style="width:${pct}%; background:${r.color}"></div></div>
        </div>`;
      }).join("") + `</div>`;
    }

    function buildRealMiniBarChart(items) {
      const mx = Math.max(1, ...items.map(i => Math.max(0, Number(i.val) || 0)));
      let peakIdx = 0;
      items.forEach((it, i) => { if ((it.val || 0) > (items[peakIdx].val || 0)) peakIdx = i; });
      return `<div class="grid gap-2 pt-3" style="grid-template-columns:repeat(${items.length},minmax(0,1fr))">` + items.map((it, i) => {
        const v = Math.max(0, Number(it.val) || 0);
        const pct = v > 0 ? Math.max(12, Math.round((v / mx) * 100)) : 0;
        const isPeak = i === peakIdx && v > 0;
        const fill = it.color || (isPeak ? "#1d4ed8" : "#93c5fd");
        return `<div class="flex flex-col items-center gap-1" title="${esc(it.tip || it.label)}">
          <span class="text-[10px] font-extrabold ${isPeak ? "text-teal-900" : "text-slate-500"} tabular-nums">${esc(it.top || "")}</span>
          <div class="w-full max-w-[34px] h-14 rounded-lg bg-slate-100 flex items-end p-0.5 overflow-hidden">
            <div class="w-full rounded-md transition-all" style="height:${pct}%; background:${fill}"></div>
          </div>
          <span class="text-[10px] font-bold ${isPeak ? "text-slate-900" : "text-slate-500"} truncate max-w-full">${esc(it.label)}</span>
        </div>`;
      }).join("") + `</div>`;
    }

    function buildUiKitSpectrumSvg(color1 = "#1d4ed8", color2 = "#facc15") {
      const heights = [18, 28, 22, 36, 44, 30, 40, 26, 48, 34, 24, 38, 20, 32];
      const bars = heights.map((h, i) => {
        const x = i * 8 + 2;
        const y = 50 - h;
        const fill = i === 8 ? color2 : (i % 3 === 0 ? "#93c5fd" : color1);
        return `<rect x="${x}" y="${y}" width="4.5" height="${h}" rx="2.25" fill="${fill}"/>`;
      }).join("");
      return `<svg viewBox="0 0 116 52" class="w-28 h-12 shrink-0" aria-hidden="true">${bars}</svg>`;
    }

    function buildSvgDonut(segments, centerTop, centerMain) {
      const total = segments.reduce((s, seg) => s + Math.max(0, Number(seg.value) || 0), 0);
      const cx = 92, cy = 84, r = 56;
      const circ = 2 * Math.PI * r;
      let offset = 0;
      const trackRing = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" class="sjs-donut-track" stroke-width="11"/>`;
      const innerDash = `<circle cx="${cx}" cy="${cy}" r="${r - 13}" fill="none" class="sjs-donut-guide" stroke-width="1.2" stroke-dasharray="2.5 3.5"/>`;
      const arcs = total > 0
        ? segments.filter(s => s.value > 0).map(seg => {
            const frac = seg.value / total;
            const len = Math.max(1, frac * circ - 4);
            const pct = Math.round(frac * 100);
            const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.color}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${len.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"><title>${esc(seg.label)}: ${esc(seg.display || seg.value)} (${pct}%)</title></circle>`;
            offset += frac * circ;
            return el;
          }).join("")
        : "";

      const svg = `<svg viewBox="0 0 184 168" class="w-40 h-36 mx-auto shrink-0" role="img" aria-label="${esc(centerTop)} ${esc(centerMain)}">
        ${trackRing}${innerDash}
        <g transform="rotate(-90 ${cx} ${cy})">${arcs}</g>
        <text x="${cx}" y="${cy - 6}" text-anchor="middle" class="sjs-donut-label" font-size="9" font-weight="800" letter-spacing="0.06em">${esc(centerTop)}</text>
        <text x="${cx}" y="${cy + 14}" text-anchor="middle" class="sjs-donut-value" font-size="16" font-weight="900">${esc(centerMain)}</text>
      </svg>`;

      const rows = `<div class="w-full space-y-2 pt-1">` + segments.map(seg => {
        const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
        return `<div class="uikit-row !py-1.5 !px-2.5">
          <div class="uikit-row-head">
            <span class="flex items-center gap-1.5 font-bold text-slate-700"><span class="w-2 h-2 rounded-full shrink-0" style="background:${seg.color}"></span>${esc(seg.label)}</span>
            <span class="font-extrabold text-slate-900 tabular-nums">${esc(seg.display || seg.value)} <span class="text-slate-400 font-bold">(${pct}%)</span></span>
          </div>
          <div class="uikit-bar-track !h-1.5"><div class="uikit-bar-fill" style="width:${pct}%; background:${seg.color}"></div></div>
        </div>`;
      }).join("") + `</div>`;

      return `${svg}${rows}`;
    }

    // Bar horizontal metode pembayaran (Pembukuan): lebih cepat dibaca daripada donut.
    // Warna tiap metode sama dengan donut lama; bar diurutkan dari porsi terbesar.
    // Metode 0% (mis. Kartu) tetap tampil sebagai baris dengan track kosong.
    function buildPayBarsHtml(segments, centerTop, centerMain) {
      const total = segments.reduce((s, seg) => s + Math.max(0, Number(seg.value) || 0), 0);
      const rows = [...segments].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0)).map(seg => {
        const pct = total > 0 ? Math.round((Number(seg.value) || 0) / total * 100) : 0;
        const empty = (Number(seg.value) || 0) <= 0;
        return `<div class="uikit-row !py-2 !px-2.5${empty ? " opacity-60" : ""}">
          <div class="uikit-row-head">
            <span class="flex items-center gap-1.5 font-bold text-slate-700"><span class="w-2 h-2 rounded-full shrink-0" style="background:${seg.color}"></span>${esc(seg.label)}</span>
            <span class="font-extrabold text-slate-900 tabular-nums">${esc(seg.display || seg.value)} <span class="text-slate-400 font-bold">(${pct}%)</span></span>
          </div>
          <div class="uikit-bar-track !h-2.5"><div class="uikit-bar-fill" style="width:${pct}%; background:${seg.color}"></div></div>
        </div>`;
      }).join("");
      return `<div class="flex flex-wrap items-baseline justify-between gap-2 px-1 pt-1">
        <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">${esc(centerTop)}</span>
        <strong class="text-lg font-black text-slate-900 tabular-nums">${esc(centerMain)}</strong>
      </div>
      <div class="w-full space-y-2 pt-1">${rows}</div>`;
    }

    function buildKledoSpeedometerSvg(pct) {
      const p = Math.max(0, Math.min(100, Number(pct) || 0));
      const cx = 110, cy = 104, rIn = 64, rOut = 80;
      const totalTicks = 34;
      const startDeg = 140;
      const sweepDeg = 260;
      const activeTicks = Math.round((p / 100) * totalTicks);
      const ticks = [];
      for (let i = 0; i < totalTicks; i++) {
        const deg = startDeg + (i / (totalTicks - 1)) * sweepDeg;
        const rad = (deg * Math.PI) / 180;
        const x1 = cx + rIn * Math.cos(rad), y1 = cy + rIn * Math.sin(rad);
        const x2 = cx + rOut * Math.cos(rad), y2 = cy + rOut * Math.sin(rad);
        const active = i < activeTicks;
        const color = active ? (i > totalTicks * 0.78 ? "#eab308" : "#1d4ed8") : "#e2e8f0";
        ticks.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="4.2" stroke-linecap="round"/>`);
      }
      return `<svg viewBox="0 0 220 182" class="w-48 h-40 mx-auto">
        ${ticks.join("")}
        <text x="${cx}" y="${cy - 14}" text-anchor="middle" fill="#94a3b8" font-size="10" font-weight="700">Rasio Laba</text>
        <text x="${cx}" y="${cy + 16}" text-anchor="middle" fill="#0f2557" font-size="30" font-weight="900">${p}%</text>
        <circle cx="${cx}" cy="${cy + 48}" r="14" fill="#1d4ed8"/>
        <text x="${cx}" y="${cy + 52}" text-anchor="middle" fill="#facc15" font-size="11" font-weight="900">%</text>
      </svg>`;
    }

    function buildSemiGaugeSvg(primaryPct, secondaryPct, primaryLabel, secondaryLabel) {
      const cx = 140, cy = 108, r = 74;
      const p1 = Math.max(0, Math.min(100, Number(primaryPct) || 0));
      const p2 = Math.max(0, Math.min(100, Number(secondaryPct) || 0));
      const startDeg = 165, sweepDeg = 210;
      const polar = deg => {
        const rad = (deg * Math.PI) / 180;
        return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
      };
      const arcD = (a0, a1) => {
        const [x1, y1] = polar(a0);
        const [x2, y2] = polar(a1);
        const large = (a1 - a0) > 180 ? 1 : 0;
        return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      };
      const activeEnd = startDeg + Math.max(2, (p1 / 100) * sweepDeg);
      const [kx, ky] = polar(activeEnd);
      return `<svg viewBox="0 0 280 168" class="w-full max-w-[270px] mx-auto">
        <circle cx="${cx}" cy="${cy}" r="${r - 14}" fill="none" stroke="#e2e8f0" stroke-width="1.2" stroke-dasharray="3 4"/>
        <path d="${arcD(startDeg, startDeg + sweepDeg)}" fill="none" stroke="#f1f5f9" stroke-width="9" stroke-linecap="round"/>
        <path d="${arcD(startDeg, activeEnd)}" fill="none" stroke="#1d4ed8" stroke-width="9" stroke-linecap="round"/>
        <circle cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="7.5" fill="#ffffff" stroke="#1d4ed8" stroke-width="3.5"/>
        <text x="${cx}" y="${cy - 10}" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-weight="700">${esc(primaryLabel)}</text>
        <text x="${cx}" y="${cy + 16}" text-anchor="middle" fill="#0f2557" font-size="28" font-weight="900">${p1}%</text>
        <text x="${cx - 64}" y="${cy + 50}" text-anchor="middle" fill="#1d4ed8" font-size="10" font-weight="800">● ${esc(primaryLabel)} ${p1}%</text>
        <text x="${cx + 64}" y="${cy + 50}" text-anchor="middle" fill="#64748b" font-size="10" font-weight="700">● ${esc(secondaryLabel)} ${p2}%</text>
      </svg>`;
    }

    function buildDailySalesChart(items) {
      const days = items.map(({ label, v1, v2 }) => ({
        label,
        omzet: Number(v1) || 0,
        laba: Number(v2) || 0
      }));
      const active = days.filter(day => day.omzet !== 0 || day.laba !== 0);
      if (!active.length) {
        return { markup: `<p class="text-sm text-center py-10 text-slate-500">Belum ada transaksi penjualan pada bulan ini.</p>` };
      }

      const visible = days.slice(days.indexOf(active[0]), days.indexOf(active[active.length - 1]) + 1);
      const values = visible.flatMap(day => [day.omzet, day.laba]);
      const low = Math.min(0, ...values);
      const high = Math.max(0, ...values);
      const roughStep = Math.max(1, (high - low) / 5);
      const magnitude = 10 ** Math.floor(Math.log10(roughStep));
      const tickStep = [1, 2, 2.5, 5, 10].find(n => n * magnitude >= roughStep) * magnitude;
      const firstTick = Math.floor(low / tickStep);
      const lastTick = Math.ceil(high / tickStep);
      const min = firstTick * tickStep;
      const max = lastTick * tickStep;

      const padLeft = 72, padRight = 24, padTop = 16, padBottom = 33;
      const minWidth = Math.max(340, padLeft + padRight + (visible.length - 1) * 32);
      const series = [
        { key: "omzet", label: "Omzet", style: "is-revenue" },
        { key: "laba", label: "Laba penjualan", style: "is-profit" }
      ];

      const drawPlot = width => {
        const height = 246;
        const plotWidth = width - padLeft - padRight;
        const plotHeight = height - padTop - padBottom;
        const xAt = idx => padLeft + plotWidth * (visible.length === 1 ? 0.5 : idx / (visible.length - 1));
        const yAt = value => padTop + (max - value) / (max - min) * plotHeight;
        const formatAxis = value => value < 0 ? `−${shortRpTick(-value)}` : shortRpTick(value);

        const grid = Array.from({ length: lastTick - firstTick + 1 }, (_, idx) => {
          const value = (firstTick + idx) * tickStep;
          const y = yAt(value);
          return `<line class="${value === 0 ? "sjs-daily-zero" : "sjs-daily-grid"}" x1="${padLeft}" x2="${width - padRight}" y1="${y}" y2="${y}"/>
                  <text x="${padLeft - 10}" y="${y + 4}" text-anchor="end">${esc(formatAxis(value))}</text>`;
        }).join("");

        const lines = series.map(({ key, style }) => {
          const points = visible.map((day, idx) => `${xAt(idx)},${yAt(day[key])}`).join(" ");
          return `<polyline class="sjs-daily-line ${style}" points="${points}"/>`;
        }).join("");
        const markers = visible.map((day, idx) => {
          const x = xAt(idx);
          const revenueY = yAt(day.omzet);
          const profitY = yAt(day.laba);
          const tip = `Tanggal ${day.label} · Omzet ${rp(day.omzet)} · Laba penjualan ${rp(day.laba)}`;
          return `<g>
            <title>${esc(tip)}</title>
            <rect x="${x - 14}" y="${padTop}" width="28" height="${plotHeight}" fill="transparent"/>
            <circle class="sjs-daily-point is-revenue" cx="${x}" cy="${revenueY}" r="6"/>
            <rect class="sjs-daily-point is-profit" x="${x - 3}" y="${profitY - 3}" width="6" height="6" rx="1"/>
            <text x="${x}" y="${height - 9}" text-anchor="middle">${esc(day.label)}</text>
          </g>`;
        }).join("");
        return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Diagram garis omzet dan laba penjualan per tanggal">
          ${grid}${lines}${markers}
        </svg>`;
      };

      const rows = visible.map(day => `<tr><th scope="row">${esc(day.label)}</th><td>${esc(rp(day.omzet))}</td><td>${esc(rp(day.laba))}</td></tr>`).join("");

      const markup = `<div class="sjs-daily-legend">
        ${series.map(({ label, style }) => `<span><i class="sjs-daily-key ${style}" aria-hidden="true"></i>${label}</span>`).join("")}
        <span class="sjs-daily-active">${active.length} hari aktif</span>
      </div>
      <div class="sjs-daily-scroll sjs-daily-plot" tabindex="0" role="region" aria-label="Grafik omzet dan laba harian, dapat digulir">
      </div>
      <details class="sjs-daily-details">
        <summary>Lihat angka per tanggal</summary>
        <div class="sjs-daily-scroll">
          <table>
            <thead><tr><th scope="col">Tanggal</th><th scope="col">Omzet</th><th scope="col">Laba penjualan</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </details>`;
      return { markup, minWidth, drawPlot };
    }

    const dailySalesChartObservers = new WeakMap();

    function renderDailySalesChart(container, items) {
      if (!container) return;
      dailySalesChartObservers.get(container)?.disconnect();
      dailySalesChartObservers.delete(container);

      const chart = buildDailySalesChart(items);
      container.innerHTML = chart.markup;
      const plot = container.querySelector(".sjs-daily-plot");
      if (!plot) return;

      let currentWidth = 0;
      const draw = () => {
        const width = Math.max(chart.minWidth, plot.clientWidth);
        if (width !== currentWidth) {
          plot.innerHTML = chart.drawPlot(width);
          currentWidth = width;
        }
      };
      draw();
      if (typeof ResizeObserver !== "function") return;
      const observer = new ResizeObserver(draw);
      observer.observe(plot);
      dailySalesChartObservers.set(container, observer);
    }

    function buildSvgAreaTrend(points) {
      if (!points.length) return "";
      const maxVal = Math.max(100000, ...points.map(p => p.value));
      const W = 580, H = 228, padL = 54, padR = 26, padT = 36, padB = 32;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;
      let peakIdx = 0;
      const coords = points.map((p, i) => {
        const x = padL + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
        const y = padT + plotH - (Math.max(0, p.value) / maxVal) * plotH;
        if (p.value >= points[peakIdx].value) peakIdx = i;
        return { x, y, ...p };
      });
      let linePath = `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
      for (let i = 0; i < coords.length - 1; i++) {
        const c0 = coords[i], c1 = coords[i + 1];
        const mx = ((c0.x + c1.x) / 2).toFixed(1);
        linePath += ` C${mx},${c0.y.toFixed(1)} ${mx},${c1.y.toFixed(1)} ${c1.x.toFixed(1)},${c1.y.toFixed(1)}`;
      }
      const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

      const grids = [0, 0.5, 1].map(f => {
        const y = (padT + plotH * (1 - f)).toFixed(1);
        return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#f1f5f9" stroke-width="1"/>
                <text x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end" fill="#94a3b8" font-size="10" font-weight="700">${esc(shortRpTick(maxVal * f))}</text>`;
      }).join("");

      const peak = coords[peakIdx];
      const peakBar = peak.value > 0
        ? `<rect x="${(peak.x - 8).toFixed(1)}" y="${peak.y.toFixed(1)}" width="16" height="${Math.max(0, padT + plotH - peak.y).toFixed(1)}" rx="8" fill="url(#sjsPeakBarGrad)"/>`
        : "";

      const dots = coords.map((c, idx) => {
        const isPeak = idx === peakIdx && c.value > 0;
        const lblPill = isPeak
          ? `<rect x="${(c.x - 34).toFixed(1)}" y="${Math.max(4, c.y - 29).toFixed(1)}" width="68" height="20" rx="6" fill="#1d4ed8"/><text x="${c.x.toFixed(1)}" y="${Math.max(17, c.y - 16).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="800">${esc(shortRpTick(c.value))}</text>`
          : `<text x="${c.x.toFixed(1)}" y="${(c.y - 11).toFixed(1)}" text-anchor="middle" fill="#64748b" font-size="9.5" font-weight="700">${esc(shortRpTick(c.value))}</text>`;
        return `<g>
          <title>${esc(c.label)}: ${esc(rp(c.value))}</title>
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isPeak ? "6" : "4"}" fill="#ffffff" stroke="${isPeak ? "#1d4ed8" : "#60a5fa"}" stroke-width="${isPeak ? "3" : "2"}"/>
          ${lblPill}
          <text x="${c.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="${isPeak ? "#0f2557" : "#94a3b8"}" font-size="10.5" font-weight="${isPeak ? "900" : "700"}">${esc(c.label)}</text>
        </g>`;
      }).join("");

      return `<svg viewBox="0 0 ${W} ${H}" class="w-full h-56">
        <defs>
          <linearGradient id="sjsAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1d4ed8" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#1d4ed8" stop-opacity="0.01"/>
          </linearGradient>
          <linearGradient id="sjsPeakBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1d4ed8" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="#1d4ed8" stop-opacity="0.03"/>
          </linearGradient>
        </defs>
        ${grids}
        <path d="${areaPath}" fill="url(#sjsAreaGrad)"/>
        ${peakBar}
        <path d="${linePath}" fill="none" stroke="#1d4ed8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        ${dots}
      </svg>`;
    }

    const charts = {};
    function renderSalesCharts(rows) {
      if (!isAdmin) return;
      const titleEl = document.getElementById("salesTrendChartTitle");
      const badgeEl = document.getElementById("badgeSalesTrend");
      if (titleEl) titleEl.textContent = currentViewMode === "day" ? "Produk Paling Untung Hari Ini" : "Produk Paling Untung (Semua Hari)";

      let totalOmzetRows = 0, totalLabaRows = 0, totalPcs = 0;
      const pay = { Cash: 0, QRIS: 0, Kartu: 0, Transfer: 0 };
      const prodMap = new Map();
      for (const tx of rows) {
        totalOmzetRows += Number(tx.totalOmset || 0);
        totalLabaRows += Number(tx.totalProfit || 0);
        const m = tx.paymentMethod || "Cash";
        if (m in pay) pay[m] += Number(tx.totalOmset || 0);
        for (const it of (tx.items || [])) {
          const q = Number(it.qty || 0);
          totalPcs += q;
          const key = cleanDisplayItemName(it.name);
          const cur = prodMap.get(key) || { omset: 0, cost: 0, profit: 0, qty: 0 };
          const itemOmzet = Number(it.subtotal ?? Number(it.price || 0) * q);
          const itemCost = Number(it.cost || 0) * q;
          cur.omset += itemOmzet;
          cur.cost += itemCost;
          cur.profit += (itemOmzet - itemCost);
          cur.qty += q;
          prodMap.set(key, cur);
        }
      }
      const totalModalRows = Math.max(0, totalOmzetRows - totalLabaRows);
      const sProfPct = totalOmzetRows > 0 ? Math.round((totalLabaRows / totalOmzetRows) * 100) : 0;
      const kMb = document.getElementById("kledoMarginBadge");
      const kCb = document.getElementById("kledoCostPctBadge");
      const kSp = document.getElementById("kledoSpeedometerWrap");
      const kSn = document.getElementById("kledoSpeedometerNote");
      // Hitung perbandingan nyata: vs kemarin (mode harian) atau bulan ini vs bulan lalu (mode semua hari)
      let prevOmzet = 0, prevLaba = 0, vsLabel = "vs kemarin";
      let labaVs = "vs kemarin";
      if (currentViewMode === "day" && selectedDateStr) {
        const prevDt = parseLocalDate(selectedDateStr);
        prevDt.setDate(prevDt.getDate() - 1);
        const prevStr = prevDt.getFullYear() + "-" + String(prevDt.getMonth() + 1).padStart(2, "0") + "-" + String(prevDt.getDate()).padStart(2, "0");
        const isTodayRunning = selectedDateStr === todayStr();
        const getWitaHM = iso => {
          try {
            const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Makassar", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
            return parts;
          } catch { return ""; }
        };
        const nowHM = getWitaHM(new Date().toISOString());
        const prevAll = transactions.filter(t => t.date === prevStr);
        const prevRows = isTodayRunning && nowHM
          ? prevAll.filter(t => { const hm = t.createdAt ? getWitaHM(t.createdAt) : ""; return !hm || hm <= nowHM; })
          : prevAll;
        prevOmzet = prevRows.reduce((s, t) => s + Number(t.totalOmset || 0), 0);
        prevLaba = prevRows.reduce((s, t) => s + Number(t.totalProfit || 0), 0);
        const suffix = isTodayRunning && nowHM ? ` s.d. ${nowHM}` : "";
        vsLabel = `vs kemarin${suffix} (${shortRpTick(prevOmzet)})`;
        labaVs = `vs kemarin${suffix} (${shortRpTick(prevLaba)})`;
      } else {
        const curM = todayStr().slice(0, 7);
        const dtM = new Date(Number(curM.slice(0, 4)), Number(curM.slice(5, 7)) - 2, 1);
        const prevM = dtM.getFullYear() + "-" + String(dtM.getMonth() + 1).padStart(2, "0");
        const curRows = transactions.filter(t => String(t.date || "").startsWith(curM + "-"));
        const prevRows = transactions.filter(t => String(t.date || "").startsWith(prevM + "-"));
        const curMOmzet = curRows.reduce((s, t) => s + Number(t.totalOmset || 0), 0);
        const curMLaba = curRows.reduce((s, t) => s + Number(t.totalProfit || 0), 0);
        prevOmzet = prevRows.reduce((s, t) => s + Number(t.totalOmset || 0), 0);
        prevLaba = prevRows.reduce((s, t) => s + Number(t.totalProfit || 0), 0);
        vsLabel = `bln ini vs ${prevM.slice(5)}`;
        totalOmzetRows = currentViewMode === "all" ? totalOmzetRows : curMOmzet;
      }
      const applyTrend = (iconId, pctId, vsId, curVal, prevVal, vsText) => {
        const ic = document.getElementById(iconId);
        const pc = document.getElementById(pctId);
        const vs = document.getElementById(vsId);
        if (vs) vs.textContent = vsText;
        if (prevVal <= 0) {
          if (ic) ic.className = curVal > 0 ? "fa-solid fa-arrow-trend-up text-emerald-600 text-3xl" : "fa-solid fa-minus text-slate-400 text-2xl";
          if (pc) { pc.textContent = curVal > 0 ? "Baru" : "0%"; pc.className = "block text-xs font-extrabold mt-0.5 " + (curVal > 0 ? "text-emerald-600" : "text-slate-500"); }
          return;
        }
        const diffPct = Math.round(((curVal - prevVal) / prevVal) * 100);
        const up = diffPct >= 0;
        if (ic) {
          ic.className = up ? "fa-solid fa-arrow-trend-up text-3xl" : "fa-solid fa-arrow-trend-down text-3xl";
          ic.style.color = up ? "#10b981" : "#ef4444";
        }
        if (pc) {
          pc.textContent = (up ? "+" : "") + diffPct + "%";
          pc.className = "block text-xs font-extrabold mt-0.5";
          pc.style.color = up ? "#10b981" : "#ef4444";
        }
      };
      applyTrend("kledoSalesTrendIcon", "kledoSalesTrendPct", "kledoSalesTrendVs", totalOmzetRows, prevOmzet, vsLabel);
      if (currentViewMode !== "day") labaVs = vsLabel;
      applyTrend("kledoLabaTrendIcon", "kledoMarginBadge", "kledoLabaTrendVs", totalLabaRows, prevLaba, labaVs);
      if (kCb) kCb.textContent = (totalOmzetRows > 0 ? Math.max(0, 100 - sProfPct) : 0) + "%";
      const sCostPct = totalOmzetRows > 0 ? Math.max(0, 100 - sProfPct) : 0;
      if (badgeEl) badgeEl.textContent = `Laba ${rp(totalLabaRows)}`;

      // Pelanggan / Nota Terbesar (pengganti Speedometer duplikat)
      const custWrap = document.getElementById("topCustomersSalesWrap");
      const custNote = document.getElementById("topCustomersSalesNote");
      const custBadge = document.getElementById("badgeTopCustomersSales");
      if (custWrap) {
        const namedMap = new Map();
        for (const tx of rows) {
          const c = String(tx.customer || "").trim();
          if (c && c !== "Pelanggan Umum") {
            const cur = namedMap.get(c) || { total: 0, cnt: 0 };
            cur.total += Number(tx.totalOmset || 0);
            cur.cnt += 1;
            namedMap.set(c, cur);
          }
        }
        if (namedMap.size > 0) {
          const topCust = [...namedMap.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 4);
          if (custBadge) custBadge.textContent = `${topCust.length} Pelanggan`;
          if (custNote) custNote.textContent = "Pembeli tercatat terbesar pada periode ini";
          custWrap.innerHTML = topCust.map(([name, v], i) => `
            <div class="flex items-center justify-between gap-2 text-xs py-1 border-b border-slate-100 last:border-0">
              <span class="font-bold text-slate-800 truncate" title="${esc(name)}">${i + 1}. ${esc(name)} <span class="text-[10px] text-slate-400">(${v.cnt}x)</span></span>
              <strong class="font-extrabold text-blue-900 tabular-nums shrink-0">${esc(shortRpTick(v.total))}</strong>
            </div>`).join("");
        } else if (rows.length > 0) {
          const topTx = rows.slice().sort((a, b) => Number(b.totalOmset || 0) - Number(a.totalOmset || 0)).slice(0, 4);
          if (custBadge) custBadge.textContent = `Top ${topTx.length} Nota`;
          if (custNote) custNote.textContent = "Isi nama pelanggan di Kasir untuk lacak pelanggan terbesar";
          custWrap.innerHTML = topTx.map((tx, i) => `
            <div class="flex items-center justify-between gap-2 text-xs py-1 border-b border-slate-100 last:border-0">
              <span class="font-bold text-slate-700 truncate"><span class="font-mono text-[11px] text-slate-900">${esc(receiptNumber(tx))}</span> · ${esc(paymentMethodLabel(tx.paymentMethod || "Cash"))}</span>
              <strong class="font-extrabold text-blue-900 tabular-nums shrink-0">${esc(shortRpTick(tx.totalOmset))}</strong>
            </div>`).join("");
        } else {
          if (custBadge) custBadge.textContent = "Kosong";
          custWrap.innerHTML = `<p class="text-xs text-slate-400 py-4 text-center">Belum ada transaksi</p>`;
        }
      }

      // 1. Produk Paling Untung & Margin Tertinggi (pengganti Gauge Rasio Laba duplikat)
      const gaugeWrap = document.getElementById("svgSalesGaugeWrap");
      if (gaugeWrap) {
        const topProfitProds = [...prodMap.entries()]
          .map(([name, v]) => ({ name, ...v, marginPct: v.omset > 0 ? Math.round((v.profit / v.omset) * 100) : 0 }))
          .sort((a, b) => b.profit - a.profit || b.marginPct - a.marginPct)
          .slice(0, 8);
        if (!topProfitProds.length) {
          gaugeWrap.innerHTML = `<p class="text-sm text-slate-500 py-8 text-center">Belum ada transaksi pada periode ini.</p>`;
        } else {
          const maxP = Math.max(1, topProfitProds[0].profit);
          gaugeWrap.innerHTML = `
            <table class="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr class="border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                  <th class="py-2 pr-2">Produk</th>
                  <th class="py-2 px-2 text-right">Qty</th>
                  <th class="py-2 px-2 text-right">Omzet</th>
                  <th class="py-2 px-2 text-right">Untung</th>
                  <th class="py-2 pl-2 text-right">Margin</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">${topProfitProds.map((p, idx) => {
                const wPct = Math.max(8, Math.round((Math.max(0, p.profit) / maxP) * 100));
                const mCls = p.marginPct >= 30 ? "sjs-status is-good" : p.marginPct >= 15 ? "sjs-status" : "sjs-status is-warning";
                return `<tr>
                  <td class="py-2 pr-2">
                    <span class="font-bold text-slate-900 block leading-snug">${idx + 1}. ${esc(p.name)}</span>
                    <div class="w-full h-1.5 rounded-full bg-slate-100 mt-1 overflow-hidden"><div style="width:${wPct}%;background:${idx === 0 ? "#065F46" : idx === 1 ? "#059669" : "#D97706"}" class="h-full rounded-full"></div></div>
                  </td>
                  <td class="py-2 px-2 text-right tabular-nums text-slate-600 whitespace-nowrap">${p.qty} pcs</td>
                  <td class="py-2 px-2 text-right tabular-nums text-slate-600 whitespace-nowrap">${esc(shortRpTick(p.omset))}</td>
                  <td class="py-2 px-2 text-right tabular-nums font-extrabold text-emerald-700 whitespace-nowrap">${rp(p.profit)}</td>
                  <td class="py-2 pl-2 text-right whitespace-nowrap"><span class="inline-block px-2 py-0.5 rounded-full text-[11px] font-extrabold ${mCls}">${p.marginPct}%</span></td>
                </tr>`;
              }).join("")}</tbody>
            </table>`;
        }
      }

      // 2. Bento Pastel Hero Card in Penjualan
      const heroCard = document.getElementById("bentoSalesHeroCard");
      if (heroCard) {
        const avgBasket = rows.length > 0 ? Math.round(totalOmzetRows / rows.length) : 0;
        const avgPcs = rows.length > 0 ? (totalPcs / rows.length).toFixed(1).replace(".", ",") : "0";
        const pcsPerTx = rows.map(tx => (tx.items || []).reduce((s, it) => s + Number(it.qty || 0), 0)).sort((a, b) => a - b);
        const midIdx = Math.floor(pcsPerTx.length / 2);
        const medPcs = pcsPerTx.length ? (pcsPerTx.length % 2 ? pcsPerTx[midIdx] : (pcsPerTx[midIdx - 1] + pcsPerTx[midIdx]) / 2) : 0;
        const maxTxPcs = pcsPerTx.length ? pcsPerTx[pcsPerTx.length - 1] : 0;
        const pcsLabel = (pcsPerTx.length >= 3 && medPcs > 0 && maxTxPcs >= medPcs * 3)
          ? `${avgPcs} pcs/nota (median ${String(medPcs).replace(".", ",")})`
          : `${avgPcs} pcs/nota`;
        const hours = Array.from({ length: 14 }, (_, i) => ({
          h: i + 8,
          label: String(i + 8).padStart(2, "0"),
          val: 0,
          cnt: 0
        }));
        for (const tx of rows) {
          let h = 12;
          if (tx.createdAt) {
            try {
              h = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Makassar", hour: "2-digit", hour12: false }).format(new Date(tx.createdAt))) % 24;
            } catch {}
          }
          const clamped = Math.max(8, Math.min(21, h));
          hours[clamped - 8].val += Number(tx.totalOmset || 0);
          hours[clamped - 8].cnt += 1;
        }
        const byOmset = hourlyChartMetric !== "nota";
        const topRevHours = hours.filter(x => x.val > 0).slice().sort((a, b) => b.val - a.val || b.cnt - a.cnt);
        const maxCnt = Math.max(0, ...hours.map(x => x.cnt));
        const maxVal = Math.max(0, ...hours.map(x => x.val));
        const tiedTopCnt = hours.filter(x => x.cnt === maxCnt && maxCnt > 0);
        const hasDominantCnt = maxCnt >= 2 && tiedTopCnt.length === 1;
        const peakHr = byOmset
          ? (topRevHours.length ? topRevHours[0] : null)
          : (hasDominantCnt ? tiedTopCnt[0] : null);
        const mxMetric = Math.max(1, byOmset ? maxVal : maxCnt);
        const peakNote = maxCnt === 0
          ? "Belum ada transaksi"
          : byOmset
            ? `Omzet tertinggi: ${peakHr.label}.00 WITA (${shortRpTick(peakHr.val)})`
            : hasDominantCnt
              ? `Paling ramai: ${peakHr.label}.00 WITA (${peakHr.cnt} nota)`
              : "Belum ada jam dominan (seri)";
        const chartHtml = `<div class="grid gap-1 pt-2.5" style="grid-template-columns:repeat(14,minmax(0,1fr))">` + hours.map(x => {
          const curM = byOmset ? x.val : x.cnt;
          const pct = curM > 0 ? Math.max(18, Math.round((curM / mxMetric) * 100)) : 0;
          const isPeak = Boolean(peakHr && x.h === peakHr.h);
          const fill = isPeak ? "#8dc3ff" : (curM > 0 ? (byOmset ? "#eab308" : "#1d4ed8") : "transparent");
          const topLbl = curM > 0 ? (byOmset ? shortRpTick(x.val).replace("Rp ", "").replace(" rb", "k").replace(" jt", "jt") : String(x.cnt)) : "";
          return `<div class="flex flex-col items-center gap-0.5" title="Jam ${x.label}.00–${x.label}.59 WITA: ${rp(x.val)} (${x.cnt} nota)">
            <span class="text-[8.5px] font-extrabold ${isPeak ? "text-blue-900" : "text-slate-400"} tabular-nums truncate max-w-full">${esc(topLbl)}</span>
            <div class="w-full h-14 rounded-md bg-slate-100 flex items-end p-[2px] overflow-hidden">
              <div class="w-full rounded-[4px]" style="height:${pct}%; background:${fill}"></div>
            </div>
            <span class="text-[9px] font-bold ${isPeak ? "text-teal-900" : "text-slate-500"} tabular-nums">${x.label}</span>
          </div>`;
        }).join("") + `</div>`;
        const top3RevHtml = topRevHours.length
          ? `<div class="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span class="font-extrabold text-slate-500">Top Jam Omzet:</span>
              ${topRevHours.slice(0, 3).map((x, idx) => `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-extrabold ${idx === 0 ? "bg-blue-900 text-white" : "bg-amber-50 text-amber-900 border border-amber-200"}">${x.label}:00 · ${esc(shortRpTick(x.val))}</span>`).join("")}
            </div>`
          : "";
        heroCard.innerHTML = `
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="text-xs font-extrabold uppercase tracking-wider text-blue-900">Jam Paling Menghasilkan (08–21 WITA)</span>
              <p class="text-2xl font-black text-slate-950 tracking-tight mt-1 tabular-nums">${rp(avgBasket)} <span class="text-xs font-bold text-slate-500">/ nota</span></p>
              <span class="text-[11px] font-bold text-slate-600">${pcsLabel} · ${peakNote}</span>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-hour-metric="omset" class="px-2 py-1 rounded-full text-[10px] font-extrabold border ${byOmset ? "bg-emerald-800 text-white border-emerald-800" : "bg-white text-slate-600 border-slate-200"}">Omzet</button>
              <button type="button" data-hour-metric="nota" class="px-2 py-1 rounded-full text-[10px] font-extrabold border ${!byOmset ? "bg-emerald-800 text-white border-emerald-800" : "bg-white text-slate-600 border-slate-200"}">Nota</button>
            </div>
          </div>
          ${chartHtml}${top3RevHtml}`;
        heroCard.querySelectorAll("[data-hour-metric]").forEach(btn => {
          btn.addEventListener("click", () => {
            hourlyChartMetric = btn.dataset.hourMetric === "nota" ? "nota" : "omset";
            localStorage.setItem("sjs-hourly-metric", hourlyChartMetric);
            renderSalesCharts(rows);
          });
        });
      }

      // 3. Ring Donut Cara Bayar with Floating % Pills
      const payWrap = document.getElementById("svgSalesPayDonutWrap");
      if (payWrap) {
        payWrap.innerHTML = buildSvgDonut([
          { label: "Tunai", value: pay.Cash, color: "#1d4ed8", display: rp(pay.Cash) },
          { label: "QRIS", value: pay.QRIS, color: "#8b5cf6", display: rp(pay.QRIS) },
          { label: "Kartu", value: pay.Kartu, color: "#facc15", display: rp(pay.Kartu) },
          { label: "Transfer", value: pay.Transfer, color: "#a78bfa", display: rp(pay.Transfer) }
        ], "OMZET", shortRpTick(totalOmzetRows));
      }

      // 4. Update Sales Ratio Card
      const sCostEl = document.getElementById("salesSegCost");
      const sProfEl = document.getElementById("salesSegProfit");
      if (sCostEl) sCostEl.style.width = sCostPct + "%";
      if (sProfEl) sProfEl.style.width = sProfPct + "%";
      const sHead = document.getElementById("salesRatioHeadline");
      if (sHead) sHead.textContent = totalOmzetRows > 0 ? `Dari ${rp(totalOmzetRows)} omzet, ${sProfPct}% adalah laba` : "Belum ada transaksi";
      const sLC = document.getElementById("salesLegendCost");
      const sLP = document.getElementById("salesLegendProfit");
      if (sLC) sLC.textContent = `${rp(totalModalRows)} (${sCostPct}%)`;
      if (sLP) sLP.textContent = `${rp(totalLabaRows)} (${sProfPct}%)`;

      // 5. Top 5 Barang Terlaris (Pilih Urut Qty atau Omzet + Chips & Bars konsisten)
      const byQty = topProductsSortMode !== "omset";
      const top5 = [...prodMap.entries()]
        .sort((a, b) => byQty ? (b[1].qty - a[1].qty || b[1].omset - a[1].omset) : (b[1].omset - a[1].omset || b[1].qty - a[1].qty))
        .slice(0, 5);
      const topBadge = document.getElementById("badgeTopProducts");
      if (topBadge) topBadge.textContent = top5.length ? `${top5.length} Terlaris (${byQty ? "Qty" : "Omzet"})` : "Kosong";
      const topWrap = document.getElementById("svgTopProductsWrap");
      if (topWrap) {
        const sortToggle = `<div class="flex items-center justify-end gap-1.5 pb-2">
          <button type="button" data-top-prod-sort="qty" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${byQty ? "bg-blue-700 text-white border-blue-700" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"}">Urut Qty</button>
          <button type="button" data-top-prod-sort="omset" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${!byQty ? "bg-blue-700 text-white border-blue-700" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"}">Urut Omzet</button>
        </div>`;
        if (!top5.length) {
          topWrap.innerHTML = `<p class="text-sm text-slate-500 py-8 text-center">Belum ada transaksi pada periode ini.</p>`;
        } else {
          const maxTop = byQty ? (top5[0]?.[1]?.qty || 1) : (top5[0]?.[1]?.omset || 1);
          const chips = top5.map(([n, v]) =>
            `<span class="bento-trending-chip"><span class="truncate max-w-[160px]">${esc(n)}</span><span class="bento-trending-badge">${v.qty}x</span></span>`
          ).join("");
          const bars = buildUiKitProgressRows(top5.map(([name, v], idx) => ({
            label: `${idx + 1}. ${name}`,
            val: byQty ? v.qty : v.omset,
            display: byQty ? `${v.qty} pcs · ${rp(v.omset)}` : `${rp(v.omset)} · ${v.qty} pcs`,
            color: idx === 0 ? "#0f2557" : idx === 1 ? "#1d4ed8" : idx === 2 ? "#3b82f6" : "#eab308"
          })), maxTop);
          topWrap.innerHTML = `${sortToggle}<div class="flex flex-wrap gap-2 pb-1">${chips}</div>${bars}`;
          topWrap.querySelectorAll("[data-top-prod-sort]").forEach(btn => {
            btn.addEventListener("click", () => {
              topProductsSortMode = btn.dataset.topProdSort === "omset" ? "omset" : "qty";
              localStorage.setItem("sjs-top-prod-sort", topProductsSortMode);
              renderSalesCharts(rows);
            });
          });
        }
      }
    }

    function buildWaterfallValueSvg(modalVal, labaVal, jualVal) {
      const mx = Math.max(1000, jualVal, modalVal + labaVal);
      const W = 280, H = 132, padT = 22, padB = 24, plotH = H - padT - padB;
      const hModal = Math.max(8, (modalVal / mx) * plotH);
      const hLaba = Math.max(6, (labaVal / mx) * plotH);
      const hJual = Math.max(10, (jualVal / mx) * plotH);
      const yModal = padT + plotH - hModal;
      const yLaba = Math.max(padT, yModal - hLaba);
      const yJual = padT + plotH - hJual;
      return `<svg viewBox="0 0 ${W} ${H}" class="w-full h-32 mt-2">
        <line x1="20" y1="${padT + plotH}" x2="${W - 20}" y2="${padT + plotH}" stroke="#e2e8f0" stroke-width="1"/>
        <line x1="68" y1="${yModal.toFixed(1)}" x2="112" y2="${yModal.toFixed(1)}" stroke="#94a3b8" stroke-dasharray="3 2" stroke-width="1.2"/>
        <line x1="168" y1="${yLaba.toFixed(1)}" x2="212" y2="${yLaba.toFixed(1)}" stroke="#94a3b8" stroke-dasharray="3 2" stroke-width="1.2"/>

        <rect x="28" y="${yModal.toFixed(1)}" width="44" height="${hModal.toFixed(1)}" rx="6" fill="#64748b"/>
        <text x="50" y="${Math.max(12, yModal - 6).toFixed(1)}" text-anchor="middle" fill="#334155" font-size="9.5" font-weight="800">${esc(shortRpTick(modalVal))}</text>
        <text x="50" y="${H - 7}" text-anchor="middle" fill="#64748b" font-size="9.5" font-weight="800">Modal</text>

        <rect x="118" y="${yLaba.toFixed(1)}" width="44" height="${hLaba.toFixed(1)}" rx="6" fill="#F5B700"/>
        <text x="140" y="${Math.max(12, yLaba - 6).toFixed(1)}" text-anchor="middle" fill="#b45309" font-size="9.5" font-weight="900">+${esc(shortRpTick(labaVal))}</text>
        <text x="140" y="${H - 7}" text-anchor="middle" fill="#b45309" font-size="9.5" font-weight="800">Est. Laba</text>

        <rect x="208" y="${yJual.toFixed(1)}" width="44" height="${hJual.toFixed(1)}" rx="6" fill="#1d4ed8"/>
        <text x="230" y="${Math.max(12, yJual - 6).toFixed(1)}" text-anchor="middle" fill="#0f2557" font-size="9.5" font-weight="900">${esc(shortRpTick(jualVal))}</text>
        <text x="230" y="${H - 7}" text-anchor="middle" fill="#0f2557" font-size="9.5" font-weight="800">Potensi Jual</text>
      </svg>`;
    }

    function renderQrActivityChart() {
      const wrap = document.getElementById("svgQrActivityWrap");
      const badge = document.getElementById("badgeQrTodayCount");
      if (!wrap) return;
      let log = {};
      try { log = JSON.parse(localStorage.getItem(QR_ACTIVITY_KEY) || "{}"); } catch {}
      const days = Array.from({ length: 7 }, (_, i) => {
        const dt = new Date();
        dt.setDate(dt.getDate() - (6 - i));
        const ds = dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
        const rec = log[ds] || { ok: 0, fail: 0, in: 0, out: 0 };
        const total = (rec.ok || 0) + (rec.fail || 0);
        return { ds, label: ds.slice(8, 10) + "/" + ds.slice(5, 7), value: total, ...rec };
      });
      const todayRec = days[days.length - 1];
      if (badge) badge.textContent = `${todayRec.value} Scan Hari Ini`;
      const maxVal = Math.max(5, ...days.map(d => d.value));
      const W = 340, H = 148, padL = 28, padR = 14, padT = 22, padB = 26;
      const plotW = W - padL - padR, plotH = H - padT - padB;
      const coords = days.map((d, i) => ({
        x: padL + (i / (days.length - 1)) * plotW,
        y: padT + plotH - (d.value / maxVal) * plotH,
        ...d
      }));
      let linePath = `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
      for (let i = 0; i < coords.length - 1; i++) {
        const c0 = coords[i], c1 = coords[i + 1];
        const mx = ((c0.x + c1.x) / 2).toFixed(1);
        linePath += ` C${mx},${c0.y.toFixed(1)} ${mx},${c1.y.toFixed(1)} ${c1.x.toFixed(1)},${c1.y.toFixed(1)}`;
      }
      const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;
      const grids = [0, 0.5, 1].map(f => {
        const y = (padT + plotH * (1 - f)).toFixed(1);
        return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#f1f5f9" stroke-width="1"/>
                <text x="${padL - 5}" y="${Number(y) + 3.5}" text-anchor="end" fill="#94a3b8" font-size="9" font-weight="700">${Math.round(maxVal * f)}</text>`;
      }).join("");
      const dots = coords.map(c => `<g><title>${esc(c.label)}: ${c.value} scan (${c.ok} berhasil, ${c.fail} gagal)</title>
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.2"/>
        <text x="${c.x.toFixed(1)}" y="${(c.y - 8).toFixed(1)}" text-anchor="middle" fill="#0f2557" font-size="9" font-weight="800">${c.value}</text>
        <text x="${c.x.toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="#64748b" font-size="9" font-weight="700">${esc(c.label)}</text>
      </g>`).join("");
      const svg = `<svg viewBox="0 0 ${W} ${H}" class="w-full h-36">
        <defs><linearGradient id="qrLineGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1d4ed8" stop-opacity="0.22"/><stop offset="100%" stop-color="#1d4ed8" stop-opacity="0.01"/></linearGradient></defs>
        ${grids}<path d="${areaPath}" fill="url(#qrLineGrad)"/><path d="${linePath}" fill="none" stroke="#1d4ed8" stroke-width="2.5" stroke-linecap="round"/>${dots}
      </svg>`;
      wrap.innerHTML = `${svg}
        <div class="grid grid-cols-2 gap-2 text-xs">
          <div class="uikit-row !py-1.5 !px-2.5"><div class="uikit-row-head"><span class="uikit-row-label">Scan Berhasil</span><span class="uikit-row-val text-emerald-700">${todayRec.ok}x</span></div></div>
          <div class="uikit-row !py-1.5 !px-2.5"><div class="uikit-row-head"><span class="uikit-row-label">Scan Gagal</span><span class="uikit-row-val text-rose-700">${todayRec.fail}x</span></div></div>
          <div class="uikit-row !py-1.5 !px-2.5"><div class="uikit-row-head"><span class="uikit-row-label">Barang Masuk</span><span class="uikit-row-val text-blue-700">${todayRec.in}x</span></div></div>
          <div class="uikit-row !py-1.5 !px-2.5"><div class="uikit-row-head"><span class="uikit-row-label">Barang Keluar</span><span class="uikit-row-val text-amber-700">${todayRec.out}x</span></div></div>
        </div>`;
    }

    function formatStockAlertTitle(it, allItems = []) {
      const base = String(it?.name || "Barang").trim();
      const lower = base.toLocaleLowerCase("id");
      const parts = [it?.color, it?.size].map(v => String(v || "").trim()).filter(v => v && !/^standar$/i.test(v));
      const missingParts = parts.filter(p => !lower.endsWith(" " + p.toLocaleLowerCase("id")));
      const dupNameCount = allItems.filter(x => String(x.name || "").trim().toLocaleLowerCase("id") === lower).length;
      if (missingParts.length) return `${base} (${missingParts.join(" · ")})`;
      if (dupNameCount > 1 && it?.code) return `${base} [${it.code}]`;
      return base;
    }

    function computeStoreAndItemHistory(active) {
      const today = todayStr();
      const todayMs = parseLocalDate(today).getTime();
      let earliestStoreDate = "";
      const noteDate = ds => {
        const s = String(ds || "").slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(s) && s <= today && (!earliestStoreDate || s < earliestStoreDate)) {
          earliestStoreDate = s;
        }
      };
      const itemFirstDate = new Map();
      const noteItemDate = (id, ds) => {
        if (!id) return;
        const s = String(ds || "").slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s > today) return;
        const prev = itemFirstDate.get(id);
        if (!prev || s < prev) itemFirstDate.set(id, s);
      };
      for (const tx of transactions) {
        noteDate(tx.date);
        for (const it of (tx.items || [])) {
          const pid = it.inventoryId || it.productId;
          noteItemDate(pid, tx.date);
        }
      }
      for (const p of purchases) {
        noteDate(p.date);
        noteItemDate(p.inventoryId, p.date);
      }
      for (const it of active) {
        for (const ed of (Array.isArray(it.stockEdits) ? it.stockEdits : [])) {
          noteDate(ed.date || ed.createdAt);
          noteItemDate(it.id, ed.date || ed.createdAt);
        }
        if (it.updatedAt) noteItemDate(it.id, it.updatedAt);
      }
      const daysBetween = ds => ds ? Math.max(1, Math.floor((todayMs - parseLocalDate(ds).getTime()) / 86400000) + 1) : 0;
      const storeHistoryDays = daysBetween(earliestStoreDate);
      const getItemTrackedDays = it => {
        const d = itemFirstDate.get(it.id) || earliestStoreDate;
        return daysBetween(d);
      };
      return { earliestStoreDate, storeHistoryDays, getItemTrackedDays };
    }

    function renderInventoryCharts() {
      if (!isAdmin) return;
      const active = activeInventory();
      const { earliestStoreDate, storeHistoryDays, getItemTrackedDays } = computeStoreAndItemHistory(active);
      const catStats = {
        "Badminton": { cost: 0, sell: 0, profit: 0, ok: 0, low: 0, out: 0 },
        "Bola": { cost: 0, sell: 0, profit: 0, ok: 0, low: 0, out: 0 },
        "Sepatu": { cost: 0, sell: 0, profit: 0, ok: 0, low: 0, out: 0 },
        "Jersey": { cost: 0, sell: 0, profit: 0, ok: 0, low: 0, out: 0 },
        "Gitar & Aksesori": { cost: 0, sell: 0, profit: 0, ok: 0, low: 0, out: 0 },
        "Catur": { cost: 0, sell: 0, profit: 0, ok: 0, low: 0, out: 0 },
        "Aksesori": { cost: 0, sell: 0, profit: 0, ok: 0, low: 0, out: 0 }
      };
      let okCount = 0, lowCount = 0, outCount = 0, totalCost = 0;
      const urgentItems = [];
      for (const item of active) {
        const st = Math.max(0, Number(item.stock || 0));
        const valCost = st * Number(item.cost || 0);
        const valSell = st * Number(item.price || 0);
        totalCost += valCost;
        const mapKey = detectProductCategoryLabel(item).label;
        if (!catStats[mapKey]) catStats[mapKey] = { cost: 0, sell: 0, profit: 0, ok: 0, low: 0, out: 0 };
        catStats[mapKey].cost += valCost;
        catStats[mapKey].sell += valSell;
        catStats[mapKey].profit += Math.max(0, valSell - valCost);
        if (st <= 0) { outCount++; catStats[mapKey].out++; urgentItems.push(item); }
        else if (st < LOW_STOCK_LIMIT) { lowCount++; catStats[mapKey].low++; urgentItems.push(item); }
        else { okCount++; catStats[mapKey].ok++; }
      }
      const catBadge = document.getElementById("badgeStockCatTotal");
      if (catBadge) catBadge.textContent = `Modal ${shortRpTick(totalCost)}`;

      // Panel Prioritas Hari Ini (tanpa hitungan dobel: lowCount = 1..4 pcs, outCount = 0 pcs)
      const prioListEl = document.getElementById("todayPrioSummaryList");
      const prioBtnsEl = document.getElementById("todayPrioActionBtns");
      const prioTotEl = document.getElementById("todayPrioTotalBadge");
      if (prioListEl && prioBtnsEl) {
        const since30Prio = shiftDate(todayStr(), -29);
        const moved30IdsP = new Set(), moved30NamesP = new Set();
        for (const tx of transactions) {
          if (tx.date >= since30Prio) {
            for (const it of (tx.items || [])) {
              const pid = it.inventoryId || it.productId;
              if (pid) moved30IdsP.add(pid);
              if (it.name) moved30NamesP.add(cleanDisplayItemName(it.name).toLocaleLowerCase("id"));
            }
          }
        }
        const slowMovingList = storeHistoryDays >= 30
          ? active.filter(it => Number(it.stock || 0) >= 1 && getItemTrackedDays(it) >= 30 && !moved30IdsP.has(it.id) && !moved30NamesP.has(String(it.name || "").trim().toLocaleLowerCase("id")))
          : [];
        const highMarginCount = urgentItems.filter(it => (Number(it.price || 0) - Number(it.cost || 0)) > 0).length;
        if (prioTotEl) prioTotEl.textContent = `${lowCount + outCount} stok menipis & habis`;

        const chips = [
          `<span style="background:rgba(251,146,60,0.2);border:1px solid rgba(251,146,60,0.6);color:#FDE68A" class="px-3 py-1.5 rounded-xl">⚠ ${lowCount} menipis (stok 1–4)</span>`,
          `<span style="background:rgba(239,68,68,0.2);border:1px solid rgba(252,165,165,0.55);color:#FECACA" class="px-3 py-1.5 rounded-xl">⛔ ${outCount} habis (stok 0)</span>`,
          `<span style="background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.32);color:#FEF3C7" class="px-3 py-1.5 rounded-xl">💎 ${highMarginCount} produk margin tinggi perlu restok</span>`
        ];
        if (storeHistoryDays >= 30) {
          chips.push(`<span style="background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.28);color:#E2E8F0" class="px-3 py-1.5 rounded-xl">⏳ ${slowMovingList.length} barang slow moving (30 hari)</span>`);
        }
        prioListEl.innerHTML = chips.join("");

        const firstCritical = urgentItems.slice().sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0))[0];
        const firstSlow = slowMovingList[0];
        prioBtnsEl.innerHTML = `
          <button type="button" id="btnPrioRestockCritical" class="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5"><i class="fa-solid fa-cart-plus" aria-hidden="true"></i> Restok Barang Kritis (${outCount})</button>
          <button type="button" id="btnPrioPrintQr" class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-extrabold text-xs inline-flex items-center gap-1.5"><i class="fa-solid fa-qrcode text-amber-400" aria-hidden="true"></i> Cetak QR</button>
          ${slowMovingList.length > 0 ? `<button type="button" id="btnPrioPromoSlow" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs inline-flex items-center gap-1.5"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Promo Slow Moving (${slowMovingList.length})</button>` : ""}
        `;
        document.getElementById("btnPrioRestockCritical")?.addEventListener("click", () => {
          openRestockFor(firstCritical?.id || "");
        });
        document.getElementById("btnPrioPrintQr")?.addEventListener("click", () => {
          if (firstCritical?.id) openProductQrModal(firstCritical.id);
          else document.getElementById("inventoryTableBody")?.scrollIntoView({ behavior: "smooth" });
        });
        document.getElementById("btnPrioPromoSlow")?.addEventListener("click", () => {
          if (firstSlow?.id) {
            const btnWa = document.querySelector(`[data-share-wa="${CSS.escape(firstSlow.id)}"]`);
            if (btnWa) btnWa.click();
            else document.getElementById("listSlowMovingWrap")?.scrollIntoView({ behavior: "smooth" });
          } else {
            document.getElementById("listSlowMovingWrap")?.scrollIntoView({ behavior: "smooth" });
          }
        });
      }

      // Baris 2 Kiri: Status Stok per Kategori (Stacked Bar: Aman / Menipis / Habis + Modal)
      const okPct = active.length > 0 ? Math.round((okCount / active.length) * 100) : 0;
      const catWrap = document.getElementById("svgStockCatWrap");
      if (catWrap) {
        const sortedCats = Object.entries(catStats).sort((a, b) => (b[1].out + b[1].low) - (a[1].out + a[1].low) || b[1].cost - a[1].cost);
        catWrap.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2 pb-1">
            <span class="text-xs font-bold text-slate-500">Diurutkan dari kategori yang paling butuh perhatian restok</span>
            <div class="flex items-center gap-3 text-[11px] font-bold text-slate-600">
              <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-[#0D423F]"></span>Aman (stok &ge;5)</span>
              <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-[#D97706]"></span>Menipis (stok 1–4)</span>
              <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-[#BE123C]"></span>Habis (stok 0)</span>
            </div>
          </div>
          ${sortedCats.map(([k, v]) => {
            const tot = Math.max(1, v.ok + v.low + v.out);
            const wOk = (v.ok / tot) * 100;
            const wLow = (v.low / tot) * 100;
            const wOut = (v.out / tot) * 100;
            return `<div class="uikit-row">
              <div class="uikit-row-head">
                <span class="uikit-row-label">${esc(k)} <span class="text-slate-400 font-semibold">· Modal ${shortRpTick(v.cost)}</span></span>
                <span class="text-xs font-extrabold text-slate-800 tabular-nums shrink-0">${v.ok} aman · <span class="text-amber-700">${v.low} menipis</span> · <span class="text-rose-700">${v.out} habis</span></span>
              </div>
              <div class="w-full h-3.5 rounded-full bg-slate-200 overflow-hidden flex gap-px">
                ${v.ok > 0 ? `<div style="flex:${v.ok} 0 0%;min-width:6px;background:#0D423F" title="${v.ok} aman (${Math.round(wOk)}%)"></div>` : ""}
                ${v.low > 0 ? `<div style="flex:${v.low} 0 0%;min-width:6px;background:#D97706" title="${v.low} menipis (${Math.round(wLow)}%)"></div>` : ""}
                ${v.out > 0 ? `<div style="flex:${v.out} 0 0%;min-width:6px;background:#BE123C" title="${v.out} habis (${Math.round(wOut)}%)"></div>` : ""}
              </div>
            </div>`;
          }).join("")}`;
      }

      // Baris 2 Kanan: Donut Kesehatan Stok
      const healthWrap = document.getElementById("svgStockHealthWrap");
      if (healthWrap) {
        healthWrap.innerHTML = buildSvgDonut([
          { label: "Stok Aman (≥5)", value: okCount, color: "#0D423F", display: `${okCount} item` },
          { label: "Menipis (1–4)", value: lowCount, color: "#D97706", display: `${lowCount} item` },
          { label: "Habis (stok 0)", value: outCount, color: "#BE123C", display: `${outCount} item` }
        ], "AMAN", `${okPct}%`);
      }

      // Baris 3 Kiri: Top 10 Barang Menipis dengan tombol + Tambah stok & Cetak QR
      const prioBadge = document.getElementById("badgeStockPriority");
      if (prioBadge) prioBadge.textContent = `${urgentItems.length} Barang`;
      const prioWrap = document.getElementById("tableStockPriorityWrap");
      if (prioWrap) {
        const since30 = shiftDate(todayStr(), -29);
        const sold30Map = new Map();
        for (const tx of transactions) {
          if (tx.date >= since30) {
            for (const it of (tx.items || [])) {
              const pid = it.inventoryId || it.productId;
              if (pid) sold30Map.set(pid, (sold30Map.get(pid) || 0) + Number(it.qty || 0));
              const cname = cleanDisplayItemName(it.name);
              if (cname) sold30Map.set(cname, (sold30Map.get(cname) || 0) + Number(it.qty || 0));
            }
          }
        }
        const top10Urgent = urgentItems
          .slice()
          .sort((a, b) => {
            const stDiff = Number(a.stock || 0) - Number(b.stock || 0);
            if (stDiff !== 0) return stDiff;
            const soldA = sold30Map.get(a.id) || sold30Map.get(a.name) || 0;
            const soldB = sold30Map.get(b.id) || sold30Map.get(b.name) || 0;
            if (soldB !== soldA) return soldB - soldA;
            const profA = Math.max(0, Number(a.price || 0) - Number(a.cost || 0));
            const profB = Math.max(0, Number(b.price || 0) - Number(b.cost || 0));
            if (profB !== profA) return profB - profA;
            return String(a.name || "").localeCompare(String(b.name || ""), "id");
          })
          .slice(0, 10);
        if (!top10Urgent.length) {
          prioWrap.innerHTML = `<p class="text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-6 text-center">Semua barang aktif stoknya aman (&ge; ${LOW_STOCK_LIMIT} pcs).</p>`;
        } else {
          prioWrap.innerHTML = `<table class="w-full text-left border-collapse text-xs sm:text-sm">
            <thead><tr class="border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500"><th class="py-2 pr-2">No &amp; Nama Barang</th><th class="py-2 px-2 text-center">Sisa</th><th class="py-2 pl-2 text-right">Aksi Cepat</th></tr></thead>
            <tbody class="divide-y divide-slate-100">${top10Urgent.map((it, idx) => {
              const st = Math.max(0, Number(it.stock || 0));
              const eid = esc(it.id);
              const badgeCls = st <= 0 ? "bg-rose-100 text-rose-800" : "sjs-status is-warning";
              return `<tr>
                <td class="py-2 pr-2"><strong class="text-slate-900 block leading-snug">${idx + 1}. ${esc(formatStockAlertTitle(it, active))}</strong><span class="text-[11px] font-mono text-blue-700">${esc(it.code || "-")}</span></td>
                <td class="py-2 px-2 text-center whitespace-nowrap"><span class="px-2 py-0.5 rounded-full text-xs font-extrabold ${badgeCls}">${st === 0 ? "Habis" : st + " pcs"}</span></td>
                <td class="py-2 pl-2 text-right whitespace-nowrap">
                  <div class="inline-flex items-center gap-1.5">
                    ${isAdmin ? `<button type="button" data-quick-in="${eid}" class="px-2.5 py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-extrabold text-xs">+ Tambah stok</button>
                    <button type="button" data-qr-item="${eid}" class="sjs-quick-print px-2.5 py-1.5 rounded-lg font-extrabold text-xs"><i class="fa-solid fa-qrcode mr-1" aria-hidden="true"></i>Cetak QR</button>` : ""}
                  </div>
                </td>
              </tr>`;
            }).join("")}</tbody>
          </table>`;
        }
      }

      // Baris 3 Kanan: Barang Untung Besar yang Menipis/Habis
      const highMarginLow = urgentItems
        .map(it => ({ item: it, unitProfit: Math.max(0, Number(it.price || 0) - Number(it.cost || 0)) }))
        .filter(x => x.unitProfit > 0)
        .sort((a, b) => b.unitProfit - a.unitProfit)
        .slice(0, 6);
      const hmBadge = document.getElementById("badgeHighMarginLow");
      if (hmBadge) hmBadge.textContent = highMarginLow.length ? `${highMarginLow.length} Prioritas` : "Aman";
      const hmWrap = document.getElementById("listHighMarginLowWrap");
      if (hmWrap) {
        if (!highMarginLow.length) {
          hmWrap.innerHTML = `<p class="text-sm text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-4 text-center">Tidak ada barang margin tinggi yang menipis.</p>`;
        } else {
          const maxP = highMarginLow[0].unitProfit || 1;
          hmWrap.innerHTML = highMarginLow.map(({ item: it, unitProfit }) => {
            const st = Math.max(0, Number(it.stock || 0));
            const pct = Math.max(10, Math.round((unitProfit / maxP) * 100));
            return `<div class="uikit-row !py-2 !px-2.5">
              <div class="uikit-row-head">
                <span class="uikit-row-label">${esc(it.name)}</span>
                <span class="text-xs font-extrabold text-blue-900 shrink-0 tabular-nums">+${rp(unitProfit)}/pcs</span>
              </div>
              <div class="flex items-center justify-between gap-2 text-[11px] font-bold">
                <span class="${st <= 0 ? "text-rose-700" : "text-amber-700"}">${st === 0 ? "Stok Habis" : `Sisa ${st} pcs`}</span>
                ${isAdmin ? `<button type="button" data-quick-in="${esc(it.id)}" class="text-emerald-800 hover:underline font-extrabold">+ Restok</button>` : ""}
              </div>
              <div class="uikit-bar-track !h-1.5"><div class="uikit-bar-fill" style="width:${pct}%; background:${st <= 0 ? "#e11d48" : "#eab308"}"></div></div>
            </div>`;
          }).join("");
        }
      }

      // Baris 4: Tren Pergerakan Stok (14 Hari Terakhir: Masuk Restok vs Keluar Terjual)
      const trend14Wrap = document.getElementById("svgStockTrend14Wrap");
      const trend14Badge = document.getElementById("badgeStockTrend14");
      if (trend14Wrap) {
        const today = todayStr();
        const days14 = Array.from({ length: 14 }, (_, idx) => shiftDate(today, idx - 13));
        const inMap = new Map(), outMap = new Map();
        for (const p of purchases) {
          if (p.date) inMap.set(p.date, (inMap.get(p.date) || 0) + Number(p.qty || 0));
        }
        for (const tx of transactions) {
          if (tx.date) {
            const qtySum = (tx.items || []).reduce((s, it) => s + Number(it.qty || 0), 0);
            outMap.set(tx.date, (outMap.get(tx.date) || 0) + qtySum);
          }
        }
        let totIn = 0, totOut = 0;
        const pts14 = days14.map(d => {
          const vin = inMap.get(d) || 0;
          const vout = outMap.get(d) || 0;
          totIn += vin; totOut += vout;
          return { d, lbl: d.slice(8, 10) + "/" + d.slice(5, 7), vin, vout };
        });
        if (trend14Badge) trend14Badge.textContent = `+${totIn} masuk · −${totOut} keluar`;
        const mx14 = Math.max(1, ...pts14.map(p => Math.max(p.vin, p.vout)));
        const W = 720, H = 185, padL = 34, padR = 12, padT = 20, padB = 34;
        const plotW = W - padL - padR, plotH = H - padT - padB;
        const colW = plotW / pts14.length;
        const barW = Math.min(14, (colW - 10) / 2);
        const barsSvg = pts14.map((p, i) => {
          const cx = padL + i * colW + colW / 2;
          const hIn = p.vin > 0 ? Math.max(4, (p.vin / mx14) * plotH) : 0;
          const hOut = p.vout > 0 ? Math.max(4, (p.vout / mx14) * plotH) : 0;
          const yIn = padT + plotH - hIn;
          const yOut = padT + plotH - hOut;
          return `
            ${hIn > 0 ? `<rect x="${(cx - barW - 1.5).toFixed(1)}" y="${yIn.toFixed(1)}" width="${barW.toFixed(1)}" height="${hIn.toFixed(1)}" rx="3" fill="#1d4ed8"><title>${esc(p.d)} Masuk: ${p.vin} pcs</title></rect>` : ""}
            ${hOut > 0 ? `<rect x="${(cx + 1.5).toFixed(1)}" y="${yOut.toFixed(1)}" width="${barW.toFixed(1)}" height="${hOut.toFixed(1)}" rx="3" fill="#F5B700"><title>${esc(p.d)} Keluar: ${p.vout} pcs</title></rect>` : ""}
            <text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="#64748b" font-size="9.5" font-weight="700">${esc(p.lbl)}</text>`;
        }).join("");
        trend14Wrap.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2 pb-1 text-xs font-bold text-slate-600">
            <span>Total 14 hari: <strong class="text-blue-800">+${totIn} pcs masuk</strong> · <strong class="text-amber-700">${totOut} pcs terjual</strong></span>
            <div class="flex items-center gap-3 text-[11px]">
              <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-[#1d4ed8]"></span>Masuk (Restok)</span>
              <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-[#eab308]"></span>Keluar (Terjual)</span>
            </div>
          </div>
          <svg viewBox="0 0 ${W} ${H}" class="w-full min-w-[560px] h-44">
            <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="#cbd5e1" stroke-width="1"/>
            <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="#e2e8f0" stroke-dasharray="3 3"/>
            <text x="${padL - 5}" y="${padT + 4}" text-anchor="end" fill="#94a3b8" font-size="9" font-weight="700">${mx14}</text>
            <text x="${padL - 5}" y="${padT + plotH + 3}" text-anchor="end" fill="#94a3b8" font-size="9" font-weight="700">0</text>
            ${barsSvg}
          </svg>`;
      }

      // Baris 5: Slow Moving (30 Hari) & Barang Mati Total / Dead Stock (90 Hari)
      const slowBadge = document.getElementById("badgeSlowMovingCount");
      const slowWrap = document.getElementById("listSlowMovingWrap");
      const deadBadge = document.getElementById("badgeDeadStockCount");
      const deadWrap = document.getElementById("listDeadStockWrap");
      const deadSub = document.getElementById("deadStockSubtitle");
      if (slowWrap || deadWrap) {
        const since30Slow = shiftDate(todayStr(), -29);
        const since90Dead = shiftDate(todayStr(), -89);
        const moved30Ids = new Set(), moved30Names = new Set();
        const moved90Ids = new Set(), moved90Names = new Set();
        for (const tx of transactions) {
          if (tx.date >= since90Dead) {
            for (const it of (tx.items || [])) {
              const pid = it.inventoryId || it.productId;
              const cname = cleanDisplayItemName(it.name).toLocaleLowerCase("id");
              if (pid) moved90Ids.add(pid);
              if (cname) moved90Names.add(cname);
              if (tx.date >= since30Slow) {
                if (pid) moved30Ids.add(pid);
                if (cname) moved30Names.add(cname);
              }
            }
          }
        }
        const deadItems = storeHistoryDays >= 90
          ? active
              .filter(it => Number(it.stock || 0) >= 1 && getItemTrackedDays(it) >= 90 && !moved90Ids.has(it.id) && !moved90Names.has(String(it.name || "").trim().toLocaleLowerCase("id")))
              .map(it => ({ item: it, st: Number(it.stock || 0), stuckCost: Number(it.stock || 0) * Number(it.cost || 0) }))
              .sort((a, b) => b.stuckCost - a.stuckCost || b.st - a.st)
          : [];
        const deadIdSet = new Set(deadItems.map(x => x.item.id));
        const slowItems = storeHistoryDays >= 30
          ? active
              .filter(it => Number(it.stock || 0) >= 1 && getItemTrackedDays(it) >= 30 && !deadIdSet.has(it.id) && !moved30Ids.has(it.id) && !moved30Names.has(String(it.name || "").trim().toLocaleLowerCase("id")))
              .map(it => ({ item: it, st: Number(it.stock || 0), stuckCost: Number(it.stock || 0) * Number(it.cost || 0) }))
              .sort((a, b) => b.stuckCost - a.stuckCost || b.st - a.st)
          : [];
        const deadTotalCost = deadItems.reduce((s, x) => s + x.stuckCost, 0);

        if (slowBadge) slowBadge.textContent = storeHistoryDays >= 30 ? `${slowItems.length} Barang` : `Data ${storeHistoryDays} Hari`;
        if (slowWrap) {
          if (storeHistoryDays < 30) {
            slowWrap.innerHTML = `<p class="col-span-full text-xs sm:text-sm font-bold text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-4 py-4 text-center">Riwayat transaksi toko baru tercatat <strong>${storeHistoryDays} hari</strong>${earliestStoreDate ? ` (sejak ${esc(earliestStoreDate)})` : ""}. Daftar <strong>Slow Moving 30 Hari</strong> akan aktif otomatis setelah riwayat mencapai 30 hari agar akurat.</p>`;
          } else {
            const topSlow = slowItems.slice(0, 8);
            if (!topSlow.length) {
              slowWrap.innerHTML = `<p class="col-span-full text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-4 text-center">Semua barang aktif bergerak dalam 30 hari terakhir.</p>`;
            } else {
              slowWrap.innerHTML = topSlow.map(({ item: it, st, stuckCost }) => {
                const dispTitle = formatStockAlertTitle(it, active);
                return `
                <div class="uikit-row !py-2.5 !px-3 border-amber-200 bg-amber-50/40">
                  <div class="uikit-row-head">
                    <span class="uikit-row-label" title="${esc(dispTitle)}">${esc(dispTitle)}</span>
                    <span class="text-xs font-extrabold text-amber-800 shrink-0 tabular-nums">${st} pcs</span>
                  </div>
                  <div class="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 mt-0.5">
                    <span>Modal tertanam: <strong class="text-slate-900">${esc(shortRpTick(stuckCost))}</strong></span>
                    ${isAdmin ? `<button type="button" data-share-wa="${esc(it.id)}" class="text-emerald-700 hover:underline font-extrabold">Promo WA</button>` : ""}
                  </div>
                </div>`;
              }).join("");
            }
          }
        }

        if (deadBadge) deadBadge.textContent = storeHistoryDays >= 90 ? `${deadItems.length} Barang · Modal ${shortRpTick(deadTotalCost)}` : `Menunggu 90 Hari`;
        if (deadSub) {
          deadSub.textContent = storeHistoryDays < 90
            ? `Riwayat pencatatan baru ${storeHistoryDays} hari${earliestStoreDate ? ` (sejak ${earliestStoreDate})` : ""} — evaluasi barang mati aktif otomatis setelah 90 hari`
            : "Tidak terjual 90 hari terakhir — prioritas clearance / cuci gudang agar modal cair";
        }
        if (deadWrap) {
          if (storeHistoryDays < 90) {
            deadWrap.innerHTML = `<p class="col-span-full text-xs sm:text-sm font-bold text-slate-700 bg-white border border-slate-200 rounded-xl px-4 py-4 text-center">Belum ada produk yang melewati masa pantau <strong>90 hari</strong> (usia data saat ini: <strong>${storeHistoryDays} hari</strong>). Stok baru tidak ditandai sebagai modal mati agar laporan tetap akurat.</p>`;
          } else {
            const topDead = deadItems.slice(0, 8);
            if (!topDead.length) {
              deadWrap.innerHTML = `<p class="col-span-full text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-4 text-center">Tidak ada barang mati total dalam 90 hari terakhir.</p>`;
            } else {
              deadWrap.innerHTML = topDead.map(({ item: it, st, stuckCost }) => {
                const dispTitle = formatStockAlertTitle(it, active);
                return `
                <div class="rounded-2xl border border-rose-200 bg-rose-50/80 p-3 flex flex-col justify-between gap-1.5">
                  <div class="flex items-start justify-between gap-2">
                    <span class="text-xs font-extrabold text-rose-950 leading-snug line-clamp-2" title="${esc(dispTitle)}">${esc(dispTitle)}</span>
                    <span class="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold shrink-0 tabular-nums">${st} pcs</span>
                  </div>
                  <div class="flex items-center justify-between gap-2 text-[11px] font-bold text-rose-800">
                    <span>Modal mati: ${esc(shortRpTick(stuckCost))}</span>
                    ${isAdmin ? `<button type="button" data-share-wa="${esc(it.id)}" class="px-2 py-0.5 rounded-lg bg-white border border-rose-300 text-rose-800 hover:bg-rose-100 font-extrabold">Clearance WA</button>` : ""}
                  </div>
                </div>`;
              }).join("");
            }
          }
        }
      }
    }

    // ==================== RENDER: PEMBUKUAN & GRAFIK ====================
    const BANK_TRANSFER_RE = /\b(setor|setoran|transfer\s*(ke\s*)?(bank|atm|rekening)|tarik\s*(tunai|bank|atm)|mutasi|pindah\s*buku)\b|\b(bri|bca|bni|mandiri|bsi|atm)\b/i;
    const PRIVE_RE = /\b(prive|ambil\s*(uang\s*)?pemilik|tarik\s*pribadi|keperluan\s*pribadi)\b/i;
    function renderProfitTrendHtml(profitPts) {
      const active = (profitPts || []).filter(p => Number(p.value || 0) !== 0);
      if (active.length < 2) {
        return `<div style="background:#0f172a;border:1px dashed #334155" class="w-full rounded-2xl px-4 py-6 text-center space-y-1">
          <p class="text-xs font-extrabold text-slate-300">Data belum cukup (baru 1 bulan data tercatat).</p>
          <p class="text-[11px] font-semibold text-slate-400">Tren 6 bulan tampil otomatis mulai bulan ke-2.</p>
        </div>`;
      }
      return buildSvgAreaTrend(profitPts);
    }

    function getCashOutKind(e) {
      if (!e) return "expense";
      if (e.kind === "transfer" || e.kind === "prive" || e.kind === "expense") return e.kind;
      const text = `${e.category || ""} ${e.note || ""}`.trim();
      if (PRIVE_RE.test(text)) return "prive";
      if (BANK_TRANSFER_RE.test(text)) return "transfer";
      return "expense";
    }
    function isNonExpenseTransfer(e) {
      const k = getCashOutKind(e);
      return k === "transfer" || k === "prive";
    }

    function monthlyTotals(month) {
      const sales = transactions.filter(t => month && String(t.date || "").startsWith(month + "-"));
      const monthAllExp = books.expenses.filter(e => month && String(e.date || "").startsWith(month + "-"));
      const expenses = monthAllExp.filter(e => !isNonExpenseTransfer(e));
      const transfers = monthAllExp.filter(e => isNonExpenseTransfer(e));
      const revenue = sales.reduce((s, t) => s + Number(t.totalOmset || 0), 0);
      const cost = sales.reduce((s, t) => s + Number(t.totalModal || 0), 0);
      const spending = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
      const bankDepositTotal = transfers.reduce((s, e) => s + Number(e.amount || 0), 0);
      return { revenue, cost, spending, bankDepositTotal, profit: revenue - cost - spending };
    }

    function buildBookWaterfallSvg(revenue, cost, spending, netProfit) {
      const gross = revenue - cost;
      const stages = [
        { label: "Omzet", start: 0, end: revenue, amount: revenue, style: "is-revenue" },
        { label: "Modal", start: revenue, end: gross, amount: -cost, style: "is-cost" },
        { label: "Biaya", start: gross, end: gross - spending, amount: -spending, style: "is-expense" },
        { label: netProfit < 0 ? "Rugi Bersih" : "Laba Bersih", start: 0, end: netProfit, amount: netProfit, style: netProfit < 0 ? "is-loss" : "is-profit" }
      ];
      const range = stages.flatMap(({ start, end }) => [start, end]);
      const min = Math.min(0, ...range);
      const max = Math.max(0, ...range);
      const width = 440, height = 170;
      const top = 28, bottom = 137;
      const yAt = value => max === min ? bottom : top + (max - value) * (bottom - top) / (max - min);
      const yZero = yAt(0);

      const nodes = stages.map(({ label, start, end, amount, style }, idx) => {
        const x = 38 + idx * 100;
        const startY = yAt(start);
        const endY = yAt(end);
        const y = Math.min(startY, endY);
        const barHeight = Math.abs(startY - endY);
        const amountLabel = `${amount < 0 ? "−" : idx === 3 && amount > 0 ? "+" : ""}${shortRpTick(Math.abs(amount))}`;
        const bar = barHeight > 0
          ? `<rect class="sjs-waterfall-bar" x="${x}" y="${y}" width="56" height="${barHeight}" rx="5"/>`
          : `<line class="sjs-waterfall-empty" x1="${x}" x2="${x + 56}" y1="${y}" y2="${y}"/>`;
        const connector = idx < stages.length - 1
          ? `<line class="sjs-waterfall-link" x1="${x + 56}" x2="${x + 100}" y1="${endY}" y2="${endY}"/>`
          : "";
        return `<g class="${style}">
          <title>${label}: ${esc(rp(amount))}</title>
          ${bar}${connector}
          <text class="sjs-waterfall-value" x="${x + 28}" y="${y - 8}">${esc(amountLabel)}</text>
          <text class="sjs-waterfall-label" x="${x + 28}" y="${height - 7}">${label}</text>
        </g>`;
      }).join("");

      return `<svg viewBox="0 0 ${width} ${height}" class="sjs-book-waterfall" role="img" aria-label="Alur omzet, modal, biaya, dan hasil bersih">
        <line class="sjs-waterfall-zero" x1="20" x2="${width - 20}" y1="${yZero}" y2="${yZero}"/>
        ${nodes}
      </svg>`;
    }

    function renderCharts() {
      if (!isAdmin) return;
      const month = document.getElementById("bookMonth").value || todayStr().slice(0, 7);
      const yearNum = Number(month.slice(0, 4));
      const monthNum = Number(month.slice(5, 7));

      const monthSales = transactions.filter(t => String(t.date || "").startsWith(month + "-"));
      const monthExpAll = books.expenses.filter(e => String(e.date || "").startsWith(month + "-"));
      const monthExp = monthExpAll.filter(e => !isNonExpenseTransfer(e));
      const monthTransfers = monthExpAll.filter(e => isNonExpenseTransfer(e));
      const monthPurch = purchases.filter(p => String(p.date || "").startsWith(month + "-"));
      const { revenue, cost, spending, bankDepositTotal, profit: netProfit } = monthlyTotals(month);
      const gross = revenue - cost;
      const beliBulanIni = monthPurch.reduce((s, p) => s + Number(p.totalCost || 0), 0);

      // Baris 2 Kiri: Waterfall Omzet -> Modal -> Biaya -> Laba Bersih + Ringkasan Keuangan (Margin & BEP)
      const badgeGauge = document.getElementById("badgeBookGauge");
      if (badgeGauge) badgeGauge.textContent = month;
      const gaugeWrap = document.getElementById("svgBookGaugeWrap");
      if (gaugeWrap) {
        const grossMarginFrac = revenue > 0 ? (gross / revenue) : 0;
        const grossMargin = Math.round(grossMarginFrac * 100);
        const netMargin = revenue > 0 ? Math.round((netProfit / revenue) * 100) : 0;
        const bepOmzet = grossMarginFrac > 0 ? Math.round(spending / grossMarginFrac) : 0;
        const bepReached = revenue > 0 && revenue >= bepOmzet && gross > 0;
        const bepDiff = revenue - bepOmzet;
        const bepLabel = grossMarginFrac > 0 ? rp(bepOmzet) : "—";
        const bepStatus = revenue <= 0
          ? "Belum ada penjualan"
          : grossMarginFrac <= 0
            ? "Margin kotor tidak positif (BEP belum bisa dihitung)"
            : (bepReached ? `Tercapai (+${rp(bepDiff)} di atas BEP)` : `Kurang omzet ${rp(Math.abs(bepDiff))} lagi`);
        gaugeWrap.innerHTML = buildBookWaterfallSvg(revenue, cost, spending, netProfit) + `
          <div class="sjs-bep-summary grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t">
            <div class="uikit-row"><div class="uikit-row-head"><span class="uikit-row-label">Margin Kotor</span><span class="uikit-row-val text-emerald-700">${grossMargin}%</span></div><span class="text-[10px] text-slate-500 font-semibold">Laba Kotor &divide; Omzet</span></div>
            <div class="uikit-row"><div class="uikit-row-head"><span class="uikit-row-label">Margin Bersih</span><span class="uikit-row-val ${netProfit < 0 ? "text-rose-700" : "text-emerald-700"}">${netMargin}%</span></div><span class="text-[10px] text-slate-500 font-semibold">Laba Bersih &divide; Omzet</span></div>
            <div class="uikit-row"><div class="uikit-row-head"><span class="uikit-row-label">Titik Impas (BEP)</span><span class="text-xs font-extrabold ${bepReached ? "text-emerald-700" : "text-rose-700"}">${bepLabel}</span></div><span class="text-[10px] font-bold ${bepReached ? "text-emerald-700" : "text-rose-700"}">${esc(bepStatus)}</span></div>
          </div>
          <p class="text-[11px] font-semibold text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">Rumus BEP: <strong>Pengeluaran Operasional (${rp(spending)}) &divide; Margin Kotor (${grossMargin}%) = ${bepLabel}</strong></p>`;
      }

      // Baris 3 Kanan: Komposisi Pembayaran (%)
      const pay = { Cash: 0, QRIS: 0, Kartu: 0, Transfer: 0 };
      for (const t of monthSales) {
        const m = t.paymentMethod || "Cash";
        if (m in pay) pay[m] += Number(t.totalOmset || 0);
      }
      const payTotal = Object.values(pay).reduce((a, b) => a + b, 0);
      const badgePay = document.getElementById("badgeBookPay");
      if (badgePay) badgePay.textContent = rp(payTotal);
      const payWrap = document.getElementById("svgBookPayWrap");
      if (payWrap) {
        payWrap.innerHTML = buildPayBarsHtml([
          { label: "Tunai", value: pay.Cash, color: "#1d4ed8", display: rp(pay.Cash) },
          { label: "Transfer", value: pay.Transfer, color: "#a78bfa", display: rp(pay.Transfer) },
          { label: "QRIS", value: pay.QRIS, color: "#8b5cf6", display: rp(pay.QRIS) },
          { label: "Kartu", value: pay.Kartu, color: "#facc15", display: rp(pay.Kartu) }
        ], "OMZET", shortRpTick(payTotal));
      }

      // Baris 4 Kanan: Tren Laba Penjualan 6 Bulan
      const months = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(yearNum, monthNum - 1 - i, 1);
        months.push(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"));
      }
      const profitPts = months.map(m => ({
        label: m.slice(2),
        value: transactions.filter(t => String(t.date || "").startsWith(m + "-")).reduce((s, t) => s + Number(t.totalProfit || 0), 0)
      }));
      const badgeProf = document.getElementById("badgeBookProfit");
      if (badgeProf) badgeProf.textContent = rp(profitPts[profitPts.length - 1]?.value || 0);
      const profWrap = document.getElementById("svgBookProfitWrap");
      if (profWrap) profWrap.innerHTML = renderProfitTrendHtml(profitPts);

      // Baris 2 Kanan: Produk Paling Menguntungkan (Omzet & Laba)
      const prodMap = new Map();
      for (const tx of monthSales) {
        for (const it of (tx.items || [])) {
          const key = String(it.name || "Barang").trim();
          const q = Number(it.qty || 0);
          const itemOmzet = Number(it.subtotal ?? Number(it.price || 0) * q);
          const itemCost = Number(it.cost || 0) * q;
          const cur = prodMap.get(key) || { omset: 0, profit: 0, qty: 0 };
          cur.omset += itemOmzet;
          cur.profit += (itemOmzet - itemCost);
          cur.qty += q;
          prodMap.set(key, cur);
        }
      }
      const topProfitable = [...prodMap.entries()].sort((a, b) => b[1].profit - a[1].profit).slice(0, 6);
      const trendBox = document.getElementById("bentoBookTrendingWrap");
      if (trendBox) {
        if (!topProfitable.length) {
          trendBox.innerHTML = `<p class="text-sm text-slate-500 py-8 text-center">Belum ada penjualan pada bulan ini.</p>`;
        } else {
          trendBox.innerHTML = `<table class="w-full text-left border-collapse text-xs">
            <thead><tr class="border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500"><th class="py-2 pr-1">Produk</th><th class="py-2 px-1 text-right">Omzet</th><th class="py-2 px-1 text-right">Laba</th><th class="py-2 pl-1 text-right">Margin</th></tr></thead>
            <tbody class="divide-y divide-slate-100">${topProfitable.map(([n, v], i) => {
              const mPct = v.omset > 0 ? Math.round((v.profit / v.omset) * 100) : 0;
              const mCls = mPct >= 25 ? "text-emerald-700" : mPct >= 10 ? "text-blue-700" : "text-amber-700";
              return `<tr>
                <td class="py-2 pr-1 font-bold text-slate-800 max-w-[125px] truncate" title="${esc(n)}">${i + 1}. ${esc(n)}</td>
                <td class="py-2 px-1 text-right text-slate-500 tabular-nums whitespace-nowrap">${esc(shortRpTick(v.omset))}</td>
                <td class="py-2 px-1 text-right font-extrabold text-emerald-700 tabular-nums whitespace-nowrap">${esc(shortRpTick(v.profit))}</td>
                <td class="py-2 pl-1 text-right font-extrabold ${mCls} tabular-nums whitespace-nowrap">${mPct}%</td>
              </tr>`;
            }).join("")}
            </tbody>
          </table>`;
        }
      }

      // Baris 3 Kiri: Omzet & Laba Harian Bulan Terpilih
      const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
      const dailyItems = Array.from({ length: daysInMonth }, (_, i) => {
        const d = month + "-" + String(i + 1).padStart(2, "0");
        const daySales = transactions.filter(t => t.date === d);
        return {
          label: String(i + 1).padStart(2, "0"),
          v1: daySales.reduce((s, t) => s + Number(t.totalOmset || 0), 0),
          v2: daySales.reduce((s, t) => s + Number(t.totalProfit || 0), 0)
        };
      });
      const badgeOL = document.getElementById("badgeBookOmzetLaba");
      if (badgeOL) badgeOL.textContent = `${month} · ${rp(dailyItems.reduce((a, b) => a + b.v1, 0))}`;
      const dailyWrap = document.getElementById("svgBookDailyWrap");
      renderDailySalesChart(dailyWrap, dailyItems);

      // Baris 4 Kiri: Pengeluaran Operasional (mengurangi laba bersih) terpisah dari Belanja Restok (aset stok)
      const expGroups = new Map();
      for (const e of monthExp) {
        const lbl = String(e.category || e.note || "Pengeluaran Toko").trim();
        expGroups.set(lbl, (expGroups.get(lbl) || 0) + Number(e.amount || 0));
      }
      const topExp = [...expGroups.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
      const badgeTopExp = document.getElementById("badgeBookTopExpense");
      if (badgeTopExp) badgeTopExp.textContent = `Biaya ${rp(spending)}`;
      const topExpWrap = document.getElementById("svgBookTopExpenseWrap");
      if (topExpWrap) {
        const expHtml = topExp.length
          ? `<div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">` + topExp.map(([lbl, val], idx) => {
              const pct = Math.max(8, Math.round((val / (topExp[0][1] || 1)) * 100));
              const share = spending > 0 ? Math.round((val / spending) * 100) : 0;
              const clr = "#e11d48"; // biaya = merah (semua bar pengeluaran)
              return `<div class="uikit-row">
                <div class="uikit-row-head">
                  <span class="uikit-row-label">${idx + 1}. ${esc(lbl)} (${share}%)</span>
                  <span class="uikit-row-val">${rp(val)}</span>
                </div>
                <div class="uikit-bar-track"><div class="uikit-bar-fill" style="width:${pct}%; background:${clr}"></div></div>
              </div>`;
            }).join("") + `</div>`
          : `<p class="text-sm text-slate-500 py-4 text-center">Belum ada pengeluaran operasional toko pada bulan ini.</p>`;
        const restockNote = `<div class="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50/70 border border-blue-200 px-3.5 py-2.5 text-xs">
          <span class="font-bold text-blue-950"><i class="fa-solid fa-boxes-stacked text-blue-700 mr-1.5" aria-hidden="true"></i>Belanja Restok Barang Bulan Ini (Aset Stok — tidak mengurangi Laba Bersih):</span>
          <strong class="text-sm font-extrabold text-blue-900 tabular-nums">${rp(beliBulanIni)} (${monthPurch.length} nota)</strong>
        </div>`;
        const transferNote = bankDepositTotal > 0 ? `<div class="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs">
          <span class="font-bold text-slate-700"><i class="fa-solid fa-building-columns text-slate-600 mr-1.5" aria-hidden="true"></i>Setor ke Bank / ATM Bulan Ini (Mutasi Kas &mdash; bukan pengeluaran, tidak mengurangi Laba Bersih):</span>
          <strong class="text-sm font-extrabold text-slate-800 tabular-nums">${rp(bankDepositTotal)} (${monthTransfers.length} catatan)</strong>
        </div>` : "";
        topExpWrap.innerHTML = expHtml + restockNote + transferNote;
      }
    }


    // ==================== ANALITIK BISNIS PREMIUM (TOP 10, SLOW MOVING 30/60/90, FORECAST RESTOCK, KATEGORI) ====================
    function renderOwnerBooks() {
      if (!isAdmin) return;
      const month = document.getElementById("bookMonth").value;
      const { revenue, cost, spending, bankDepositTotal, profit } = monthlyTotals(month);
      const gross = Math.max(0, revenue - cost);
      const bCostPct = revenue > 0 ? Math.round((cost / revenue) * 100) : 0;
      const bProfPct = revenue > 0 ? Math.max(0, 100 - bCostPct) : 0;
      const bSegC = document.getElementById("booksSegCost");
      const bSegP = document.getElementById("booksSegProfit");
      if (bSegC) bSegC.style.width = bCostPct + "%";
      if (bSegP) bSegP.style.width = bProfPct + "%";
      const bHead = document.getElementById("booksRatioHeadline");
      if (bHead) bHead.textContent = revenue > 0 ? `Dari ${rp(revenue)} omzet, ${bProfPct}% laba penjualan` : "Belum ada penjualan";
      const bLC = document.getElementById("booksLegendCost");
      const bLP = document.getElementById("booksLegendProfit");
      const bLE = document.getElementById("booksLegendExp");
      if (bLC) bLC.textContent = `${rp(cost)} (${bCostPct}%)`;
      if (bLP) bLP.textContent = `${rp(gross)} (${bProfPct}%)`;
      if (bLE) bLE.textContent = rp(spending);
      const isLoss = profit < 0;
      document.getElementById("ownerMonthlyReport").innerHTML = [
        { l: isLoss ? "Rugi Bersih Bulan Ini" : "Laba Bersih Bulan Ini", v: profit,
          style: isLoss
            ? "background:#FFFFFF;border:1px solid #E2DCCF;border-left:4px solid #ef4444;"
            : "background:#FFFFFF;border:1px solid #E2DCCF;border-left:4px solid #065F46;",
          lblColor: "#475569", valColor: isLoss ? "#991b1b" : "#166534" },
        { l: "Omzet Penjualan", v: revenue,
          style: "background:#FFFFFF;border:1px solid #E2DCCF;border-left:4px solid #065F46;",
          lblColor: "#475569", valColor: "#1A1F1C" },
        { l: "Laba Kotor", v: revenue - cost,
          style: "background:#FFFFFF;border:1px solid #E2DCCF;border-left:4px solid #065F46;",
          lblColor: "#475569", valColor: "#166534" },
        { l: "Modal Terjual (HPP)", v: cost,
          style: "background:#FFFFFF;border:1px solid #E2DCCF;border-left:4px solid #BE123C;",
          lblColor: "#475569", valColor: "#991b1b" },
        { l: "Pengeluaran Toko", v: spending,
          style: "background:#FFFFFF;border:1px solid #E2DCCF;border-left:4px solid #BE123C;",
          lblColor: "#475569", valColor: "#991b1b" }
      ].map(c => `<div style="${c.style}" class="rounded-2xl p-3.5"><dt style="color:${c.lblColor}" class="text-xs font-extrabold">${c.l}</dt><dd style="color:${c.valColor}" class="text-lg font-extrabold mt-1 tabular-nums">${rp(c.v)}</dd></div>`).join("");
      const healthEl = document.getElementById("booksHealthBadge");
      if (healthEl) {
        const grossPct = revenue > 0 ? Math.round((gross / revenue) * 100) : 0;
        const netPct = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;
        let statusDot = "⚪", statusLabel = "Belum Ada Penjualan", heroCls = "text-slate-500", heroLabel = "BELUM ADA PENJUALAN";
        if (revenue > 0) {
          if (profit < 0 || netPct < 0) { statusDot = "🔴"; statusLabel = "Rugi"; heroCls = "text-rose-700"; heroLabel = "BISNIS RUGI"; }
          else if (netPct > 20) { statusDot = "🟢"; statusLabel = "Sangat Sehat"; heroCls = "text-emerald-700"; heroLabel = "BISNIS SANGAT SEHAT"; }
          else if (netPct >= 10) { statusDot = "🟡"; statusLabel = "Cukup Sehat"; heroCls = "text-amber-700"; heroLabel = "BISNIS CUKUP SEHAT"; }
          else { statusDot = "🟠"; statusLabel = "Perlu Perhatian"; heroCls = "text-amber-700"; heroLabel = "BISNIS PERLU PERHATIAN"; }
        }
        const zeroExpNote = revenue > 0 && spending === 0
          ? `<span style="background:rgba(251,146,60,0.16);border:1px solid rgba(251,146,60,0.55);color:#FB923C" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold">⚠ Belum ada pengeluaran operasional tercatat, laba bersih belum akurat</span>`
          : "";
        healthEl.innerHTML = `<div class="space-y-1">
          <div class="text-[11px] font-extrabold uppercase tracking-widest text-slate-500">Kesehatan Bisnis</div>
          <div class="text-2xl sm:text-3xl font-black tracking-tight ${heroCls}">${statusDot} ${heroLabel}</div>
          <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-bold text-slate-600"><span>Margin Kotor: <strong class="text-slate-900">${grossPct}%</strong></span><span>Margin Bersih: <strong class="${netPct < 0 ? "text-rose-700" : "text-emerald-700"}">${netPct}%</strong></span></div>
        </div>${zeroExpNote ? `<div class="mt-2.5">${zeroExpNote}</div>` : ""}`;
      }

      const em = document.getElementById("expenseMonth").value;
      const exp = books.expenses.filter(e => em && String(e.date || "").startsWith(em + "-"))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)));
      document.getElementById("expenseList").innerHTML = exp.length
        ? exp.map(e => {
            const kind = getCashOutKind(e);
            const badge = kind === "transfer"
              ? `<span class="inline-block ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-700 border border-slate-300">Perpindahan Kas · bukan biaya</span>`
              : kind === "prive"
                ? `<span class="inline-block ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-50 text-purple-800 border border-purple-200">Prive Pemilik · bukan biaya</span>`
                : `<span class="inline-block ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200">Biaya Operasional</span>`;
            return `<li class="py-2.5 flex flex-wrap items-center justify-between gap-2"><span>${esc(e.category)} · <strong>${rp(e.amount)}</strong> · ${esc(e.date)} · ${e.method === "Cash" ? "Tunai" : esc(e.method)}${badge}</span></li>`;
          }).join("")
        : `<li class="py-2 text-slate-500">Belum ada catatan uang keluar untuk bulan ini.</li>`;

      const pur = purchases.filter(p => month && String(p.date || "").startsWith(month + "-"))
        .slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
      const shortMonthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
      const fmtShortDate = d => {
        const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
        return m ? `${Number(m[3])} ${shortMonthNames[Number(m[2]) - 1] || m[2]}` : esc(d || "-");
      };
      document.getElementById("ownerPurchaseHistory").innerHTML = pur.length
        ? `<table class="w-full text-xs text-left border-collapse">
            <thead class="sticky top-0 bg-slate-100 text-slate-600 uppercase text-[11px] font-extrabold">
              <tr>
                <th class="py-2 px-2.5 rounded-tl-lg">Tanggal</th>
                <th class="py-2 px-2.5">Barang</th>
                <th class="py-2 px-2.5 text-right">Qty</th>
                <th class="py-2 px-2.5 text-right rounded-tr-lg">Nominal</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200 bg-white">${pur.map(p => `
              <tr>
                <td class="py-2 px-2.5 whitespace-nowrap text-slate-600 font-semibold">${fmtShortDate(p.date)}</td>
                <td class="py-2 px-2.5 font-bold text-slate-800">${esc(p.name || "-")}</td>
                <td class="py-2 px-2.5 text-right tabular-nums text-slate-700">${Number(p.qty || 0)}</td>
                <td class="py-2 px-2.5 text-right tabular-nums font-extrabold text-slate-900 whitespace-nowrap" title="${rp(p.totalCost)}">${esc(shortRpTick(p.totalCost))}</td>
              </tr>`).join("")}
            </tbody>
          </table>`
        : `<p class="text-sm text-slate-500 py-2">Belum ada pembelian stok untuk bulan ini.</p>`;
      renderCashClosing();
      renderBookLockButton();
      // Kas & Saldo Akhir
      const cashCard = document.getElementById("booksCashCard");
      if (cashCard) {
        const monthSales = transactions.filter(t => String(t.date || "").startsWith(month + "-"));
        const cashIn = monthSales.filter(t => (t.paymentMethod || "Cash") === "Cash").reduce((s, t) => s + Number(t.totalOmset || 0), 0);
        const nonCashIn = Math.max(0, revenue - cashIn);
        const monthExpAll = books.expenses.filter(e => String(e.date || "").startsWith(month + "-"));
        const cashExp = monthExpAll.filter(e => (e.method || "Cash") === "Cash" && !isNonExpenseTransfer(e)).reduce((s, e) => s + Number(e.amount || 0), 0);
        const cashDeposits = monthExpAll.filter(e => (e.method || "Cash") === "Cash" && isNonExpenseTransfer(e)).reduce((s, e) => s + Number(e.amount || 0), 0);
        const cashRestock = purchases.filter(p => String(p.date || "").startsWith(month + "-") && (p.method || p.paymentMethod || "Cash") === "Cash").reduce((s, p) => s + Number(p.totalCost || 0), 0);
        const netPhysicalCash = cashIn - cashExp - cashRestock - cashDeposits;
        const sortedClosings = (books.cashClosings || []).slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
        const monthClosings = sortedClosings.filter(c => String(c.date || "").startsWith(month + "-"));
        const latestClosing = monthClosings[0] || sortedClosings[0] || null;
        const closingVal = latestClosing ? Number(latestClosing.counted ?? latestClosing.actualCash ?? 0) : 0;
        const closingInfo = latestClosing ? `Tutup kas ${latestClosing.date}` : "Belum ada catatan tutup kas";
        cashCard.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h4 class="text-xs font-extrabold uppercase tracking-wider text-blue-950"><i class="fa-solid fa-vault text-blue-700 mr-1.5" aria-hidden="true"></i>Kas Tunai Laci &amp; Saldo Non-Tunai (${esc(month)})</h4>
            <span class="text-[11px] font-bold text-slate-600">${esc(closingInfo)}${cashDeposits > 0 ? ` · Setor Bank/ATM Tunai: ${rp(cashDeposits)}` : ""}</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div class="rounded-xl bg-white border border-blue-100 p-3"><span class="text-[11px] font-bold text-slate-500">Kas Masuk Tunai</span><strong class="block text-base font-extrabold text-slate-900 mt-0.5 tabular-nums">${rp(cashIn)}</strong><span class="text-[10px] font-semibold text-slate-500">Keluar laci: ${shortRpTick(cashExp + cashRestock + cashDeposits)}</span></div>
            <div class="rounded-xl bg-white border border-emerald-200 p-3"><span class="text-[11px] font-bold text-emerald-800">Saldo Non-Tunai (Rek/QRIS)</span><strong class="block text-base font-extrabold text-emerald-900 mt-0.5 tabular-nums">${rp(nonCashIn)}</strong><span class="text-[10px] font-semibold text-slate-500">QRIS + Transfer + Kartu</span></div>
            <div class="rounded-xl bg-white border border-blue-100 p-3"><span class="text-[11px] font-bold text-slate-500">Arus Kas Tunai Laci</span><strong class="block text-base font-extrabold ${netPhysicalCash < 0 ? "text-rose-700" : "text-emerald-700"} mt-0.5 tabular-nums">${rp(netPhysicalCash)}</strong><span class="text-[10px] font-semibold text-slate-500">Tunai &minus; Biaya(${shortRpTick(cashExp)}) &minus; Restok(${shortRpTick(cashRestock)}) &minus; Setor(${shortRpTick(cashDeposits)})</span></div>
            <div class="rounded-xl bg-white border border-emerald-200 p-3"><span class="text-[11px] font-bold text-emerald-800">Saldo Akhir Kas Fisik</span><strong class="block text-base font-extrabold text-emerald-900 mt-0.5 tabular-nums">${rp(closingVal)}</strong><span class="text-[10px] font-semibold text-slate-500">${esc(closingInfo)}</span></div>
          </div>`;
      }

      // Target Omzet Bulan Ini
      const targetCard = document.getElementById("booksTargetOmzetCard");
      if (targetCard) {
        const tgt = Math.max(1, Number(monthlyRevenueTarget || 75000000));
        const pctRaw = (revenue / tgt) * 100;
        const pctDisp = Math.round(pctRaw);
        const barW = Math.min(100, Math.max(0, pctRaw));
        const diff = tgt - revenue;
        const reached = revenue >= tgt;
        const barColor = "#eab308"; // target = oranye di semua tingkat capaian
        targetCard.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 class="text-xs font-extrabold uppercase tracking-wider text-amber-950"><i class="fa-solid fa-bullseye text-amber-600 mr-1.5" aria-hidden="true"></i>Target Omzet Bulan Ini (${esc(month)})</h4>
              <p class="text-[11px] font-semibold text-slate-600 mt-0.5">${reached ? `Target tercapai! Lebih ${rp(Math.abs(diff))} di atas target.` : `Kurang ${rp(diff)} lagi untuk mencapai target.`}</p>
            </div>
            <div class="flex items-center gap-1.5">
              <label for="inputMonthlyTarget" class="text-[11px] font-bold text-slate-600">Target (Rp):</label>
              <input type="number" id="inputMonthlyTarget" min="100000" step="500000" value="${tgt}" class="w-32 rounded-xl border border-amber-300 bg-white px-2.5 py-1 text-xs font-extrabold text-slate-900 tabular-nums">
              <button type="button" id="btnSaveMonthlyTarget" class="px-2.5 py-1 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-extrabold">Simpan</button>
            </div>
          </div>
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <div class="text-sm font-extrabold text-slate-900 tabular-nums">Tercapai: <span class="${reached ? "text-emerald-700" : "text-slate-900"}">${rp(revenue)}</span> <span class="text-xs font-bold text-slate-500">/ ${rp(tgt)}</span></div>
            <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold sjs-status${reached ? " is-good" : " is-warning"}">${pctDisp}%</span>
          </div>
          <div class="w-full h-3 rounded-full bg-white border border-amber-200 overflow-hidden">
            <div style="width:${barW.toFixed(1)}%;background:${barColor}" class="h-full rounded-full transition-all duration-300"></div>
          </div>`;
        targetCard.querySelector("#btnSaveMonthlyTarget")?.addEventListener("click", async () => {
          const val = Number(targetCard.querySelector("#inputMonthlyTarget")?.value || 0);
          if (!Number.isFinite(val) || val < 100000) return showToast("Target omzet minimal Rp 100.000.");
          monthlyRevenueTarget = Math.round(val);
          localStorage.setItem("sjs-monthly-revenue-target", String(monthlyRevenueTarget));
          await saveConfig({ monthlyRevenueTarget });
          renderOwnerBooks();
          showToast(`Target omzet bulanan disimpan: ${rp(monthlyRevenueTarget)}`);
        });
      }

      // Top Pengeluaran Operasional Bulan Ini (tabel ringkas)
      const topExpTable = document.getElementById("ownerTopExpenseTable");
      const topExpBadge = document.getElementById("ownerTopExpTotalBadge");
      if (topExpTable) {
        const monthOpsExp = books.expenses.filter(e => month && String(e.date || "").startsWith(month + "-") && !isNonExpenseTransfer(e));
        const grouped = new Map();
        for (const e of monthOpsExp) {
          const k = String(e.category || "Operasional").trim();
          grouped.set(k, (grouped.get(k) || 0) + Number(e.amount || 0));
        }
        const sortedExp = [...grouped.entries()].sort((a, b) => b[1] - a[1]);
        if (topExpBadge) topExpBadge.textContent = rp(spending);
        topExpTable.innerHTML = sortedExp.length
          ? `<table class="w-full text-xs text-left border-collapse">
              <thead class="sticky top-0 bg-slate-100 text-slate-600 uppercase text-[11px] font-extrabold">
                <tr>
                  <th class="py-2 px-2.5 rounded-tl-lg">Pengeluaran</th>
                  <th class="py-2 px-2.5 text-right">Nominal</th>
                  <th class="py-2 px-2.5 text-right rounded-tr-lg">Porsi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-200 bg-white">${sortedExp.map(([cat, amt]) => {
                const share = spending > 0 ? Math.round((amt / spending) * 100) : 0;
                return `<tr>
                  <td class="py-2 px-2.5 font-bold text-slate-800">${esc(cat)}</td>
                  <td class="py-2 px-2.5 text-right tabular-nums font-extrabold text-rose-700 whitespace-nowrap" title="${rp(amt)}">${esc(shortRpTick(amt))}</td>
                  <td class="py-2 px-2.5 text-right tabular-nums font-bold text-slate-500 whitespace-nowrap">${share}%</td>
                </tr>`;
              }).join("")}
              </tbody>
            </table>`
          : `<p class="text-xs font-semibold text-slate-500 py-3">Belum ada pengeluaran operasional bulan ini (gaji, sewa, listrik, internet). Catat di tab <strong>Uang keluar</strong> agar laba bersih &amp; BEP akurat.</p>`;
      }

      // Pajak UMKM (PP 55/2022 jo. PP 20/2026)
      const taxCard = document.getElementById("booksUmkmTaxCard");
      if (taxCard) {
        const yearStr = month.slice(0, 4);
        const yearSales = transactions.filter(t => String(t.date || "").startsWith(yearStr + "-"));
        const yearOmzet = yearSales.reduce((s, t) => s + Number(t.totalOmset || 0), 0);
        const ytdUpToMonth = yearSales.filter(t => String(t.date || "").slice(0, 7) <= month).reduce((s, t) => s + Number(t.totalOmset || 0), 0);
        const ytdBeforeMonth = Math.max(0, ytdUpToMonth - revenue);
        const threshold = umkmTaxType === "op" ? 500000000 : 0;
        const taxableYear = Math.max(0, yearOmzet - threshold);
        const estTaxYear = Math.round(taxableYear * 0.005);
        const taxableBefore = Math.max(0, ytdBeforeMonth - threshold);
        const taxableUpTo = Math.max(0, ytdUpToMonth - threshold);
        const taxableThisMonth = Math.max(0, taxableUpTo - taxableBefore);
        const estTaxMonth = Math.round(taxableThisMonth * 0.005);
        const remainingFree = Math.max(0, threshold - yearOmzet);
        taxCard.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-800"><i class="fa-solid fa-landmark text-purple-700 mr-1.5" aria-hidden="true"></i>Estimasi Pajak UMKM 0,5% (PP 55/2022 jo. PP 20/2026)</h4>
              <p class="text-[11px] font-semibold text-slate-500 mt-0.5">${umkmTaxType === "op" ? (remainingFree > 0 ? `Sisa kuota bebas pajak tahun ${yearStr}: ${rp(remainingFree)} dari Rp 500 jt` : `Omzet tahun ${yearStr} telah melewati batas Rp 500 jt`) : "Tarif 0,5% berlaku dari seluruh omzet (Badan Usaha)"}</p>
            </div>
            <select id="umkmTaxTypeSelect" aria-label="Jenis Wajib Pajak UMKM" class="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-extrabold text-slate-800">
              <option value="op" ${umkmTaxType === "op" ? "selected" : ""}>Orang Pribadi (Bebas s.d. 500 jt/thn)</option>
              <option value="badan" ${umkmTaxType === "badan" ? "selected" : ""}>Badan Usaha / CV / PT (0,5% penuh)</option>
            </select>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div class="rounded-xl bg-white border border-slate-200 p-3"><span class="text-[11px] font-bold text-slate-500">Akumulasi Omzet ${esc(yearStr)}</span><strong class="block text-base font-extrabold text-slate-900 mt-0.5 tabular-nums">${rp(yearOmzet)}</strong></div>
            <div class="rounded-xl bg-white border border-slate-200 p-3"><span class="text-[11px] font-bold text-slate-500">Omzet Kena Pajak ${esc(yearStr)}</span><strong class="block text-base font-extrabold text-slate-800 mt-0.5 tabular-nums">${rp(taxableYear)}</strong></div>
            <div class="rounded-xl bg-white border border-purple-200 p-3"><span class="text-[11px] font-bold text-purple-800">Est. Pajak Bulan ${esc(month)}</span><strong class="block text-base font-extrabold text-purple-900 mt-0.5 tabular-nums">${rp(estTaxMonth)}</strong></div>
            <div class="rounded-xl bg-white border border-purple-200 p-3"><span class="text-[11px] font-bold text-purple-800">Est. Pajak Tahun ${esc(yearStr)}</span><strong class="block text-base font-extrabold text-purple-900 mt-0.5 tabular-nums">${rp(estTaxYear)}</strong></div>
          </div>`;
        taxCard.querySelector("#umkmTaxTypeSelect")?.addEventListener("change", e => {
          umkmTaxType = e.target.value === "badan" ? "badan" : "op";
          localStorage.setItem("sjs-umkm-tax-type", umkmTaxType);
          renderOwnerBooks();
        });
      }
      renderCharts();
      updateBackupSummaryCards();
      renderCashClosing();
    }

    function prefillOpeningCashForDate(form) {
      if (!form?.elements?.date || !form?.elements?.opening) return;
      const date = form.elements.date.value;
      if (!date || books.cashClosings.some(r => r.id === date)) return;
      if (form.elements.opening.dataset.userEdited === "1" && form.elements.opening.value !== "") return;
      const prev = books.cashClosings
        .filter(r => r.id && r.id < date && Number.isFinite(Number(r.counted)))
        .sort((a, b) => String(b.id).localeCompare(String(a.id)))[0];
      if (prev && form.elements.opening.value === "") {
        form.elements.opening.value = String(Math.max(0, Math.round(Number(prev.counted || 0))));
      }
    }

    function cashSnapshot(form) {
      const fd = new FormData(form);
      const date = fd.get("date");
      const sales = transactions.filter(r => r.date === date && (r.paymentMethod || "Cash") === "Cash").reduce((s, r) => s + Number(r.totalOmset || 0), 0);
      const dayCashExpAll = books.expenses.filter(r => r.date === date && (r.method || "Cash") === "Cash");
      const expenses = dayCashExpAll.filter(r => !isNonExpenseTransfer(r)).reduce((s, r) => s + Number(r.amount || 0), 0);
      const transfers = dayCashExpAll.filter(r => isNonExpenseTransfer(r)).reduce((s, r) => s + Number(r.amount || 0), 0);
      const cashPurchases = purchases.filter(p => p.date === date && (p.method || p.paymentMethod || "Cash") === "Cash").reduce((s, p) => s + Number(p.totalCost || 0), 0);
      const opening = Number(fd.get("opening") || 0), cashIn = Number(fd.get("cashIn") || 0), cashOut = Number(fd.get("cashOut") || 0), counted = Number(fd.get("counted") || 0);
      const expected = opening + sales + cashIn - expenses - cashPurchases - transfers - cashOut;
      return { date, opening, sales, expenses, cashPurchases, transfers, cashIn, cashOut, counted, expected, difference: counted - expected };
    }
    function renderCashClosing() {
      const form = document.getElementById("cashClosingForm");
      const summary = document.getElementById("cashClosingSummary");
      const breakdown = document.getElementById("cashClosingBreakdown");
      if (!form || !summary) return;
      prefillOpeningCashForDate(form);
      const live = cashSnapshot(form);
      const saved = books.cashClosings.find(r => r.id === live.date);
      const snap = saved || live;
      const totalOutAuto = (snap.expenses || 0) + (snap.cashPurchases || 0) + (snap.transfers || 0);
      const hasCounted = Boolean(saved) || (form.elements.counted.value !== "" && form.elements.counted.validity.valid);
      const diff = snap.difference || 0;
      const diffBadge = !hasCounted
        ? `<span class="px-2.5 py-1 rounded-full bg-slate-200 text-slate-700 font-extrabold">Isi uang dihitung untuk cek selisih</span>`
        : diff === 0
          ? `<span class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 font-extrabold">✓ Pas (Selisih Rp 0)</span>`
          : diff > 0
            ? `<span class="px-2.5 py-1 rounded-full bg-amber-100 text-amber-950 border border-amber-300 font-extrabold">Lebih +${rp(diff)}</span>`
            : `<span class="px-2.5 py-1 rounded-full bg-rose-100 text-rose-900 border border-rose-300 font-extrabold">⚠ Kurang −${rp(Math.abs(diff))}</span>`;
      if (breakdown) {
        breakdown.innerHTML = `
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div class="rounded-xl bg-white border border-slate-200 p-2.5"><span class="text-[11px] font-bold text-slate-500 block">Kas Buka</span><strong class="text-sm font-extrabold text-slate-900 tabular-nums">${rp(snap.opening || 0)}</strong></div>
            <div class="rounded-xl bg-white border border-slate-200 p-2.5"><span class="text-[11px] font-bold text-emerald-800 block">+ Jual Tunai</span><strong class="text-sm font-extrabold text-emerald-800 tabular-nums">${rp(snap.sales || 0)}</strong></div>
            <div class="rounded-xl bg-white border border-slate-200 p-2.5"><span class="text-[11px] font-bold text-rose-800 block">− Keluar Tunai</span><strong class="text-sm font-extrabold text-rose-800 tabular-nums">${rp(totalOutAuto + (snap.cashOut || 0))}</strong></div>
            <div class="rounded-xl bg-white border border-emerald-300 p-2.5"><span class="text-[11px] font-extrabold text-emerald-900 block">= Seharusnya di Laci</span><strong class="text-sm font-black text-emerald-950 tabular-nums">${rp(snap.expected || 0)}</strong></div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span class="font-bold text-slate-600">${saved ? `Ditutup pada ${esc(saved.date)} · Dihitung ${rp(saved.counted)}` : "Hitung fisik uang tunai di laci lalu ketik di kolom atas"}</span>
            ${diffBadge}
          </div>`;
      }
      if (saved) {
        summary.textContent = `Sudah ditutup · Seharusnya ${rp(saved.expected)} · Dihitung ${rp(saved.counted)} · Selisih ${diff === 0 ? "Pas Rp 0" : (diff > 0 ? "+" : "−") + rp(Math.abs(diff))}`;
        form.querySelector('button[type="submit"]').hidden = true;
        return;
      }
      form.querySelector('button[type="submit"]').hidden = false;
      if (!form.elements.date.value || form.elements.opening.value === "" || !form.elements.opening.validity.valid) {
        summary.textContent = "Isi tanggal dan uang di laci saat buka untuk menghitung kas seharusnya.";
        return;
      }
      summary.textContent = "Seharusnya ada " + rp(live.expected) + (hasCounted ? " · Selisih " + (diff === 0 ? "Pas Rp 0" : (diff > 0 ? "+" : "−") + rp(Math.abs(diff))) : "");
    }

    // ==================== STOK: TAMBAH & BELI ====================
    async function saveRestock() {
      if (!isAdmin) return showToast("Masuk ke akun pemilik terlebih dahulu.");
      const id = document.getElementById("restockItem").value;
      const qty = Number(document.getElementById("restockQty").value);
      const total = Number(document.getElementById("restockTotal").value) || 0;
      const date = document.getElementById("restockDate").value || todayStr();
      if (isMonthLocked(date.slice(0, 7))) return showToast(`Bulan ${date.slice(0, 7)} sudah dikunci tutup buku.`);
      const item = activeInventory().find(i => i.id === id);
      if (!item) return showToast("Pilih barang terlebih dahulu.");
      if (!Number.isSafeInteger(qty) || qty < 1) return showToast("Jumlah pembelian harus lebih dari 0.");
      const unitCost = total > 0 ? Math.round(total / qty) : Number(item.cost || 0);
      const purchaseRef = doc(collection(db, ...paths("purchases")));
      const invRef = doc(db, ...paths("inventory", id));
      const pubRef = doc(db, "publicCatalog", id);
      try {
        await runTransaction(db, async tx => {
          const cur = await tx.get(invRef);
          const pub = await tx.get(pubRef);
          if (!cur.exists()) throw new Error("Barang sudah dihapus. Muat ulang daftar stok.");
          const stock = Number(cur.data()?.stock || 0) + qty;
          tx.set(purchaseRef, {
            inventoryId: id, name: item.name, qty, totalCost: total, unitCost, date,
            supplier: document.getElementById("restockSupplier").value.trim(),
            invoice: document.getElementById("restockInvoice").value.trim(),
            createdAt: new Date().toISOString()
          });
          const oldStock = Math.max(0, Number(cur.data()?.stock || 0));
          const oldCost = Number(cur.data()?.cost || 0);
          const avgCost = total > 0 ? Math.round((oldStock * oldCost + qty * unitCost) / (oldStock + qty)) : oldCost;
          tx.update(invRef, { stock, cost: avgCost, updatedAt: new Date().toISOString() });
          if (pub.exists()) tx.update(pubRef, { stock });
        });
        document.getElementById("restockCard").close();
        showToast(`Stok "${item.name}" bertambah +${qty} pcs.`);
      } catch (err) {
        showToast("Gagal mencatat pembelian: " + err.message);
      }
    }

    async function archiveOrRestore(id, archive) {
      if (!isAdmin) return;
      const invRef = doc(db, ...paths("inventory", id));
      const pubRef = doc(db, "publicCatalog", id);
      await runTransaction(db, async tx => {
        const pub = await tx.get(pubRef);
        tx.set(invRef, { archivedAt: archive ? new Date().toISOString() : "", updatedAt: new Date().toISOString() }, { merge: true });
        if (archive && pub.exists()) tx.delete(pubRef);
      });
      showToast(archive ? "Barang diarsipkan." : "Barang dipulihkan. Terbitkan lagi bila perlu.");
    }

// ==================== GENERATOR QR MANDIRI v2 (TANPA CDN, V1-V15, SVG & DIRECT DRAW) ====================
    const SjsQR = (() => {
      // Version 1..15 for EC Level M: [totalCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data]
      const VER_M = [
        null,
        [26, 10, 1, 16, 0, 0],
        [44, 16, 1, 28, 0, 0],
        [70, 26, 1, 44, 0, 0],
        [100, 18, 2, 32, 0, 0],
        [134, 24, 2, 43, 0, 0],
        [172, 16, 4, 27, 0, 0],
        [196, 18, 4, 31, 0, 0],
        [242, 22, 2, 38, 2, 39],
        [292, 22, 3, 36, 2, 37],
        [346, 26, 4, 43, 1, 44],
        [404, 30, 1, 50, 4, 51],
        [466, 22, 6, 36, 2, 37],
        [532, 22, 8, 37, 1, 38],
        [581, 24, 4, 40, 5, 41],
        [655, 24, 5, 41, 5, 42]
      ];
      const ALIGN = [
        null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
        [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
        [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70]
      ];
      const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
      for (let i = 0, x = 1; i < 255; i++) {
        EXP[i] = x; LOG[x] = i;
        x = (x << 1) ^ (x & 0x80 ? 0x11d : 0);
      }
      for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
      const gfMul = (a, b) => (a && b) ? EXP[LOG[a] + LOG[b]] : 0;

      function rsPoly(deg) {
        let p = [1];
        for (let i = 0; i < deg; i++) {
          const next = new Array(p.length + 1).fill(0);
          const root = EXP[i];
          for (let j = 0; j < p.length; j++) {
            next[j] ^= p[j];
            next[j + 1] ^= gfMul(p[j], root);
          }
          p = next;
        }
        return p;
      }
      function rsEncode(data, ecLen) {
        const gen = rsPoly(ecLen);
        const rem = new Uint8Array(ecLen);
        for (let i = 0; i < data.length; i++) {
          const factor = data[i] ^ rem[0];
          for (let j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1];
          rem[ecLen - 1] = 0;
          for (let j = 0; j < ecLen; j++) rem[j] ^= gfMul(gen[j + 1], factor);
        }
        return rem;
      }

      function encodeBytes(text) {
        const bytes = new TextEncoder().encode(String(text || ""));
        let ver = 0;
        for (let v = 1; v <= 15; v++) {
          const [, , b1, d1, b2, d2] = VER_M[v];
          const dataCap = b1 * d1 + b2 * d2;
          const countBits = v < 10 ? 8 : 16;
          if (4 + countBits + bytes.length * 8 <= dataCap * 8) { ver = v; break; }
        }
        if (!ver) throw new Error("Teks QR terlalu panjang (" + bytes.length + " byte).");
        const [, ecLen, b1, d1, b2, d2] = VER_M[ver];
        const dataCap = b1 * d1 + b2 * d2;
        const bits = [];
        const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
        pushBits(0b0100, 4);
        pushBits(bytes.length, ver < 10 ? 8 : 16);
        for (const b of bytes) pushBits(b, 8);
        const maxBits = dataCap * 8;
        for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
        while (bits.length % 8) bits.push(0);
        const padBytes = [0xec, 0x11];
        for (let i = 0; bits.length < maxBits; i++) pushBits(padBytes[i & 1], 8);

        const dataCW = new Uint8Array(dataCap);
        for (let i = 0; i < dataCap; i++) {
          let v = 0;
          for (let j = 0; j < 8; j++) v = (v << 1) | bits[i * 8 + j];
          dataCW[i] = v;
        }

        const blocks = [], ecs = [];
        let offset = 0;
        for (let i = 0; i < b1; i++) {
          const blk = dataCW.slice(offset, offset + d1); offset += d1;
          blocks.push(blk); ecs.push(rsEncode(blk, ecLen));
        }
        for (let i = 0; i < b2; i++) {
          const blk = dataCW.slice(offset, offset + d2); offset += d2;
          blocks.push(blk); ecs.push(rsEncode(blk, ecLen));
        }

        const finalCW = [];
        const maxD = Math.max(d1, d2);
        for (let i = 0; i < maxD; i++) for (const blk of blocks) if (i < blk.length) finalCW.push(blk[i]);
        for (let i = 0; i < ecLen; i++) for (const ec of ecs) finalCW.push(ec[i]);

        const size = ver * 4 + 17;
        const mod = Array.from({ length: size }, () => new Int8Array(size));
        const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
        const setFunc = (r, c, dark) => {
          if (r < 0 || c < 0 || r >= size || c >= size) return;
          isFunc[r][c] = 1; mod[r][c] = dark ? 2 : 1;
        };

        for (const [fr, fc] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
          for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
            const dark = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 &&
              (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
            setFunc(fr + dr, fc + dc, dark);
          }
        }
        for (let i = 8; i < size - 8; i++) {
          setFunc(6, i, i % 2 === 0);
          setFunc(i, 6, i % 2 === 0);
        }
        const pos = ALIGN[ver];
        for (const r of pos) for (const c of pos) {
          if ((r === 6 && c === 6) || (r === 6 && c === pos[pos.length - 1]) || (r === pos[pos.length - 1] && c === 6)) continue;
          for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
            setFunc(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
        for (let i = 0; i < 9; i++) { if (i !== 6) { setFunc(8, i, false); setFunc(i, 8, false); } }
        for (let i = size - 8; i < size; i++) { setFunc(8, i, false); setFunc(i, 8, false); }
        setFunc(size - 8, 8, true);

        if (ver >= 7) {
          let rem = ver << 12;
          for (let i = 17; i >= 12; i--) if ((rem >> i) & 1) rem ^= 0x1f25 << (i - 12);
          const vbits = (ver << 12) | rem;
          for (let i = 0; i < 18; i++) {
            const dark = ((vbits >> i) & 1) === 1;
            const a = size - 11 + (i % 3), b = Math.floor(i / 3);
            setFunc(a, b, dark);
            setFunc(b, a, dark);
          }
        }

        const allBits = [];
        for (const cw of finalCW) for (let i = 7; i >= 0; i--) allBits.push((cw >> i) & 1);
        let bi = 0;
        for (let right = size - 1; right >= 1; right -= 2) {
          if (right === 6) right = 5;
          for (let vert = 0; vert < size; vert++) {
            const r = ((right + 1) & 2) === 0 ? size - 1 - vert : vert;
            for (let j = 0; j < 2; j++) {
              const c = right - j;
              if (!isFunc[r][c]) {
                const bit = bi < allBits.length ? allBits[bi++] : 0;
                mod[r][c] = bit ? 2 : 1;
              }
            }
          }
        }

        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            if (!isFunc[r][c] && ((r + c) % 2 === 0)) {
              mod[r][c] = mod[r][c] === 2 ? 1 : 2;
            }
          }
        }
        const fmt = 0x5412;
        for (let i = 0; i <= 5; i++) setFunc(8, i, ((fmt >> (14 - i)) & 1) === 1);
        setFunc(8, 7, ((fmt >> 8) & 1) === 1);
        setFunc(8, 8, ((fmt >> 7) & 1) === 1);
        setFunc(7, 8, ((fmt >> 6) & 1) === 1);
        for (let i = 9; i < 15; i++) setFunc(14 - i, 8, ((fmt >> (14 - i)) & 1) === 1);
        for (let i = 0; i < 7; i++) setFunc(size - 1 - i, 8, ((fmt >> (14 - i)) & 1) === 1);
        for (let i = 0; i < 8; i++) setFunc(8, size - 8 + i, ((fmt >> (7 - i)) & 1) === 1);
        setFunc(size - 8, 8, true);

        return { size, mod };
      }

      function drawTo(ctx, text, x, y, boxSize, quiet = 2) {
        const { size, mod } = encodeBytes(text);
        const total = size + quiet * 2;
        const scale = Math.max(1, Math.floor(boxSize / total));
        const drawn = total * scale;
        const ox = Math.floor(x + (boxSize - drawn) / 2);
        const oy = Math.floor(y + (boxSize - drawn) / 2);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x, y, boxSize, boxSize);
        ctx.fillStyle = "#000000";
        for (let r = 0; r < size; r++) {
          for (let col = 0; col < size; col++) {
            if (mod[r][col] === 2) {
              ctx.fillRect(ox + (col + quiet) * scale, oy + (r + quiet) * scale, scale, scale);
            }
          }
        }
      }

      function toSvg(text, px = 240, quiet = 3) {
        const { size, mod } = encodeBytes(text);
        const total = size + quiet * 2;
        let paths = "";
        for (let r = 0; r < size; r++) {
          for (let col = 0; col < size; col++) {
            if (mod[r][col] === 2) paths += `M${col + quiet},${r + quiet}h1v1h-1z`;
          }
        }
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="Kode QR"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${paths}" fill="#000000"/></svg>`;
      }

      return { drawTo, toSvg };
    })();

    // ==================== QR & STIKER ====================
    function productQrUrl(product) {
      const url = new URL("/produk/", location.origin.startsWith("http") ? location.origin : "https://suryajayasport.com");
      url.searchParams.set("id", product.id);
      return url.toString();
    }
    const SJS_COST_CODE_MAP = { "1": "C", "2": "D", "3": "T", "4": "E", "5": "U", "6": "A", "7": "H", "8": "L", "9": "S", "0": "O" };
    function encodeCostCode(cost) {
      const n = Math.round(Number(cost || 0));
      if (!Number.isFinite(n) || n <= 0) return "";
      return String(n).slice(0, 3).split("").map(d => SJS_COST_CODE_MAP[d] || d).join("");
    }
    function openProductQrModal(id) {
      if (!isAdmin) return;
      const item = inventory.find(i => i.id === id);
      if (!item) return;
      activeQrProduct = item;
      const cc = encodeCostCode(item.cost);
      const prev = document.getElementById("qrCostCodePreview");
      if (prev) prev.textContent = cc ? `Kode modal: ${cc}` : "Modal belum diisi";
      document.getElementById("productQrModal").classList.remove("hidden");
      requestAnimationFrame(() => renderQrLabel(item));
    }
    function drawRoundedRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
    function renderQrToCanvas(canvas, item) {
      const prevCanvas = document.getElementById("niimbotPreviewCanvas");
      if (canvas === prevCanvas) return renderQrLabel(item);
      const ctx = canvas.getContext("2d");
      canvas.width = 591; canvas.height = 354;
      const prev = document.getElementById("niimbotPreviewCanvas");
      renderQrLabel(item);
      if (prev) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(prev, 0, 0);
      }
    }

    async function printBatchQrStickers() {
      const items = activeInventory().filter(i => selectedQrQty.has(i.id));
      if (!items.length) return showToast("Pilih minimal 1 barang terlebih dahulu.");
      const prevActive = activeQrProduct;
      const imgs = [];
      for (const item of items) {
        renderQrLabel(item);
        const srcCanvas = document.getElementById("niimbotPreviewCanvas");
        if (!srcCanvas) continue;
        const dataUrl = srcCanvas.toDataURL("image/png");
        const copies = Math.max(1, Math.min(50, Number(selectedQrQty.get(item.id) || 1)));
        for (let c = 0; c < copies; c++) {
          const img = document.createElement("img");
          img.alt = item.name || "";
          img.src = dataUrl;
          img.style.cssText = "display:block;width:100%;max-width:100mm;height:auto;margin:0 auto 10px;page-break-inside:avoid;";
          try { await img.decode(); } catch {}
          imgs.push(img);
        }
      }
      if (prevActive) renderQrLabel(prevActive);
      const sheet = document.getElementById("stickerPrintSheet");
      sheet.replaceChildren(...imgs);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      document.body.dataset.print = "sticker";
      window.print();
    }

    function renderQrLabel(item) {
      const canvas = document.getElementById("niimbotPreviewCanvas");
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      canvas.width = 591; canvas.height = 354;

      const drawBase = qrSource => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Outer border
        drawRoundedRect(ctx, 8, 8, 575, 338, 18);
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#064E3B";
        ctx.stroke();

        // Top branded header strip
        ctx.save();
        drawRoundedRect(ctx, 8, 8, 575, 58, 16);
        ctx.clip();
        ctx.fillStyle = "#064E3B";
        ctx.fillRect(8, 8, 575, 58);
        ctx.restore();
        // Thin amber accent line under the header strip
        ctx.fillStyle = "#F59E0B";
        ctx.fillRect(8, 66, 575, 4);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 26px Arial, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(String(shopName || "SURYA JAYA SPORT").toUpperCase().slice(0, 22), 24, 46);
        ctx.font = "bold 17px Arial, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText("BERAU • 0823-200-33333", 566, 44);
        ctx.textAlign = "left";

        // Left framed QR box
        drawRoundedRect(ctx, 22, 80, 232, 250, 12);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#064E3B";
        ctx.stroke();
        try {
          SjsQR.drawTo(ctx, productQrUrl(item), 34, 90, 208, 2);
        } catch (err) {
          console.error("QR stiker gagal:", err);
        }
        ctx.fillStyle = "#064E3B";
        ctx.font = "bold 15px Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("SCAN CEK PRODUK", 138, 320);
        ctx.textAlign = "left";

        // Right product details (auto-balanced vertically — no awkward empty white gap)
        const rightX = 272;
        const rightW = 296;
        const rawName = String(item.name || "").trim();
        const variant = [...new Set([item.size, item.color].map(v => String(v || "").trim()).filter(Boolean))].join(" · ");

        const splitLines = (text, font, maxW, maxL) => {
          ctx.font = font;
          const words = text.split(/\s+/).filter(Boolean);
          const out = [];
          let line = "";
          for (const w of words) {
            const test = line ? line + " " + w : w;
            if (ctx.measureText(test).width > maxW && line) {
              out.push(line);
              line = w;
              if (out.length >= maxL) return out;
            } else line = test;
          }
          if (line && out.length < maxL) out.push(line);
          return out.length ? out : ["-"];
        };

        let nameFont = "bold 34px Arial, sans-serif";
        let lineH = 38;
        let nameLines = splitLines(rawName, nameFont, rightW, 3);
        if (nameLines.length > 2) {
          nameFont = "bold 27px Arial, sans-serif";
          lineH = 32;
          nameLines = splitLines(rawName, nameFont, rightW, 3);
        } else if (nameLines.length === 2) {
          nameFont = "bold 30px Arial, sans-serif";
          lineH = 35;
          nameLines = splitLines(rawName, nameFont, rightW, 2);
        }

        const pillH = nameLines.length === 1 && !variant ? 68 : 58;
        const pillY = 296 - pillH;
        const topZoneStart = 82;
        const topZoneEnd = pillY - 12;
        const textBlockH = nameLines.length * lineH + (variant ? 26 : 0);
        let curY = Math.round(topZoneStart + Math.max(10, (topZoneEnd - topZoneStart - textBlockH) / 2)) + lineH * 0.72;

        ctx.fillStyle = "#064E3B";
        ctx.font = nameFont;
        for (const ln of nameLines) {
          ctx.fillText(ln, rightX, curY);
          curY += lineH;
        }
        if (variant) {
          ctx.fillStyle = "#475569";
          ctx.font = "bold 19px Arial, sans-serif";
          ctx.fillText(variant.slice(0, 28), rightX, curY + 2);
        }

        // High-contrast price pill
        drawRoundedRect(ctx, rightX, pillY, rightW, pillH, 12);
        ctx.fillStyle = "#064E3B";
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = pillH >= 64 ? "bold 36px Arial, sans-serif" : "bold 33px Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(rp(item.price), rightX + rightW / 2, pillY + Math.round(pillH * 0.68));
        ctx.textAlign = "left";

        // SKU code & secret 3-digit cost code footer
        ctx.fillStyle = "#064E3B";
        ctx.font = "bold 20px monospace";
        ctx.fillText("KODE: " + (item.code || "-"), rightX, 326);
        const showCostCode = document.getElementById("qrIncludeCostCode")?.checked !== false;
        const cc = showCostCode ? encodeCostCode(item.cost) : "";
        if (cc) {
          ctx.fillStyle = "#334155";
          ctx.font = "bold 20px monospace";
          ctx.textAlign = "right";
          ctx.fillText(cc, 566, 326);
          ctx.textAlign = "left";
        }
        lastStickerCanvas = canvas;
      };

      drawBase();
    }
    function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
      const words = text.split(" ");
      let line = "", lines = 0;
      for (const w of words) {
        const test = line ? line + " " + w : w;
        if (ctx.measureText(test).width > maxW && line) {
          ctx.fillText(line, x, y + lines * lineH);
          line = w;
          lines++;
          if (lines >= maxLines) return;
        } else line = test;
      }
      if (line) ctx.fillText(line, x, y + lines * lineH);
    }
    function downloadSticker() {
      if (!lastStickerCanvas || !activeQrProduct) return;
      lastStickerCanvas.toBlob(blob => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `label-${(activeQrProduct.code || "item").replace(/[^a-zA-Z0-9-]/g, "")}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }, "image/png");
    }

    // ==================== SCANNER ====================
    let scanLocked = false;
    function closeScannerModal() {
      stopLiveCamera();
      document.getElementById("scannerModal").classList.add("hidden");
      scanLocked = false;
    }
    const QR_ACTIVITY_KEY = "sjs-qr-activity-v1";
    function recordQrActivity(kind) {
      try {
        const log = JSON.parse(localStorage.getItem(QR_ACTIVITY_KEY) || "{}");
        const d = todayStr();
        if (!log[d]) log[d] = { ok: 0, fail: 0, in: 0, out: 0 };
        if (kind === "ok") log[d].ok = (log[d].ok || 0) + 1;
        else if (kind === "fail") log[d].fail = (log[d].fail || 0) + 1;
        else if (kind === "in") log[d].in = (log[d].in || 0) + 1;
        else if (kind === "out") log[d].out = (log[d].out || 0) + 1;
        const keys = Object.keys(log).sort();
        if (keys.length > 14) for (const k of keys.slice(0, keys.length - 14)) delete log[k];
        localStorage.setItem(QR_ACTIVITY_KEY, JSON.stringify(log));
        renderQrActivityChart();
      } catch {}
    }

    function handleScannedCode(code, fromLiveCam = false) {
      if (fromLiveCam) {
        if (scanLocked) return;
        scanLocked = true;
      }
      const raw = String(code || "").trim();
      const q = raw.toLowerCase();
      let urlId = "";
      let urlCode = "";
      try {
        const parsed = new URL(raw);
        urlId = (parsed.searchParams.get("id") || "").trim();
        urlCode = (parsed.searchParams.get("code") || "").trim().toLowerCase();
      } catch {}
      const items = activeInventory();
      const found = (urlId && items.find(i => i.id === urlId))
        || (urlCode && items.find(i => i.code && i.code.toLowerCase() === urlCode))
        || items.find(i => i.id === raw)
        || items.find(i => i.code && i.code.toLowerCase() === q)
        || items.find(i => i.code && q.includes(i.code.toLowerCase()))
        || items.find(i => i.id && q.includes(i.id.toLowerCase()));
      if (!found) {
        recordQrActivity("fail");
        if (fromLiveCam) setTimeout(() => { scanLocked = false; }, 1500);
        return showToast(`Kode "${raw}" tidak ditemukan.`);
      }
      recordQrActivity("ok");

      const rows = [...document.querySelectorAll("#saleItemsContainer > div")];
      const existingRow = rows.find(r => r.dataset.invId === found.id);
      if (existingRow) {
        const qtyInput = existingRow.querySelector(".item-qty");
        qtyInput.value = (parseInt(qtyInput.value, 10) || 1) + 1;
      } else {
        const emptyRow = rows.find(r => !r.dataset.invId && !r.querySelector(".item-name-input").value.trim());
        if (emptyRow) emptyRow.remove();
        addSaleItemRow(found);
      }
      calculateSaleTotals();
      closeScannerModal();
      showToast(`Ditambahkan (1 pcs): ${found.name}`);
    }
    // Pustaka pemindai QR (html5-qrcode, 375 KB) dimuat malas: hanya diunduh saat
    // pertama kali dipakai memindai, bukan saat halaman admin dibuka.
    let qrLibPromise = null;
    function ensureQrLib() {
      if (window.Html5Qrcode) return Promise.resolve();
      if (!qrLibPromise) {
        qrLibPromise = new Promise((resolve, reject) => {
          const s = document.createElement("script");
          s.src = "https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js";
          s.onload = () => (window.Html5Qrcode ? resolve() : reject(new Error("QR_LIB_LOAD_FAILED")));
          s.onerror = () => reject(new Error("QR_LIB_LOAD_FAILED"));
          document.head.appendChild(s);
        }).catch(err => { qrLibPromise = null; throw err; });
      }
      return qrLibPromise;
    }
    function stopLiveCamera() {
      document.getElementById("liveScannerWrapper").classList.add("hidden");
      document.getElementById("btnToggleLiveCam").innerHTML = `<i class="fa-solid fa-video"></i> <span>Nyalakan Kamera Live Scanner</span>`;
      if (html5QrScanner && isScannerRunning) {
        isScannerRunning = false;
        html5QrScanner.stop().catch(() => {});
      }
    }

    // ==================== QRIS (EMVCo TLV + CRC16-CCITT UTF-8) ====================
    function crc16(str) {
      const bytes = new TextEncoder().encode(String(str || ""));
      let crc = 0xFFFF;
      for (let i = 0; i < bytes.length; i++) {
        crc ^= bytes[i] << 8;
        for (let j = 0; j < 8; j++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
      }
      return crc.toString(16).toUpperCase().padStart(4, "0");
    }
    function parseEmvTlv(raw) {
      const s = String(raw || "").trim().replace(/[\r\n]+/g, "");
      const tags = [];
      let i = 0;
      while (i + 4 <= s.length) {
        const id = s.slice(i, i + 2);
        const lenStr = s.slice(i + 2, i + 4);
        if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lenStr)) return null;
        const len = Number(lenStr);
        const valStart = i + 4;
        const valEnd = valStart + len;
        if (valEnd > s.length) return null;
        tags.push({ id, value: s.slice(valStart, valEnd) });
        i = valEnd;
      }
      return i === s.length && tags.length > 0 ? tags : null;
    }
    function makeDynamicQrisPayload(basePayload, amount) {
      const clean = String(basePayload || "").trim().replace(/[\r\n]+/g, "");
      const amt = Math.round(Number(amount || 0));
      const tags = parseEmvTlv(clean);
      if (!tags) return { payload: clean, valid: false, isDynamic: false };
      // Remove existing CRC (63) and existing Amount (54)
      const filtered = tags.filter(t => t.id !== "63" && t.id !== "54");
      const useDynamic = amt > 0;
      // Set Point of Initiation Method (tag 01): "12" = dynamic, "11" = static
      const tag01 = filtered.find(t => t.id === "01");
      if (tag01) tag01.value = useDynamic ? "12" : "11";
      if (useDynamic) {
        const amtStr = String(amt);
        const amtTag = { id: "54", value: amtStr };
        // EMVCo order: insert tag 54 right after tag 53 (Currency) or before tag 58 (Country)
        const idx53 = filtered.findIndex(t => t.id === "53");
        const idx58 = filtered.findIndex(t => t.id === "58");
        if (idx53 >= 0) filtered.splice(idx53 + 1, 0, amtTag);
        else if (idx58 >= 0) filtered.splice(idx58, 0, amtTag);
        else filtered.push(amtTag);
      }
      const body = filtered.map(t => t.id + String(t.value.length).padStart(2, "0") + t.value).join("") + "6304";
      return { payload: body + crc16(body), valid: true, isDynamic: useDynamic };
    }
    function buildQrisPayload(raw) {
      const input = String(raw || "").trim().replace(/[\r\n]+/g, "");
      if (input.startsWith("000201")) {
        // Re-validate and normalize CRC on pasted/scanned official QRIS string
        const res = makeDynamicQrisPayload(input, 0);
        return res.valid ? res.payload : input;
      }
      const nmid = input.replace(/[^a-zA-Z0-9]/g, "");
      const t26c = "0015id.co.qris.www01" + String(nmid.length).padStart(2, "0") + nmid + "0203A01";
      const t26 = "26" + String(t26c.length).padStart(2, "0") + t26c;
      const name = QRIS_MERCHANT_TITLE.slice(0, 25);
      const city = "BERAU";
      const base = "000201010211" + t26 + "5204594153033605802ID" + "59" + String(name.length).padStart(2, "0") + name
        + "60" + String(city.length).padStart(2, "0") + city + "6304";
      return base + crc16(base);
    }
    function renderQrisScreen() {
      const box = document.getElementById("qrisCodeCanvas");
      const wantDynamic = document.getElementById("qrisDynamicToggle")?.checked !== false;
      const amt = wantDynamic ? Math.max(0, Math.round(Number(currentSaleTotalAmount || 0))) : 0;
      const qris = makeDynamicQrisPayload(savedQrisPayload, amt);
      document.getElementById("qrisAmountLabel").textContent = amt > 0 ? rp(amt) : (document.getElementById("previewTotalOmset")?.textContent || "Rp 0");
      document.getElementById("qrisShopLabel").textContent = QRIS_MERCHANT_TITLE;
      document.getElementById("qrisNmidLabel").textContent = QRIS_MERCHANT_NMID;
      const noteEl = document.getElementById("qrisValidNote");
      if (noteEl) {
        if (!qris.valid) {
          noteEl.textContent = "⚠ Format teks QRIS tidak valid. Unggah foto QRIS resmi toko Anda di bawah.";
          noteEl.className = "text-[11px] font-bold text-rose-700";
        } else {
          noteEl.textContent = qris.isDynamic
            ? `✅ QRIS Dinamis valid (CRC ${qris.payload.slice(-4)}) · nominal otomatis ${rp(amt)}`
            : `✅ QRIS Statis valid (CRC ${qris.payload.slice(-4)}) · pembeli ketik nominal manual`;
          noteEl.className = "text-[11px] font-bold text-emerald-700";
        }
      }
      box.innerHTML = "";
      try {
        box.innerHTML = SjsQR.toSvg(qris.payload, 250, 4);
      } catch (err) {
        console.error("QRIS gagal:", err);
        box.textContent = "Gagal membuat QRIS.";
      }
      document.getElementById("qrisRawStringInput").value = savedQrisPayload;
    }
    async function saveQrisPayload(raw) {
      if (!raw || !isAdmin) return showToast("Masuk sebagai pemilik untuk menyimpan QRIS.");
      savedQrisPayload = buildQrisPayload(raw);
      renderQrisScreen();
      await saveConfig({ qrisPayload: savedQrisPayload });
      showToast("QRIS disimpan.");
    }

    // ==================== KONFIGURASI (settings/config) ====================
    async function saveConfig(patch) {
      if (!isAdmin) return false;
      try {
        await setDoc(doc(db, ...paths("settings", "config")), { ...patch, updatedAt: new Date().toISOString() }, { merge: true });
        return true;
      } catch (e) {
        showToast("Gagal menyimpan pengaturan: " + (e.message || "izin ditolak"));
        return false;
      }
    }
    let lockedBookMonths = new Set();
    let umkmTaxType = localStorage.getItem("sjs-umkm-tax-type") || "op";
    let monthlyRevenueTarget = Number(localStorage.getItem("sjs-monthly-revenue-target") || 75000000);
    function isMonthLocked(ym) {
      return Boolean(ym && lockedBookMonths.has(String(ym).slice(0, 7)));
    }
    function renderBookLockButton() {
      const btn = document.getElementById("btnToggleBookLock");
      const month = document.getElementById("bookMonth")?.value || todayStr().slice(0, 7);
      if (!btn) return;
      const locked = isMonthLocked(month);
      btn.className = locked
        ? "shop-button !min-h-10 !py-2 !px-3.5 !text-xs bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300"
        : "shop-button shop-button-secondary !min-h-10 !py-2 !px-3.5 !text-xs";
      btn.innerHTML = locked
        ? `<i class="fa-solid fa-lock" aria-hidden="true"></i> ${esc(month)} Terkunci (Buka)`
        : `<i class="fa-solid fa-unlock" aria-hidden="true"></i> Kunci Tutup Buku`;
    }

    function applyConfig(data) {
      if (data.shopName) setShopName(data.shopName);
      if (data.qrisPayload) savedQrisPayload = (data.qrisPayload.includes("63048E12") || data.qrisPayload.includes("id.co.qris.www0115")) ? QRIS_DEFAULT_PAYLOAD : buildQrisPayload(data.qrisPayload);
      costCodeDigits = String(data.costCodeDigits || "");
      geminiApiKey = String(data.geminiApiKey || "");
      lockedBookMonths = new Set(Array.isArray(data.lockedBookMonths) ? data.lockedBookMonths.map(String) : []);
      if (Number(data.monthlyRevenueTarget) > 0) {
        monthlyRevenueTarget = Number(data.monthlyRevenueTarget);
        localStorage.setItem("sjs-monthly-revenue-target", String(monthlyRevenueTarget));
      }
      renderBookLockButton();
      if (isAdmin) renderOwnerBooks();
      const keyBadge = document.getElementById("geminiKeyStatus");
      if (keyBadge) keyBadge.textContent = geminiApiKey ? "API Key tersimpan (siap pakai)" : "Belum diatur";
    }

    // ==================== LISTENER REAL-TIME ====================
    function startPublicListener() {
      onSnapshot(collection(db, "publicCatalog"), snap => {
        publicCatalog = snap.docs.map(d => ({ ...d.data(), id: d.id }));
        catalogLoadState = "ready";
        renderProductCatalog();
        renderCart();
        if (isAdmin) renderInventory();
      }, () => {
        catalogLoadState = "error";
        renderProductCatalog();
        updateSyncStatus(false, "Katalog gagal dimuat");
      });
    }

    // ==================== SERVIS PASANG SENAR + NOTIFIKASI WA ====================
    const STRINGING_LOCAL_KEY = "sjs-stringing-jobs-v1";
    let stringingJobs = [];
    let stringingFilter = "active";
    try {
      const cachedJobs = JSON.parse(localStorage.getItem(STRINGING_LOCAL_KEY) || "[]");
      if (Array.isArray(cachedJobs)) stringingJobs = cachedJobs;
    } catch {}

    function normalizeWaPhone(raw) {
      const digits = String(raw || "").replace(/[^\d]/g, "");
      if (!digits) return "";
      if (digits.startsWith("0")) return "62" + digits.slice(1);
      if (digits.startsWith("8")) return "62" + digits;
      return digits;
    }

    function buildStringingReadyWaUrl(job) {
      const msg = [
        `Halo Kak *${job.customer || "Pelanggan"}*,`,
        `Raket *${job.racket || "Badminton"}* dengan senar *${job.stringName || "-"}*${job.tension ? ` (tarikan *${job.tension}*)` : ""} sudah *selesai dipasang* dan siap diambil di *${shopName}*.`,
        job.note ? `Catatan: ${job.note}` : "",
        `📍 Jl. Ahmad Yani No. 37, Tanjung Redeb (buka setiap hari 08.00–21.00 WITA). Terima kasih! 🏸`
      ].filter(Boolean).join("\n");
      const phone = normalizeWaPhone(job.phone);
      return phone ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    }

    async function persistStringingJobs(nextJobs) {
      stringingJobs = nextJobs.slice(0, 150);
      try { localStorage.setItem(STRINGING_LOCAL_KEY, JSON.stringify(stringingJobs)); } catch {}
      renderStringingQueue();
      if (!isAdmin) return;
      try {
        await setDoc(doc(db, ...paths("settings", "stringingJobs")), {
          jobs: stringingJobs,
          updatedAt: new Date().toISOString()
        }, { merge: true });
      } catch (e) {
        console.error("saveStringingJobs", e);
        showToast(" Disimpan lokal (sinkron cloud tertunda).");
      }
    }

    function refreshStringingDatalist() {
      const dl = document.getElementById("stringingSenarOptions");
      if (!dl) return;
      const strings = activeInventory().filter(i => isSenarBadminton(i));
      dl.innerHTML = [
        `<option value="Senar Bawa Sendiri (Jasa Pasang)"></option>`,
        ...strings.map(i => {
          const v = [i.color, i.size].filter(Boolean).join(" ");
          const label = `${i.name}${v ? ` (${v})` : ""} — ${rp(i.price)} [Stok ${Number(i.stock || 0)}]`;
          return `<option value="${esc(label)}"></option>`;
        })
      ].join("");
    }

    function renderStringingQueue() {
      const badge = document.getElementById("posStringingActiveBadge");
      const activeJobs = stringingJobs.filter(j => j.status !== "diambil");
      if (badge) {
        badge.textContent = String(activeJobs.length);
        badge.classList.toggle("hidden", activeJobs.length === 0);
      }
      const listEl = document.getElementById("stringingQueueList");
      const countEl = document.getElementById("stringingCountSummary");
      if (!listEl) return;
      document.querySelectorAll("#stringingFilterBar [data-str-filter]").forEach(btn => {
        btn.classList.toggle("is-active", btn.dataset.strFilter === stringingFilter);
      });
      const shown = stringingJobs.filter(j => stringingFilter === "done" ? j.status === "diambil" : j.status !== "diambil");
      if (countEl) countEl.textContent = `${shown.length} ${stringingFilter === "done" ? "riwayat selesai" : "raket aktif"}`;
      if (!shown.length) {
        listEl.innerHTML = `<p class="rounded-2xl border border-dashed border-slate-300 bg-slate-50 py-8 px-4 text-center text-xs font-bold text-slate-500">${stringingFilter === "done" ? "Belum ada riwayat servis senar yang sudah diambil." : "Belum ada antrean pasang senar aktif saat ini."}</p>`;
        return;
      }
      listEl.innerHTML = shown.map(j => {
        const isReady = j.status === "selesai";
        const isPicked = j.status === "diambil";
        const statusChip = isPicked
          ? `<span class="px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[11px] font-extrabold">Sudah Diambil</span>`
          : isReady
            ? `<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-extrabold">✓ Selesai · Siap Ambil</span>`
            : `<span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-950 border border-amber-300 text-[11px] font-extrabold">⏳ Dalam Antrean / Disenar</span>`;
        const waUrl = buildStringingReadyWaUrl(j);
        return `<div class="rounded-2xl border border-slate-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="space-y-1 min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <strong class="text-sm font-extrabold text-slate-900">${esc(j.customer)}</strong>
              ${j.phone ? `<span class="text-xs font-mono font-bold text-slate-500">${esc(j.phone)}</span>` : ""}
              ${statusChip}
            </div>
            <p class="text-xs font-bold text-slate-800">🏸 ${esc(j.racket)} · <span class="text-emerald-800">${esc(j.stringName)}</span>${j.tension ? ` · <strong class="text-amber-900">${esc(j.tension)}</strong>` : ""}</p>
            <p class="text-[11px] font-semibold text-slate-500">${esc(j.date || "")}${j.note ? ` · ${esc(j.note)}` : ""}</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 shrink-0">
            ${!isReady && !isPicked ? `<button type="button" data-str-ready="${esc(j.id)}" class="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold">✓ Tandai Selesai</button>` : ""}
            ${!isPicked ? `<a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" data-str-wa="${esc(j.id)}" class="px-3 py-1.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-950 text-xs font-extrabold inline-flex items-center gap-1.5"><i class="fa-brands fa-whatsapp text-sm" aria-hidden="true"></i> Kabari WA</a>` : ""}
            ${isReady ? `<button type="button" data-str-picked="${esc(j.id)}" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold">Sudah Diambil</button>` : ""}
            <button type="button" data-str-del="${esc(j.id)}" title="Hapus catatan servis" class="w-8 h-8 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-extrabold inline-flex items-center justify-center"><i class="fa-regular fa-trash-can" aria-hidden="true"></i></button>
          </div>
        </div>`;
      }).join("");
    }

    function startAdminListeners() {
      stopAdminListeners();
      const watch = (name, assign, render) => {
        adminUnsubscribers.push(onSnapshot(collection(db, ...paths(name)), snap => {
          assign(snap.docs.map(d => ({ ...d.data(), id: d.id })));
          render();
        }, () => updateSyncStatus(false, "Akses cloud gagal")));
      };
      watch("inventory", rows => { inventory = rows; }, () => {
        renderInventory();
        renderTransactions();
        renderOwnerBooks();
        refreshStringingDatalist();
        if (activeQrProduct) {
          const x = inventory.find(i => i.id === activeQrProduct.id);
          if (x) { activeQrProduct = x; renderQrLabel(x); }
        }
      });
      watch("transactions", rows => {
        transactions = rows.filter(r => !r.cancelledAt);
        cancelledTransactions = rows.filter(r => r.cancelledAt);
      }, () => {
        renderTransactions();
        renderOwnerBooks();
      });
      watch("purchases", rows => { purchases = rows; }, () => renderOwnerBooks());
      watch("expenses", rows => { books.expenses = rows; }, () => renderOwnerBooks());
      watch("cashClosings", rows => { books.cashClosings = rows; }, () => renderOwnerBooks());
      adminUnsubscribers.push(onSnapshot(doc(db, ...paths("settings", "config")), snap => {
        applyConfig(snap.data() || {});
      }, () => {}));
      adminUnsubscribers.push(onSnapshot(doc(db, ...paths("settings", "stringingJobs")), snap => {
        const data = snap.data();
        if (Array.isArray(data?.jobs)) {
          stringingJobs = data.jobs;
          try { localStorage.setItem(STRINGING_LOCAL_KEY, JSON.stringify(stringingJobs)); } catch {}
        }
        renderStringingQueue();
      }, () => renderStringingQueue()));
      updateSyncStatus(true, "Cloud Online");
    }
    function stopAdminListeners() {
      adminUnsubscribers.forEach(stop => stop());
      adminUnsubscribers = [];
      inventory = []; transactions = []; cancelledTransactions = []; purchases = [];
      books.expenses = []; books.cashClosings = [];
    }

    // ==================== STATUS LOGIN ====================
    function applyAuthState() {
      document.body.classList.toggle("sjs-admin", isAdmin);
      const syncStickyOffsets = () => {
        const h = document.querySelector(".shop-header");
        if (h) document.documentElement.style.setProperty("--sjs-header-h", h.offsetHeight + "px");
        const pm = document.getElementById("adminPastelMenu");
        const pmH = (pm && !pm.hidden && window.innerWidth > 1024) ? pm.offsetHeight : 0;
        document.documentElement.style.setProperty("--sjs-pastel-h", pmH + "px");
      };
      requestAnimationFrame(syncStickyOffsets);
      if (!window.__sjsStickyResizeBound) {
        window.__sjsStickyResizeBound = true;
        window.addEventListener("resize", syncStickyOffsets);
      }
      document.getElementById("adminModeText").textContent = isAdmin ? "Admin Aktif" : "Masuk Pemilik";
      document.getElementById("adminModeIcon").className = isAdmin ? "fa-solid fa-unlock-keyhole" : "fa-solid fa-lock";
      document.getElementById("mainNavigation").hidden = !isAdmin;
      const qm = document.getElementById("adminPastelMenu"); if (qm) qm.hidden = !isAdmin;
      document.getElementById("syncStatusBadge").classList.toggle("hidden", !isAdmin);
      document.getElementById("btnToggleTabletMode")?.classList.toggle("hidden", !isAdmin);
      document.getElementById("currentDateBadge").classList.toggle("hidden", !isAdmin);
      document.getElementById("shopHeaderTrigger").classList.toggle("hidden", !isAdmin);
      document.getElementById("sjsAiFab").classList.toggle("hidden", !isAdmin);
      document.getElementById("readOnlyBannerKasir").classList.toggle("hidden", isAdmin);
      document.getElementById("readOnlyBannerInv").classList.toggle("hidden", isAdmin);
      document.getElementById("salesEntryCard").classList.toggle("hidden", !isAdmin);
      document.getElementById("adminLoginPanel").classList.toggle("hidden", isAdmin);
      document.getElementById("adminActivePanel").classList.toggle("hidden", !isAdmin);
      document.getElementById("cloudStatusLine").textContent = isAdmin ? "Sesi pemilik aktif." : "Masuk untuk mengelola toko.";
      if (!isAdmin) {
        document.getElementById("sjsAiBox").classList.add("hidden");
        for (const id of ["transactionTableBody", "transactionMobileList", "inventoryTableBody", "inventoryMobileList",
          "ownerMonthlyReport", "expenseList", "ownerPurchaseHistory", "sjsAiChatLog", "receiptPreviewBody",
          "receiptPrintSheet", "reportPrintSheet", "stickerPrintSheet"]) {
          const el = document.getElementById(id);
          if (el) el.innerHTML = "";
        }
        for (const d of document.querySelectorAll("dialog[open]")) d.close();
        switchWorkspace("catalog");
      }
      renderProductCatalog();
      renderInventory();
      renderTransactions();
      renderOwnerBooks();
      updatePosLiveStats();
    }

    // ==================== NAVIGASI ====================
    const WORKSPACES = {
      dashboard: { btn: "tabBtnDashboard", panel: "viewDashboard" },
      kasir: { btn: "tabBtnKasir", panel: "viewKasir" },
      sales: { btn: "tabBtnSales", panel: "viewKasir" },
      inventory: { btn: "tabBtnInventory", panel: "viewInventory" },
      books: { btn: "tabBtnBooks", panel: "viewBooks" },
      backup: { btn: "tabBtnBackup", panel: "viewBackup" }
    };
    function switchWorkspace(name) {
      const target = isAdmin ? (WORKSPACES[name] ? name : "kasir") : "catalog";
      for (const [key, cfg] of Object.entries(WORKSPACES)) {
        document.getElementById(cfg.btn).setAttribute("aria-current", key === target ? "page" : "false");
      }
      const panel = WORKSPACES[target]?.panel || "viewCatalog";
      for (const p of ["viewCatalog", "viewDashboard", "viewKasir", "viewInventory", "viewBooks", "viewBackup"]) {
        document.getElementById(p).classList.toggle("hidden", p !== panel);
      }
      document.getElementById("cashierWorkspace").hidden = target !== "kasir";
      document.getElementById("salesHistoryWorkspace").hidden = target !== "sales";
      if (target === "sales") {
        renderTransactions();
        requestAnimationFrame(() => Object.values(charts).forEach(c => c.resize()));
      }
      if (target === "books") {
        renderOwnerBooks();
        requestAnimationFrame(() => Object.values(charts).forEach(c => c.resize()));
      }
      if (target === "backup") updateBackupSummaryCards();
      if (target === "inventory") { renderInventory(); requestAnimationFrame(() => Object.values(charts).forEach(c => c.resize())); }
      if (target === "dashboard") renderDashboard();
    }
    function openDialog(id) {
      const d = document.getElementById(id);
      const s = d.querySelector("[data-dialog-status]");
      if (s) s.textContent = "";
      if (!d.open) d.showModal();
    }

    // ==================== ASISTEN TOKO (LOKAL) ====================
    function assistantAdd(role, text) {
      const log = document.getElementById("sjsAiChatLog");
      const b = document.createElement("div");
      b.className = role === "user"
        ? "ml-auto max-w-[85%] rounded-2xl bg-blue-700 px-3.5 py-2.5 text-white whitespace-pre-line break-words"
        : "mr-auto max-w-[92%] rounded-2xl border border-blue-100 bg-white px-3.5 py-2.5 whitespace-pre-line break-words";
      b.textContent = text;
      log.append(b);
      log.scrollTop = log.scrollHeight;
    }
    function periodSum(from, to) {
      const sales = transactions.filter(t => t.date >= from && t.date <= to);
      const exp = books.expenses.filter(e => e.date >= from && e.date <= to && !isNonExpenseTransfer(e));
      const omset = sales.reduce((s, t) => s + Number(t.totalOmset || 0), 0);
      const laba = sales.reduce((s, t) => s + Number(t.totalProfit || 0), 0);
      const pengeluaran = exp.reduce((s, e) => s + Number(e.amount || 0), 0);
      return { omset, laba, pengeluaran, count: sales.length };
    }
    function answerAssistant(text) {
      const t = assistantKey(text);
      const today = todayStr();
      if (/omzet hari ini|penjualan hari ini/.test(t)) {
        const s = periodSum(today, today);
        return `Omzet hari ini ${rp(s.omset)} dari ${s.count} transaksi. Laba kotor ${rp(s.laba)}.`;
      }
      if (/omzet kemarin|penjualan kemarin/.test(t)) {
        const y = shiftDate(today, -1);
        const s = periodSum(y, y);
        return `Omzet kemarin ${rp(s.omset)} dari ${s.count} transaksi. Laba kotor ${rp(s.laba)}.`;
      }
      if (/laba rugi|untung|bulan ini/.test(t)) {
        const s = periodSum(today.slice(0, 7) + "-01", today);
        return `Bulan ini: omzet ${rp(s.omset)}, laba kotor ${rp(s.laba)}, pengeluaran ${rp(s.pengeluaran)}, untung/rugi usaha ${rp(s.laba - s.pengeluaran)}.`;
      }
      if (/stok habis|habis/.test(t)) {
        const empty = activeInventory().filter(i => Number(i.stock || 0) <= 0);
        return empty.length
          ? `Barang stok habis (${empty.length} item):\n` + empty.map(i => `• ${formatItemLabel(i)} — ${rp(i.price)}`).join("\n")
          : "Tidak ada barang aktif yang stoknya habis.";
      }
      if (/ringkasan stok|total stok|nilai stok/.test(t)) {
        const items = activeInventory();
        const totalUnits = items.reduce((sum, i) => sum + Number(i.stock || 0), 0);
        const totalCost = items.reduce((sum, i) => sum + Number(i.stock || 0) * Number(i.cost || 0), 0);
        const lowCount = items.filter(i => Number(i.stock || 0) < LOW_STOCK_LIMIT).length;
        const outCount = items.filter(i => Number(i.stock || 0) <= 0).length;
        return `Ringkasan stok aktif:\n• Jenis barang: ${items.length} item\n• Total unit: ${totalUnits} pcs\n• Nilai modal stok: ${rp(totalCost)}\n• Stok menipis (<${LOW_STOCK_LIMIT}): ${lowCount} item (habis: ${outCount})`;
      }
      if (/perlu dibeli|beli lagi|restok|stok hampir habis|stok menipis/.test(t)) {
        const low = activeInventory().filter(i => Number(i.stock || 0) < LOW_STOCK_LIMIT);
        return low.length
          ? "Stok menipis, prioritaskan kulakan:\n" + low.map(i => `• ${formatItemLabel(i)} — sisa ${Number(i.stock || 0)} pcs`).join("\n")
          : "Semua stok aktif masih di atas batas menipis.";
      }
      if (/terlaris/.test(t)) {
        const from = shiftDate(today, -29);
        const map = new Map();
        for (const tx of transactions) if (tx.date >= from) for (const it of tx.items || []) {
          map.set(it.name, (map.get(it.name) || 0) + Number(it.qty || 0));
        }
        const rows = [...map].sort((a, b) => b[1] - a[1]).slice(0, 5);
        return rows.length ? "Terlaris 30 hari:\n" + rows.map(([n, q], i) => `${i + 1}. ${n} — ${q} pcs`).join("\n") : "Belum ada penjualan 30 hari terakhir.";
      }
      const stokMatch = text.match(/stok\s+(.+)$/i) || text.match(/cek\s+(.+)$/i);
      if (stokMatch) {
        const term = assistantKey(stokMatch[1]);
        const matches = activeInventory().filter(i => assistantKey([i.code, i.name, i.size, i.color].join(" ")).includes(term));
        if (!matches.length) return `Tidak ada barang aktif yang cocok dengan "${stokMatch[1]}".`;
        return matches.slice(0, 8).map(i => `• ${formatItemLabel(i)} — sisa ${Number(i.stock || 0)} pcs | ${rp(i.price)}`).join("\n");
      }
      return `Perintah belum dikenali. Coba: "Omzet hari ini", "Laba rugi bulan ini", "Terlaris 30 hari", "Barang apa yang perlu dibeli lagi?", "Cek stok raket", "Catat jual 2 SJS-001 bayar QRIS", atau "Catat pengeluaran listrik 150000 tunai".`;
    }
    async function handleAssistantInput(raw) {
      const text = String(raw || "").trim();
      if (!text || !isAdmin) return;
      assistantAdd("user", text);
      document.getElementById("sjsAiInput").value = "";

      const jualMatch = text.match(/^(?:catat\s+)?jual\s+(\d+)\s+(.+?)(?:\s+bayar\s+(.+))?$/i);
      if (jualMatch) {
        const qty = Number(jualMatch[1]);
        const term = assistantKey(jualMatch[2]);
        const payText = assistantKey(jualMatch[3] || "cash");
        const method = /qris/.test(payText) ? "QRIS" : /transfer|tf/.test(payText) ? "Transfer" : /kartu|debit/.test(payText) ? "Kartu" : "Cash";
        const found = activeInventory().find(i => assistantKey(i.code) === term)
          || activeInventory().find(i => assistantKey([i.code, i.name].join(" ")).includes(term));
        if (!found) return assistantAdd("assistant", `Barang "${jualMatch[2]}" tidak ditemukan.`);
        if (Number(found.stock || 0) < qty) return assistantAdd("assistant", `Stok ${found.name} tersisa ${Number(found.stock || 0)} pcs.`);
        resetSaleDraft();
        addSaleItemRow(found);
        document.querySelector("#saleItemsContainer .item-qty").value = qty;
        selectSalePayment(method);
        calculateSaleTotals();
        switchWorkspace("kasir");
        return assistantAdd("assistant", `Draf penjualan ${qty} × ${found.name} dengan bayar ${method} sudah dimuat di halaman Kasir. Periksa lalu tekan "Simpan penjualan".`);
      }

      const expMatch = text.match(/^(?:catat\s+)?(?:pengeluaran|biaya)\s+(.+?)\s+(\d[\d.]*)\s*(tunai|cash|transfer|kartu)?$/i);
      if (expMatch) {
        const amount = Number(expMatch[2].replace(/\./g, ""));
        const method = /transfer/i.test(expMatch[3] || "") ? "Transfer" : /kartu/i.test(expMatch[3] || "") ? "Kartu" : "Cash";
        if (!Number.isSafeInteger(amount) || amount <= 0) return assistantAdd("assistant", "Jumlah pengeluaran tidak valid.");
        if (!(await sjsConfirm(`Simpan pengeluaran "${expMatch[1]}" sebesar ${rp(amount)} (${method === "Cash" ? "Tunai" : method})?`, "Simpan Pengeluaran"))) return assistantAdd("assistant", "Pengeluaran tidak disimpan.");
        try {
          await addDoc(collection(db, ...paths("expenses")), {
            date: todayStr(), category: expMatch[1].slice(0, 80), amount, method, createdAt: new Date().toISOString()
          });
          return assistantAdd("assistant", `Pengeluaran tersimpan: ${expMatch[1]} · ${rp(amount)} (${method === "Cash" ? "Tunai" : method}).`);
        } catch (err) {
          return assistantAdd("assistant", "Gagal menyimpan pengeluaran: " + (err.message || "izin ditolak"));
        }
      }
      assistantAdd("assistant", answerAssistant(text));
    }

    // ==================== EVENT ====================
    function wireEvents() {
      document.getElementById("adminModeBadge").addEventListener("click", () => document.getElementById("adminAuthModal").classList.remove("hidden"));
      document.getElementById("btnUnlockKasir").addEventListener("click", () => document.getElementById("adminAuthModal").classList.remove("hidden"));
      document.getElementById("btnUnlockInv").addEventListener("click", () => document.getElementById("adminAuthModal").classList.remove("hidden"));
      document.getElementById("btnCloseAdminModal").addEventListener("click", () => document.getElementById("adminAuthModal").classList.add("hidden"));

      const LOGIN_FAIL_KEY = "sjs-login-fail";
      const LOGIN_LOCK_KEY = "sjs-login-lock-until";
      document.getElementById("adminLoginPanel").addEventListener("submit", async e => {
        e.preventDefault();
        const lockUntil = Number(sessionStorage.getItem(LOGIN_LOCK_KEY) || 0);
        if (Date.now() < lockUntil) {
          const secs = Math.ceil((lockUntil - Date.now()) / 1000);
          return showToast(`Terlalu banyak percobaan gagal. Coba lagi dalam ${secs} detik.`);
        }
        const remember = document.getElementById("rememberDevice").checked;
        const passInput = document.getElementById("ownerPassword");
        try {
          await authM.setPersistence(auth, remember ? authM.browserLocalPersistence : authM.browserSessionPersistence);
          const { user } = await authM.signInWithEmailAndPassword(auth,
            document.getElementById("ownerEmail").value.trim(),
            passInput.value);
          if (user.uid !== OWNER_UID) {
            await authM.signOut(auth);
            passInput.value = "";
            return showToast("Akun ini bukan pemilik toko.");
          }
          sessionStorage.removeItem(LOGIN_FAIL_KEY);
          sessionStorage.removeItem(LOGIN_LOCK_KEY);
          document.getElementById("adminAuthModal").classList.add("hidden");
          e.target.reset();
        } catch {
          passInput.value = "";
          const fails = Number(sessionStorage.getItem(LOGIN_FAIL_KEY) || 0) + 1;
          if (fails >= 5) {
            sessionStorage.setItem(LOGIN_LOCK_KEY, String(Date.now() + 30000));
            sessionStorage.setItem(LOGIN_FAIL_KEY, "0");
            showToast("Login gagal 5 kali. Tunggu 30 detik sebelum mencoba lagi.");
          } else {
            sessionStorage.setItem(LOGIN_FAIL_KEY, String(fails));
            showToast("Login gagal. Periksa email dan kata sandi.");
          }
        }
      });
      document.getElementById("btnLockToReadOnly").addEventListener("click", async () => {
        await authM.signOut(auth);
        document.getElementById("adminAuthModal").classList.add("hidden");
      });

      for (const link of document.querySelectorAll('.shop-links a[href^="#"]')) {
        link.addEventListener("click", e => {
          const href = link.getAttribute("href");
          const targetEl = href && document.querySelector(href);
          if (!targetEl) return;
          e.preventDefault();
          switchWorkspace("catalog");
          history.replaceState(null, "", href);
          requestAnimationFrame(() => targetEl.scrollIntoView({ behavior: "smooth", block: "start" }));
        });
      }
      const syncStickyHeaderHeight = () => {
        const hdr = document.querySelector(".shop-header");
        if (hdr) document.documentElement.style.setProperty("--sjs-header-h", hdr.offsetHeight + "px");
      };
      const TABLET_MODE_KEY = "sjs-tablet-mode";
      function applyTabletMode(enabled) {
        document.body.classList.toggle("sjs-tablet-mode", enabled);
        const btn = document.getElementById("btnToggleTabletMode");
        const txt = document.getElementById("tabletModeText");
        if (btn) btn.setAttribute("aria-pressed", String(enabled));
        if (txt) txt.textContent = enabled ? "Mode Tablet: ON" : "Mode Tablet";
        requestAnimationFrame(syncStickyHeaderHeight);
      }
      const savedTablet = localStorage.getItem(TABLET_MODE_KEY);
      const isTouchDevice = window.matchMedia?.("(pointer: coarse)")?.matches || ("ontouchstart" in window);
      applyTabletMode(savedTablet === null ? Boolean(isTouchDevice) : savedTablet === "1");
      document.getElementById("btnToggleTabletMode")?.addEventListener("click", () => {
        const next = !document.body.classList.contains("sjs-tablet-mode");
        localStorage.setItem(TABLET_MODE_KEY, next ? "1" : "0");
        applyTabletMode(next);
        showToast(next ? "Mode Tablet aktif: ikon & tombol diperbesar." : "Mode Desktop aktif.");
      });
      syncStickyHeaderHeight();
      window.addEventListener("resize", syncStickyHeaderHeight);

      for (const qb of document.querySelectorAll("[data-quick-jump]")) {
        qb.addEventListener("click", () => {
          const dest = qb.dataset.quickJump;
          if (dest === "restock") {
            switchWorkspace("inventory");
            requestAnimationFrame(() => openRestockFor());
            return;
          }
          if (dest === "expenses" || dest === "closing") {
            switchWorkspace("books");
            const sec = dest === "expenses" ? "booksExpenses" : "booksClosing";
            requestAnimationFrame(() => document.querySelector(`[data-books-section="${sec}"]`)?.click());
            return;
          }
          switchWorkspace(dest);
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      }
      for (const b of document.querySelectorAll("#mainNavigation button[data-workspace]")) {
        b.addEventListener("click", () => {
          switchWorkspace(b.dataset.workspace);
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      }

      document.getElementById("btnAddItemRow").addEventListener("click", () => addSaleItemRow());
      document.getElementById("posCatalogSearch")?.addEventListener("input", renderPosCatalog);
      document.getElementById("btnTogglePosPhotos")?.addEventListener("click", () => {
        posShowPhotos = !posShowPhotos;
        localStorage.setItem("sjs-pos-show-photos", posShowPhotos ? "1" : "0");
        renderPosCatalog();
      });
      document.getElementById("posCategoryTabs")?.addEventListener("click", e => {
        const btn = e.target.closest("[data-pos-cat]");
        if (!btn) return;
        activePosCat = btn.dataset.posCat;
        for (const t of document.querySelectorAll("#posCategoryTabs .pos-cat-tab")) {
          t.classList.toggle("is-active", t === btn);
        }
        renderPosCatalog();
      });
      document.getElementById("posCatalogGrid")?.addEventListener("click", e => {
        const card = e.target.closest("[data-pos-add]");
        if (!card) return;
        const item = activeInventory().find(i => i.id === card.dataset.posAdd);
        if (item) {
          const st = Number(item.stock || 0);
          if (st <= 0) {
            showToast(`❌ Barang habis: ${item.name} (stok 0 pcs)`);
            return;
          }
          handleScannedCode(card.dataset.posAdd, false);
          if (st < 5) showToast(`⚠ Stok tersisa ${st} pcs: ${item.name}`);
          return;
        }
        handleScannedCode(card.dataset.posAdd, false);
      });
      document.getElementById("posCashReceivedInput")?.addEventListener("input", e => {
        const digits = String(e.target.value || "").replace(/[^\d]/g, "").slice(0, 10);
        const val = digits ? Number(digits) : 0;
        cashReceivedAmount = Number.isSafeInteger(val) ? val : 0;
        e.target.value = cashReceivedAmount > 0 ? ("Rp " + cashReceivedAmount.toLocaleString("id-ID")) : "";
        if (!selectedPaymentMethod && cashReceivedAmount > 0) selectSalePayment("Cash");
        else renderSalePayment();
      });
      document.getElementById("btnResetForm").addEventListener("click", resetSaleDraft);
      document.getElementById("btnHoldSale")?.addEventListener("click", holdCurrentSale);
      document.getElementById("posHeldTabsBar")?.addEventListener("click", e => {
        const res = e.target.closest("[data-resume-hold]");
        if (res) return resumeHeldSale(Number(res.dataset.resumeHold));
        const drop = e.target.closest("[data-drop-hold]");
        if (drop) {
          heldSales.splice(Number(drop.dataset.dropHold), 1);
          saveHeldSalesStorage();
          renderHeldSalesBar();
          showToast("Transaksi tertahan dihapus.");
        }
      });
      renderHeldSalesBar();
      // Instant Search Dropdown (Model C)
      const instantInp = document.getElementById("posInstantSearch");
      const instantDrop = document.getElementById("posInstantDropdown");
      const renderInstantDrop = () => {
        if (!instantInp || !instantDrop) return;
        const q = instantInp.value.trim().toLocaleLowerCase("id");
        if (!q) { instantDrop.classList.add("hidden"); instantDrop.innerHTML = ""; return; }
        const matches = activeInventory().filter(it => {
          const hay = [it.name, it.code, it.size, it.color].filter(Boolean).join(" ").toLocaleLowerCase("id");
          return hay.includes(q);
        }).sort((a, b) => (Number(b.stock || 0) > 0) - (Number(a.stock || 0) > 0) || String(a.name || "").localeCompare(String(b.name || ""), "id")).slice(0, 10);
        if (!matches.length) {
          instantDrop.innerHTML = `<div class="px-3.5 py-3 text-xs font-semibold text-slate-500">Barang tidak ditemukan. Klik "Barang Manual" untuk input manual.</div>`;
          instantDrop.classList.remove("hidden");
          return;
        }
        instantDrop.innerHTML = matches.map(it => {
          const st = Number(it.stock || 0);
          const dot = st < 5 ? "🔴" : st <= 10 ? "🟡" : "🟢";
          const varMeta = [it.color, it.size].filter(v => v && !/^standar$/i.test(v)).join(" · ");
          return `<button type="button" data-instant-pick="${esc(it.id)}" class="w-full px-3.5 py-2.5 text-left hover:bg-blue-50 flex items-center justify-between gap-3 transition">
            <div class="min-w-0 flex-1">
              <span class="block text-xs sm:text-[13px] font-extrabold text-slate-900 leading-snug line-clamp-2">${esc(it.name)}${varMeta ? ` <span class="inline-block ml-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-bold">${esc(varMeta)}</span>` : ""}</span>
              <span class="text-[11px] font-mono font-bold text-blue-700">${esc(it.code || "-")} · ${esc(detectProductCategoryLabel(it).label)}</span>
            </div>
            <div class="text-right shrink-0">
              <span class="block text-xs sm:text-[13px] font-extrabold text-emerald-700 tabular-nums">${rp(it.price)}</span>
              <span class="text-[11px] font-extrabold ${st <= 0 ? "text-rose-700" : st < 5 ? "text-amber-700" : "text-slate-500"}">${st <= 0 ? "🔴 Habis" : `${dot} Stok ${st}`}</span>
            </div>
          </button>`;
        }).join("");
        instantDrop.classList.remove("hidden");
      };
      const pickInstantItem = id => {
        const it = activeInventory().find(i => i.id === id);
        if (!it) return;
        const st = Number(it.stock || 0);
        if (st <= 0) {
          showToast(`❌ Barang habis: ${it.name} (stok 0 pcs)`);
          return;
        }
        handleScannedCode(it.id, false);
        if (st < 5) showToast(`⚠ Stok tersisa ${st} pcs: ${it.name}`);
        if (instantInp) { instantInp.value = ""; instantInp.focus(); }
        if (instantDrop) { instantDrop.classList.add("hidden"); instantDrop.innerHTML = ""; }
      };
      instantInp?.addEventListener("input", renderInstantDrop);
      instantInp?.addEventListener("keydown", e => {
        if (e.key === "Enter") {
          e.preventDefault();
          const firstBtn = instantDrop?.querySelector("[data-instant-pick]");
          if (firstBtn) pickInstantItem(firstBtn.dataset.instantPick);
        } else if (e.key === "Escape") {
          instantDrop?.classList.add("hidden");
        }
      });
      instantDrop?.addEventListener("click", e => {
        const btn = e.target.closest("[data-instant-pick]");
        if (btn) pickInstantItem(btn.dataset.instantPick);
      });
      document.addEventListener("click", e => {
        if (instantDrop && !instantDrop.contains(e.target) && e.target !== instantInp) {
          instantDrop.classList.add("hidden");
        }
      });
      const updateCustomerStatusBadges = () => {
        const wrap = document.getElementById("posCustomerStatusBadges");
        const val = String(document.getElementById("inputCustomer")?.value || "").trim().toLowerCase();
        if (!wrap) return;
        if (!val || /^(pelanggan\s+umum|umum)$/i.test(val)) { wrap.innerHTML = ""; return; }
        const matched = transactions.filter(t => String(t.customer || "").trim().toLowerCase() === val);
        const bonTx = matched.filter(t => t.paymentMethod === "Bon");
        const badges = [];
        if (matched.length >= 2) badges.push(`<span class="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">⭐ MEMBER (${matched.length}x)</span>`);
        if (bonTx.length > 0) {
          const bonTot = bonTx.reduce((s, t) => s + Number(t.totalOmset || 0), 0);
          badges.push(`<span class="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">🔴 BON ${esc(shortRpTick(bonTot))}</span>`);
        }
        wrap.innerHTML = badges.join("");
      };
      document.getElementById("inputCustomer")?.addEventListener("input", updateCustomerStatusBadges);
      document.getElementById("posRecentCustomersBar")?.addEventListener("click", e => {
        const btn = e.target.closest("[data-pick-customer]");
        if (!btn) return;
        const inp = document.getElementById("inputCustomer");
        if (inp) { inp.value = btn.dataset.pickCustomer; updateCustomerStatusBadges(); }
      });
      document.getElementById("btnPosActionRetur")?.addEventListener("click", () => {
        const card = document.getElementById("posRecentTxCard");
        if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
        showToast("Pilih nota pada 'Transaksi Terakhir Hari Ini' lalu klik Retur, atau klik 'Lihat semua' untuk nota hari sebelumnya.");
      });
      document.getElementById("btnPosActionVoid")?.addEventListener("click", () => {
        switchWorkspace("sales");
        showToast("Pilih nota yang ingin di-Void lalu klik ikon batal merah.");
      });
      document.getElementById("posRecentTxList")?.addEventListener("click", e => {
        const rep = e.target.closest("[data-pos-reprint]");
        if (rep) {
          const tx = transactions.find(t => t.id === rep.dataset.posReprint);
          if (tx) showReceiptPreview(tx);
          return;
        }
        const wa = e.target.closest("[data-pos-wa-rcpt]");
        if (wa) {
          const tx = transactions.find(t => t.id === wa.dataset.posWaRcpt);
          if (tx) sendReceiptImageWhatsApp(tx);
          return;
        }
        const vd = e.target.closest("[data-pos-void]");
        if (vd) promptCancelSale(vd.dataset.posVoid);
      });
      document.getElementById("inputSplitCash")?.addEventListener("input", calculateSaleTotals);
      document.getElementById("btnPosQuickClosing")?.addEventListener("click", () => {
        switchWorkspace("books");
        document.querySelector('[data-books-section="booksClosing"]')?.click();
      });
      document.getElementById("btnPosOpenHistory")?.addEventListener("click", () => switchWorkspace("sales"));
      document.getElementById("btnPosStatLowStock")?.addEventListener("click", () => {
        const followSel = document.getElementById("inventoryFollowUp");
        if (followSel) followSel.value = "low";
        switchInventorySubTab("list");
        switchWorkspace("inventory");
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      document.getElementById("invSubTabs")?.addEventListener("click", e => {
        const btn = e.target.closest("[data-inv-subtab]");
        if (!btn) return;
        switchInventorySubTab(btn.dataset.invSubtab);
      });
      document.getElementById("btnOpenStringingQueue")?.addEventListener("click", () => {
        if (!isAdmin) return showToast("Masuk sebagai pemilik terlebih dahulu.");
        refreshStringingDatalist();
        renderStringingQueue();
        openDialog("stringingServiceDialog");
      });
      // POS MODERN v1: tutup menu Operasional setelah salah satu isinya diklik.
      document.getElementById("posOpsMenu")?.addEventListener("click", e => {
        if (e.target.closest("button")) document.getElementById("posOpsMenu")?.removeAttribute("open");
      });
      document.getElementById("stringingFilterBar")?.addEventListener("click", e => {
        const btn = e.target.closest("[data-str-filter]");
        if (!btn) return;
        stringingFilter = btn.dataset.strFilter === "done" ? "done" : "active";
        renderStringingQueue();
      });
      document.getElementById("stringingJobForm")?.addEventListener("submit", async e => {
        e.preventDefault();
        if (!isAdmin) return;
        const customer = document.getElementById("strCustomer").value.trim();
        const phone = document.getElementById("strPhone").value.trim();
        const racket = document.getElementById("strRacket").value.trim();
        const rawString = document.getElementById("strStringName").value.trim();
        const tension = document.getElementById("strTension").value.trim();
        const note = document.getElementById("strNote").value.trim();
        const addToCart = Boolean(document.getElementById("strAddToCart")?.checked);
        if (!customer || !racket || !rawString) return showToast("Lengkapi nama pelanggan, raket, dan senar.");
        const cleanStringName = rawString.replace(/\s*—\s*Rp\s*[\d.]+\s*\[Stok\s*\d+\]\s*$/i, "").trim();
        const matchedInv = activeInventory().find(i => isSenarBadminton(i) && (
          i.name.toLowerCase() === cleanStringName.toLowerCase() ||
          rawString.toLowerCase().startsWith(i.name.toLowerCase())
        ));
        const newJob = {
          id: "STR-" + Date.now().toString(36).toUpperCase(),
          date: todayStr(),
          createdAt: new Date().toISOString(),
          customer,
          phone,
          racket,
          stringName: cleanStringName,
          inventoryId: matchedInv?.id || "",
          tension,
          note,
          status: "antre"
        };
        await persistStringingJobs([newJob, ...stringingJobs]);
        if (addToCart && matchedInv) {
          if (Number(matchedInv.stock || 0) > 0) {
            const row = mergeOrAddInventoryItem(matchedInv);
            const noteInp = row?.querySelector(".item-note-input");
            if (noteInp && !noteInp.value) {
              noteInp.value = [racket, tension].filter(Boolean).join(" · ").slice(0, 80);
              calculateSaleTotals();
            }
            const custInp = document.getElementById("inputCustomer");
            if (custInp && !custInp.value.trim()) custInp.value = customer;
            showToast(`Antrean disimpan & "${matchedInv.name}" masuk Keranjang Kasir.`);
          } else {
            showToast("Antrean disimpan (stok senar tersebut sedang 0 di gudang).");
          }
        } else {
          showToast(`Antrean servis raket ${customer} ditambahkan.`);
        }
        e.target.reset();
        stringingFilter = "active";
        renderStringingQueue();
      });
      document.getElementById("stringingQueueList")?.addEventListener("click", async e => {
        const readyBtn = e.target.closest("[data-str-ready]");
        if (readyBtn) {
          const id = readyBtn.dataset.strReady;
          const next = stringingJobs.map(j => j.id === id ? { ...j, status: "selesai", finishedAt: new Date().toISOString() } : j);
          await persistStringingJobs(next);
          showToast("Raket ditandai selesai! Klik 'Kabari WA' untuk mengabari pelanggan.");
          return;
        }
        const pickedBtn = e.target.closest("[data-str-picked]");
        if (pickedBtn) {
          const id = pickedBtn.dataset.strPicked;
          const next = stringingJobs.map(j => j.id === id ? { ...j, status: "diambil", pickedAt: new Date().toISOString() } : j);
          await persistStringingJobs(next);
          showToast("Raket ditandai sudah diambil pelanggan.");
          return;
        }
        const delBtn = e.target.closest("[data-str-del]");
        if (delBtn) {
          const id = delBtn.dataset.strDel;
          if (!(await sjsConfirm("Hapus catatan antrean pasang senar ini?", "Hapus Antrean Senar"))) return;
          await persistStringingJobs(stringingJobs.filter(j => j.id !== id));
          showToast("Catatan servis dihapus.");
        }
      });
      document.getElementById("btnToggleCashNumpad")?.addEventListener("click", e => {
        const pad = document.getElementById("posCashNumpad");
        if (!pad) return;
        const willOpen = pad.hidden;
        pad.hidden = !willOpen;
        e.currentTarget.setAttribute("aria-expanded", String(willOpen));
        e.currentTarget.textContent = willOpen ? "Tutup Numpad" : "Buka Numpad";
      });
      document.getElementById("posCashCalcPanel")?.addEventListener("click", e => {
        if (!selectedPaymentMethod && e.target.closest("[data-cash-exact], [data-cash-add], [data-numpad]")) {
          selectSalePayment("Cash");
        }
        const exactBtn = e.target.closest("[data-cash-exact]");
        if (exactBtn) {
          cashReceivedAmount = currentSaleTotalAmount;
          renderSalePayment();
          flashCashFeedback("Uang Pas");
          return;
        }
        const setBtn = e.target.closest("[data-cash-set-smart]");
        if (setBtn) {
          const setVal = Number(setBtn.dataset.cashSetSmart || 0);
          if (setVal > 0) {
            cashReceivedAmount = setVal;
            renderSalePayment();
            flashCashFeedback("Terima " + shortRpTick(setVal));
          }
          return;
        }
        const addBtn = e.target.closest("[data-cash-add]");
        if (addBtn) {
          const addVal = Number(addBtn.dataset.cashAdd || 0);
          cashReceivedAmount += addVal;
          renderSalePayment();
          flashCashFeedback(`+${shortRpTick(addVal)}`);
          return;
        }
        const clrBtn = e.target.closest("[data-cash-clear]");
        if (clrBtn) {
          cashReceivedAmount = 0;
          renderSalePayment();
          flashCashFeedback("Reset");
          return;
        }
        const numBtn = e.target.closest("[data-numpad]");
        if (numBtn) {
          const val = numBtn.dataset.numpad;
          if (val === "C") {
            cashReceivedAmount = 0;
          } else if (val === "BS") {
            cashReceivedAmount = Math.floor(cashReceivedAmount / 10);
          } else {
            const nextStr = (cashReceivedAmount === 0 ? "" : String(cashReceivedAmount)) + val;
            const parsed = Number(nextStr.slice(0, 10));
            if (Number.isSafeInteger(parsed)) cashReceivedAmount = parsed;
          }
          renderSalePayment();
        }
      });
      document.getElementById("inputDate").addEventListener("change", updateSaleDateSummary);
      document.getElementById("inputSaleDiscount")?.addEventListener("input", calculateSaleTotals);
      document.getElementById("inputSaleDiscountType")?.addEventListener("change", calculateSaleTotals);
      document.getElementById("posQuickAccessCats")?.addEventListener("click", e => {
        const btn = e.target.closest("[data-qa-cat]");
        if (!btn) return;
        activeQuickAccessCat = btn.dataset.qaCat || "all";
        document.querySelectorAll("#posQuickAccessCats .pos-qa-cat").forEach(b => b.classList.toggle("is-active", b === btn));
        renderPosQuickAccess();
      });
      document.getElementById("posQuickAccessList")?.addEventListener("click", e => {
        const btn = e.target.closest("[data-qa-pick]");
        if (!btn) return;
        const it = activeInventory().find(i => i.id === btn.dataset.qaPick);
        if (!it) return;
        const st = Number(it.stock || 0);
        if (st <= 0) return showToast(`❌ Barang habis: ${it.name} (stok 0 pcs)`);
        handleScannedCode(it.id, false);
        if (st < 5) showToast(`⚠ Stok tersisa ${st} pcs: ${it.name}`);
      });
      document.getElementById("posQuickFavBar")?.addEventListener("click", e => {
        const btn = e.target.closest("[data-quick-fav-id]");
        if (!btn) return;
        const item = activeInventory().find(i => i.id === btn.dataset.quickFavId);
        if (!item) return;
        mergeOrAddInventoryItem(item);
        showToast(`${item.name} masuk keranjang.`);
      });
      document.addEventListener("keydown", e => {
        if (!isAdmin || document.getElementById("cashierWorkspace").hidden) return;
        if (document.querySelector("dialog[open]")) return;
        if (e.key === "F2") {
          e.preventDefault();
          document.getElementById("btnOpenScanner")?.click();
        } else if (e.key === "F3") {
          e.preventDefault();
          holdCurrentSale();
        } else if (e.key === "F8") {
          e.preventDefault();
          selectSalePayment("Cash");
          showToast("Cara bayar: Tunai (F8)");
        } else if (e.key === "F4") {
          e.preventDefault();
          const saveBtn = document.getElementById("btnSaveTx");
          if (saveBtn && !saveBtn.disabled) saveSale(false);
          else if (isCashShort()) { cashShortWarned = true; updateCashCalcUI(); showToast(`⚠ Uang diterima kurang ${rp(currentSaleTotalAmount - cashReceivedAmount)} dari total bayar.`); }
          else showToast("Pilih barang & cara bayar dulu (F8 untuk Tunai).");
        } else if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.altKey) {
          const tag = (document.activeElement?.tagName || "").toUpperCase();
          const id = document.activeElement?.id || "";
          if (id === "posInstantSearch" || tag === "TEXTAREA" || tag === "BUTTON" || tag === "SELECT") return;
          const printBtn = document.getElementById("btnSaveAndPrintTx");
          if (printBtn && !printBtn.disabled) {
            e.preventDefault();
            saveSale(true);
          } else if (isCashShort()) {
            e.preventDefault();
            cashShortWarned = true;
            updateCashCalcUI();
            showToast(`⚠ Uang diterima kurang ${rp(currentSaleTotalAmount - cashReceivedAmount)} dari total bayar.`);
          }
        }
      });
      document.getElementById("btnBatchPrintQr")?.addEventListener("click", printBatchQrStickers);
      document.getElementById("btnPreviewBatchQr")?.addEventListener("click", () => {
        const firstId = selectedQrQty.keys().next().value;
        if (!firstId) return showToast("Pilih minimal 1 barang terlebih dahulu.");
        openProductQrModal(firstId);
      });
      for (const b of document.querySelectorAll(".pay-option-btn")) b.addEventListener("click", () => selectSalePayment(b.dataset.pay));
      document.getElementById("btnSaveTx").addEventListener("click", () => saveSale(false));
      document.getElementById("btnSaveAndPrintTx").addEventListener("click", () => saveSale(true));
      document.getElementById("btnCloseReceiptModal").addEventListener("click", () => document.getElementById("receiptPreviewModal").classList.add("hidden"));
      document.getElementById("btnTriggerPrintReceipt").addEventListener("click", printReceiptNow);
      document.getElementById("btnDownloadReceiptImg")?.addEventListener("click", () => {
        if (!lastPreviewedReceiptTx) return showToast("Belum ada nota yang dibuka.");
        downloadReceiptPng(lastPreviewedReceiptTx);
      });
      document.getElementById("btnSendReceiptWa")?.addEventListener("click", () => {
        if (!lastPreviewedReceiptTx) return showToast("Belum ada nota yang dibuka.");
        sendReceiptImageWhatsApp(lastPreviewedReceiptTx);
      });
      const staffBtn = document.getElementById("btnToggleStaffPrivacy");
      const applyStaffPrivacy = enabled => {
        document.body.classList.toggle("sjs-staff-privacy", enabled);
        if (staffBtn) {
          staffBtn.setAttribute("aria-pressed", String(enabled));
          staffBtn.innerHTML = enabled
            ? '<i class="fa-regular fa-eye" aria-hidden="true"></i> <span>Mode Pemilik</span>'
            : '<i class="fa-regular fa-eye-slash" aria-hidden="true"></i> <span>Sembunyi Omzet</span>';
        }
      };
      applyStaffPrivacy(localStorage.getItem("sjs-staff-privacy") === "1");
      staffBtn?.addEventListener("click", () => {
        const next = !document.body.classList.contains("sjs-staff-privacy");
        localStorage.setItem("sjs-staff-privacy", next ? "1" : "0");
        applyStaffPrivacy(next);
        showToast(next ? "Mode Pegawai Kasir aktif (Omzet & Modal disembunyikan)." : "Mode Pemilik aktif.");
      });
      document.getElementById("btnPosShortcutHelp")?.addEventListener("click", () => {
        showToast("Pintasan Kasir: F2 = Scan QR · F3 = Tangguhkan · F8 = Tunai · Enter = Simpan & Cetak · F4 = Simpan tanpa cetak");
      });
      window.addEventListener("offline", () => updateSyncStatus(false, "Offline — menunggu koneksi"));
      window.addEventListener("online", () => updateSyncStatus(true, isAdmin ? "Cloud Online" : "Katalog publik"));

      document.getElementById("btnOpenScanner").addEventListener("click", () => {
        const list = document.getElementById("quickPickStockList");
        list.innerHTML = activeInventory().map(i => `
          <button type="button" data-pick-id="${esc(i.id)}" class="w-full text-left px-3.5 py-2.5 hover:bg-blue-50 flex justify-between gap-2 text-xs">
            <span><b>${esc(i.name)}</b><br>${esc(i.code)} • Sisa ${Number(i.stock || 0)}</span><b>${rp(i.price)}</b></button>`).join("");
        list.querySelectorAll("[data-pick-id]").forEach(btn => btn.addEventListener("click", () => {
          const item = activeInventory().find(x => x.id === btn.dataset.pickId);
          if (item) { handleScannedCode(item.id, false); }
        }));
        document.getElementById("scannerModal").classList.remove("hidden");
      });
      document.getElementById("btnCloseScanner").addEventListener("click", () => {
        stopLiveCamera();
        document.getElementById("scannerModal").classList.add("hidden");
      });
      document.getElementById("btnSubmitManualScan").addEventListener("click", () => {
        handleScannedCode(document.getElementById("manualScanCodeInput").value);
        document.getElementById("manualScanCodeInput").value = "";
      });
      document.getElementById("qrPhotoInput").addEventListener("change", async e => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          if (!html5QrScanner) { await ensureQrLib(); html5QrScanner = new Html5Qrcode("qrReaderBox"); }
          handleScannedCode(await html5QrScanner.scanFile(file, true));
        } catch (err) { showToast(err && err.message === "QR_LIB_LOAD_FAILED" ? "Pemindai QR gagal dimuat — periksa koneksi internet, lalu coba lagi." : "QR tidak terbaca dari foto."); }
        e.target.value = "";
      });
      document.getElementById("btnToggleLiveCam").addEventListener("click", async () => {
        if (isScannerRunning) return stopLiveCamera();
        document.getElementById("liveScannerWrapper").classList.remove("hidden");
        document.getElementById("btnToggleLiveCam").innerHTML = `<i class="fa-solid fa-stop"></i> <span>Matikan kamera</span>`;
        try {
          if (!html5QrScanner) { await ensureQrLib(); html5QrScanner = new Html5Qrcode("qrReaderBox"); }
          isScannerRunning = true;
          scanLocked = false;
          await html5QrScanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 220 }, decoded => handleScannedCode(decoded, true), () => {});
        } catch (err) {
          stopLiveCamera();
          showToast(err && err.message === "QR_LIB_LOAD_FAILED" ? "Pemindai QR gagal dimuat — periksa koneksi internet, lalu coba lagi." : "Kamera tidak tersedia atau izin ditolak.");
        }
      });

      document.getElementById("btnShowQrisPay").addEventListener("click", () => {
        renderQrisScreen();
        document.getElementById("qrisPayModal").classList.remove("hidden");
      });
      document.getElementById("btnCloseQrisModal").addEventListener("click", () => document.getElementById("qrisPayModal").classList.add("hidden"));
      document.getElementById("qrisDynamicToggle")?.addEventListener("change", renderQrisScreen);
      document.getElementById("btnSaveRawQrisString").addEventListener("click", () => saveQrisPayload(document.getElementById("qrisRawStringInput").value));
      document.getElementById("qrisStandeePhotoInput").addEventListener("change", async e => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          await ensureQrLib();
          const tmp = new Html5Qrcode("qrisTempDecoderBox");
          await saveQrisPayload(await tmp.scanFile(file, true));
        } catch (err) { showToast(err && err.message === "QR_LIB_LOAD_FAILED" ? "Pemindai QR gagal dimuat — periksa koneksi internet, lalu coba lagi." : "Gagal membaca QR dari foto. Tempel teks QRIS manual."); }
        e.target.value = "";
      });

      document.getElementById("btnOpenInventoryEntry").addEventListener("click", () => { if (isAdmin) { resetInvForm(); openDialog("invEntryCard"); } });
      document.getElementById("btnOpenRestock").addEventListener("click", () => openRestockFor());
      document.getElementById("btnOpenStockOut").addEventListener("click", () => openStockOutFor());
      document.getElementById("btnRestockNewProduct").addEventListener("click", () => {
        document.getElementById("restockCard").close();
        resetInvForm();
        openDialog("invEntryCard");
      });
      document.getElementById("restockSearch").addEventListener("input", e => {
        populateStockSelect("restockItem", e.target.value);
        syncRestockPricing("item");
      });
      document.getElementById("restockItem").addEventListener("change", () => syncRestockPricing("item"));
      document.getElementById("restockQty").addEventListener("input", () => syncRestockPricing("qty"));
      document.getElementById("restockUnitCost").addEventListener("input", () => syncRestockPricing("unit"));
      document.getElementById("restockTotal").addEventListener("input", () => syncRestockPricing("total"));
      document.getElementById("btnSaveRestock").addEventListener("click", saveRestock);

      document.getElementById("stockOutSearch").addEventListener("input", e => {
        populateStockSelect("stockOutItem", e.target.value);
        syncStockOutBadge();
      });
      document.getElementById("stockOutItem").addEventListener("change", syncStockOutBadge);
      document.getElementById("btnSaveStockOut").addEventListener("click", saveStockOut);
      document.getElementById("inventoryCategoryFilter").addEventListener("change", renderInventory);
      document.getElementById("btnSaveInventory").addEventListener("click", saveInventoryItem);
      document.getElementById("btnCancelInvEdit").addEventListener("click", () => { resetInvForm(); document.getElementById("invEntryCard").close(); });
      function currentInvPosterOpts() {
        return {
          removeWhiteBg: document.getElementById("invRemoveWhiteBg")?.checked !== false,
          withTouch: false,
          cropTopPct: (Number(document.getElementById("invCropTop")?.value) || 0) / 100,
          cropBottomPct: (Number(document.getElementById("invCropBottom")?.value) || 0) / 100
        };
      }
      async function refreshInvPosterPreview(file) {
        const wrap = document.getElementById("invImagePreviewWrap");
        const canvasPrev = document.getElementById("invPosterPreviewCanvas");
        const imgPrev = document.getElementById("invImagePreview");
        const warnEl = document.getElementById("canvasBlockWarn");
        if (warnEl) warnEl.classList.toggle("hidden", !isCanvasReadBlocked());
        if (!file) return wrap.classList.add("hidden");
        const autoPoster = document.getElementById("invAutoPoster")?.checked;
        if (autoPoster && canvasPrev) {
          const meta = {
            name: document.getElementById("invName").value.trim() || "Nama Produk",
            code: document.getElementById("invCode").value.trim() || "SJS",
            size: document.getElementById("invSize").value.trim(),
            color: document.getElementById("invColor").value.trim(),
            price: parseIdrNum(document.getElementById("invPrice").value)
          };
          imgPrev.classList.add("hidden");
          canvasPrev.classList.remove("hidden");
          await drawProductPosterToCanvas(canvasPrev, meta, file, currentInvPosterOpts());
          document.getElementById("invImagePreviewLabel").textContent = "Pratinjau poster otomatis (" + file.name + ")";
        } else {
          canvasPrev?.classList.add("hidden");
          imgPrev.classList.remove("hidden");
          imgPrev.src = URL.createObjectURL(file);
          document.getElementById("invImagePreviewLabel").textContent = file.name;
        }
        wrap.classList.remove("hidden");
      }
      document.getElementById("invImageFile")?.addEventListener("change", e => {
        pendingPosterBlob = null;
        const f = e.target.files?.[0];
        if (f) setInvImagePreview(URL.createObjectURL(f), f.name);
        else setInvImagePreview("", "");
      });
      document.getElementById("btnClearInvPhoto")?.addEventListener("click", () => {
        const fi = document.getElementById("invImageFile");
        if (fi) fi.value = "";
        setInvImagePreview("", "");
      });
      document.getElementById("invCode")?.addEventListener("input", updateInvQrPreview);
      document.getElementById("invName")?.addEventListener("input", e => { if (e.target.value.trim()) setInvFieldError("invName", "invErrName", false); });
      document.getElementById("invStock")?.addEventListener("input", e => { e.target.value = String(e.target.value || "").replace(/[^\d]/g, "").slice(0, 6); if (e.target.value.trim() !== "") setInvFieldError("invStock", "invErrStock", false); updateInvVariantSummary(); });
      document.getElementById("invCost")?.addEventListener("input", e => { e.target.value = fmtIdrInput(e.target.value); updateInvProfitPreview(); });
      document.getElementById("invPrice")?.addEventListener("input", e => { e.target.value = fmtIdrInput(e.target.value); if (parseIdrNum(e.target.value) > 0) setInvFieldError("invPrice", "invErrPrice", false); updateInvProfitPreview(); });
      document.getElementById("btnAddInvVariant")?.addEventListener("click", addInvVariantRow);
      document.getElementById("btnInvDownloadQr")?.addEventListener("click", downloadInvQrPng);
      document.getElementById("btnInvPrintQr")?.addEventListener("click", () => {
        const code = document.getElementById("invCode")?.value.trim() || nextAutoCode();
        const name = document.getElementById("invName")?.value.trim() || "Barang Baru";
        const price = parseIdrNum(document.getElementById("invPrice")?.value);
        renderQrLabel({ code, name, price, cost: parseIdrNum(document.getElementById("invCost")?.value), size: document.getElementById("invSize")?.value.trim() || "", color: document.getElementById("invColor")?.value.trim() || "" }); printMode("sticker");
      });
      document.getElementById("btnSaveGeminiKey")?.addEventListener("click", async () => {
        if (!isAdmin) return;
        const val = String(geminiApiKey || "").trim();
        if (!val) return showToast("Tempel Gemini API Key terlebih dahulu.");
        geminiApiKey = val;
        const ok = await saveConfig({ geminiApiKey: val });
        if (ok) {
          const badge = document.getElementById("geminiKeyStatus");
          if (badge) badge.textContent = "API Key tersimpan (siap pakai)";
          showToast("Gemini API Key tersimpan aman di cloud pemilik.");
        }
      });

      document.getElementById("btnAiGeneratePoster")?.addEventListener("click", async () => {
        if (!isAdmin) return;
        if (!geminiApiKey) {
          showToast("Atur Gemini API Key dulu di tombol 'Seragamkan poster'.");
          return;
        }
        const btn = document.getElementById("btnAiGeneratePoster");
        const editId = document.getElementById("editInvId").value.trim();
        const item = inventory.find(i => i.id === editId);
        const meta = {
          name: document.getElementById("invName").value.trim() || item?.name || "Produk",
          code: document.getElementById("invCode").value.trim() || item?.code || "SJS",
          description: document.getElementById("invDescription").value.trim() || item?.description || "",
          price: parseIdrNum(document.getElementById("invPrice").value) || Number(item?.price || 0)
        };
        const src = document.getElementById("invImageFile").files?.[0] || productImageUrl(item) || null;
        btn.disabled = true;
        const oldHtml = btn.innerHTML;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>Membuat Poster AI...';
        try {
          pendingPosterBlob = await generateAiPosterBlob(meta, src);
          const canvasPrev = document.getElementById("invPosterPreviewCanvas");
          const imgPrev = document.getElementById("invImagePreview");
          canvasPrev?.classList.add("hidden");
          imgPrev.classList.remove("hidden");
          imgPrev.src = URL.createObjectURL(pendingPosterBlob);
          document.getElementById("invImagePreviewLabel").textContent = "Poster AI Gemini siap disimpan!";
          document.getElementById("invImagePreviewWrap").classList.remove("hidden");
          showToast("Poster AI berhasil dibuat. Klik Simpan untuk menerapkan.");
        } catch (err) {
          console.error(err);
          showToast("Gagal membuat Poster AI: " + (err.message || "kesalahan"));
        } finally {
          btn.disabled = false;
          btn.innerHTML = oldHtml;
        }
      });

      document.getElementById("btnWrapExistingPoster")?.addEventListener("click", async () => {
        const editId = document.getElementById("editInvId").value.trim();
        const item = inventory.find(i => i.id === editId);
        const meta = {
          name: document.getElementById("invName").value.trim() || item?.name || "Produk",
          code: document.getElementById("invCode").value.trim() || item?.code || "SJS",
          size: document.getElementById("invSize").value.trim(),
          color: document.getElementById("invColor").value.trim(),
          price: parseIdrNum(document.getElementById("invPrice").value) || Number(item?.price || 0)
        };
        const f = document.getElementById("invImageFile").files?.[0] || productImageUrl(item) || null;
        const canvasPrev = document.getElementById("invPosterPreviewCanvas");
        const imgPrev = document.getElementById("invImagePreview");
        const warnEl = document.getElementById("canvasBlockWarn");
        if (warnEl) warnEl.classList.toggle("hidden", !isCanvasReadBlocked());
        imgPrev.classList.add("hidden");
        canvasPrev.classList.remove("hidden");
        await drawProductPosterToCanvas(canvasPrev, meta, f, currentInvPosterOpts());
        document.getElementById("invImagePreviewWrap").classList.remove("hidden");
        try {
          pendingPosterBlob = await renderProductPosterBlob(meta, f, currentInvPosterOpts());
          document.getElementById("invImagePreviewLabel").textContent = "Poster seragam siap disimpan!";
        } catch (err) {
          pendingPosterBlob = null;
          document.getElementById("invImagePreviewLabel").textContent = "Pratinjau tampil, namun Firefox memblokir ekspor kanvas.";
          showToast(err.message);
        }
      });

      document.addEventListener("click", ev => {
        if (!ev.target.closest(".inv-more-wrap")) {
          document.querySelectorAll(".inv-more-menu:not([hidden])").forEach(m => { m.hidden = true; });
          document.querySelectorAll("[data-inv-more-btn][aria-expanded='true']").forEach(b => b.setAttribute("aria-expanded", "false"));
        }
      });
      const inventoryActionClick = async e => {
        const moreBtn = e.target.closest("[data-inv-more-btn]");
        if (moreBtn) {
          const wrap = moreBtn.closest(".inv-more-wrap");
          const menu = wrap?.querySelector(".inv-more-menu");
          const willOpen = Boolean(menu?.hidden);
          document.querySelectorAll(".inv-more-menu:not([hidden])").forEach(m => { m.hidden = true; });
          document.querySelectorAll("[data-inv-more-btn][aria-expanded='true']").forEach(b => b.setAttribute("aria-expanded", "false"));
          if (menu) menu.hidden = !willOpen;
          moreBtn.setAttribute("aria-expanded", String(willOpen));
          return;
        }
        const inMenu = e.target.closest(".inv-more-menu");
        if (inMenu) {
          inMenu.hidden = true;
          inMenu.closest(".inv-more-wrap")?.querySelector("[data-inv-more-btn]")?.setAttribute("aria-expanded", "false");
        }
        const sc = e.target.closest("[data-stock-card]");
        if (sc) return openStockCard(sc.dataset.stockCard);
        const qin = e.target.closest("[data-quick-in]");
        if (qin) return openRestockFor(qin.dataset.quickIn);
        const qout = e.target.closest("[data-quick-out]");
        if (qout) return openStockOutFor(qout.dataset.quickOut);
        const ed = e.target.closest("[data-edit-item]");
        if (ed) return editInventoryItem(ed.dataset.editItem);
        const qgrp = e.target.closest("[data-qr-select-group]");
        if (qgrp) {
          const ids = (qgrp.dataset.qrMembers || "").split(",").filter(Boolean);
          if (qgrp.checked) { for (const id of ids) if (!selectedQrQty.has(id)) selectedQrQty.set(id, 1); }
          else { for (const id of ids) selectedQrQty.delete(id); }
          updateBatchQrCount();
          renderInventory();
          return;
        }
        const qsel = e.target.closest("[data-qr-select]");
        if (qsel) {
          if (qsel.checked) selectedQrQty.set(qsel.dataset.qrSelect, 1);
          else selectedQrQty.delete(qsel.dataset.qrSelect);
          updateBatchQrCount();
          renderInventory();
          return;
        }
        const swa = e.target.closest("[data-share-wa]");
        if (swa) {
          const item = inventory.find(i => i.id === swa.dataset.shareWa);
          if (!item) return;
          const spec = [item.size, item.color].filter(Boolean).join(", ");
          const senarLine = isSenarBadminton(item) ? "\nSudah termasuk jasa pasang senar!" : "";
          const promoText = `*${item.name}*${spec ? ` (${spec})` : ""}\nHarga: ${rp(item.price)}${senarLine}\nCek foto & stok: https://suryajayasport.com/produk/?id=${encodeURIComponent(item.id)}\n\nSurya Jaya Sport — Jl. Ahmad Yani 37, Tanjung Redeb, Berau\nWA: 0823-200-33333`;
          try { await navigator.clipboard.writeText(promoText); } catch {
            const ta = document.createElement("textarea");
            ta.value = promoText; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
          }
          return showToast(`Teks promo WA "${item.name}" disalin!`);
        }
        const qr = e.target.closest("[data-qr-item]");
        if (qr) return openProductQrModal(qr.dataset.qrItem);
        const a = e.target.closest("[data-archive-item]");
        const r = e.target.closest("[data-restore-item]");
        if (a && (await sjsConfirm("Arsipkan barang ini dari kasir dan katalog?", "Arsipkan Barang"))) await archiveOrRestore(a.dataset.archiveItem, true);
        if (r) await archiveOrRestore(r.dataset.restoreItem, false);
      };
      document.getElementById("inventoryTableBody").addEventListener("click", inventoryActionClick);
      document.getElementById("inventoryMobileList").addEventListener("click", inventoryActionClick);
      document.getElementById("inventoryCharts")?.addEventListener("click", inventoryActionClick);
      const handleQrQtyInput = e => {
        const inp = e.target.closest("[data-qr-qty]");
        if (!inp) return;
        const v = Math.max(1, Math.min(50, Math.round(Number(inp.value) || 1)));
        selectedQrQty.set(inp.dataset.qrQty, v);
        updateBatchQrCount();
      };
      document.getElementById("inventoryTableBody")?.addEventListener("input", handleQrQtyInput);
      document.getElementById("inventoryMobileList")?.addEventListener("input", handleQrQtyInput);

      const txActionClick = e => {
        const expBtn = e.target.closest("[data-tx-expand]");
        if (expBtn) {
          const box = expBtn.nextElementSibling;
          if (box) {
            const willOpen = box.hidden;
            box.hidden = !willOpen;
            const cnt = box.children.length;
            expBtn.innerHTML = willOpen
              ? `Sembunyikan <i class="fa-solid fa-chevron-up text-[9px]"></i>`
              : `+${cnt} barang lain <i class="fa-solid fa-chevron-down text-[9px]"></i>`;
          }
          return;
        }
        const rc = e.target.closest("[data-receipt-tx]");
        if (rc) return openReceiptModal(rc.dataset.receiptTx);
        const cn = e.target.closest("[data-cancel-tx]");
        if (cn) return promptCancelSale(cn.dataset.cancelTx);
      };
      document.getElementById("transactionTableBody").addEventListener("click", txActionClick);
      document.getElementById("transactionMobileList").addEventListener("click", txActionClick);

      document.getElementById("qrIncludeCostCode")?.addEventListener("change", () => { if (activeQrProduct) renderQrLabel(activeQrProduct); });
      document.getElementById("btnCloseQrModal").addEventListener("click", () => document.getElementById("productQrModal").classList.add("hidden"));
      document.getElementById("btnDownloadStickerPng").addEventListener("click", downloadSticker);
      document.getElementById("btnPrintSticker").addEventListener("click", () => printMode("sticker"));

      document.getElementById("invSearchInput").addEventListener("input", renderInventory);
      document.getElementById("invMissingPhotoOnly").addEventListener("change", renderInventory);
      document.getElementById("inventoryFollowUp").addEventListener("change", renderInventory);
      document.getElementById("inventorySortSelect")?.addEventListener("change", e => {
        const val = e.target.value;
        if (!val || val === "default") {
          inventorySort = { key: "", dir: "asc" };
        } else {
          const [key, dir] = val.split("-");
          inventorySort = { key, dir: dir === "desc" ? "desc" : "asc" };
        }
        renderInventory();
      });
      document.getElementById("inventoryTableHeadRow")?.addEventListener("click", e => {
        const btn = e.target.closest("[data-inv-sort]");
        if (!btn) return;
        const key = btn.dataset.invSort;
        if (inventorySort.key === key) {
          inventorySort.dir = inventorySort.dir === "asc" ? "desc" : "asc";
        } else {
          inventorySort = { key, dir: "asc" };
        }
        renderInventory();
      });

      document.getElementById("bookDatePicker").addEventListener("change", e => { selectedDateStr = e.target.value || todayStr(); currentViewMode = "day"; renderTransactions(); });
      document.getElementById("btnPrevDate").addEventListener("click", () => { selectedDateStr = shiftDate(selectedDateStr, -1); document.getElementById("bookDatePicker").value = selectedDateStr; currentViewMode = "day"; renderTransactions(); });
      document.getElementById("btnNextDate").addEventListener("click", () => { selectedDateStr = shiftDate(selectedDateStr, 1); document.getElementById("bookDatePicker").value = selectedDateStr; currentViewMode = "day"; renderTransactions(); });
      document.getElementById("btnTodayMode").addEventListener("click", () => { selectedDateStr = todayStr(); document.getElementById("bookDatePicker").value = selectedDateStr; currentViewMode = "day"; renderTransactions(); });
      document.getElementById("btnAllDaysMode").addEventListener("click", () => { currentViewMode = "all"; renderTransactions(); });
      document.getElementById("searchInput").addEventListener("input", renderTransactions);
      document.getElementById("filterPayment").addEventListener("change", renderTransactions);
      document.getElementById("btnPrintReport").addEventListener("click", () => printMode("report"));
      document.getElementById("btnToggleBookLock")?.addEventListener("click", async () => {
        if (!isAdmin) return;
        const month = document.getElementById("bookMonth")?.value || todayStr().slice(0, 7);
        const currentlyLocked = isMonthLocked(month);
        const msg = currentlyLocked
          ? `Buka kunci tutup buku bulan ${month}? Setelah dibuka, transaksi/biaya bulan tersebut bisa diubah kembali.`
          : `Kunci tutup buku bulan ${month}? Penjualan, restok, dan pengeluaran di bulan ${month} tidak bisa diubah atau dibatalkan sebelum kunci dibuka.`;
        if (!(await sjsConfirm(msg, currentlyLocked ? "Buka Kunci Tutup Buku" : "Kunci Tutup Buku"))) return;
        const next = new Set(lockedBookMonths);
        if (currentlyLocked) next.delete(month);
        else next.add(month);
        const ok = await saveConfig({ lockedBookMonths: [...next] });
        if (ok) {
          lockedBookMonths = next;
          renderBookLockButton();
          showToast(currentlyLocked ? `Kunci bulan ${month} dibuka.` : `Tutup buku bulan ${month} dikunci.`);
        }
      });
      document.getElementById("btnPrintMonthlyBook")?.addEventListener("click", () => {
        if (!isAdmin) return;
        const month = document.getElementById("bookMonth")?.value || todayStr().slice(0, 7);
        const { revenue, cost, spending, bankDepositTotal, profit } = monthlyTotals(month);
        const gross = revenue - cost;
        const monthSales = transactions.filter(t => String(t.date || "").startsWith(month + "-"));
        const monthExpAll = books.expenses.filter(e => String(e.date || "").startsWith(month + "-"));
        const monthExp = monthExpAll.filter(e => !isNonExpenseTransfer(e));
        const monthTransfers = monthExpAll.filter(e => isNonExpenseTransfer(e));
        const monthPurch = purchases.filter(pr => String(pr.date || "").startsWith(month + "-"));
        const totalPurch = monthPurch.reduce((s, pr) => s + Number(pr.totalCost || 0), 0);
        const pay = { Cash: [0, 0], QRIS: [0, 0], Kartu: [0, 0], Transfer: [0, 0] };
        for (const tx of monthSales) {
          const m = tx.paymentMethod || "Cash";
          if (pay[m]) { pay[m][0]++; pay[m][1] += Number(tx.totalOmset || 0); }
        }
        const payRows = Object.entries(pay).map(([k, v]) =>
          `<tr><td>${esc(paymentMethodLabel(k))}</td><td class="r">${v[0]}x</td><td class="r"><strong>${rp(v[1])}</strong></td></tr>`
        ).join("");
        const expRows = monthExp.length
          ? monthExp.map((e, i) => `<tr><td class="r">${i + 1}</td><td>${esc(e.date)}</td><td>${esc(e.category || "Operasional")}</td><td>${esc(e.note || "-")}</td><td class="r"><strong>${rp(e.amount)}</strong></td></tr>`).join("")
          : `<tr><td colspan="5" style="text-align:center;padding:10px">Tidak ada pengeluaran toko pada bulan ${esc(month)}.</td></tr>`;
        const monthlyHtml = `
          <div class="rpt-head">
            <div>
              <h1>${esc(shopName)}</h1>
              <p class="rpt-sub">Laporan Tutup Buku Bulanan · Jl. Ahmad Yani 37, Tanjung Redeb, Berau · WA 0823-200-33333</p>
            </div>
            <div class="rpt-meta">
              <div><strong>Bulan:</strong> ${esc(month)}</div>
              <div><strong>Dicetak:</strong> ${esc(todayStr())}</div>
            </div>
          </div>
          <div class="rpt-kpis">
            <div class="rpt-kpi"><span>Total Omzet (${monthSales.length} Trx)</span><strong>${rp(revenue)}</strong></div>
            <div class="rpt-kpi"><span>Modal Terjual (HPP)</span><strong>${rp(cost)}</strong></div>
            <div class="rpt-kpi"><span>Pengeluaran Toko</span><strong>${rp(spending)}</strong></div>
            <div class="rpt-kpi"><span>Laba Bersih Toko</span><strong>${rp(profit)}</strong></div>
          </div>
          <table>
            <thead><tr><th>Ringkasan Laba Rugi Bulan ${esc(month)}</th><th class="r">Nominal</th></tr></thead>
            <tbody>
              <tr><td>Total Penjualan (Omzet)</td><td class="r">${rp(revenue)}</td></tr>
              <tr><td>Harga Pokok Barang Terjual (HPP)</td><td class="r">− ${rp(cost)}</td></tr>
              <tr><td><strong>Laba Kotor Penjualan</strong></td><td class="r"><strong>${rp(gross)}</strong></td></tr>
              <tr><td>Total Pengeluaran Operasional Toko (${monthExp.length} catatan)</td><td class="r">− ${rp(spending)}</td></tr>
              <tr><td><strong>Sisa / Laba Bersih Setelah Pengeluaran</strong></td><td class="r"><strong>${rp(profit)}</strong></td></tr>
              <tr><td>Total Belanja Restok Barang Bulan Ini (${monthPurch.length} nota, catatan aset)</td><td class="r">${rp(totalPurch)}</td></tr>
              ${bankDepositTotal > 0 ? `<tr><td>Mutasi Setor ke Bank / ATM (${monthTransfers.length} catatan, bukan pengeluaran)</td><td class="r">${rp(bankDepositTotal)}</td></tr>` : ""}
            </tbody>
          </table>
          <table style="width:360px">
            <thead><tr><th>Metode Pembayaran</th><th class="r">Jumlah</th><th class="r">Total Omzet</th></tr></thead>
            <tbody>${payRows}</tbody>
          </table>
          <table>
            <thead><tr><th class="r">No</th><th>Tanggal</th><th>Kategori</th><th>Keterangan Pengeluaran</th><th class="r">Jumlah</th></tr></thead>
            <tbody>${expRows}</tbody>
          </table>
          <div class="rpt-foot"><span>Dokumen tutup buku ${esc(shopName)}</span><span>suryajayasport.com</span></div>`;
        printMode("report", monthlyHtml);
      });
      document.getElementById("btnExportCSV").addEventListener("click", () => {
        const filtered = reportSales().slice().sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
        const periodLabel = currentViewMode === "day" ? selectedDateStr : "SemuaHari";
        const rows = [
          [csvCell(shopName + " - Laporan Penjualan"), csvCell("Periode: " + periodLabel), csvCell("Dicetak: " + todayStr())],
          [],
          ["No. Nota", "Tanggal", "Jam (WITA)", "Pelanggan", "Catatan Nota", "Nama Barang", "Qty", "Harga Satuan (Rp)", "Subtotal (Rp)", "Diskon Nota (Rp)", "Cara Bayar", "Modal Item (Rp)", "Untung Bersih (Rp)"]
        ];
        let sumQty = 0, sumSubtotal = 0, sumDiscount = 0, sumModal = 0, sumProfit = 0;
        for (const tx of filtered) {
          const timeStr = formatWitaTime(tx.createdAt);
          const txDiscount = Math.max(0, Number(tx.discount || 0));
          sumDiscount += txDiscount;
          (tx.items || []).forEach((it, idx) => {
            const qty = Number(it.qty || 0);
            const price = Number(it.price || 0);
            const subtotal = Number(it.subtotal ?? price * qty);
            const itemModal = Number(it.cost || 0) * qty;
            const discRow = idx === 0 ? txDiscount : 0;
            const itemProfit = subtotal - itemModal - discRow;
            sumQty += qty;
            sumSubtotal += subtotal;
            sumModal += itemModal;
            sumProfit += itemProfit;
            rows.push([
              csvCell(receiptNumber(tx)),
              csvCell(tx.date),
              csvCell(timeStr),
              csvCell(tx.customer || "Pelanggan Umum"),
              csvCell(idx === 0 ? (tx.note || "") : ""),
              csvCell(it.name),
              qty,
              price,
              subtotal,
              discRow,
              csvCell(paymentMethodLabel(tx.paymentMethod || "Cash")),
              itemModal,
              itemProfit
            ]);
          });
        }
        rows.push([]);
        rows.push(["TOTAL", "", "", "", "", "", sumQty, "", sumSubtotal, sumDiscount, "", sumModal, sumProfit]);
        const blob = new Blob(["﻿" + rows.map(r => r.join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `Laporan-Penjualan-SuryaJayaSport-${periodLabel}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
        showToast(`CSV berhasil diunduh (${filtered.length} transaksi).`);
      });
      document.getElementById("cardProductBreakdown").addEventListener("click", () => {
        const map = new Map();
        for (const tx of reportSales()) for (const it of tx.items || []) {
          const cur = map.get(it.name) || { qty: 0, omset: 0 };
          cur.qty += Number(it.qty || 0);
          cur.omset += Number(it.subtotal ?? it.price * it.qty);
          map.set(it.name, cur);
        }
        document.getElementById("productBreakdownList").innerHTML = [...map].sort((a, b) => b[1].qty - a[1].qty)
          .map(([n, v]) => `<div class="py-3 flex justify-between gap-3"><span class="font-bold">${esc(n)}</span><span>${v.qty} Pcs · ${rp(v.omset)}</span></div>`).join("")
          || `<p class="py-6 text-center text-slate-500">Belum ada barang terjual.</p>`;
        document.getElementById("productBreakdownModal").classList.remove("hidden");
      });
      document.getElementById("btnCloseBreakdownModal").addEventListener("click", () => document.getElementById("productBreakdownModal").classList.add("hidden"));
      document.getElementById("btnOpenRecap").addEventListener("click", () => {
        const map = new Map();
        for (const tx of transactions) {
          const cur = map.get(tx.date) || { count: 0, omset: 0, profit: 0 };
          cur.count++; cur.omset += Number(tx.totalOmset || 0); cur.profit += Number(tx.totalProfit || 0);
          map.set(tx.date, cur);
        }
        document.getElementById("dailyRecapList").innerHTML = [...map].sort((a, b) => b[0].localeCompare(a[0]))
          .map(([d, v]) => `<div class="py-3 flex justify-between gap-2"><div><b>${esc(d)}</b><p class="text-xs text-slate-500">${v.count} transaksi</p></div><div class="text-right"><b>${rp(v.omset)}</b><p class="text-xs text-emerald-700">Untung ${rp(v.profit)}</p></div></div>`).join("")
          || `<p class="py-6 text-center text-slate-500">Belum ada riwayat transaksi.</p>`;
        document.getElementById("dailyRecapModal").classList.remove("hidden");
      });
      document.getElementById("btnCloseRecapModal").addEventListener("click", () => document.getElementById("dailyRecapModal").classList.add("hidden"));

      document.getElementById("btnCancelDelete").addEventListener("click", () => {
        if (!deleteInProgress) document.getElementById("deleteConfirmModal").classList.add("hidden");
      });
      document.getElementById("btnConfirmDelete").addEventListener("click", confirmDelete);

      document.getElementById("btnSaveShopName").addEventListener("click", async () => {
        const v = document.getElementById("shopNameInput").value.trim();
        if (!v) return;
        setShopName(v);
        document.getElementById("shopNameModal").classList.add("hidden");
        await saveConfig({ shopName: v });
      });
      document.getElementById("shopHeaderTrigger").addEventListener("click", () => {
        document.getElementById("shopNameInput").value = shopName;
        document.getElementById("shopNameModal").classList.remove("hidden");
      });
      document.getElementById("btnCloseShopModal").addEventListener("click", () => document.getElementById("shopNameModal").classList.add("hidden"));
      document.getElementById("syncStatusBadge").addEventListener("click", () => document.getElementById("cloudConfigModal").classList.remove("hidden"));
      document.getElementById("btnCloseCloudModal").addEventListener("click", () => document.getElementById("cloudConfigModal").classList.add("hidden"));

      renderCustomerViewTemplate(document.getElementById("viewCatalog"), { isAdminPreview: true });
      document.getElementById("customerPreviewBanner").hidden = true;
      document.getElementById("catalogSearch").addEventListener("input", renderProductCatalog);
      document.getElementById("catalogSearchForm").addEventListener("submit", e => e.preventDefault());
      document.getElementById("btnClearCatalogSearch").addEventListener("click", () => {
        document.getElementById("catalogSearch").value = "";
        renderProductCatalog();
      });
      document.getElementById("catalogCategory").addEventListener("change", renderProductCatalog);
      document.getElementById("toggleShowOutOfStock")?.addEventListener("change", renderProductCatalog);
      function addToCatalogCart(id) {
        const item = publicCatalog.find(p => p.id === id);
        if (!item || Number(item.stock) <= 0) return;
        const line = catalogCart.get(item.id) || { qty: 0, note: "" };
        line.qty = Math.min(99, line.qty + 1);
        catalogCart.set(item.id, line);
        saveCart();
        updateCartSummary();
        showToast(`${item.name} ditambahkan ke keranjang.`);
      }
      document.getElementById("catalogSort")?.addEventListener("change", renderProductCatalog);
      for (const btn of document.querySelectorAll("[data-quick-cat]")) {
        btn.addEventListener("click", () => {
          const val = btn.dataset.quickCat;
          const radio = document.querySelector(`#catalogCategory input[value="${val}"]`);
          if (radio) radio.checked = true;
          renderProductCatalog();
          document.getElementById("publicProductCatalog")?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
      function bindAdminCustomerGrid(el) {
        if (!el) return;
        el.addEventListener("click", e => {
          const btn = e.target.closest("[data-add-cart]");
          if (btn) return addToCatalogCart(btn.dataset.addCart);
          const view = e.target.closest("[data-view-product]");
          if (view) return openCustomerProductModal({ publicCatalog, id: view.dataset.viewProduct, onAddCart: addToCatalogCart });
        });
        el.addEventListener("keydown", e => {
          if (e.key !== "Enter" && e.key !== " ") return;
          const view = e.target.closest("[data-view-product]");
          if (!view) return;
          e.preventDefault();
          openCustomerProductModal({ publicCatalog, id: view.dataset.viewProduct, onAddCart: addToCatalogCart });
        });
      }
      bindAdminCustomerGrid(document.getElementById("productCatalogGrid"));
      bindAdminCustomerGrid(document.getElementById("featuredProductsGrid"));
      document.getElementById("openCatalogCart").addEventListener("click", () => { renderCart(); document.getElementById("catalogCart").showModal(); });
      document.getElementById("catalogCartLines").addEventListener("click", e => {
        const btn = e.target.closest("[data-remove-cart]");
        if (!btn) return;
        catalogCart.delete(btn.dataset.removeCart);
        saveCart();
        renderCart();
      });
      document.getElementById("catalogCartLines").addEventListener("input", e => {
        const row = e.target.closest("[data-cart-line]");
        const line = row && catalogCart.get(row.dataset.cartLine);
        if (!line) return;
        if (e.target.matches("[data-cart-qty]")) line.qty = e.target.validity.valid ? Number(e.target.value) : 0;
        if (e.target.matches("[data-cart-note]")) line.note = e.target.value;
        saveCart();
        updateCartSummary();
      });

      function closeAssistantPanel() {
        const panel = document.getElementById("sjsAiActionPanel");
        if (!panel) return;
        panel.classList.add("hidden");
        panel.innerHTML = "";
      }
      function openAssistantPanel(type) {
        if (!isAdmin) return;
        const panel = document.getElementById("sjsAiActionPanel");
        if (!panel) return;
        if (!panel.classList.contains("hidden") && panel.dataset.panelType === type) {
          return closeAssistantPanel();
        }
        panel.dataset.panelType = type;
        const items = activeInventory().slice().sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "id"));
        const opts = items.map(i => `<option value="${esc(i.id)}">${esc(formatItemLabel(i))} (stok ${Number(i.stock || 0)})</option>`).join("");

        if (type === "cek-stok") {
          panel.innerHTML = `
            <div class="flex items-center justify-between font-extrabold text-emerald-900">
              <span>Cek stok barang</span>
              <button type="button" data-close-panel class="text-slate-500 hover:text-slate-800">Tutup</button>
            </div>
            <div class="flex gap-1.5">
              <select id="aiPickStockItem" class="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold">${opts || '<option value="">Belum ada barang</option>'}</select>
              <button type="button" id="aiSubmitCekStok" class="rounded-lg bg-emerald-700 px-3 py-1.5 font-bold text-white shrink-0">Lihat</button>
            </div>`;
          panel.classList.remove("hidden");
          panel.querySelector("[data-close-panel]").addEventListener("click", closeAssistantPanel);
          panel.querySelector("#aiSubmitCekStok").addEventListener("click", () => {
            const id = panel.querySelector("#aiPickStockItem").value;
            const item = activeInventory().find(i => i.id === id);
            if (!item) return;
            assistantAdd("user", `Cek stok ${item.name}`);
            assistantAdd("assistant", `${formatItemLabel(item)}\n• Sisa stok: ${Number(item.stock || 0)} pcs\n• Harga jual: ${rp(item.price)}\n• Harga modal: ${rp(item.cost || 0)}`);
            closeAssistantPanel();
          });
          return;
        }

        if (type === "catat-jual") {
          const inStockOpts = items.filter(i => Number(i.stock || 0) > 0)
            .map(i => `<option value="${esc(i.id)}">${esc(formatItemLabel(i))} (stok ${Number(i.stock || 0)} · ${rp(i.price)})</option>`).join("");
          panel.innerHTML = `
            <div class="flex items-center justify-between font-extrabold text-amber-950">
              <span>Catat jual cepat</span>
              <button type="button" data-close-panel class="text-slate-500 hover:text-slate-800">Tutup</button>
            </div>
            <select id="aiSaleItem" class="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold">
              <option value="__manual__">+ Barang di luar stok (ketik manual)</option>
              ${inStockOpts}
            </select>
            <div id="aiSaleManualFields" class="space-y-1.5">
              <input id="aiSaleManualName" type="text" maxlength="160" placeholder="Nama barang (di luar stok)" class="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold">
              <div class="grid grid-cols-2 gap-1.5">
                <input id="aiSaleManualPrice" type="number" min="0" step="1" placeholder="Harga jual (Rp)" class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold">
                <input id="aiSaleManualCost" type="number" min="0" step="1" placeholder="Modal (opsional)" class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold">
              </div>
            </div>
            <div class="flex gap-1.5">
              <input id="aiSaleQty" type="number" min="1" value="1" class="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-bold text-center" aria-label="Jumlah">
              <select id="aiSalePay" class="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-bold">
                <option value="Cash">Tunai</option>
                <option value="QRIS">QRIS</option>
                <option value="Kartu">Kartu</option>
                <option value="Transfer">Transfer</option>
              </select>
              <button type="button" id="aiSubmitSale" class="rounded-lg bg-amber-500 px-3 py-1.5 font-extrabold text-slate-950 shrink-0">Ke Kasir</button>
            </div>`;
          panel.classList.remove("hidden");
          const selEl = panel.querySelector("#aiSaleItem");
          const manualBox = panel.querySelector("#aiSaleManualFields");
          if (inStockOpts) {
            selEl.selectedIndex = 1;
            manualBox.classList.add("hidden");
          }
          selEl.addEventListener("change", () => {
            manualBox.classList.toggle("hidden", selEl.value !== "__manual__");
          });
          panel.querySelector("[data-close-panel]").addEventListener("click", closeAssistantPanel);
          panel.querySelector("#aiSubmitSale").addEventListener("click", () => {
            const id = selEl.value;
            const qty = Number(panel.querySelector("#aiSaleQty").value);
            const method = panel.querySelector("#aiSalePay").value;
            if (!Number.isSafeInteger(qty) || qty < 1) return assistantAdd("assistant", "Jumlah minimal 1.");
            if (id === "__manual__") {
              const name = panel.querySelector("#aiSaleManualName").value.trim();
              const price = Number(panel.querySelector("#aiSaleManualPrice").value);
              const cost = Math.max(0, Math.round(Number(panel.querySelector("#aiSaleManualCost").value) || 0));
              if (!name) return assistantAdd("assistant", "Isi nama barang terlebih dahulu.");
              if (!Number.isSafeInteger(price) || price < 0) return assistantAdd("assistant", "Isi harga jual (Rp).");
              resetSaleDraft();
              document.getElementById("saleItemsContainer").replaceChildren();
              addSaleItemRow({ id: "", name, price, cost });
              document.querySelector("#saleItemsContainer .item-qty").value = qty;
              selectSalePayment(method);
              calculateSaleTotals();
              switchWorkspace("kasir");
              assistantAdd("user", `Catat jual ${qty} ${name} (${paymentMethodLabel(method)})`);
              assistantAdd("assistant", `Draf barang di luar stok: ${qty} × ${name} (${rp(price)}, ${paymentMethodLabel(method)}) sudah dimuat di Kasir. Periksa lalu tekan "Simpan penjualan".`);
              return closeAssistantPanel();
            }
            const found = activeInventory().find(i => i.id === id);
            if (!found) return;
            if (Number(found.stock || 0) < qty) return assistantAdd("assistant", `Stok ${found.name} tersisa ${Number(found.stock || 0)} pcs.`);
            resetSaleDraft();
            document.getElementById("saleItemsContainer").replaceChildren();
            addSaleItemRow(found);
            document.querySelector("#saleItemsContainer .item-qty").value = qty;
            selectSalePayment(method);
            calculateSaleTotals();
            switchWorkspace("kasir");
            assistantAdd("user", `Catat jual ${qty} ${found.name} (${paymentMethodLabel(method)})`);
            assistantAdd("assistant", `Draf ${qty} × ${found.name} (${paymentMethodLabel(method)}) sudah dimuat di halaman Kasir. Periksa lalu tekan "Simpan penjualan".`);
            closeAssistantPanel();
          });
          return;
        }

        if (type === "catat-pengeluaran") {
          panel.innerHTML = `
            <div class="flex items-center justify-between font-extrabold text-rose-900">
              <span>Catat pengeluaran cepat</span>
              <button type="button" data-close-panel class="text-slate-500 hover:text-slate-800">Tutup</button>
            </div>
            <div class="flex gap-1.5">
              <select id="aiExpPreset" class="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-semibold">
                <option value="Listrik">Listrik</option>
                <option value="Air">Air</option>
                <option value="Perlengkapan toko">Perlengkapan toko</option>
                <option value="Transport / bensin">Transport / bensin</option>
                <option value="Makan / minum">Makan / minum</option>
                <option value="Gaji">Gaji</option>
                <option value="__lainnya__">Lainnya (ketik sendiri)</option>
              </select>
              <select id="aiExpMethod" class="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-bold">
                <option value="Cash">Tunai</option>
                <option value="Transfer">Transfer</option>
                <option value="Kartu">Kartu</option>
              </select>
            </div>
            <input id="aiExpCustom" type="text" maxlength="80" placeholder="Keterangan pengeluaran..." class="hidden w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold">
            <div class="flex gap-1.5">
              <input id="aiExpAmount" type="number" min="1" step="1" placeholder="Jumlah (Rp)" class="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold">
              <button type="button" id="aiSubmitExp" class="rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white shrink-0">Simpan</button>
            </div>`;
          panel.classList.remove("hidden");
          panel.querySelector("[data-close-panel]").addEventListener("click", closeAssistantPanel);
          const presetEl = panel.querySelector("#aiExpPreset");
          const customEl = panel.querySelector("#aiExpCustom");
          presetEl.addEventListener("change", () => {
            customEl.classList.toggle("hidden", presetEl.value !== "__lainnya__");
            if (presetEl.value === "__lainnya__") customEl.focus();
          });
          panel.querySelector("#aiSubmitExp").addEventListener("click", async () => {
            const cat = presetEl.value === "__lainnya__" ? customEl.value.trim() : presetEl.value;
            const amount = Number(panel.querySelector("#aiExpAmount").value);
            const method = panel.querySelector("#aiExpMethod").value;
            if (!cat) return assistantAdd("assistant", "Isi keterangan pengeluaran.");
            if (!Number.isSafeInteger(amount) || amount <= 0) return assistantAdd("assistant", "Isi jumlah pengeluaran (Rp) yang benar.");
            if (!(await sjsConfirm(`Simpan pengeluaran "${cat}" sebesar ${rp(amount)} (${paymentMethodLabel(method)})?`, "Simpan Pengeluaran"))) return;
            try {
              await addDoc(collection(db, ...paths("expenses")), {
                date: todayStr(), category: cat.slice(0, 80), amount, method, createdAt: new Date().toISOString()
              });
              assistantAdd("user", `Catat pengeluaran ${cat} ${rp(amount)} (${paymentMethodLabel(method)})`);
              assistantAdd("assistant", `Pengeluaran tersimpan: ${cat} · ${rp(amount)} (${paymentMethodLabel(method)}).`);
              closeAssistantPanel();
            } catch (err) {
              assistantAdd("assistant", "Gagal menyimpan pengeluaran: " + (err.message || "izin ditolak"));
            }
          });
        }
      }

      document.getElementById("sjsAiToggleBtn").addEventListener("click", () => {
        const box = document.getElementById("sjsAiBox");
        const open = box.classList.contains("hidden");
        box.classList.toggle("hidden", !open);
        if (open && !document.getElementById("sjsAiChatLog").childElementCount) {
          assistantAdd("assistant", "Asisten Toko siap. Langsung pilih menu di atas tanpa perlu mengetik.");
        }
      });
      document.getElementById("sjsAiCloseBtn").addEventListener("click", () => {
        closeAssistantPanel();
        document.getElementById("sjsAiBox").classList.add("hidden");
      });
      document.getElementById("sjsAiClearBtn").addEventListener("click", () => {
        closeAssistantPanel();
        document.getElementById("sjsAiChatLog").replaceChildren();
      });
      document.getElementById("sjsAssistantForm").addEventListener("submit", e => {
        e.preventDefault();
        handleAssistantInput(document.getElementById("sjsAiInput").value);
      });
      for (const b of document.querySelectorAll("[data-assistant-command]")) {
        b.addEventListener("click", () => {
          closeAssistantPanel();
          handleAssistantInput(b.dataset.assistantCommand);
        });
      }
      for (const b of document.querySelectorAll("[data-assistant-panel]")) {
        b.addEventListener("click", () => openAssistantPanel(b.dataset.assistantPanel));
      }

      document.getElementById("bookMonth").addEventListener("change", renderOwnerBooks);
      document.getElementById("expenseMonth").addEventListener("change", renderOwnerBooks);
      document.getElementById("cashClosingForm").addEventListener("input", e => {
        if (e.target?.name === "opening") e.target.dataset.userEdited = "1";
        if (e.target?.name === "date" && e.currentTarget?.elements?.opening) {
          e.currentTarget.elements.opening.dataset.userEdited = "0";
          e.currentTarget.elements.opening.value = "";
        }
        renderCashClosing();
      });
      document.getElementById("expenseForm").addEventListener("submit", async e => {
        e.preventDefault();
        if (!isAdmin) return;
        const f = new FormData(e.target);
        const date = f.get("date");
        if (typeof isMonthLocked === "function" && isMonthLocked(String(date || "").slice(0, 7))) {
          return showToast(`Bulan ${String(date || "").slice(0, 7)} sudah dikunci tutup buku. Buka kunci di Pembukuan terlebih dahulu.`);
        }
        const amount = Number(f.get("amount"));
        if (!Number.isSafeInteger(amount) || amount <= 0) return showToast("Jumlah tidak valid.");
        const rawKind = f.get("kind");
        const kind = rawKind === "transfer" ? "transfer" : rawKind === "prive" ? "prive" : "expense";
        await addDoc(collection(db, ...paths("expenses")), {
          date, kind, category: String(f.get("category")).trim(), amount,
          method: f.get("method"), createdAt: new Date().toISOString()
        });
        e.target.reset();
        showToast(kind === "transfer"
          ? "Setor ke Bank / ATM tersimpan (tidak mengurangi laba)."
          : kind === "prive"
            ? "Prive / ambil pemilik tersimpan (tidak mengurangi laba)."
            : "Biaya operasional tersimpan.");
      });
      document.getElementById("cashClosingForm").addEventListener("submit", async e => {
        e.preventDefault();
        if (!isAdmin) return;
        const snap = cashSnapshot(e.target);
        if (!confirm(`Tutup kas ${snap.date}?\nDihitung: ${rp(snap.counted)} · Seharusnya: ${rp(snap.expected)} · Selisih: ${rp(snap.difference)}`)) return;
        await setDoc(doc(db, ...paths("cashClosings", snap.date)),
          { ...snap, closedAt: new Date().toISOString(), closedBy: ownerActor() }, { merge: true });
        showToast("Tutup kas tersimpan.");
        renderCashClosing();
      });
      // Menu Pembukuan v2: satu menu untuk semua bagian (Ringkasan, Analisis, Pajak,
      // Arus Kas, Uang Keluar, Tutup Kas). Menggantikan tombol seksi lama + tab lama.
      // Tombol Uang Keluar / Tutup Kas tetap memakai data-books-section agar
      // lompatan cepat dari Dashboard dan Kasir tetap jalan (klik via querySelector).
      function switchBooksMenu(item) {
        const isReport = item === "ringkasan" || item === "analisis" || item === "pajak" || item === "arus-kas";
        const sectionId = isReport ? "booksReport" : item === "uang-keluar" ? "booksExpenses" : "booksClosing";
        for (const sec of ["booksReport", "booksExpenses", "booksClosing"]) {
          const el = document.getElementById(sec);
          if (el) el.hidden = sec !== sectionId;
        }
        const chartsEl = document.getElementById("booksCharts");
        if (chartsEl) chartsEl.hidden = !isReport;
        // Tombol bagian (bukan tab): status aktif lewat class + aria-pressed.
        document.querySelectorAll("#booksMenu [data-books-menu]:not([data-books-tab])").forEach(btn => {
          const on = btn.dataset.booksMenu === item;
          btn.classList.toggle("is-active", on);
          btn.setAttribute("aria-pressed", String(on));
        });
        if (isReport) {
          switchBooksTab(item === "arus-kas" ? "ringkasan" : item);
          requestAnimationFrame(() => Object.values(charts).forEach(c => { try { c.resize(); } catch {} }));
          if (item === "arus-kas") {
            const card = document.getElementById("booksCashCard");
            if (card) {
              try { card.scrollIntoView({ behavior: "smooth", block: "center" }); } catch {}
              card.classList.remove("sjs-flash");
              void card.offsetWidth;
              card.classList.add("sjs-flash");
            }
          }
        } else {
          document.querySelectorAll("#booksMenu [data-books-tab]").forEach(btn => btn.setAttribute("aria-selected", "false"));
          if (sectionId === "booksClosing") renderCashClosing();
        }
      }
      window.switchBooksMenu = switchBooksMenu;
      document.querySelectorAll("#booksMenu [data-books-menu]").forEach(btn => {
        btn.addEventListener("click", () => switchBooksMenu(btn.dataset.booksMenu));
      });
      switchBooksMenu(activeBooksTab);
      async function buildBackupPayload() {
        const names = ["inventory", "transactions", "purchases", "expenses", "cashClosings"];
        const entries = await Promise.all(names.map(async name => {
          const snap = await getDocsFromServer(collection(db, ...paths(name)));
          return [name, snap.docs.map(d => ({ ...d.data(), id: d.id }))];
        }));
        const pub = await getDocsFromServer(collection(db, "publicCatalog"));
        return {
          version: 2,
          exportedAt: new Date().toISOString(),
          publicCatalog: pub.docs.map(d => ({ ...d.data(), id: d.id })),
          settings: { shopName, qrisPayload: savedQrisPayload, costCodeDigits, stringingJobs },
          ...Object.fromEntries(entries)
        };
      }

      const AUTO_BACKUP_ENABLED_KEY = "sjs-auto-backup-enabled";
      const AUTO_BACKUP_LAST_KEY = "sjs-auto-backup-last";
      const MANUAL_BACKUP_LAST_KEY = "sjs-manual-backup-last";
      function renderManualBackupReminder() {
        const el = document.getElementById("manualBackupReminder");
        const tabBtn = document.getElementById("tabBtnBackup");
        const lastIso = localStorage.getItem(MANUAL_BACKUP_LAST_KEY) || localStorage.getItem(AUTO_BACKUP_LAST_KEY) || "";
        const parsed = lastIso ? new Date(lastIso) : null;
        const valid = parsed && !Number.isNaN(parsed.getTime());
        const daysAgo = valid ? Math.floor((Date.now() - parsed.getTime()) / 86400000) : 999;
        const overdue = !valid || daysAgo >= 7;
        if (el) {
          el.className = overdue
            ? "text-xs font-bold px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-900"
            : "text-xs font-bold px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900";
          el.textContent = valid
            ? (overdue
              ? `Pengingat: Cadangan terakhir ${daysAgo} hari lalu (${parsed.toLocaleDateString("id-ID")}). Sebaiknya unduh cadangan baru.`
              : `Aman: Cadangan terakhir ${parsed.toLocaleDateString("id-ID")} (${daysAgo === 0 ? "hari ini" : `${daysAgo} hari lalu`}).`)
            : "Pengingat: Belum ada cadangan JSON di perangkat ini. Disarankan unduh minimal seminggu sekali.";
        }
        if (tabBtn) {
          let dot = tabBtn.querySelector("[data-backup-due]");
          if (overdue && !dot) {
            dot = document.createElement("span");
            dot.dataset.backupDue = "1";
            dot.title = "Waktunya unduh cadangan data";
            dot.className = "ml-auto px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold";
            dot.textContent = "!";
            tabBtn.appendChild(dot);
          } else if (!overdue && dot) {
            dot.remove();
          }
        }
      }
      const WEEKDAY_NAMES_ID = { Mon: "senin", Tue: "selasa", Wed: "rabu", Thu: "kamis", Fri: "jumat", Sat: "sabtu" };
      let backupDirHandle = null;
      let autoBackupRunning = false;

      function openBackupDb() {
        return new Promise((resolve, reject) => {
          const req = indexedDB.open("sjs-backup-store", 1);
          req.onupgradeneeded = () => req.result.createObjectStore("handles");
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
      }
      async function saveBackupDirHandle(handle) {
        backupDirHandle = handle;
        try {
          const idb = await openBackupDb();
          await new Promise((res, rej) => {
            const tx = idb.transaction("handles", "readwrite");
            tx.objectStore("handles").put(handle, "dir");
            tx.oncomplete = res;
            tx.onerror = () => rej(tx.error);
          });
        } catch {}
      }
      async function loadBackupDirHandle() {
        try {
          const idb = await openBackupDb();
          backupDirHandle = await new Promise((res, rej) => {
            const tx = idb.transaction("handles", "readonly");
            const r = tx.objectStore("handles").get("dir");
            r.onsuccess = () => res(r.result || null);
            r.onerror = () => rej(r.error);
          });
        } catch {
          backupDirHandle = null;
        }
        renderAutoBackupStatus();
      }
      function getWitaClock() {
        const parts = Object.fromEntries(
          new Intl.DateTimeFormat("en-US", {
            timeZone: "Asia/Makassar",
            weekday: "short",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
          }).formatToParts(new Date()).map(p => [p.type, p.value])
        );
        return {
          weekday: WEEKDAY_NAMES_ID[parts.weekday] || "",
          date: `${parts.year}-${parts.month}-${parts.day}`,
          hour: Number(parts.hour) % 24,
          minute: Number(parts.minute)
        };
      }
      function renderAutoBackupStatus() {
        const chk = document.getElementById("autoBackupEnabled");
        const el = document.getElementById("autoBackupStatus");
        if (!chk || !el) return;
        const enabled = localStorage.getItem(AUTO_BACKUP_ENABLED_KEY) === "1";
        chk.checked = enabled;
        const last = localStorage.getItem(AUTO_BACKUP_LAST_KEY) || "Belum pernah";
        const dirText = backupDirHandle ? `Folder: ${backupDirHandle.name}` : "Folder belum dipilih (akan unduh file)";
        const wita = getWitaClock();
        const fileText = wita.weekday ? `cadangan-sjs-${wita.weekday}.json` : "Libur (Minggu)";
        el.textContent = `${enabled ? "Jadwal aktif" : "Jadwal nonaktif"} · ${dirText} · File hari ini: ${fileText} · Terakhir: ${last}`;
      }
      async function runWeekdayBackup(manual = false) {
        if (!isAdmin || autoBackupRunning) return;
        const wita = getWitaClock();
        if (!wita.weekday) {
          if (manual) showToast("Hari Minggu tidak termasuk jadwal cadangan Senin–Sabtu.");
          return;
        }
        autoBackupRunning = true;
        try {
          const payload = await buildBackupPayload();
          const jsonText = JSON.stringify(payload, null, 2);
          const filename = `cadangan-sjs-${wita.weekday}.json`;
          let savedToFolder = false;
          if (backupDirHandle && typeof backupDirHandle.getFileHandle === "function") {
            let perm = await backupDirHandle.queryPermission?.({ mode: "readwrite" });
            if (perm !== "granted" && manual) {
              perm = await backupDirHandle.requestPermission?.({ mode: "readwrite" });
            }
            if (perm === "granted") {
              const fh = await backupDirHandle.getFileHandle(filename, { create: true });
              const writable = await fh.createWritable();
              await writable.write(jsonText);
              await writable.close();
              savedToFolder = true;
            }
          }
          if (!savedToFolder) {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([jsonText], { type: "application/json" }));
            a.download = filename;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
          }
          localStorage.setItem(AUTO_BACKUP_LAST_KEY, `${wita.date} ${String(wita.hour).padStart(2, "0")}:${String(wita.minute).padStart(2, "0")} WITA (${filename})`);
          renderAutoBackupStatus();
          showToast(savedToFolder ? `Cadangan menimpa ${filename} di folder ${backupDirHandle.name}.` : `Cadangan diunduh: ${filename}.`);
        } catch (err) {
          console.error(err);
          if (manual) showToast("Gagal membuat cadangan: " + (err.message || "kesalahan tidak diketahui"));
        } finally {
          autoBackupRunning = false;
        }
      }
      function checkScheduledBackup() {
        if (!isAdmin || localStorage.getItem(AUTO_BACKUP_ENABLED_KEY) !== "1") return;
        const wita = getWitaClock();
        if (!wita.weekday || wita.hour < 20 || (wita.hour === 20 && wita.minute < 30)) return;
        const last = localStorage.getItem(AUTO_BACKUP_LAST_KEY) || "";
        if (last.startsWith(wita.date)) return;
        runWeekdayBackup(false);
      }
      document.getElementById("autoBackupEnabled").addEventListener("change", e => {
        localStorage.setItem(AUTO_BACKUP_ENABLED_KEY, e.target.checked ? "1" : "0");
        renderAutoBackupStatus();
        if (e.target.checked) checkScheduledBackup();
      });
      document.getElementById("btnPickBackupDir").addEventListener("click", async () => {
        if (!window.showDirectoryPicker) return showToast("Browser ini belum mendukung pilih folder otomatis. Gunakan Chrome/Edge atau skrip Python.");
        try {
          const handle = await window.showDirectoryPicker({ mode: "readwrite" });
          await saveBackupDirHandle(handle);
          localStorage.setItem(AUTO_BACKUP_ENABLED_KEY, "1");
          renderAutoBackupStatus();
          showToast(`Folder cadangan diatur ke "${handle.name}".`);
        } catch {}
      });
      document.getElementById("btnRunWeekdayBackupNow").addEventListener("click", () => runWeekdayBackup(true));
      loadBackupDirHandle();
      setInterval(checkScheduledBackup, 60000);

      document.getElementById("backUpBooks").addEventListener("click", async () => {
        if (!isAdmin) return;
        const payload = await buildBackupPayload();
        const jsonText = JSON.stringify(payload, null, 2);
        const filename = `cadangan-sjs-${todayStr()}.json`;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([jsonText], { type: "application/json" }));
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2500);
        localStorage.setItem(MANUAL_BACKUP_LAST_KEY, new Date().toISOString());
        renderManualBackupReminder();
        updateBackupSummaryCards();
        showToast("Cadangan data JSON berhasil diunduh.");
      });

      document.getElementById("btnShareBackup")?.addEventListener("click", async () => {
        if (!isAdmin) return;
        try {
          const payload = await buildBackupPayload();
          const jsonText = JSON.stringify(payload, null, 2);
          const filename = `cadangan-sjs-${todayStr()}.json`;
          const blob = new Blob([jsonText], { type: "application/json" });
          const file = new File([blob], filename, { type: "application/json" });
          localStorage.setItem(MANUAL_BACKUP_LAST_KEY, new Date().toISOString());
          renderManualBackupReminder();
          updateBackupSummaryCards();
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: `Cadangan Data ${shopName} (${todayStr()})`,
              text: `Cadangan database ${shopName} per ${todayStr()}`
            });
            showToast("Cadangan data berhasil dibagikan.");
            return;
          }
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = filename;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 2500);
          showToast(`File ${filename} diunduh. Kirim file tersebut ke WhatsApp / Google Drive Anda.`);
        } catch (err) {
          if (err?.name !== "AbortError") showToast("Gagal membagikan cadangan: " + (err.message || "kesalahan"));
        }
      });

      let pendingRestorePayload = null;
      const restoreInput = document.getElementById("restoreBackupFile");
      const restoreBox = document.getElementById("restoreBackupPreview");
      const restoreSummary = document.getElementById("restoreBackupSummary");
      const restoreProg = document.getElementById("restoreBackupProgress");
      restoreInput?.addEventListener("change", async e => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          const cols = ["inventory", "transactions", "purchases", "expenses", "cashClosings", "publicCatalog"];
          const hasAny = cols.some(c => Array.isArray(parsed?.[c]) && parsed[c].length > 0);
          if (!hasAny) throw new Error("Format file tidak dikenali sebagai cadangan Surya Jaya Sport.");
          pendingRestorePayload = parsed;
          const expStr = parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString("id-ID") : "-";
          restoreSummary.textContent = `File: ${file.name} · Diekspor: ${expStr} · Stok: ${(parsed.inventory || []).length} · Transaksi: ${(parsed.transactions || []).length} · Pembelian: ${(parsed.purchases || []).length} · Pengeluaran: ${(parsed.expenses || []).length} · Tutup Kas: ${(parsed.cashClosings || []).length} · Katalog Publik: ${(parsed.publicCatalog || []).length}`;
          restoreProg.textContent = "";
          restoreBox.classList.remove("hidden");
        } catch (err) {
          pendingRestorePayload = null;
          restoreBox.classList.add("hidden");
          showToast("Gagal membaca file cadangan: " + (err.message || "JSON tidak valid"));
        }
      });
      document.getElementById("btnCancelRestoreBackup")?.addEventListener("click", () => {
        pendingRestorePayload = null;
        if (restoreInput) restoreInput.value = "";
        restoreBox?.classList.add("hidden");
      });
      document.getElementById("btnConfirmRestoreBackup")?.addEventListener("click", async () => {
        if (!isAdmin || !pendingRestorePayload) return;
        const ok1 = await sjsConfirm("Pulihkan data dari file cadangan JSON ini ke database cloud?", "Konfirmasi Pemulihan (1/2)");
        if (!ok1) return;
        const ok2 = await sjsConfirm("Dokumen dengan ID sama akan diperbarui dari file cadangan. Lanjutkan pemulihan sekarang?", "Konfirmasi Akhir (2/2)");
        if (!ok2) return;
        const btn = document.getElementById("btnConfirmRestoreBackup");
        btn.disabled = true;
        try {
          const ops = [];
          for (const colName of ["inventory", "transactions", "purchases", "expenses", "cashClosings"]) {
            for (const row of (pendingRestorePayload[colName] || [])) {
              if (!row || !row.id) continue;
              const { id, ...data } = row;
              ops.push({ ref: doc(db, ...paths(colName, String(id))), data });
            }
          }
          for (const row of (pendingRestorePayload.publicCatalog || [])) {
            if (!row || !row.id) continue;
            const { id, ...data } = row;
            ops.push({ ref: doc(db, "publicCatalog", String(id)), data });
          }
          if (Array.isArray(pendingRestorePayload.settings?.stringingJobs)) {
            ops.push({
              ref: doc(db, ...paths("settings", "stringingJobs")),
              data: { jobs: pendingRestorePayload.settings.stringingJobs, updatedAt: new Date().toISOString() }
            });
          }
          const chunkSize = 400;
          for (let i = 0; i < ops.length; i += chunkSize) {
            restoreProg.textContent = `Memulihkan ${Math.min(i + chunkSize, ops.length)}/${ops.length} data...`;
            const batch = fsM.writeBatch(db);
            for (const op of ops.slice(i, i + chunkSize)) {
              batch.set(op.ref, op.data, { merge: true });
            }
            await batch.commit();
          }
          restoreProg.textContent = `Selesai! ${ops.length} data berhasil dipulihkan.`;
          showToast(`${ops.length} data cadangan berhasil dipulihkan ke cloud.`);
          pendingRestorePayload = null;
          if (restoreInput) restoreInput.value = "";
        } catch (err) {
          console.error(err);
          restoreProg.textContent = "Gagal: " + (err.message || "kesalahan tidak diketahui");
          showToast("Gagal memulihkan cadangan.");
        } finally {
          btn.disabled = false;
        }
      });
      renderManualBackupReminder();
      document.getElementById("publishCatalog").addEventListener("click", async () => {
        if (!isAdmin || !(await sjsConfirm("Terbitkan barang aktif ke katalog publik?", "Terbitkan Katalog"))) return;
        const snap = await getDocsFromServer(collection(db, ...paths("inventory")));
        const pubSnap = await getDocsFromServer(collection(db, "publicCatalog"));
        const pubIds = new Set(pubSnap.docs.map(d => d.id));
        await runTransaction(db, async tx => {
          for (const d of snap.docs) {
            const data = d.data();
            const ref = doc(db, "publicCatalog", d.id);
            if (!data.archivedAt) {
              tx.set(ref, publicProductData({ ...data, id: d.id }));
            } else if (pubIds.has(d.id)) {
              tx.delete(ref);
            }
          }
        });
        showToast("Katalog publik & deskripsi SEO diperbarui.");
      });
      document.getElementById("openReorderList").addEventListener("click", () => {
        const low = activeInventory().filter(i => Number(i.stock || 0) < LOW_STOCK_LIMIT).sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0));
        document.getElementById("inventoryToolTitle").textContent = `Daftar belanja stok (${low.length} item)`;
        const content = document.getElementById("inventoryToolContent");
        if (!low.length) {
          content.innerHTML = `<p class="py-4 text-sm text-slate-600">Tidak ada barang dengan stok menipis.</p>`;
        } else {
          const estTotal = low.reduce((s, i) => s + Math.max(1, LOW_STOCK_LIMIT - Number(i.stock || 0)) * Number(i.cost || 0), 0);
          const rowsHtml = low.map((i, idx) => {
            const sisa = Number(i.stock || 0);
            const need = Math.max(1, LOW_STOCK_LIMIT - sisa);
            return `<div class="py-2.5 border-b border-slate-100 flex items-center justify-between gap-3 text-sm">
              <div><strong>${idx + 1}. ${esc(i.name)}</strong> <span class="text-xs font-mono text-blue-700">${esc(i.code || "-")}</span><br><span class="text-xs text-slate-500">Modal terakhir: ${rp(i.cost || 0)} · Saran kulak: ${need} pcs</span></div>
              <span class="px-2.5 py-1 rounded-full text-xs font-extrabold ${sisa <= 0 ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-900"}">Sisa ${sisa} pcs</span>
            </div>`;
          }).join("");
          content.innerHTML = `
            <div class="flex flex-wrap items-center justify-between gap-2 pb-3 mb-2 border-b border-slate-200">
              <p class="text-xs font-bold text-slate-600">Est. modal kulakan min: <strong class="text-slate-900">${rp(estTotal)}</strong></p>
              <div class="flex flex-wrap gap-2">
                <button type="button" id="btnCopyReorderWa" class="shop-button shop-button-emerald !min-h-9 !py-1.5 !px-3 !text-xs"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Salin Pesan WA</button>
                <button type="button" id="btnPrintReorder" class="shop-button shop-button-primary !min-h-9 !py-1.5 !px-3 !text-xs"><i class="fa-solid fa-print" aria-hidden="true"></i> Cetak Daftar</button>
              </div>
            </div>
            <div class="max-h-96 overflow-y-auto">${rowsHtml}</div>`;
          content.querySelector("#btnCopyReorderWa")?.addEventListener("click", async () => {
            const msg = `Halo, daftar belanja stok Surya Jaya Sport Berau (${todayStr()}):\n` +
              low.map((i, idx) => `${idx + 1}. ${i.name}${i.code ? ` (${i.code})` : ""} — sisa ${Number(i.stock || 0)} pcs`).join("\n");
            try { await navigator.clipboard.writeText(msg); } catch {
              const ta = document.createElement("textarea"); ta.value = msg; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
            }
            showToast("Daftar belanja WA disalin!");
          });
          content.querySelector("#btnPrintReorder")?.addEventListener("click", () => {
            const tblRows = low.map((i, idx) => {
              const sisa = Number(i.stock || 0);
              const need = Math.max(1, LOW_STOCK_LIMIT - sisa);
              return `<tr><td class="r">${idx + 1}</td><td>${esc(i.name)}</td><td class="mono">${esc(i.code || "-")}</td><td class="r">${sisa} pcs</td><td class="r">${need} pcs</td><td class="r">${rp(i.cost || 0)}</td></tr>`;
            }).join("");
            const rptHtml = `<div class="rpt-head"><div><h1>${esc(shopName)}</h1><p class="rpt-sub">Daftar Belanja Stok Menipis (&lt; ${LOW_STOCK_LIMIT} pcs) · Jl. Ahmad Yani 37, Berau</p></div><div class="rpt-meta"><div><strong>Tanggal:</strong> ${esc(todayStr())}</div><div><strong>Total Item:</strong> ${low.length} Barang</div></div></div><table><thead><tr><th class="r">No</th><th>Nama Barang</th><th>Kode</th><th class="r">Sisa</th><th class="r">Saran Kulak</th><th class="r">Modal/Pcs</th></tr></thead><tbody>${tblRows}</tbody></table>`;
            document.getElementById("inventoryToolDialog").close();
            printMode("report", rptHtml);
          });
        }
        document.getElementById("inventoryToolDialog").showModal();
      });
    }

    async function confirmDelete() {
      if (!deleteTargetId || !isAdmin || deleteInProgress) return;
      const reasonInput = document.getElementById("cancelReasonInput");
      deleteInProgress = true;
      try {
        if (deleteTargetType === "transaction") {
          const reason = reasonInput.value.trim();
          if (!reason) { reasonInput.focus(); return showToast("Isi alasan pembatalan."); }
          const result = await cancelSaleAndRestoreStock(deleteTargetId, reason);
          showToast(result.alreadyCancelled ? "Transaksi sudah dibatalkan." : "Transaksi dibatalkan, stok dikembalikan.");
        }
        document.getElementById("deleteConfirmModal").classList.add("hidden");
        deleteTargetId = null;
      } catch (err) {
        showToast(err.message || "Gagal memproses.");
      } finally {
        deleteInProgress = false;
      }
    }
    function promptCancelSale(id) {
      if (!isAdmin) return;
      deleteTargetId = id;
      deleteTargetType = "transaction";
      document.getElementById("deleteModalTitle").textContent = "Batalkan penjualan ini?";
      document.getElementById("deleteModalDesc").textContent = "Stok barang dikembalikan, catatan tetap tersimpan.";
      document.getElementById("cancelReasonField").classList.remove("hidden");
      document.getElementById("cancelReasonInput").value = "";
      document.getElementById("btnConfirmDelete").textContent = "Ya, batalkan";
      document.getElementById("deleteConfirmModal").classList.remove("hidden");
    };

    function initDates() {
      const today = todayStr();
      document.getElementById("footerYear").textContent = today.slice(0, 4);
      document.getElementById("currentDateStr").textContent = parseLocalDate(today).toLocaleDateString("id-ID", { dateStyle: "long" });
      document.getElementById("inputDate").value = today;
      document.getElementById("restockDate").value = today;
      document.getElementById("bookDatePicker").value = today;
      document.getElementById("bookMonth").value = today.slice(0, 7);
      document.getElementById("expenseMonth").value = today.slice(0, 7);
      document.querySelector("#expenseForm [name=date]").value = today;
      document.querySelector("#cashClosingForm [name=date]").value = today;
      updateSaleDateSummary();
    }

    // Foto yang gagal dimuat disembunyikan agar tidak tampil ikon rusak.
    document.addEventListener("error", e => {
      if (e.target.tagName === "IMG") e.target.style.display = "none";
    }, true);

    // ==================== START ====================
    initDates();
    restoreCart();
    wireEvents();
    renderSaleRows();
    renderCart();
    updateSyncStatus(false, "Menghubungkan...");
    startPublicListener();
    switchWorkspace("catalog");
    authM.onAuthStateChanged(auth, user => {
      const wasAdmin = isAdmin;
      isAdmin = Boolean(user && user.uid === OWNER_UID);
      if (isAdmin) startAdminListeners();
      else {
        stopAdminListeners();
        updateSyncStatus(true, "Katalog publik");
      }
      applyAuthState();
      if (isAdmin && !wasAdmin) switchWorkspace("dashboard");
      try { localStorage.setItem("sjs-owner-hint", isAdmin ? "1" : "0"); } catch (e) {}
      document.documentElement.classList.remove("auth-pending");
    });
