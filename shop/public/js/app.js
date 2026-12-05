// Ортақ клиенттік код: API клиенті, JWT сақтау, валюта, тост, себет санауышы, "Себетке"/"Қалаулы" батырмалары
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- JWT сақтау ----------
  const store = {
    get token() { return localStorage.getItem('token'); },
    get user() { try { return JSON.parse(localStorage.getItem('user') || 'null'); } catch { return null; } },
    set(token, user) { localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify(user)); },
    clear() { localStorage.removeItem('token'); localStorage.removeItem('user'); }
  };

  function toast(msg, type = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + type; el.textContent = msg;
    $('#toasts').append(el);
    setTimeout(() => el.remove(), 3800);
  }

  async function api(path, { method = 'GET', body } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (store.token) headers.Authorization = 'Bearer ' + store.token;
    let res;
    try { res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined }); }
    catch { throw Object.assign(new Error('Серверге қосылу мүмкін емес'), { status: 0 }); }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status === 401 && store.token) { store.clear(); renderAuth(); }
      const msg = data?.error?.details?.length ? data.error.details.map((d) => d.message).join('; ') : data?.error?.message;
      throw Object.assign(new Error(msg || res.statusText), { status: res.status });
    }
    return data;
  }

  function requireLogin() {
    if (store.token) return true;
    toast('Алдымен жүйеге кіріңіз', 'err');
    setTimeout(() => { location.href = '/login?next=' + encodeURIComponent(location.pathname + location.search); }, 700);
    return false;
  }

  // ---------- валюта (сыртқы API: open.er-api.com арқылы /api/external/rates) ----------
  const SYMBOL = { KZT: '₸', USD: '$', EUR: '€', RUB: '₽' };
  let cur = localStorage.getItem('cur') || 'KZT';
  let rates = null;
  const fmt = (n, c) => new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: c === 'USD' || c === 'EUR' ? 2 : 0 }).format(n);
  const money = (kzt) => {
    if (cur === 'KZT' || !rates?.[cur]) return fmt(kzt, 'KZT') + ' ₸';
    const v = kzt * rates[cur];
    return (cur === 'RUB' ? fmt(v, cur) + ' ₽' : SYMBOL[cur] + fmt(v, cur));
  };
  function applyCurrency() { $$('[data-kzt]').forEach((el) => { el.textContent = money(Number(el.dataset.kzt)); }); }
  async function loadRates() {
    if (cur === 'KZT') return;
    try {
      const cached = JSON.parse(sessionStorage.getItem('rates') || 'null');
      if (cached && Date.now() - cached.at < 10 * 60 * 1000) { rates = cached.rates; return; }
      const d = await api('/api/external/rates?base=KZT&symbols=USD,EUR,RUB');
      rates = d.rates; sessionStorage.setItem('rates', JSON.stringify({ at: Date.now(), rates }));
    } catch (e) {
      toast('Валюта бағамы қолжетімсіз — бағалар теңгемен көрсетіледі', 'err');
      cur = 'KZT'; localStorage.setItem('cur', 'KZT'); $('#cur').value = 'KZT';
    }
  }
  async function setCurrency(c) {
    cur = c; localStorage.setItem('cur', c);
    await loadRates(); applyCurrency();
  }

  // ---------- хедер: аутентификация күйі, себет санауышы ----------
  function renderAuth() {
    const u = store.user, slot = $('#auth-slot');
    if (!slot) return;
    slot.innerHTML = u
      ? `${u.role === 'admin' ? '<a href="/admin">⚙️ <span>Admin</span></a>' : ''}<a href="/profile">👤 <span>${esc(u.email.split('@')[0])}</span></a><button class="linklike" id="logout">Шығу</button>`
      : '<a href="/login">Кіру</a><a href="/register" class="btn small">Тіркелу</a>';
    $('#logout')?.addEventListener('click', () => { store.clear(); toast('Сіз жүйеден шықтыңыз', 'ok'); setTimeout(() => { location.href = '/'; }, 500); });
    refreshCartCount();
  }
  async function refreshCartCount() {
    const badge = $('#cart-count'), u = store.user;
    if (!u?.customer_id) { badge.hidden = true; return; }
    try {
      const cart = await api(`/api/customers/${u.customer_id}/cart`);
      const n = cart.items.reduce((s, i) => s + i.quantity, 0);
      badge.textContent = n; badge.hidden = n === 0;
    } catch { badge.hidden = true; }
  }

  // ---------- себетке қосу / қалаулы (барлық беттерде) ----------
  async function addToCart(productId, qty = 1) {
    if (!requireLogin()) return;
    const u = store.user;
    if (!u.customer_id) return toast('Admin аккаунтында себет жоқ. User ретінде кіріңіз', 'err');
    try {
      await api(`/api/customers/${u.customer_id}/cart/items`, { method: 'POST', body: { product_id: productId, quantity: qty } });
      toast('Себетке қосылды ✓', 'ok'); refreshCartCount();
    } catch (e) { toast(e.message, 'err'); }
  }
  let wished = new Set();
  function paintHearts() { $$('[data-wish]').forEach((b) => { const on = wished.has(Number(b.dataset.wish)); b.classList.toggle('on', on); if (b.classList.contains('heart')) b.textContent = on ? '♥' : '♡'; else b.textContent = on ? '♥ Қалаулыда' : '♡ Қалаулы'; }); }
  async function loadWishlist() {
    if (!store.token) return;
    try { wished = new Set((await api('/api/wishlist')).map((p) => p.id)); paintHearts(); } catch { /* ignore */ }
  }
  async function toggleWish(id) {
    if (!requireLogin()) return;
    try {
      if (wished.has(id)) { await api(`/api/wishlist/${id}`, { method: 'DELETE' }); wished.delete(id); toast('Қалаулылардан алынды'); }
      else { await api('/api/wishlist', { method: 'POST', body: { product_id: id } }); wished.add(id); toast('Қалаулыларға қосылды ♥', 'ok'); }
      paintHearts();
    } catch (e) { toast(e.message, 'err'); }
  }

  document.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) { const q = add.id === 'add' ? Number($('#q')?.value || 1) : 1; addToCart(Number(add.dataset.add), q); }
    const w = e.target.closest('[data-wish]');
    if (w) toggleWish(Number(w.dataset.wish));
  });

  // ---------- бастау ----------
  window.Shop = { $, $$, esc, api, store, toast, money, applyCurrency, requireLogin, refreshCartCount, paintHearts, addToCart,
    get wished() { return wished; }, loadWishlist, renderAuth,
    statusLabel: { new: 'Жаңа', paid: 'Төленді', shipped: 'Жолда', delivered: 'Жеткізілді', cancelled: 'Бас тартылды' },
    stars: (r) => '★'.repeat(Math.round(r || 0)) + '☆'.repeat(5 - Math.round(r || 0)) };
  const sel = $('#cur'); sel.value = cur;
  sel.addEventListener('change', () => setCurrency(sel.value));
  renderAuth();
  loadWishlist();
  loadRates().then(applyCurrency);
})();
