/* ============================================================================
   SURYA JAYA SPORT — ADMIN v2 (fresh start, 2026-12-04)
   UI baru dari nol. Data: Firebase yang sama dengan admin lama (AUDIT.md).
   - Koleksi: inventory, publicCatalog, transactions, purchases, expenses,
     cashClosings, settings/config — di bawah artifacts/{APP_ID}/public/data/…
   - Koleksi BARU: orders, customers (path artifacts yang sama).
   - TIDAK ADA angka hardcode: semua angka dihitung dari data Firebase.
   ============================================================================ */
(function () {
  'use strict';

  /* ---------------- KONFIGURASI (disalin verbatim dari admin lama) -------- */
  const EMBEDDED_FIREBASE_CONFIG = {
      apiKey: "AIzaSyBFtI_lwLU7cDcioDE1GpgC0AjKPZ1mHag",
      authDomain: "suryajayasport-3fd5e.firebaseapp.com",
      projectId: "suryajayasport-3fd5e",
      storageBucket: "suryajayasport-3fd5e.firebasestorage.app",
      messagingSenderId: "501860315687",
      appId: "1:501860315687:web:3692f12c2b59a1e16d9402"
    };;
  const APP_ID = "suryajayasport-3fd5e-app";
  const OWNER_UID = "ijWilxxrxRabwOX7KcndkuqrBOw1";

  const DATA = ["artifacts", APP_ID, "public", "data"];
  const colPath = (...segs) => DATA.concat(segs).join("/");
  const PATHS = {
    inventory: colPath("inventory"),
    transactions: colPath("transactions"),
    purchases: colPath("purchases"),
    expenses: colPath("expenses"),
    cashClosings: colPath("cashClosings"),
    settings: colPath("settings", "config"),
    orders: colPath("orders"),
    customers: colPath("customers"),
  };

  /* ---------------- KONSTANTA UI ---------------- */
  const PAYMENT_LABELS = { Cash: "Tunai", QRIS: "QRIS", Kartu: "Kartu", Transfer: "Transfer", Split: "Split (Campuran)", Bon: "Bon (Lunas/Belum Lunas)" };
  const ORDER_STATUSES = ["Belum Dibayar", "Lunas", "Siap Dikirim", "Dikirim", "Selesai"];
  const ORDER_FLOW = { "Belum Dibayar": "Lunas", "Lunas": "Siap Dikirim", "Siap Dikirim": "Dikirim", "Dikirim": "Selesai", "Selesai": null };
  const STATUS_PILL = {
    "Belum Dibayar": "bg-red-100 text-red-700",
    "Lunas": "bg-green-100 text-green-700",
    "Siap Dikirim": "bg-amber-100 text-amber-700",
    "Dikirim": "bg-blue-100 text-blue-700",
    "Selesai": "bg-emerald-100 text-emerald-700",
  };
  const EXPENSE_CATEGORIES = ["Beli Barang", "Listrik", "Internet", "Operasional", "Gaji", "Lainnya"];
  const EXPENSE_KEYWORDS = [
    [/listrik|pln|token/i, "Listrik"],
    [/internet|wifi|indihome|telkom/i, "Internet"],
    [/gaji|honor|upah/i, "Gaji"],
    [/beli\s*barang|belanja|stok|kulakan|barang/i, "Beli Barang"],
    [/operasional|ongkir|bensin|parkir|atk|kebersihan|air\b|pdam/i, "Operasional"],
  ];
  const DEFAULT_THRESHOLDS = { amanMin: 11, menipisMin: 5, menipisMax: 10, kritisMax: 4 }; // Aman >10, Menipis 5–10, Kritis 1–4, Habis 0
  const STORE_DEFAULTS = { shopName: "Surya Jaya Sport", address: "Jl. Ahmad Yani No. 37, Tanjung Redeb, Berau", hours: "Setiap hari 08:00–21:00 WITA" };
  const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

  /* ---------------- STATE ---------------- */
  const state = {
    isAdmin: false,
    user: null,
    page: "dashboard",
    inventory: [], transactions: [], purchases: [], expenses: [],
    cashClosings: [], orders: [], customers: [],
    settings: { shopName: STORE_DEFAULTS.shopName, address: STORE_DEFAULTS.address, hours: STORE_DEFAULTS.hours, lockedBookMonths: [], monthlyRevenueTarget: 75000000, thresholds: Object.assign({}, DEFAULT_THRESHOLDS) },
    productSearch: "", productCategory: "Semua",
    stokFilter: "Semua",
    laporanMode: "bulan", // 'bulan' | 'semua'
    laporanTopBy: "qty",
    detailId: null,
    restokPrefill: null,
    productFormOpen: false, // form "Tambah Produk" di halaman Produk
    firebaseReady: false,
    loaded: false,
  };

  /* Firebase handles (diisi saat initFirebase berhasil) */
  let FB = null; // { app, auth, db, fns:{...} }

  /* ---------------- HELPERS MURNI ---------------- */
  function todayStr(d) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Makassar" }).format(d || new Date());
  }
  function monthOf(dateStr) { return String(dateStr || "").slice(0, 7); }
  function fmtRp(n) {
    n = Number(n) || 0;
    return "Rp" + Math.round(n).toLocaleString("id-ID");
  }
  function fmtNum(n) { return (Number(n) || 0).toLocaleString("id-ID"); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function extractCategory(desc) {
    const m = String(desc || "").match(/^\s*\[Kategori:\s*([^\]]+?)\]\s*/i);
    return m ? m[1].trim() : "";
  }
  function stripCategoryTag(desc) {
    return String(desc || "").replace(/^\s*\[Kategori:\s*([^\]]+?)\]\s*/i, "").trim();
  }
  function activeInventory() { return state.inventory.filter(function (r) { return !r.archivedAt; }); }
  function liveTransactions() { return state.transactions.filter(function (r) { return !r.cancelledAt; }); }

  // Aturan stok pemilik: 0 = Habis, 1–4 = Kritis, 5–10 = Menipis, >10 = Aman.
  // Ambang dapat diubah di Pengaturan (settings.thresholds) dan dipakai di semua tempat.
  function stockGroup(stock) {
    const t = (state.settings && state.settings.thresholds) || DEFAULT_THRESHOLDS;
    stock = Number(stock) || 0;
    if (stock <= 0) return "habis";
    if (stock <= t.kritisMax) return "kritis";
    if (stock <= t.menipisMax) return "menipis";
    return "aman";
  }
  function stockGroupLabel(g) {
    return { aman: "Aman", menipis: "Menipis", kritis: "Kritis", habis: "Habis" }[g] || g;
  }
  function stockGroupClass(g) {
    return {
      aman: "bg-green-100 text-green-700",
      menipis: "bg-amber-100 text-amber-700",
      kritis: "bg-red-100 text-red-700",
      habis: "bg-red-100 text-red-700",
    }[g] || "bg-slate-100 text-slate-600";
  }
  function marginOf(price, cost) {
    price = Number(price) || 0; cost = Number(cost) || 0;
    const rp = price - cost;
    const pct = price > 0 ? (rp / price) * 100 : 0;
    return { rp: rp, pct: pct };
  }
  function isMonthLocked(dateStr) {
    const locked = (state.settings && state.settings.lockedBookMonths) || [];
    return locked.indexOf(monthOf(dateStr)) !== -1;
  }
  function lockError(dateStr) {
    return "Bulan " + monthOf(dateStr) + " sudah dikunci tutup buku.";
  }

  /* ---------------- KOMPUTASI (sama seperti AUDIT.md) ---------------- */
  function monthlyTotals(month) {
    const txs = liveTransactions().filter(function (t) { return monthOf(t.date) === month; });
    const revenue = txs.reduce(function (s, t) { return s + (Number(t.totalOmset) || 0); }, 0);
    const cost = txs.reduce(function (s, t) { return s + (Number(t.totalModal) || 0); }, 0);
    const spending = state.expenses.filter(function (e) {
      return monthOf(e.date) === month && (e.kind === "expense" || (!e.kind && !isPrive(e) && !isBankTransfer(e)));
    }).reduce(function (s, e) { return s + (Number(e.amount) || 0); }, 0);
    return {
      revenue: revenue, cost: cost, gross: revenue - cost,
      spending: spending, profit: revenue - cost - spending,
    };
  }
  function todayKPIs(day) {
    day = day || todayStr();
    const sales = liveTransactions().filter(function (t) { return t.date === day; });
    const omzet = sales.reduce(function (s, t) { return s + (Number(t.totalOmset) || 0); }, 0);
    const profit = sales.reduce(function (s, t) { return s + (Number(t.totalProfit) || 0); }, 0);
    const pcs = sales.reduce(function (s, t) {
      return s + (t.items || []).reduce(function (a, it) { return a + (Number(it.qty) || 0); }, 0);
    }, 0);
    return { omzet: omzet, profit: profit, pesanan: sales.length, produk: pcs };
  }
  // Kas tunai yang diterima pada tanggal tertentu (AUDIT.md cashReceivedOnDate).
  function cashReceivedOnDate(day) {
    let cash = 0, nonCash = 0;
    liveTransactions().forEach(function (t) {
      if (t.date !== day) return;
      const omset = Number(t.totalOmset) || 0;
      if (t.paymentMethod === "Cash") cash += omset;
      else if (t.paymentMethod === "Split") { cash += Number(t.splitCash) || 0; nonCash += omset - (Number(t.splitCash) || 0); }
      else if (t.paymentMethod === "Bon") { cash += Number(t.bonDp) || 0; nonCash += 0; }
      else nonCash += omset;
      // Pelunasan Bon yang dibayar pada tanggal ini
      if (t.bonPaidDate === day && t.bonStatus === "paid") {
        const rest = omset - (Number(t.bonDp) || 0);
        if (t.bonPaidMethod === "Cash") cash += rest; else nonCash += rest;
      }
    });
    return { cash: cash, nonCash: nonCash };
  }
  function isPrive(e) {
    const txt = String((e.category || "") + " " + (e.note || "") + " " + (e.description || ""));
    return /\b(prive|ambil\s*(uang\s*)?pemilik|tarik\s*pribadi|keperluan\s*pribadi)\b/i.test(txt);
  }
  function isBankTransfer(e) {
    const txt = String((e.category || "") + " " + (e.note || "") + " " + (e.description || ""));
    return /\b(setor|setoran|transfer\s*(ke\s*)?(bank|atm|rekening)|tarik\s*(tunai|bank|atm)|mutasi|pindah\s*buku)\b|\b(bri|bca|bni|mandiri|bsi|atm)\b/i.test(txt);
  }
  function expenseKind(e) {
    if (e.kind) return e.kind;
    if (isPrive(e)) return "prive";
    if (isBankTransfer(e)) return "transfer";
    return "expense";
  }
  function mapExpenseCategory(e) {
    const txt = String(e.category || "");
    for (let i = 0; i < EXPENSE_KEYWORDS.length; i++) {
      if (EXPENSE_KEYWORDS[i][0].test(txt)) return EXPENSE_KEYWORDS[i][1];
    }
    return "Lainnya";
  }
  // Saldo Kas: jangkar = counted pada tutup kas terakhir; bila belum ada,
  // dihitung dari catatan dan diberi label jelas.
  function saldoKas() {
    const closings = state.cashClosings.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    const last = closings.length ? closings[closings.length - 1] : null;
    if (last && last.counted != null) {
      return { amount: Number(last.counted) || 0, anchor: "Tutup kas " + last.date, fromRecordsOnly: false };
    }
    // Hitung dari catatan: kas masuk (tunai) − pengeluaran tunai − pembelian tunai.
    let cashIn = 0;
    liveTransactions().forEach(function (t) { cashIn += cashReceivedOnDate(t.date).cash; });
    // Hindari hitung ganda: cashReceivedOnDate per transaksi unik — hitung ulang per tanggal unik.
    const days = {};
    liveTransactions().forEach(function (t) { days[t.date] = true; });
    cashIn = 0;
    Object.keys(days).forEach(function (d) { cashIn += cashReceivedOnDate(d).cash; });
    let cashOut = 0;
    state.expenses.forEach(function (e) {
      if (expenseKind(e) !== "expense") return;
      if ((e.method || "Cash") === "Cash") cashOut += Number(e.amount) || 0;
    });
    let cashPurchases = 0;
    state.purchases.forEach(function (p) {
      if ((p.method || p.paymentMethod || "Cash") === "Cash") cashPurchases += Number(p.totalCost) || 0;
    });
    return { amount: cashIn - cashOut - cashPurchases, anchor: "dihitung dari catatan — belum ada tutup kas", fromRecordsOnly: true };
  }
  // Minggu berjalan (Sen–Min, WITA) → omzet & profit harian.
  function weekData(refDate) {
    const today = refDate || new Date();
    const wita = new Date(today.toLocaleString("en-US", { timeZone: "Asia/Makassar" }));
    const dow = (wita.getDay() + 6) % 7; // 0 = Senin
    const monday = new Date(wita); monday.setDate(wita.getDate() - dow);
    const out = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday); d.setDate(monday.getDate() + i);
      const ds = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Makassar" }).format(d);
      const sales = liveTransactions().filter(function (t) { return t.date === ds; });
      out.push({
        day: WEEKDAYS[i], date: ds,
        omzet: sales.reduce(function (s, t) { return s + (Number(t.totalOmset) || 0); }, 0),
        profit: sales.reduce(function (s, t) { return s + (Number(t.totalProfit) || 0); }, 0),
      });
    }
    return out;
  }
  function topProducts(month, by) {
    const map = {};
    liveTransactions().forEach(function (t) {
      if (month && monthOf(t.date) !== month) return;
      (t.items || []).forEach(function (it) {
        const key = it.inventoryId || ("custom:" + (it.name || ""));
        if (!map[key]) map[key] = { inventoryId: it.inventoryId || "", name: it.name || "", qty: 0, omset: 0, modal: 0 };
        map[key].qty += Number(it.qty) || 0;
        map[key].omset += Number(it.subtotal) || 0;
        map[key].modal += (Number(it.cost) || 0) * (Number(it.qty) || 0);
      });
    });
    const arr = Object.keys(map).map(function (k) { return map[k]; });
    arr.sort(function (a, b) { return by === "omset" ? b.omset - a.omset : b.qty - a.qty; });
    return arr;
  }
  function lastSaleDateByProduct() {
    const map = {};
    liveTransactions().forEach(function (t) {
      (t.items || []).forEach(function (it) {
        if (!it.inventoryId) return;
        if (!map[it.inventoryId] || t.date > map[it.inventoryId]) map[it.inventoryId] = t.date;
      });
    });
    return map;
  }
  function deadStock(daysThreshold, refDay) {
    const lastSale = lastSaleDateByProduct();
    const ref = refDay || todayStr();
    const refMs = Date.parse(ref + "T00:00:00+08:00");
    return activeInventory().map(function (p) {
      const last = lastSale[p.id] || null;
      const base = last || (p.updatedAt ? String(p.updatedAt).slice(0, 10) : null) || (p.createdAt ? String(p.createdAt).slice(0, 10) : null);
      const days = base ? Math.floor((refMs - Date.parse(base + "T00:00:00+08:00")) / 86400000) : null;
      return { product: p, lastSale: last, days: days };
    }).filter(function (r) { return r.days == null || r.days > daysThreshold; })
      .sort(function (a, b) { return (b.days == null ? 99999 : b.days) - (a.days == null ? 99999 : a.days); });
  }
  function deadStockAction(days) {
    if (days == null) return "Stop Stok";
    if (days > 365) return "Stop Stok";
    if (days > 180) return "Bundling";
    return "Diskon";
  }
  // Pesanan gabungan: orders (baru) + transaksi Kasir hari ini sebagai pesanan selesai.
  function combinedOrders() {
    const fromOrders = state.orders.map(function (o) {
      return { source: "orders", id: o.id, orderNo: o.orderNo, date: o.date, customer: o.customer, channel: o.channel || "-", items: o.items || [], total: Number(o.total) || 0, status: o.status || "Belum Dibayar", paymentStatus: o.paymentStatus || o.status };
    });
    const fromTx = liveTransactions().map(function (t) {
      return {
        source: "transaction", id: t.id,
        orderNo: null, receipt: "TRX-" + String(t.id || "").slice(-6).toUpperCase(),
        date: t.date, customer: t.customer || "Pelanggan Umum", channel: "Kasir",
        items: t.items || [], total: Number(t.totalOmset) || 0,
        status: "Selesai", paymentStatus: "Lunas",
      };
    });
    const all = fromOrders.concat(fromTx);
    all.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    return all;
  }
  function nextOrderNo() {
    const max = state.orders.reduce(function (m, o) { return Math.max(m, Number(o.orderNo) || 0); }, 0);
    return max + 1;
  }
  // Kode SKU produk berikutnya: SJS-### tertinggi yang ada + 1. Dihitung dari
  // SEMUA produk (termasuk varian "-A" — regex hanya mengambil angka dasar),
  // jadi kode yang sudah dipakai, termasuk produk yang diarsipkan, tidak
  // akan dipakai ulang. Produk tertinggi saat ini SJS-078 → berikutnya SJS-079.
  function nextProductCode() {
    const max = state.inventory.reduce(function (m, p) {
      const mt = String(p.code || "").match(/^SJS-(\d+)/i);
      return mt ? Math.max(m, Number(mt[1]) || 0) : m;
    }, 0);
    return "SJS-" + String(max + 1).padStart(3, "0");
  }
  function aggregateCustomers() {
    const map = {};
    liveTransactions().forEach(function (t) {
      const name = (t.customer || "Pelanggan Umum").trim();
      if (!map[name]) map[name] = { name: name, totalSpent: 0, orderCount: 0, lastPurchase: "", source: "transaksi" };
      map[name].totalSpent += Number(t.totalOmset) || 0;
      map[name].orderCount += 1;
      if (!map[name].lastPurchase || t.date > map[name].lastPurchase) map[name].lastPurchase = t.date;
    });
    state.customers.forEach(function (c) {
      const name = (c.name || "").trim();
      if (!name) return;
      if (!map[name]) map[name] = { name: name, totalSpent: Number(c.totalSpent) || 0, orderCount: Number(c.orderCount) || 0, lastPurchase: c.lastPurchase || "", source: "manual", phone: c.phone || "" };
      else { map[name].phone = c.phone || map[name].phone || ""; map[name].source = "transaksi + manual"; }
    });
    const arr = Object.keys(map).map(function (k) { return map[k]; });
    arr.sort(function (a, b) { return b.totalSpent - a.totalSpent; });
    return arr;
  }
  function latestSupplierFor(productId) {
    const recs = state.purchases.filter(function (p) { return p.inventoryId === productId; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    return recs.length ? (recs[0].supplier || "") : "";
  }
  function productById(id) { return state.inventory.find(function (p) { return p.id === id; }) || null; }
  function variantsOf(product) {
    if (!product) return [];
    if (product.variantGroup) return activeInventory().filter(function (p) { return p.variantGroup === product.variantGroup; });
    return [product];
  }
  function categoryChips() {
    const seen = {};
    activeInventory().forEach(function (p) { const c = extractCategory(p.description); if (c) seen[c.toLowerCase()] = c; });
    const primary = [
      { label: "Sepatu", match: function (c) { return c === "sepatu"; } },
      { label: "Badminton", match: function (c) { return c === "badminton"; } },
      { label: "Bola", match: function (c) { return c === "bola" || c === "futsal & bola"; } },
      { label: "Jersey", match: function (c) { return c === "jersey"; } },
      { label: "Aksesoris", match: function (c) { return c === "aksesori" || c === "olahraga"; } },
    ];
    const extra = Object.keys(seen).map(function (k) { return seen[k]; })
      .filter(function (c) { return !primary.some(function (pr) { return pr.match(c.toLowerCase()); }); });
    return { primary: primary, extra: extra, all: seen };
  }
  function productMatchesCategory(p, chip) {
    if (chip === "Semua") return true;
    const c = extractCategory(p.description).toLowerCase();
    const chips = categoryChips();
    const pr = chips.primary.find(function (x) { return x.label === chip; });
    if (pr) return pr.match(c);
    return c === chip.toLowerCase();
  }

  /* ---------------- TULIS DATA (store lokal + Firestore bila tersedia) ---- */
  function uid() { return "local-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8); }
  function nowISO() { return new Date().toISOString(); }
  function ownerActor() {
    return { uid: state.user ? state.user.uid : OWNER_UID, name: (state.user && (state.user.displayName || state.user.email)) || "Pemilik" };
  }
  async function persist(collectionName, docId, data, merge) {
    if (!FB) return;
    try {
      const ref = FB.fns.doc(FB.db, collectionName, docId);
      if (merge) await FB.fns.setDoc(ref, data, { merge: true });
      else await FB.fns.setDoc(ref, data);
    } catch (e) { toast("Gagal menyimpan ke Firebase: " + (e.message || e)); }
  }
  // Pembelian: format SAMA dengan "+ Masuk" admin lama (AUDIT.md purchases).
  // stock += qty; cost = rata-rata tertimbang; publicCatalog stock ikut naik.
  function savePurchase(input) {
    const date = input.date || todayStr();
    if (isMonthLocked(date)) return { ok: false, error: lockError(date) };
    const product = productById(input.inventoryId);
    if (!product) return { ok: false, error: "Produk tidak ditemukan." };
    const qty = Number(input.qty) || 0;
    const totalCost = Number(input.totalCost) || 0;
    if (qty <= 0) return { ok: false, error: "Qty harus lebih dari 0." };
    const unitCost = totalCost > 0 ? Math.round(totalCost / qty) : (Number(product.cost) || 0);
    const oldStock = Number(product.stock) || 0;
    const oldCost = Number(product.cost) || 0;
    const newCost = (oldStock + qty) > 0 ? Math.round((oldStock * oldCost + qty * unitCost) / (oldStock + qty)) : unitCost;
    const rec = {
      id: uid(), inventoryId: product.id, name: product.name, qty: qty,
      totalCost: totalCost, unitCost: unitCost, date: date,
      supplier: input.supplier || "", invoice: input.invoice || "", createdAt: nowISO(),
    };
    state.purchases.push(rec);
    product.stock = oldStock + qty;
    product.cost = newCost;
    product.updatedAt = nowISO();
    if (FB) {
      (async function () {
        try {
          const ref = FB.fns.doc(FB.db, PATHS.purchases, rec.id);
          await FB.fns.setDoc(ref, { inventoryId: rec.inventoryId, name: rec.name, qty: rec.qty, totalCost: rec.totalCost, unitCost: rec.unitCost, date: rec.date, supplier: rec.supplier, invoice: rec.invoice, createdAt: rec.createdAt });
          await FB.fns.runTransaction(FB.db, async function (tx) {
            const invRef = FB.fns.doc(FB.db, PATHS.inventory, product.id);
            const catRef = FB.fns.doc(FB.db, "publicCatalog", product.id);
            tx.set(invRef, { stock: product.stock, cost: product.cost, updatedAt: product.updatedAt }, { merge: true });
            tx.set(catRef, { stock: product.stock }, { merge: true });
          });
        } catch (e) { toast("Gagal menyimpan pembelian: " + (e.message || e)); }
      })();
    }
    return { ok: true, record: rec, newStock: product.stock, newCost: newCost };
  }
  function saveExpense(input) {
    const date = input.date || todayStr();
    if (isMonthLocked(date)) return { ok: false, error: lockError(date) };
    const amount = Number(input.amount) || 0;
    if (amount <= 0) return { ok: false, error: "Jumlah harus lebih dari 0." };
    const rec = {
      id: uid(), date: date, kind: "expense", category: input.category || "Lainnya",
      amount: amount, method: input.method || "Cash", note: input.note || "", createdAt: nowISO(),
    };
    state.expenses.push(rec);
    persist(PATHS.expenses, rec.id, { date: rec.date, kind: rec.kind, category: rec.category, amount: rec.amount, method: rec.method, createdAt: rec.createdAt });
    return { ok: true, record: rec };
  }
  function addOrder(input) {
    const date = input.date || todayStr();
    if (isMonthLocked(date)) return { ok: false, error: lockError(date) };
    const product = productById(input.inventoryId);
    if (!product) return { ok: false, error: "Produk tidak ditemukan." };
    const qty = Number(input.qty) || 0;
    if (qty <= 0) return { ok: false, error: "Qty harus lebih dari 0." };
    const price = Number(product.price) || 0;
    const rec = {
      id: uid(), orderNo: nextOrderNo(), date: date,
      customer: input.customer || "Pelanggan Umum",
      channel: input.channel || "Toko",
      items: [{ inventoryId: product.id, name: product.name, qty: qty, price: price }],
      total: price * qty,
      paymentStatus: input.paymentStatus || "Belum Dibayar",
      status: input.paymentStatus === "Lunas" ? "Lunas" : "Belum Dibayar",
      createdAt: nowISO(), createdBy: ownerActor(),
    };
    state.orders.push(rec);
    persist(PATHS.orders, rec.id, rec);
    return { ok: true, record: rec };
  }
  function setOrderStatus(orderId, status) {
    if (ORDER_STATUSES.indexOf(status) === -1) return { ok: false, error: "Status tidak dikenal." };
    const o = state.orders.find(function (x) { return x.id === orderId; });
    if (!o) return { ok: false, error: "Pesanan tidak ditemukan." };
    o.status = status;
    o.paymentStatus = (status === "Belum Dibayar") ? "Belum Dibayar" : "Lunas";
    persist(PATHS.orders, o.id, { status: o.status, paymentStatus: o.paymentStatus }, true);
    return { ok: true, record: o };
  }
  function updateProduct(id, patch) {
    const p = productById(id);
    if (!p) return { ok: false, error: "Produk tidak ditemukan." };
    if (patch.price != null) p.price = Number(patch.price);
    if (patch.cost != null) p.cost = Number(patch.cost);
    if (patch.stock != null) {
      const old = Number(p.stock) || 0;
      p.stock = Number(patch.stock);
      p.stockEdits = (p.stockEdits || []).slice(-49);
      p.stockEdits.push({ date: todayStr(), createdAt: nowISO(), delta: p.stock - old });
    }
    p.updatedAt = nowISO();
    if (FB) {
      (async function () {
        try {
          await FB.fns.runTransaction(FB.db, async function (tx) {
            const invRef = FB.fns.doc(FB.db, PATHS.inventory, p.id);
            const catRef = FB.fns.doc(FB.db, "publicCatalog", p.id);
            tx.set(invRef, { price: p.price, cost: p.cost, stock: p.stock, updatedAt: p.updatedAt, stockEdits: p.stockEdits || [] }, { merge: true });
            tx.set(catRef, { price: p.price, stock: p.stock }, { merge: true });
          });
        } catch (e) { toast("Gagal menyimpan produk: " + (e.message || e)); }
      })();
    }
    return { ok: true, record: p };
  }
  // Tambah produk BARU (induk, tanpa varian). Menulis ke inventory DAN
  // publicCatalog dengan doc ID yang sama, dalam satu transaksi — sama
  // seperti updateProduct. Produk dibuat AKTIF (langsung tampil di katalog);
  // v2 tidak punya status "Belum terbit". Kategori disimpan sebagai tag
  // "[Kategori: X]" di awal deskripsi, sama seperti produk yang sudah ada.
  // Foto: tidak ada upload gambar di admin v2 — form hanya menerima URL foto
  // (boleh kosong; foto katalog yang benar disiapkan lewat alur katalog).
  function addProduct(input) {
    const name = String(input.name || "").trim();
    if (!name) return { ok: false, error: "Nama produk wajib diisi." };
    const price = Number(input.price) || 0;
    if (price <= 0) return { ok: false, error: "Harga jual harus lebih dari 0." };
    const cost = Math.max(0, Number(input.cost) || 0);
    const stock = Math.max(0, Math.floor(Number(input.stock) || 0));
    const category = String(input.category || "").trim();
    if (!category) return { ok: false, error: "Pilih kategori produk." };
    const descText = String(input.description || "").trim();
    const description = "[Kategori: " + category + "]" + (descText ? " " + descText : "");
    const imageUrl = String(input.imageUrl || "").trim();
    const code = nextProductCode();
    const id = uid();
    const rec = {
      id: id, code: code, name: name, description: description,
      size: "", color: "", price: price, cost: cost, stock: stock,
      imageUrl: imageUrl, variantGroup: "",
      createdAt: nowISO(), updatedAt: nowISO(),
    };
    state.inventory.push(rec);
    if (FB) {
      (async function () {
        try {
          await FB.fns.runTransaction(FB.db, async function (tx) {
            const invRef = FB.fns.doc(FB.db, PATHS.inventory, id);
            const catRef = FB.fns.doc(FB.db, "publicCatalog", id);
            tx.set(invRef, { code: rec.code, name: rec.name, description: rec.description, size: rec.size, color: rec.color, price: rec.price, cost: rec.cost, stock: rec.stock, imageUrl: rec.imageUrl, variantGroup: rec.variantGroup, createdAt: rec.createdAt, updatedAt: rec.updatedAt });
            tx.set(catRef, { code: rec.code, name: rec.name, description: rec.description, size: rec.size, color: rec.color, price: rec.price, stock: rec.stock, imageUrl: rec.imageUrl, variantGroup: rec.variantGroup });
          });
        } catch (e) { toast("Gagal menyimpan produk: " + (e.message || e)); }
      })();
    }
    return { ok: true, record: rec };
  }
  function addCustomer(input) {
    const name = String(input.name || "").trim();
    if (!name) return { ok: false, error: "Nama pelanggan wajib diisi." };
    const rec = { id: uid(), name: name, phone: input.phone || "", totalSpent: 0, orderCount: 0, lastPurchase: "", createdAt: nowISO() };
    state.customers.push(rec);
    persist(PATHS.customers, rec.id, rec);
    return { ok: true, record: rec };
  }
  function saveSettings(patch) {
    Object.assign(state.settings, patch);
    if (patch.thresholds) state.settings.thresholds = Object.assign({}, DEFAULT_THRESHOLDS, patch.thresholds);
    persist(PATHS.settings, "config", {
      shopName: state.settings.shopName, monthlyRevenueTarget: state.settings.monthlyRevenueTarget,
      lockedBookMonths: state.settings.lockedBookMonths || [],
      thresholds: state.settings.thresholds,
      address: state.settings.address, hours: state.settings.hours, updatedAt: nowISO(),
    }, true);
    return { ok: true };
  }
  function exportBackup() {
    const data = {
      exportedAt: nowISO(), appId: APP_ID,
      inventory: state.inventory, transactions: state.transactions, purchases: state.purchases,
      expenses: state.expenses, cashClosings: state.cashClosings, orders: state.orders,
      customers: state.customers, settings: state.settings,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "suryajaya-backup-" + todayStr() + ".json";
    document.body.appendChild(a); a.click(); a.remove();
    return data;
  }

  /* ---------------- RENDER: util ---------------- */
  const pageEl = function () { return document.getElementById("page"); };
  function toast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg; t.classList.remove("hidden");
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.add("hidden"); }, 3500);
  }
  function statusPill(status) {
    return '<span class="pill ' + (STATUS_PILL[status] || "bg-slate-100 text-slate-600") + '">' + esc(status) + '</span>';
  }
  function emptyState(msg) {
    return '<div class="text-center py-10 text-slate-400 font-semibold text-sm">' + esc(msg) + '</div>';
  }
  function kpiCard(label, value, sub, colorClass, bgClass) {
    return '<div class="card p-5"><p class="text-xs font-bold uppercase tracking-wide text-slate-500">' + esc(label) + '</p>' +
      '<p class="text-2xl sm:text-[28px] font-extrabold ' + colorClass + ' mt-1">' + esc(value) + '</p>' +
      '<p class="text-xs text-slate-500 font-medium mt-1">' + esc(sub || "") + '</p></div>';
  }
  function barChart(title, data, color) {
    const max = Math.max.apply(null, data.map(function (d) { return d.value; }).concat([1]));
    const bars = data.map(function (d) {
      const h = Math.max(2, Math.round((d.value / max) * 100));
      return '<div class="bar-col"><span class="text-[11px] font-bold text-slate-600">' + (d.value ? fmtRp(d.value).replace("Rp", "") : "") + '</span>' +
        '<div class="bar ' + color + '" style="height:' + h + '%"></div>' +
        '<span class="text-xs font-bold text-slate-500 mt-1">' + d.day + '</span></div>';
    }).join("");
    return '<div class="card p-5"><h3 class="font-extrabold text-navy">' + esc(title) + '</h3>' +
      '<div class="bar-wrap">' + bars + '</div></div>';
  }
  function productOptions(selectedId) {
    return activeInventory().map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (p.id === selectedId ? " selected" : "") + '>' + esc(p.code || "") + ' — ' + esc(p.name || "") + ' (stok ' + (Number(p.stock) || 0) + ')</option>';
    }).join("");
  }

  /* ---------------- RENDER: DASHBOARD ---------------- */
  function renderDashboard() {
    const today = todayStr();
    const kpi = todayKPIs(today);
    const month = monthOf(today);
    const fin = monthlyTotals(month);
    const inv = activeInventory();
    const low = inv.filter(function (p) { const g = stockGroup(p.stock); return g === "kritis" || g === "habis"; })
      .sort(function (a, b) { return (Number(a.stock) || 0) - (Number(b.stock) || 0); });
    const thinning = inv.filter(function (p) { return stockGroup(p.stock) === "menipis"; })
      .sort(function (a, b) { return (Number(a.stock) || 0) - (Number(b.stock) || 0); });
    const alerts = low.concat(thinning).slice(0, 10);
    const ordersToday = combinedOrders().filter(function (o) { return o.date === today; });
    const week = weekData();

    let html = '<div class="mb-5"><h2 class="text-xl font-extrabold text-navy">Dashboard</h2>' +
      '<p class="text-sm text-slate-500 font-medium">Ringkasan hari ini &middot; ' + esc(today) + ' (WITA)</p></div>';

    // (a) KPI Hari Ini
    html += '<h3 class="font-extrabold text-navy mb-2">Hari Ini</h3>' +
      '<div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">' +
      kpiCard("Omzet", fmtRp(kpi.omzet), "Penjualan hari ini", "text-omzet", "") +
      kpiCard("Profit", fmtRp(kpi.profit), "Omzet − HPP hari ini", "text-profit", "") +
      kpiCard("Pesanan", fmtNum(kpi.pesanan), "Transaksi hari ini", "text-orange", "") +
      kpiCard("Produk", fmtNum(kpi.produk) + " pcs", "Barang terjual hari ini", "text-navy", "") +
      '</div>';

    // (b) Stok menipis
    html += '<div class="card p-5 mb-6"><div class="flex items-center justify-between mb-3">' +
      '<h3 class="font-extrabold text-navy">⚠ Stok Menipis</h3>' +
      '<button class="btn btn-ghost !py-1.5 !px-3 text-xs" data-nav="stok">Lihat Semua Stok →</button></div>';
    if (!alerts.length) html += emptyState("Belum ada data — semua stok aman.");
    else {
      html += '<div class="space-y-2">' + alerts.map(function (p) {
        const g = stockGroup(p.stock);
        return '<button class="w-full flex items-center gap-3 text-left border border-slate-100 rounded-xl px-3 py-2.5 hover:bg-orange-50" data-action="goto-stok">' +
          '<span class="w-2.5 h-2.5 rounded-full shrink-0 ' + (g === "kritis" || g === "habis" ? "bg-red-500" : "bg-amber-500") + '"></span>' +
          '<span class="flex-1 min-w-0"><span class="block font-bold text-sm truncate">' + esc(p.name || "") + '</span>' +
          '<span class="block text-xs text-slate-500">' + esc(p.code || "") + '</span></span>' +
          '<span class="pill ' + stockGroupClass(g) + '">' + stockGroupLabel(g) + '</span>' +
          '<span class="text-sm font-extrabold text-navy whitespace-nowrap">Sisa ' + fmtNum(p.stock) + '</span></button>';
      }).join("") + '</div>';
    }
    html += '</div>';

    // (c) Pesanan hari ini
    html += '<div class="card p-5 mb-6"><div class="flex items-center justify-between mb-3">' +
      '<h3 class="font-extrabold text-navy">Pesanan Hari Ini</h3>' +
      '<button class="btn btn-ghost !py-1.5 !px-3 text-xs" data-nav="pesanan">Semua Pesanan →</button></div>';
    if (!ordersToday.length) html += emptyState("Belum ada pesanan hari ini.");
    else {
      html += '<div class="overflow-x-auto"><table class="tbl"><thead><tr><th>No. Pesanan</th><th>Produk</th><th>Pelanggan</th><th>Status</th><th class="text-right">Total</th></tr></thead><tbody>' +
        ordersToday.map(function (o) {
          const no = o.orderNo ? "#" + o.orderNo : (o.receipt || "—");
          const names = (o.items || []).map(function (it) { return it.name + " ×" + it.qty; }).join(", ");
          const next = ORDER_FLOW[o.status];
          return '<tr><td class="font-bold">' + esc(no) + '</td><td>' + esc(names) + '</td><td>' + esc(o.customer) + '</td>' +
            '<td>' + statusPill(o.status) + (o.source === "orders" && next ? ' <button class="text-xs font-bold text-orange underline ml-1" data-action="order-next" data-id="' + esc(o.id) + '" data-status="' + esc(next) + '">→ ' + esc(next) + '</button>' : "") + '</td>' +
            '<td class="text-right font-bold">' + fmtRp(o.total) + '</td></tr>';
        }).join("") + '</tbody></table></div>';
    }
    html += '</div>';

    // (d) Keuangan bulan ini
    html += '<h3 class="font-extrabold text-navy mb-2">Dashboard Keuangan — Ringkasan Bulan Ini</h3>' +
      '<div class="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">' +
      kpiCard("Penjualan", fmtRp(fin.revenue), "Omzet bulan " + month, "text-navy", "") +
      kpiCard("Modal Barang", fmtRp(fin.cost), "HPP bulan ini", "text-slate-700", "") +
      kpiCard("Laba Kotor", fmtRp(fin.gross), "Penjualan − Modal", "text-profit", "") +
      kpiCard("Operasional", fmtRp(fin.spending), "Biaya operasional", "text-red-600", "") +
      kpiCard("Laba Bersih", fmtRp(fin.profit), "Laba kotor − operasional", "text-profit", "") +
      '</div>';

    // (e) Grafik mingguan (CSS murni)
    html += '<div class="grid md:grid-cols-2 gap-4">' +
      barChart("Omzet Harian (Sen–Min)", week.map(function (d) { return { day: d.day, value: d.omzet }; }), "bg-omzet") +
      barChart("Profit Harian (Sen–Min)", week.map(function (d) { return { day: d.day, value: d.profit }; }), "bg-profit") +
      '</div>';

    pageEl().innerHTML = html;
  }

  /* ---------------- RENDER: PESANAN ---------------- */
  function renderPesanan() {
    const all = combinedOrders();
    let html = '<div class="flex flex-wrap items-center gap-3 mb-5"><div><h2 class="text-xl font-extrabold text-navy">Pesanan</h2>' +
      '<p class="text-sm text-slate-500 font-medium">' + all.length + ' pesanan &middot; Pesanan manual tersimpan di koleksi orders; transaksi Kasir tampil sebagai Selesai.</p></div>' +
      '<button class="btn btn-primary ml-auto" data-action="toggle-order-form">+ Tambah Pesanan</button></div>';

    html += '<div id="orderFormWrap" class="card p-5 mb-6 hidden"><h3 class="font-extrabold text-navy mb-4">Tambah Pesanan</h3>' +
      '<form id="orderForm" class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">' +
      '<div><label class="lbl">Produk</label><input id="ordProductSearch" class="input" placeholder="Ketik kode / nama produk…" style="margin-bottom:.4rem"><select id="ordProduct" class="input">' + productOptions("") + '</select></div>' +
      '<div><label class="lbl">Qty</label><input id="ordQty" type="number" min="1" value="1" class="input" required></div>' +
      '<div><label class="lbl">Nama Pelanggan</label><input id="ordCustomer" class="input" placeholder="Nama pelanggan" required></div>' +
      '<div><label class="lbl">Channel</label><select id="ordChannel" class="input"><option>Website</option><option>WA</option><option selected>Toko</option></select></div>' +
      '<div><label class="lbl">Status Pembayaran</label><select id="ordPayment" class="input"><option>Belum Dibayar</option><option>Lunas</option></select></div>' +
      '<div><label class="lbl">Tanggal</label><input id="ordDate" type="date" class="input" value="' + todayStr() + '"></div>' +
      '<div class="sm:col-span-2 lg:col-span-3"><button type="submit" class="btn btn-primary">Simpan Pesanan</button></div>' +
      '</form></div>';

    if (!all.length) html += '<div class="card">' + emptyState("Belum ada data — belum ada pesanan maupun transaksi.") + '</div>';
    else {
      html += '<div class="card overflow-x-auto"><table class="tbl"><thead><tr><th>No. Pesanan</th><th>Tanggal</th><th>Pelanggan</th><th>Produk</th><th>Channel</th><th>Status</th><th class="text-right">Total</th></tr></thead><tbody>' +
        all.map(function (o) {
          const no = o.orderNo ? "#" + o.orderNo : (o.receipt || "—");
          const names = (o.items || []).map(function (it) { return it.name + " ×" + it.qty; }).join(", ");
          const next = ORDER_FLOW[o.status];
          return '<tr><td class="font-bold">' + esc(no) + '</td><td>' + esc(o.date) + '</td><td>' + esc(o.customer) + '</td>' +
            '<td>' + esc(names) + '</td><td>' + esc(o.channel) + '</td>' +
            '<td>' + statusPill(o.status) + (o.source === "orders" && next ? '<br><button class="text-xs font-bold text-orange underline mt-1" data-action="order-next" data-id="' + esc(o.id) + '" data-status="' + esc(next) + '">Ubah → ' + esc(next) + '</button>' : "") + '</td>' +
            '<td class="text-right font-bold">' + fmtRp(o.total) + '</td></tr>';
        }).join("") + '</tbody></table></div>';
    }
    pageEl().innerHTML = html;
    (function () {
      const search = document.getElementById("ordProductSearch");
      const sel = document.getElementById("ordProduct");
      if (!search || !sel) return;
      search.addEventListener("input", function () {
        const q = search.value.trim().toLowerCase();
        const prev = sel.value;
        const list = activeInventory().filter(function (p) {
          return !q || (p.code || "").toLowerCase().indexOf(q) !== -1 || (p.name || "").toLowerCase().indexOf(q) !== -1;
        });
        sel.innerHTML = list.length ? list.map(function (p) {
          return '<option value="' + esc(p.id) + '">' + esc(p.code || "") + ' — ' + esc(p.name || "") + ' (stok ' + (Number(p.stock) || 0) + ')</option>';
        }).join("") : '<option value="">— tidak ada produk yang cocok —</option>';
        if (prev && sel.querySelector('option[value="' + prev + '"]')) sel.value = prev;
      });
    })();
    bindForm("orderForm", function (f) {
      const r = addOrder({
        inventoryId: f.querySelector("#ordProduct").value,
        qty: f.querySelector("#ordQty").value,
        customer: f.querySelector("#ordCustomer").value,
        channel: f.querySelector("#ordChannel").value,
        paymentStatus: f.querySelector("#ordPayment").value,
        date: f.querySelector("#ordDate").value,
      });
      if (!r.ok) { toast(r.error); return; }
      toast("Pesanan #" + r.record.orderNo + " disimpan.");
      renderPage("pesanan");
    });
  }

  /* ---------------- RENDER: PRODUK ---------------- */
  function renderProduk() {
    if (state.detailId) { renderProdukDetail(state.detailId); return; }
    const chips = categoryChips();
    const chipList = ["Semua"].concat(chips.primary.map(function (p) { return p.label; }), chips.extra);
    const q = (state.productSearch || "").toLowerCase();
    const rows = activeInventory().filter(function (p) {
      const okCat = productMatchesCategory(p, state.productCategory);
      const okQ = !q || (String(p.name || "").toLowerCase().indexOf(q) !== -1) || (String(p.code || "").toLowerCase().indexOf(q) !== -1);
      return okCat && okQ;
    }).sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); });

    let html = '<div class="flex items-start justify-between gap-3 mb-5"><div><h2 class="text-xl font-extrabold text-navy">Produk</h2>' +
      '<p class="text-sm text-slate-500 font-medium">' + rows.length + ' produk &middot; Klik baris untuk melihat detail.</p></div>' +
      '<button class="btn btn-primary ml-auto" data-action="toggle-product-form">+ Tambah Produk</button></div>';
    html += '<div class="flex flex-wrap gap-2 mb-4"><input id="prodSearch" class="input !w-64" placeholder="Cari nama / SKU…" value="' + esc(state.productSearch) + '">' +
      chipList.map(function (c) {
        return '<button class="chip' + (state.productCategory === c ? " active" : "") + '" data-action="prod-chip" data-chip="' + esc(c) + '">' + esc(c) + '</button>';
      }).join("") + '</div>';

    // Form tambah produk: kategori dari kategori yang sudah ada di data
    // (categoryChips().all = string kategori asli dari deskripsi produk).
    const catOptions = Object.keys(chips.all).map(function (k) { return chips.all[k]; })
      .sort(function (a, b) { return a.localeCompare(b); });
    html += '<div id="productFormWrap" class="card p-5 mb-6' + (state.productFormOpen ? "" : " hidden") + '"><h3 class="font-extrabold text-navy mb-4">Tambah Produk</h3>' +
      '<form id="productForm" class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">' +
      '<div><label class="lbl">Nama Produk</label><input id="npName" class="input" placeholder="Contoh: Raket Yonex Astrox 99" required></div>' +
      '<div><label class="lbl">Kategori</label><select id="npCategory" class="input"><option value="">Pilih kategori…</option>' +
      catOptions.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join("") + '</select></div>' +
      '<div><label class="lbl">Harga Jual (Rp)</label><input id="npPrice" type="number" min="0" class="input" placeholder="0" required></div>' +
      '<div><label class="lbl">Harga Beli / Modal (Rp)</label><input id="npCost" type="number" min="0" class="input" placeholder="0"></div>' +
      '<div><label class="lbl">Stok (pcs)</label><input id="npStock" type="number" min="0" class="input" value="0"></div>' +
      '<div><label class="lbl">URL Foto (opsional)</label><input id="npImage" class="input" placeholder="https://… (foto disiapkan lewat katalog)"></div>' +
      '<div class="sm:col-span-2 lg:col-span-3"><label class="lbl">Deskripsi (opsional)</label><input id="npDesc" class="input" placeholder="Keterangan singkat produk"></div>' +
      '<div class="sm:col-span-2 lg:col-span-3"><button type="submit" class="btn btn-primary">Simpan Produk</button></div>' +
      '</form></div>';

    if (!rows.length) html += '<div class="card">' + emptyState("Belum ada data — tidak ada produk yang cocok.") + '</div>';
    else {
      html += '<div class="card overflow-x-auto"><table class="tbl"><thead><tr><th>Foto</th><th>Nama</th><th>SKU</th><th class="text-right">Stok</th><th class="text-right">Harga Beli</th><th class="text-right">Harga Jual</th><th class="text-right">Margin</th></tr></thead><tbody>' +
        rows.map(function (p) {
          const m = marginOf(p.price, p.cost);
          return '<tr class="clickable" data-action="product-detail" data-id="' + esc(p.id) + '">' +
            '<td>' + (p.imageUrl ? '<img src="' + esc(p.imageUrl) + '" alt="" class="w-11 h-11 object-cover rounded-lg border">' : '<span class="w-11 h-11 inline-flex items-center justify-center rounded-lg bg-slate-100 text-slate-400 text-lg">📦</span>') + '</td>' +
            '<td><span class="font-bold">' + esc(p.name || "") + '</span><span class="block text-xs text-slate-500">' + esc(extractCategory(p.description) || "—") + '</span></td>' +
            '<td class="font-semibold">' + esc(p.code || "") + '</td>' +
            '<td class="text-right font-bold">' + fmtNum(p.stock) + '</td>' +
            '<td class="text-right">' + fmtRp(p.cost) + '</td>' +
            '<td class="text-right font-bold">' + fmtRp(p.price) + '</td>' +
            '<td class="text-right"><span class="font-bold text-profit">' + fmtRp(m.rp) + '</span><span class="block text-xs text-slate-500">' + m.pct.toFixed(1).replace(".", ",") + '%</span></td></tr>';
        }).join("") + '</tbody></table></div>';
    }
    pageEl().innerHTML = html;
    const si = document.getElementById("prodSearch");
    if (si) si.addEventListener("input", function () { state.productSearch = si.value; renderProduk(); const n = document.getElementById("prodSearch"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
    bindForm("productForm", function (f) {
      const r = addProduct({
        name: f.querySelector("#npName").value,
        category: f.querySelector("#npCategory").value,
        price: f.querySelector("#npPrice").value,
        cost: f.querySelector("#npCost").value,
        stock: f.querySelector("#npStock").value,
        description: f.querySelector("#npDesc").value,
        imageUrl: f.querySelector("#npImage").value,
      });
      if (!r.ok) { toast(r.error); return; }
      state.productFormOpen = false;
      toast("Produk " + r.record.code + " disimpan.");
      renderPage("produk");
    });
  }
  function renderProdukDetail(id) {
    const p = productById(id);
    if (!p) { state.detailId = null; renderProduk(); return; }
    const m = marginOf(p.price, p.cost);
    const vars = variantsOf(p);
    const cat = extractCategory(p.description);
    const supplier = latestSupplierFor(p.id);
    const sales = [];
    liveTransactions().forEach(function (t) {
      (t.items || []).forEach(function (it) {
        if (it.inventoryId === p.id) sales.push({ date: t.date, qty: it.qty, total: it.subtotal, customer: t.customer });
      });
    });
    sales.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    const buys = state.purchases.filter(function (x) { return x.inventoryId === p.id; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });

    let html = '<button class="btn btn-ghost mb-4" data-action="back-produk">← Kembali ke Produk</button>' +
      '<div class="grid lg:grid-cols-3 gap-5">' +
      '<div class="card p-5"><h3 class="font-extrabold text-navy mb-3">Foto Utama</h3>' +
      (p.imageUrl ? '<img src="' + esc(p.imageUrl) + '" alt="' + esc(p.name || "") + '" class="w-full rounded-xl border">' : emptyState("Belum ada foto.")) +
      '<h3 class="font-extrabold text-navy mt-5 mb-3">Foto Detail (Varian)</h3>';
    if (vars.length <= 1 && !vars[0].imageUrl) html += '<p class="text-sm text-slate-500">Tidak ada foto varian.</p>';
    else {
      html += '<div class="grid grid-cols-3 gap-2">' + vars.map(function (v) {
        return v.imageUrl ? '<div><img src="' + esc(v.imageUrl) + '" alt="" class="w-full h-20 object-cover rounded-lg border"><p class="text-[11px] font-bold text-slate-500 mt-1 truncate">' + esc(v.code || "") + '</p></div>' : "";
      }).join("") + '</div>';
    }
    html += '</div>' +
      '<div class="lg:col-span-2 space-y-5">' +
      '<div class="card p-5"><h2 class="text-xl font-extrabold text-navy">' + esc(p.name || "") + '</h2>' +
      '<p class="text-sm text-slate-500 font-medium">' + esc(p.code || "") + ' &middot; Kategori: ' + esc(cat || "—") + '</p>' +
      '<dl class="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-4 text-sm">' +
      '<div><dt class="lbl">Stok</dt><dd class="font-extrabold text-lg">' + fmtNum(p.stock) + ' pcs</dd></div>' +
      '<div><dt class="lbl">Harga Beli</dt><dd class="font-bold">' + fmtRp(p.cost) + '</dd></div>' +
      '<div><dt class="lbl">Harga Jual</dt><dd class="font-bold">' + fmtRp(p.price) + '</dd></div>' +
      '<div><dt class="lbl">Margin</dt><dd class="font-bold text-profit">' + fmtRp(m.rp) + ' (' + m.pct.toFixed(1).replace(".", ",") + '%)</dd></div>' +
      '<div><dt class="lbl">Supplier</dt><dd class="font-bold">' + esc(supplier || "— (belum ada data pembelian)") + '</dd></div>' +
      '<div><dt class="lbl">Barcode</dt><dd class="font-bold">' + esc(p.code || "—") + '</dd></div>' +
      '</dl><p class="text-xs text-slate-400 mt-3">Barcode menampilkan kode produk (SKU). Tidak ada nomor barcode terpisah di data.</p></div>' +
      '<div class="card p-5"><h3 class="font-extrabold text-navy mb-3">Ubah Harga &amp; Stok</h3>' +
      '<form id="editProductForm" class="grid sm:grid-cols-3 gap-4">' +
      '<div><label class="lbl">Harga Jual (Rp)</label><input id="epPrice" type="number" min="0" class="input" value="' + (Number(p.price) || 0) + '"></div>' +
      '<div><label class="lbl">Harga Beli (Rp)</label><input id="epCost" type="number" min="0" class="input" value="' + (Number(p.cost) || 0) + '"></div>' +
      '<div><label class="lbl">Stok (pcs)</label><input id="epStock" type="number" min="0" class="input" value="' + (Number(p.stock) || 0) + '"></div>' +
      '<div class="sm:col-span-3"><button type="submit" class="btn btn-primary">Simpan Perubahan</button></div>' +
      '</form></div>' +
      '<div class="card p-5"><h3 class="font-extrabold text-navy mb-3">Riwayat Penjualan</h3>' +
      (sales.length ? '<div class="overflow-x-auto"><table class="tbl"><thead><tr><th>Tanggal</th><th>Pelanggan</th><th class="text-right">Qty</th><th class="text-right">Total</th></tr></thead><tbody>' +
        sales.slice(0, 20).map(function (s) { return '<tr><td>' + esc(s.date) + '</td><td>' + esc(s.customer || "") + '</td><td class="text-right">' + fmtNum(s.qty) + '</td><td class="text-right font-bold">' + fmtRp(s.total) + '</td></tr>'; }).join("") + '</tbody></table></div>'
        : emptyState("Belum ada penjualan untuk produk ini.")) + '</div>' +
      '<div class="card p-5"><h3 class="font-extrabold text-navy mb-3">Riwayat Pembelian</h3>' +
      (buys.length ? '<div class="overflow-x-auto"><table class="tbl"><thead><tr><th>Tanggal</th><th>Supplier</th><th class="text-right">Qty</th><th class="text-right">Total Biaya</th></tr></thead><tbody>' +
        buys.map(function (b) { return '<tr><td>' + esc(b.date) + '</td><td>' + esc(b.supplier || "—") + '</td><td class="text-right">' + fmtNum(b.qty) + '</td><td class="text-right font-bold">' + fmtRp(b.totalCost) + '</td></tr>'; }).join("") + '</tbody></table></div>'
        : emptyState("Belum ada riwayat pembelian untuk produk ini.")) + '</div>' +
      '</div></div>';
    pageEl().innerHTML = html;
    bindForm("editProductForm", function (f) {
      const r = updateProduct(p.id, {
        price: f.querySelector("#epPrice").value,
        cost: f.querySelector("#epCost").value,
        stock: f.querySelector("#epStock").value,
      });
      if (!r.ok) { toast(r.error); return; }
      toast("Produk disimpan (stok & harga katalog ikut diperbarui).");
      renderPage("produk");
    });
  }

  /* ---------------- RENDER: STOK ---------------- */
  function renderStok() {
    const chips = categoryChips();
    const chipList = ["Semua"].concat(chips.primary.map(function (p) { return p.label; }), chips.extra);
    const inv = activeInventory().filter(function (p) { return productMatchesCategory(p, state.stokFilter); });
    const groups = { aman: [], menipis: [], kritis: [], habis: [] };
    inv.forEach(function (p) { groups[stockGroup(p.stock)].push(p); });
    Object.keys(groups).forEach(function (g) { groups[g].sort(function (a, b) { return (Number(a.stock) || 0) - (Number(b.stock) || 0); }); });
    const total = inv.length;

    let html = '<div class="mb-5"><h2 class="text-xl font-extrabold text-navy">Stok</h2>' +
      '<p class="text-sm text-slate-500 font-medium">' + total + ' produk &middot; Aman &gt;10 pcs · Menipis 5–10 pcs · Kritis 1–4 pcs · Habis 0 pcs</p></div>';
    html += '<div class="flex flex-wrap gap-2 mb-5">' + chipList.map(function (c) {
      return '<button class="chip' + (state.stokFilter === c ? " active" : "") + '" data-action="stok-chip" data-chip="' + esc(c) + '">' + esc(c) + '</button>';
    }).join("") + '</div>';

    const order = [["aman", "🟢 Aman", "bg-green-600"], ["menipis", "🟡 Menipis", "bg-amber-500"], ["kritis", "🔴 Kritis", "bg-red-500"], ["habis", "🔴 Habis", "bg-red-700"]];
    order.forEach(function (g) {
      const key = g[0], label = g[1], bar = g[2];
      const list = groups[key];
      html += '<div class="card p-5 mb-4"><div class="flex items-center gap-3 mb-3"><h3 class="font-extrabold text-navy">' + label + '</h3>' +
        '<span class="pill bg-slate-100 text-slate-700">' + list.length + ' produk</span></div>';
      if (!list.length) html += '<p class="text-sm text-slate-400 font-medium">Tidak ada produk di grup ini.</p>';
      else {
        html += '<div class="space-y-2">' + list.map(function (p) {
          return '<div class="flex flex-wrap items-center gap-3 border border-slate-100 rounded-xl px-3 py-2.5">' +
            '<span class="w-2.5 h-2.5 rounded-full shrink-0 ' + bar + '"></span>' +
            '<span class="flex-1 min-w-0"><span class="block font-bold text-sm truncate">' + esc(p.name || "") + '</span>' +
            '<span class="block text-xs text-slate-500">' + esc(p.code || "") + ' &middot; ' + esc(extractCategory(p.description) || "—") + '</span></span>' +
            '<span class="text-sm font-extrabold text-navy whitespace-nowrap">Sisa ' + fmtNum(p.stock) + ' pcs</span>' +
            '<button class="btn btn-primary !py-1.5 !px-3 text-xs" data-action="restok" data-id="' + esc(p.id) + '">Restok</button>' +
            '<button class="btn btn-ghost !py-1.5 !px-3 text-xs" data-action="product-detail" data-id="' + esc(p.id) + '">Detail</button></div>';
        }).join("") + '</div>';
      }
      html += '</div>';
    });
    pageEl().innerHTML = html;
  }

  /* ---------------- RENDER: PEMBELIAN ---------------- */
  function renderPembelian() {
    const pre = state.restokPrefill ? productById(state.restokPrefill) : null;
    const hist = state.purchases.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")); });
    let html = '<div class="mb-5"><h2 class="text-xl font-extrabold text-navy">Pembelian</h2>' +
      '<p class="text-sm text-slate-500 font-medium">Restok menambah stok otomatis dan mencatat modal (rata-rata tertimbang), sama seperti "+ Masuk" di admin lama.</p></div>';
    html += '<div class="card p-5 mb-6"><h3 class="font-extrabold text-navy mb-4">' + (pre ? "Restok: " + esc(pre.name || "") : "Form Pembelian") + '</h3>' +
      '<form id="purchaseForm" class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">' +
      '<div><label class="lbl">Tanggal</label><input id="puDate" type="date" class="input" value="' + todayStr() + '" required></div>' +
      '<div><label class="lbl">Supplier</label><input id="puSupplier" class="input" placeholder="Nama supplier (boleh kosong)"></div>' +
      '<div><label class="lbl">Produk</label><select id="puProduct" class="input">' + productOptions(pre ? pre.id : "") + '</select></div>' +
      '<div><label class="lbl">Qty</label><input id="puQty" type="number" min="1" value="1" class="input" required></div>' +
      '<div><label class="lbl">Harga Beli (total Rp)</label><input id="puTotal" type="number" min="0" value="0" class="input" required></div>' +
      '<div><label class="lbl">No. Faktur (opsional)</label><input id="puInvoice" class="input" placeholder="No. faktur"></div>' +
      '<div class="sm:col-span-2 lg:col-span-3"><button type="submit" class="btn btn-primary">Simpan Pembelian</button></div>' +
      '</form></div>';
    html += '<div class="card p-5"><h3 class="font-extrabold text-navy mb-3">Riwayat Pembelian</h3>';
    if (!hist.length) html += emptyState("Belum ada data pembelian.");
    else {
      html += '<div class="overflow-x-auto"><table class="tbl"><thead><tr><th>Tanggal</th><th>Produk</th><th>Supplier</th><th class="text-right">Qty</th><th class="text-right">Harga Satuan</th><th class="text-right">Total Biaya</th></tr></thead><tbody>' +
        hist.map(function (p) {
          return '<tr><td>' + esc(p.date) + '</td><td class="font-bold">' + esc(p.name || "") + '</td><td>' + esc(p.supplier || "—") + '</td>' +
            '<td class="text-right">' + fmtNum(p.qty) + '</td><td class="text-right">' + fmtRp(p.unitCost) + '</td><td class="text-right font-bold">' + fmtRp(p.totalCost) + '</td></tr>';
        }).join("") + '</tbody></table></div>';
    }
    html += '</div>';
    pageEl().innerHTML = html;
    state.restokPrefill = null;
    bindForm("purchaseForm", function (f) {
      const r = savePurchase({
        date: f.querySelector("#puDate").value,
        supplier: f.querySelector("#puSupplier").value,
        inventoryId: f.querySelector("#puProduct").value,
        qty: f.querySelector("#puQty").value,
        totalCost: f.querySelector("#puTotal").value,
        invoice: f.querySelector("#puInvoice").value,
      });
      if (!r.ok) { toast(r.error); return; }
      toast("Pembelian disimpan. Stok kini " + fmtNum(r.newStock) + " pcs, modal " + fmtRp(r.newCost) + ".");
      renderPage("pembelian");
    });
  }

  /* ---------------- RENDER: KAS ---------------- */
  function renderKas() {
    const saldo = saldoKas();
    const today = todayStr();
    const month = monthOf(today);
    // Masuk: kelompokkan per metode pembayaran (transaksi TIDAK punya channel).
    const masukByMethod = {};
    liveTransactions().filter(function (t) { return monthOf(t.date) === month; }).forEach(function (t) {
      const m = t.paymentMethod || "Cash";
      if (!masukByMethod[m]) masukByMethod[m] = { cash: 0, nonCash: 0, count: 0 };
      const parts = cashReceivedOnDate(t.date);
      // Hitung per transaksi agar tidak ganda: pakai logika per transaksi.
      const omset = Number(t.totalOmset) || 0;
      if (m === "Cash") masukByMethod[m].cash += omset;
      else if (m === "Split") { masukByMethod[m].cash += Number(t.splitCash) || 0; masukByMethod[m].nonCash += omset - (Number(t.splitCash) || 0); }
      else if (m === "Bon") { masukByMethod[m].cash += Number(t.bonDp) || 0; masukByMethod[m].nonCash += 0; }
      else masukByMethod[m].nonCash += omset;
      masukByMethod[m].count += 1;
    });
    const keluarByCat = {};
    state.expenses.filter(function (e) { return monthOf(e.date) === month && expenseKind(e) === "expense"; }).forEach(function (e) {
      const c = mapExpenseCategory(e);
      keluarByCat[c] = (keluarByCat[c] || 0) + (Number(e.amount) || 0);
    });
    const keluarList = state.expenses.filter(function (e) { return monthOf(e.date) === month && expenseKind(e) === "expense"; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });

    let html = '<div class="mb-5"><h2 class="text-xl font-extrabold text-navy">Kas</h2>' +
      '<p class="text-sm text-slate-500 font-medium">Bulan ' + esc(month) + '</p></div>';
    html += '<div class="grid sm:grid-cols-2 gap-4 mb-6">' +
      '<div class="card p-5"><p class="text-xs font-bold uppercase tracking-wide text-slate-500">Saldo Kas</p>' +
      '<p class="text-3xl font-extrabold text-navy mt-1">' + fmtRp(saldo.amount) + '</p>' +
      '<p class="text-xs text-slate-500 font-medium mt-1">' + (saldo.fromRecordsOnly ? "⚠ " + esc(saldo.anchor) : "Jangkar: " + esc(saldo.anchor)) + '</p></div>' +
      '<div class="card p-5"><p class="text-xs font-bold uppercase tracking-wide text-slate-500">Kas Masuk Hari Ini (Tunai)</p>' +
      '<p class="text-3xl font-extrabold text-profit mt-1">' + fmtRp(cashReceivedOnDate(today).cash) + '</p>' +
      '<p class="text-xs text-slate-500 font-medium mt-1">Non-tunai hari ini: ' + fmtRp(cashReceivedOnDate(today).nonCash) + '</p></div></div>';

    html += '<div class="grid lg:grid-cols-2 gap-5">' +
      '<div class="card p-5"><h3 class="font-extrabold text-navy mb-1">Kas Masuk</h3>' +
      '<p class="text-xs text-slate-500 mb-3">Dikelompokkan per metode pembayaran — transaksi tidak mencatat channel (Website/WA/Toko), jadi pembagian channel tidak tersedia untuk data lama.</p>';
    const methodKeys = Object.keys(masukByMethod);
    if (!methodKeys.length) html += emptyState("Belum ada pemasukan bulan ini.");
    else {
      html += '<div class="space-y-2">' + methodKeys.map(function (m) {
        const v = masukByMethod[m];
        return '<div class="flex items-center justify-between border border-slate-100 rounded-xl px-3 py-2.5">' +
          '<span class="font-bold text-sm">' + esc(PAYMENT_LABELS[m] || m) + ' <span class="text-xs text-slate-500 font-medium">(' + v.count + ' transaksi)</span></span>' +
          '<span class="text-right"><span class="block font-extrabold text-sm text-profit">' + fmtRp(v.cash + v.nonCash) + '</span>' +
          '<span class="block text-[11px] text-slate-500">Tunai ' + fmtRp(v.cash) + ' · Non-tunai ' + fmtRp(v.nonCash) + '</span></span></div>';
      }).join("") + '</div>';
    }
    html += '</div>' +
      '<div class="card p-5"><h3 class="font-extrabold text-navy mb-1">Kas Keluar</h3>' +
      '<p class="text-xs text-slate-500 mb-3">Dikelompokkan dari kategori bebas pada catatan pengeluaran.</p>';
    const catKeys = Object.keys(keluarByCat);
    if (!catKeys.length) html += emptyState("Belum ada pengeluaran bulan ini.");
    else {
      html += '<div class="space-y-2">' + catKeys.map(function (c) {
        return '<div class="flex items-center justify-between border border-slate-100 rounded-xl px-3 py-2.5">' +
          '<span class="font-bold text-sm">' + esc(c) + '</span><span class="font-extrabold text-sm text-red-600">' + fmtRp(keluarByCat[c]) + '</span></div>';
      }).join("") + '</div>';
    }
    html += '<h3 class="font-extrabold text-navy mt-5 mb-3">Tambah Pengeluaran</h3>' +
      '<form id="expenseForm" class="grid sm:grid-cols-2 gap-4">' +
      '<div><label class="lbl">Tanggal</label><input id="exDate" type="date" class="input" value="' + todayStr() + '" required></div>' +
      '<div><label class="lbl">Kategori</label><select id="exCategory" class="input">' + EXPENSE_CATEGORIES.map(function (c) { return '<option>' + c + '</option>'; }).join("") + '</select></div>' +
      '<div><label class="lbl">Jumlah (Rp)</label><input id="exAmount" type="number" min="0" class="input" required></div>' +
      '<div><label class="lbl">Metode</label><select id="exMethod" class="input"><option>Cash</option><option>Transfer</option><option>Kartu</option></select></div>' +
      '<div class="sm:col-span-2"><label class="lbl">Catatan (opsional)</label><input id="exNote" class="input" placeholder="Contoh: listrik bulan ini"></div>' +
      '<div class="sm:col-span-2"><button type="submit" class="btn btn-primary">Simpan Pengeluaran</button></div></form>' +
      (keluarList.length ? '<h3 class="font-extrabold text-navy mt-5 mb-3">Daftar Pengeluaran Bulan Ini</h3><div class="overflow-x-auto"><table class="tbl"><thead><tr><th>Tanggal</th><th>Kategori</th><th class="text-right">Jumlah</th></tr></thead><tbody>' +
        keluarList.map(function (e) { return '<tr><td>' + esc(e.date) + '</td><td>' + esc(e.category || mapExpenseCategory(e)) + '</td><td class="text-right font-bold">' + fmtRp(e.amount) + '</td></tr>'; }).join("") + '</tbody></table></div>' : "") +
      '</div></div>';
    pageEl().innerHTML = html;
    bindForm("expenseForm", function (f) {
      const r = saveExpense({
        date: f.querySelector("#exDate").value,
        category: f.querySelector("#exCategory").value,
        amount: f.querySelector("#exAmount").value,
        method: f.querySelector("#exMethod").value,
        note: f.querySelector("#exNote").value,
      });
      if (!r.ok) { toast(r.error); return; }
      toast("Pengeluaran disimpan.");
      renderPage("kas");
    });
  }

  /* ---------------- RENDER: LAPORAN ---------------- */
  function renderLaporan() {
    const month = monthOf(todayStr());
    const top = topProducts(state.laporanMode === "bulan" ? month : null, state.laporanTopBy);
    const inv = activeInventory();
    const profitable = inv.map(function (p) {
      const m = marginOf(p.price, p.cost);
      return { product: p, margin: m };
    }).sort(function (a, b) { return b.margin.pct - a.margin.pct; }).slice(0, 20);
    const dead = deadStock(90);

    let html = '<div class="mb-5"><h2 class="text-xl font-extrabold text-navy">Laporan</h2>' +
      '<p class="text-sm text-slate-500 font-medium">Periode terlaris: ' +
      '<button class="chip' + (state.laporanMode === "bulan" ? " active" : "") + '" data-action="lap-mode" data-mode="bulan">Bulan Ini</button> ' +
      '<button class="chip' + (state.laporanMode === "semua" ? " active" : "") + '" data-action="lap-mode" data-mode="semua">Semua Waktu</button></p></div>';

    html += '<div class="card p-5 mb-5"><div class="flex flex-wrap items-center gap-2 mb-3"><h3 class="font-extrabold text-navy">Produk Terlaris</h3>' +
      '<span class="ml-auto"></span>' +
      '<button class="chip' + (state.laporanTopBy === "qty" ? " active" : "") + '" data-action="lap-by" data-by="qty">Per Pcs</button>' +
      '<button class="chip' + (state.laporanTopBy === "omset" ? " active" : "") + '" data-action="lap-by" data-by="omset">Per Omzet</button></div>';
    if (!top.length) html += emptyState("Belum ada data penjualan pada periode ini.");
    else {
      html += '<div class="overflow-x-auto"><table class="tbl"><thead><tr><th>#</th><th>Produk</th><th class="text-right">Terjual (pcs)</th><th class="text-right">Omzet</th></tr></thead><tbody>' +
        top.slice(0, 20).map(function (t, i) {
          return '<tr><td class="font-extrabold text-navy">' + (i + 1) + '</td><td class="font-bold">' + esc(t.name) + '</td><td class="text-right font-bold">' + fmtNum(t.qty) + '</td><td class="text-right">' + fmtRp(t.omset) + '</td></tr>';
        }).join("") + '</tbody></table></div>';
    }
    html += '</div>';

    html += '<div class="card p-5 mb-5"><h3 class="font-extrabold text-navy mb-3">Produk Paling Menguntungkan (margin %)</h3>';
    if (!profitable.length) html += emptyState("Belum ada data produk.");
    else {
      html += '<div class="overflow-x-auto"><table class="tbl"><thead><tr><th>#</th><th>Produk</th><th class="text-right">Harga Jual</th><th class="text-right">Margin Rp</th><th class="text-right">Margin %</th></tr></thead><tbody>' +
        profitable.map(function (r, i) {
          return '<tr><td class="font-extrabold text-navy">' + (i + 1) + '</td><td class="font-bold">' + esc(r.product.name || "") + '</td><td class="text-right">' + fmtRp(r.product.price) + '</td><td class="text-right font-bold text-profit">' + fmtRp(r.margin.rp) + '</td><td class="text-right font-bold">' + r.margin.pct.toFixed(1).replace(".", ",") + '%</td></tr>';
        }).join("") + '</tbody></table></div>';
    }
    html += '</div>';

    html += '<div class="card p-5"><h3 class="font-extrabold text-navy mb-1">Barang Mati</h3>' +
      '<p class="text-xs text-slate-500 mb-3">Tidak terjual &gt;90 hari. Saran tindakan hanya label — harga tidak diubah otomatis.</p>';
    if (!dead.length) html += emptyState("Belum ada data — tidak ada barang mati.");
    else {
      html += '<div class="overflow-x-auto"><table class="tbl"><thead><tr><th>Produk</th><th class="text-right">Stok</th><th>Terakhir Terjual</th><th class="text-right">Hari Sejak Terjual</th><th>Saran</th></tr></thead><tbody>' +
        dead.map(function (r) {
          return '<tr><td class="font-bold">' + esc(r.product.name || "") + '<span class="block text-xs text-slate-500 font-medium">' + esc(r.product.code || "") + '</span></td>' +
            '<td class="text-right">' + fmtNum(r.product.stock) + '</td>' +
            '<td>' + (r.lastSale ? esc(r.lastSale) : "Tidak pernah terjual") + '</td>' +
            '<td class="text-right font-bold">' + (r.days == null ? "—" : fmtNum(r.days) + " hari") + '</td>' +
            '<td><span class="pill bg-amber-100 text-amber-700">' + deadStockAction(r.days) + '</span></td></tr>';
        }).join("") + '</tbody></table></div>';
    }
    html += '</div>';
    pageEl().innerHTML = html;
  }

  /* ---------------- RENDER: PELANGGAN ---------------- */
  function renderPelanggan() {
    const list = aggregateCustomers();
    let html = '<div class="mb-5"><h2 class="text-xl font-extrabold text-navy">Pelanggan</h2>' +
      '<p class="text-sm text-slate-500 font-medium">Transaksi hanya menyimpan NAMA pelanggan (tanpa nomor telepon). Daftar di bawah digabungkan dari transaksi + data manual.</p></div>';
    html += '<div class="card p-5 mb-6"><h3 class="font-extrabold text-navy mb-4">Tambah Pelanggan (Manual)</h3>' +
      '<form id="customerForm" class="grid sm:grid-cols-3 gap-4">' +
      '<div><label class="lbl">Nama</label><input id="cuName" class="input" placeholder="Nama pelanggan" required></div>' +
      '<div><label class="lbl">No. Telepon (opsional)</label><input id="cuPhone" class="input" placeholder="08xxxxxxxxxx"></div>' +
      '<div class="flex items-end"><button type="submit" class="btn btn-primary">Simpan Pelanggan</button></div>' +
      '</form></div>';
    html += '<div class="card p-5"><h3 class="font-extrabold text-navy mb-3">Daftar Pelanggan (' + list.length + ')</h3>';
    if (!list.length) html += emptyState("Belum ada data pelanggan.");
    else {
      html += '<div class="overflow-x-auto"><table class="tbl"><thead><tr><th>Nama</th><th>Telepon</th><th class="text-right">Total Belanja</th><th class="text-right">Pesanan</th><th>Pembelian Terakhir</th><th>Sumber</th></tr></thead><tbody>' +
        list.map(function (c) {
          return '<tr><td class="font-bold">' + esc(c.name) + '</td><td>' + esc(c.phone || "—") + '</td><td class="text-right font-bold">' + fmtRp(c.totalSpent) + '</td><td class="text-right">' + fmtNum(c.orderCount) + '</td><td>' + esc(c.lastPurchase || "—") + '</td><td class="text-xs font-semibold text-slate-500">' + esc(c.source) + '</td></tr>';
        }).join("") + '</tbody></table></div>';
    }
    html += '</div>';
    pageEl().innerHTML = html;
    bindForm("customerForm", function (f) {
      const r = addCustomer({ name: f.querySelector("#cuName").value, phone: f.querySelector("#cuPhone").value });
      if (!r.ok) { toast(r.error); return; }
      toast("Pelanggan disimpan.");
      renderPage("pelanggan");
    });
  }

  /* ---------------- RENDER: PENGATURAN ---------------- */
  function renderPengaturan() {
    const s = state.settings;
    const t = s.thresholds || DEFAULT_THRESHOLDS;
    let html = '<div class="mb-5"><h2 class="text-xl font-extrabold text-navy">Pengaturan</h2>' +
      '<p class="text-sm text-slate-500 font-medium">Profil toko, ambang stok, dan cadangan data.</p></div>';
    html += '<div class="card p-5 mb-5"><h3 class="font-extrabold text-navy mb-4">Profil Toko</h3>' +
      '<form id="settingsForm" class="grid sm:grid-cols-2 gap-4">' +
      '<div><label class="lbl">Nama Toko</label><input id="stName" class="input" value="' + esc(s.shopName) + '"></div>' +
      '<div><label class="lbl">Alamat</label><input id="stAddress" class="input" value="' + esc(s.address) + '"></div>' +
      '<div><label class="lbl">Jam Buka</label><input id="stHours" class="input" value="' + esc(s.hours) + '"></div>' +
      '<div><label class="lbl">Target Omzet Bulanan (Rp)</label><input id="stTarget" type="number" min="0" class="input" value="' + (Number(s.monthlyRevenueTarget) || 0) + '"></div>' +
      '<div class="sm:col-span-2"><button type="submit" class="btn btn-primary">Simpan Profil</button></div></form></div>';
    html += '<div class="card p-5 mb-5"><h3 class="font-extrabold text-navy mb-4">Ambang Stok (dipakai di Dashboard &amp; Stok)</h3>' +
      '<form id="thresholdForm" class="grid sm:grid-cols-3 gap-4">' +
      '<div><label class="lbl">Aman mulai dari (pcs)</label><input id="thAman" type="number" min="1" class="input" value="' + t.amanMin + '"><p class="text-xs text-slate-400 mt-1">Stok ≥ nilai ini = Aman</p></div>' +
      '<div><label class="lbl">Menipis mulai dari (pcs)</label><input id="thMenipis" type="number" min="1" class="input" value="' + t.menipisMin + '"><p class="text-xs text-slate-400 mt-1">Menipis sampai ' + t.menipisMax + ' pcs</p></div>' +
      '<div><label class="lbl">Kritis sampai (pcs)</label><input id="thKritis" type="number" min="0" class="input" value="' + t.kritisMax + '"><p class="text-xs text-slate-400 mt-1">1–nilai ini = Kritis, 0 = Habis</p></div>' +
      '<div class="sm:col-span-3"><button type="submit" class="btn btn-primary">Simpan Ambang</button></div></form>' +
      '<p class="text-xs text-slate-500 mt-3">Bulan yang dikunci tutup buku: ' + ((s.lockedBookMonths && s.lockedBookMonths.length) ? esc(s.lockedBookMonths.join(", ")) : "tidak ada") + ' (diatur dari admin lama).</p></div>';
    html += '<div class="card p-5"><h3 class="font-extrabold text-navy mb-4">Cadangan</h3>' +
      '<div class="flex flex-wrap gap-3">' +
      '<button class="btn btn-navy" data-action="backup">⬇ Unduh Cadangan (JSON)</button>' +
      '<a href="https://suryajayasport.com/" class="btn btn-ghost">← Lihat Toko</a></div>' +
      '<p class="text-xs text-slate-500 mt-3">Cadangan berisi seluruh data Firebase (produk, transaksi, pembelian, pengeluaran, pesanan, pelanggan, pengaturan).</p></div>';
    pageEl().innerHTML = html;
    bindForm("settingsForm", function (f) {
      saveSettings({
        shopName: f.querySelector("#stName").value,
        address: f.querySelector("#stAddress").value,
        hours: f.querySelector("#stHours").value,
        monthlyRevenueTarget: Number(f.querySelector("#stTarget").value) || 0,
      });
      toast("Profil toko disimpan.");
    });
    bindForm("thresholdForm", function (f) {
      const aman = Number(f.querySelector("#thAman").value) || 11;
      const menipis = Number(f.querySelector("#thMenipis").value) || 5;
      const kritis = Number(f.querySelector("#thKritis").value) || 4;
      saveSettings({ thresholds: { amanMin: aman, menipisMin: menipis, menipisMax: aman - 1, kritisMax: kritis } });
      toast("Ambang stok disimpan.");
      renderPage("pengaturan");
    });
  }

  /* ---------------- NAVIGASI & EVENT ---------------- */
  const PAGE_TITLES = { dashboard: "Dashboard", pesanan: "Pesanan", produk: "Produk", stok: "Stok", pembelian: "Pembelian", kas: "Kas", laporan: "Laporan", pelanggan: "Pelanggan", pengaturan: "Pengaturan" };
  function renderPage(page) {
    state.page = page;
    if (page === "produk" && state.detailId == null) { /* renderProduk menangani detail */ }
    if (page !== "produk") state.detailId = null;
    document.querySelectorAll("#mainNav .nav-item").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-nav") === page);
    });
    const sub = document.getElementById("pageSubtitle");
    if (sub) sub.textContent = PAGE_TITLES[page] || page;
    ({ dashboard: renderDashboard, pesanan: renderPesanan, produk: renderProduk, stok: renderStok, pembelian: renderPembelian, kas: renderKas, laporan: renderLaporan, pelanggan: renderPelanggan, pengaturan: renderPengaturan })[page]();
    closeSidebar();
    window.scrollTo(0, 0);
  }
  function closeSidebar() {
    const sb = document.getElementById("sidebar");
    const bd = document.getElementById("sidebarBackdrop");
    if (sb) sb.classList.remove("open");
    if (bd) bd.classList.add("hidden");
  }
  function openSidebar() {
    const sb = document.getElementById("sidebar");
    const bd = document.getElementById("sidebarBackdrop");
    if (sb) sb.classList.add("open");
    if (bd) bd.classList.remove("hidden");
  }
  function bindForm(id, handler) {
    const f = document.getElementById(id);
    if (!f) return;
    f.addEventListener("submit", function (e) { e.preventDefault(); handler(f); });
  }
  function showApp(user) {
    state.isAdmin = true; state.user = user || null;
    const lv = document.getElementById("loginView");
    const av = document.getElementById("appView");
    if (lv) lv.classList.add("hidden");
    if (av) av.classList.remove("hidden");
    const ol = document.getElementById("ownerLabel");
    if (ol) ol.textContent = (user && (user.displayName || user.email)) || "Pemilik";
    const tb = document.getElementById("todayBadge");
    if (tb) tb.textContent = todayStr();
    renderPage(state.page);
  }

  /* ---------------- LOGIN GATE (email+password, UID pemilik, 5 gagal → 30 dtk) */
  const FAIL_KEY = "sjs-login-fail", LOCK_KEY = "sjs-login-lock-until";
  function loginFailCount() { try { return Number(sessionStorage.getItem(FAIL_KEY)) || 0; } catch (e) { return 0; } }
  function loginLockUntil() { try { return Number(sessionStorage.getItem(LOCK_KEY)) || 0; } catch (e) { return 0; } }
  function recordLoginFail() {
    const n = loginFailCount() + 1;
    try { sessionStorage.setItem(FAIL_KEY, String(n)); } catch (e) {}
    if (n >= 5) {
      try { sessionStorage.setItem(LOCK_KEY, String(Date.now() + 30000)); } catch (e) {}
      return 30000;
    }
    return 0;
  }
  function clearLoginFails() { try { sessionStorage.removeItem(FAIL_KEY); sessionStorage.removeItem(LOCK_KEY); } catch (e) {} }
  async function handleLogin(email, password, remember) {
    const errEl = document.getElementById("loginError");
    function showErr(msg) { if (errEl) { errEl.textContent = msg; errEl.classList.remove("hidden"); } }
    if (Date.now() < loginLockUntil()) {
      const secs = Math.ceil((loginLockUntil() - Date.now()) / 1000);
      showErr("Terlalu banyak percobaan gagal. Coba lagi dalam " + secs + " detik.");
      return { ok: false, error: "locked" };
    }
    if (!FB) { showErr("Firebase belum siap. Periksa koneksi lalu coba lagi."); return { ok: false, error: "no-firebase" }; }
    try {
      await FB.fns.setPersistence(FB.auth, remember ? FB.fns.browserLocalPersistence : FB.fns.browserSessionPersistence);
      const cred = await FB.fns.signInWithEmailAndPassword(FB.auth, email, password);
      if (cred.user.uid !== OWNER_UID) {
        await FB.fns.signOut(FB.auth);
        showErr("Akun ini bukan pemilik toko.");
        return { ok: false, error: "not-owner" };
      }
      clearLoginFails();
      showApp(cred.user);
      return { ok: true };
    } catch (e) {
      const lockMs = recordLoginFail();
      const code = (e && e.code) || "";
      let msg;
      if (lockMs) msg = "Terlalu banyak percobaan gagal. Akun dikunci 30 detik.";
      else if (code === "auth/too-many-requests") msg = "Terlalu banyak percobaan login — Firebase mengunci sementara. Tunggu beberapa saat, lalu coba sekali lagi.";
      else if (code === "auth/user-not-found" || code === "auth/invalid-email") msg = "Email admin tidak ditemukan. Periksa emailnya.";
      else if (code === "auth/unauthorized-domain") msg = "Domain ini belum diizinkan untuk login. Buka dari suryajayasport.com, atau daftarkan domain ini di Firebase (Authentication → Authorized domains).";
      else if (code === "auth/network-request-failed") msg = "Jaringan bermasalah. Periksa koneksi lalu coba lagi.";
      else msg = "Email atau kata sandi salah. (" + loginFailCount() + "/5)";
      showErr(msg);
      return { ok: false, error: (e && e.message) || "login-failed" };
    }
  }

  /* ---------------- FIREBASE INIT + LISTENERS ---------------- */
  function docWithId(snap) { const d = snap.data() || {}; d.id = snap.id; return d; }
  async function initFirebase() {
    if (window.__SJS_NO_FIREBASE__) return false;
    try {
      const [appM, authM, fsM] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js"),
        import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js"),
      ]);
      FB = {
        app: appM.getApps().length ? appM.getApps()[0] : appM.initializeApp(EMBEDDED_FIREBASE_CONFIG),
        auth: null, db: null,
        // FIX 2026-12-04: fsM is a frozen module-namespace object — assigning
        // auth functions onto it throws TypeError in strict mode, which broke
        // initFirebase AND every login (generic "Email atau kata sandi salah").
        // Copy the Firestore functions into a plain extensible object instead.
        fns: Object.assign({}, fsM, {
          signInWithEmailAndPassword: authM.signInWithEmailAndPassword,
          signOut: authM.signOut,
          setPersistence: authM.setPersistence,
          browserLocalPersistence: authM.browserLocalPersistence,
          browserSessionPersistence: authM.browserSessionPersistence,
          onAuthStateChanged: authM.onAuthStateChanged,
        }),
      };
      FB.auth = authM.getAuth(FB.app);
      FB.db = fsM.getFirestore(FB.app);
      state.firebaseReady = true;
      FB.fns.onAuthStateChanged(FB.auth, function (user) {
        if (user && user.uid === OWNER_UID) { startListeners(); showApp(user); }
        else { state.isAdmin = false; }
      });
      return true;
    } catch (e) {
      const badge = document.getElementById("syncBadge");
      if (badge) badge.textContent = "Offline — Firebase tidak dapat dimuat";
      return false;
    }
  }
  function startListeners() {
    if (!FB || state.loaded) return;
    state.loaded = true;
    const F = FB.fns;
    const listen = function (path, key) {
      F.onSnapshot(F.collection(FB.db, path), function (snap) {
        state[key] = snap.docs.map(docWithId);
        if (state.isAdmin) renderPage(state.page);
        const badge = document.getElementById("syncBadge");
        if (badge) badge.textContent = "Tersinkron ✓";
      }, function () {
        const badge = document.getElementById("syncBadge");
        if (badge) badge.textContent = "Gagal sinkron — periksa izin Firestore";
      });
    };
    listen(PATHS.inventory, "inventory");
    listen(PATHS.transactions, "transactions");
    listen(PATHS.purchases, "purchases");
    listen(PATHS.expenses, "expenses");
    listen(PATHS.cashClosings, "cashClosings");
    listen(PATHS.orders, "orders");
    listen(PATHS.customers, "customers");
    F.onSnapshot(F.doc(FB.db, PATHS.settings), function (snap) {
      const d = snap.data() || {};
      state.settings = {
        shopName: d.shopName || STORE_DEFAULTS.shopName,
        address: d.address || STORE_DEFAULTS.address,
        hours: d.hours || STORE_DEFAULTS.hours,
        lockedBookMonths: d.lockedBookMonths || [],
        monthlyRevenueTarget: d.monthlyRevenueTarget || 75000000,
        thresholds: Object.assign({}, DEFAULT_THRESHOLDS, d.thresholds || {}),
      };
      if (state.isAdmin) renderPage(state.page);
    });
  }

  /* ---------------- BOOT ---------------- */
  function boot() {
    const ham = document.getElementById("hamburger");
    if (ham) ham.addEventListener("click", openSidebar);
    const sc = document.getElementById("sidebarClose");
    if (sc) sc.addEventListener("click", closeSidebar);
    const bd = document.getElementById("sidebarBackdrop");
    if (bd) bd.addEventListener("click", closeSidebar);
    const lo = document.getElementById("logoutBtn");
    if (lo) lo.addEventListener("click", async function () {
      if (FB) { try { await FB.fns.signOut(FB.auth); } catch (e) {} }
      state.isAdmin = false;
      document.getElementById("appView").classList.add("hidden");
      document.getElementById("loginView").classList.remove("hidden");
    });
    const lf = document.getElementById("loginForm");
    if (lf) lf.addEventListener("submit", function (e) {
      e.preventDefault();
      handleLogin(
        document.getElementById("loginEmail").value.trim(),
        document.getElementById("loginPassword").value,
        document.getElementById("loginRemember").checked
      );
    });
    document.addEventListener("click", function (e) {
      const nav = e.target.closest("[data-nav]");
      if (nav) { renderPage(nav.getAttribute("data-nav")); return; }
      const el = e.target.closest("[data-action]");
      if (!el) return;
      const action = el.getAttribute("data-action");
      if (action === "order-next") {
        const r = setOrderStatus(el.getAttribute("data-id"), el.getAttribute("data-status"));
        if (r.ok) { toast("Status pesanan diubah menjadi " + el.getAttribute("data-status") + "."); renderPage(state.page); }
        else toast(r.error);
      } else if (action === "toggle-order-form") {
        const w = document.getElementById("orderFormWrap");
        if (w) w.classList.toggle("hidden");
      } else if (action === "toggle-product-form") {
        state.productFormOpen = !state.productFormOpen;
        const w = document.getElementById("productFormWrap");
        if (w) w.classList.toggle("hidden", !state.productFormOpen);
      } else if (action === "product-detail") {
        state.detailId = el.getAttribute("data-id");
        renderPage("produk");
      } else if (action === "back-produk") {
        state.detailId = null; renderPage("produk");
      } else if (action === "prod-chip") {
        state.productCategory = el.getAttribute("data-chip"); renderProduk();
      } else if (action === "stok-chip") {
        state.stokFilter = el.getAttribute("data-chip"); renderStok();
      } else if (action === "goto-stok") {
        renderPage("stok");
      } else if (action === "restok") {
        state.restokPrefill = el.getAttribute("data-id");
        renderPage("pembelian");
      } else if (action === "lap-mode") {
        state.laporanMode = el.getAttribute("data-mode"); renderLaporan();
      } else if (action === "lap-by") {
        state.laporanTopBy = el.getAttribute("data-by"); renderLaporan();
      } else if (action === "backup") {
        exportBackup(); toast("Cadangan JSON diunduh.");
      }
    });
    initFirebase();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  /* ---------------- API UNTUK TES (jsdom) ---------------- */
  window.SJSAdmin = {
    state: state, PATHS: PATHS, OWNER_UID: OWNER_UID,
    todayStr: todayStr, monthOf: monthOf, fmtRp: fmtRp, esc: esc,
    extractCategory: extractCategory, stripCategoryTag: stripCategoryTag,
    stockGroup: stockGroup, stockGroupLabel: stockGroupLabel, marginOf: marginOf,
    monthlyTotals: monthlyTotals, todayKPIs: todayKPIs, cashReceivedOnDate: cashReceivedOnDate,
    saldoKas: saldoKas, weekData: weekData, topProducts: topProducts, deadStock: deadStock,
    deadStockAction: deadStockAction, combinedOrders: combinedOrders, nextOrderNo: nextOrderNo, nextProductCode: nextProductCode,
    aggregateCustomers: aggregateCustomers, latestSupplierFor: latestSupplierFor,
    isMonthLocked: isMonthLocked, mapExpenseCategory: mapExpenseCategory, expenseKind: expenseKind,
    savePurchase: savePurchase, saveExpense: saveExpense, addOrder: addOrder,
    setOrderStatus: setOrderStatus, updateProduct: updateProduct, addProduct: addProduct, addCustomer: addCustomer,
    saveSettings: saveSettings, renderPage: renderPage, showApp: showApp,
    setTestData: function (data) {
      Object.keys(data).forEach(function (k) { if (k in state) state[k] = data[k]; });
      if (data.settings) state.settings = Object.assign({}, state.settings, data.settings);
    },
    unlockForTest: function () { showApp({ uid: OWNER_UID, email: "pemilik@test.local" }); },
  };
})();
