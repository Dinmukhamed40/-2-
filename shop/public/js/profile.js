(async () => {
  const { $, esc, api, store, toast, money, applyCurrency } = Shop;
  const root = $('#root');
  const u = store.user;
  if (!u) { root.innerHTML = `<div class="empty panel"><div class="big">🔒</div><h2>Профильді көру үшін кіріңіз</h2><a class="btn" href="/login?next=/profile">Кіру</a></div>`; return; }
  let c = null;
  if (u.customer_id) c = await api(`/api/customers/${u.customer_id}`).catch(() => null);

  root.innerHTML = `<h1>Профиль</h1>
  <div class="layout" style="grid-template-columns:340px 1fr">
    <div class="panel"><p><b>${esc(u.email)}</b> <span class="badge ${u.role}">${u.role}</span></p>
      ${c ? `<form id="pf"><label for="fn">Аты-жөні</label><input id="fn" name="full_name" value="${esc(c.full_name)}" required>
        <label for="ph">Телефон</label><input id="ph" name="phone" value="${esc(c.phone || '')}" placeholder="+77001234567">
        <label for="ad">Мекенжай</label><textarea id="ad" name="address" rows="2">${esc(c.address || '')}</textarea>
        <button class="btn block" style="margin-top:14px">Сақтау</button></form>` : '<p class="muted">Admin аккаунтында клиент профилі жоқ.</p>'}
      <p style="margin-top:16px"><a href="/orders">📦 Менің тапсырыстарым</a></p></div>
    <div><h2 id="wishlist" style="margin-top:0">♥ Қалаулылар</h2><div id="wl" class="grid"></div></div>
  </div>`;

  $('#pf')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const body = { full_name: f.full_name };
    if (f.phone) body.phone = f.phone;
    if (f.address) body.address = f.address;
    try { await api(`/api/customers/${u.customer_id}`, { method: 'PUT', body }); toast('Профиль сақталды ✓', 'ok'); }
    catch (err) { toast(err.message, 'err'); }
  });

  async function wishlist() {
    const items = await api('/api/wishlist');
    $('#wl').innerHTML = items.map((p) => `<article class="card"><button class="heart on" data-wish="${p.id}" aria-label="Алып тастау">♥</button>
      <a class="tile tone-${p.category_id % 6 + 1}" href="/products/${p.id}">${esc(p.emoji || p.category_icon || '🛍️')}</a>
      <div class="body"><span class="brand">${esc(p.brand || p.category_name)}</span><h3><a href="/products/${p.id}">${esc(p.name)}</a></h3>
      <div class="price-row"><span class="price" data-kzt="${p.price}">${money(p.price)}</span></div>
      <button class="btn small block" data-add="${p.id}" ${p.stock === 0 ? 'disabled' : ''}>Себетке</button></div></article>`).join('')
      || '<div class="empty panel" style="grid-column:1/-1"><div class="big">♡</div><p>Қалаулы тауарлар жоқ. Тауар карточкасындағы жүректі басыңыз.</p></div>';
    applyCurrency(); Shop.paintHearts();
  }
  wishlist().catch((e) => toast(e.message, 'err'));
  // жүрек басылса, тізімді жаңарту
  document.addEventListener('click', (e) => { if (e.target.closest('.heart')) setTimeout(() => wishlist().catch(() => {}), 450); });
})();
