(async () => {
  const { $, $$, esc, api, store, toast, money, applyCurrency, statusLabel } = Shop;
  const root = $('#root');
  const u = store.user;
  if (!u || u.role !== 'admin') {
    root.innerHTML = `<div class="empty panel"><div class="big">⛔</div><h2>Рұқсат жоқ</h2><p>Бұл бөлім тек Admin үшін (HTTP 403).</p><a class="btn" href="${u ? '/' : '/login?next=/admin'}">${u ? 'Басты бет' : 'Кіру'}</a></div>`;
    return;
  }
  const tabs = { dash: 'Шолу', products: 'Тауарлар', orders: 'Тапсырыстар', users: 'Пайдаланушылар', coupons: 'Промокодтар' };
  let tab = location.hash.slice(1) in tabs ? location.hash.slice(1) : 'dash';
  let categories = [];

  root.innerHTML = `<h1>Басқару панелі</h1><div class="tabs" id="tabs">${Object.entries(tabs).map(([k, v]) => `<button data-t="${k}">${v}</button>`).join('')}</div><div id="view"></div>
  <dialog id="dlg"><form id="pform" method="dialog"></form></dialog>`;
  const view = $('#view');
  $('#tabs').onclick = (e) => { const t = e.target.dataset.t; if (t) { tab = t; location.hash = t; show(); } };

  const fail = (e) => toast(e.message, 'err');
  async function show() {
    $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    view.innerHTML = '<p class="muted">Жүктелуде…</p>';
    try { await views[tab](); } catch (e) { view.innerHTML = `<div class="alert err">${esc(e.message)}</div>`; }
    applyCurrency();
  }

  const views = {
    async dash() {
      const s = await api('/api/admin/stats');
      const st = s.orders_by_status;
      view.innerHTML = `<div class="stats">
        <div class="stat"><small>Түсім (бас тартылмаған)</small><b data-kzt="${s.revenue}">${money(s.revenue)}</b></div>
        <div class="stat"><small>Тапсырыстар</small><b>${s.orders_total}</b></div>
        <div class="stat"><small>Пайдаланушылар</small><b>${s.users_total}</b></div>
        <div class="stat"><small>Тауарлар</small><b>${s.products_total}</b></div>
        <div class="stat"><small>Пікірлер</small><b>${s.reviews_total}</b></div></div>
      <div class="row" style="align-items:flex-start">
        <div class="panel"><h2 style="margin-top:0">Тапсырыс статустары</h2>${Object.keys(statusLabel).map((k) => `<div class="sum"><span><span class="badge ${k}">${statusLabel[k]}</span></span><b>${st[k] || 0}</b></div>`).join('')}</div>
        <div class="panel"><h2 style="margin-top:0">Үздік тауарлар</h2>${s.top_products.map((p) => `<div class="sum"><span>${esc(p.emoji || '')} ${esc(p.name)}</span><b>${p.sold} дана</b></div>`).join('') || '<p class="muted">Деректер жоқ</p>'}</div>
        <div class="panel"><h2 style="margin-top:0">⚠️ Қоймада аз қалды</h2>${s.low_stock.map((p) => `<div class="sum"><span>${esc(p.emoji || '')} ${esc(p.name)}</span><b style="color:${p.stock === 0 ? 'var(--sale)' : '#b45309'}">${p.stock}</b></div>`).join('') || '<p class="muted">Барлығы жеткілікті</p>'}</div>
      </div>`;
    },

    async products() {
      [categories] = await Promise.all([api('/api/categories')]);
      const list = await api('/api/products?all=1');
      view.innerHTML = `<div class="toolbar"><b>${list.length} тауар</b><button class="btn" id="new">＋ Тауар қосу</button></div>
      <div class="table-wrap panel" style="padding:0"><table><thead><tr><th></th><th>Атауы</th><th>Санат</th><th>Баға</th><th>Қойма</th><th>SKU</th><th>Күйі</th><th></th></tr></thead><tbody>
      ${list.map((p) => `<tr><td>${esc(p.emoji || '')}</td><td><b>${esc(p.name)}</b><br><small class="muted">${esc(p.brand || '')}</small></td><td>${esc(p.category_name)}</td>
        <td><span data-kzt="${p.price}">${money(p.price)}</span></td><td style="${p.stock <= 5 ? 'color:var(--sale);font-weight:700' : ''}">${p.stock}</td><td>${esc(p.sku)}</td>
        <td>${p.is_active ? '<span class="badge user">сатылымда</span>' : '<span class="badge">жасырын</span>'}</td>
        <td style="white-space:nowrap"><button class="btn ghost small" data-edit="${p.id}">Өзгерту</button> <button class="btn danger small" data-del="${p.id}">Жою</button></td></tr>`).join('')}
      </tbody></table></div>`;
      $('#new').onclick = () => productForm(null);
      view.onclick = async (e) => {
        const ed = e.target.dataset.edit, del = e.target.dataset.del;
        if (ed) productForm(list.find((p) => p.id == ed));
        if (del && confirm('Тауарды жою керек пе?')) {
          try { await api(`/api/products/${del}`, { method: 'DELETE' }); toast('Тауар жойылды', 'ok'); show(); }
          catch (err) { toast(err.status === 409 ? 'Тауар тапсырыстарда бар — жоюға болмайды. "Өзгерту" арқылы жасырыңыз.' : err.message, 'err'); }
        }
      };
    },

    async orders() {
      const orders = await api('/api/orders');
      view.innerHTML = `<div class="table-wrap panel" style="padding:0"><table><thead><tr><th>№</th><th>Клиент</th><th>Тауарлар</th><th>Сома</th><th>Төлем</th><th>Статус</th></tr></thead><tbody>
      ${orders.map((o) => `<tr><td>#${o.id}</td><td>${esc(o.customer_name)}<br><small class="muted">${esc(o.customer_email)}</small></td>
        <td>${o.items.map((i) => `${esc(i.name)} ×${i.quantity}`).join('<br>')}</td><td><b data-kzt="${o.total}">${money(o.total)}</b></td>
        <td>${o.payment_method === 'card' ? '💳' : '💵'}</td>
        <td>${o.status === 'cancelled' ? '<span class="badge cancelled">Бас тартылды</span>' : `<select data-st="${o.id}">${Object.keys(statusLabel).map((s) => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${statusLabel[s]}</option>`).join('')}</select>`}</td></tr>`).join('') || '<tr><td colspan="6">Тапсырыс жоқ</td></tr>'}
      </tbody></table></div>`;
      $$('[data-st]').forEach((s) => { s.onchange = async () => {
        try { await api(`/api/orders/${s.dataset.st}/status`, { method: 'PATCH', body: { status: s.value } }); toast('Статус жаңартылды ✓', 'ok'); show(); } catch (e) { fail(e); show(); }
      }; });
    },

    async users() {
      const users = await api('/api/users');
      view.innerHTML = `<div class="table-wrap panel" style="padding:0"><table><thead><tr><th>ID</th><th>Email</th><th>Аты</th><th>Рөл</th><th>Тіркелген күні</th></tr></thead><tbody>
      ${users.map((x) => `<tr><td>${x.id}</td><td>${esc(x.email)}</td><td>${esc(x.full_name || '—')}</td>
        <td>${x.id === u.id ? `<span class="badge admin">admin (сіз)</span>` : `<select data-role="${x.id}"><option value="user" ${x.role === 'user' ? 'selected' : ''}>user</option><option value="admin" ${x.role === 'admin' ? 'selected' : ''}>admin</option></select>`}</td>
        <td>${esc(x.created_at)}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted">Рөл тағайындау: <code>PATCH /api/users/:id/role</code> — өзгеріс бірден күшіне енеді.</p>`;
      $$('[data-role]').forEach((s) => { s.onchange = async () => {
        try { await api(`/api/users/${s.dataset.role}/role`, { method: 'PATCH', body: { role: s.value } }); toast('Рөл тағайындалды ✓', 'ok'); } catch (e) { fail(e); show(); }
      }; });
    },

    async coupons() {
      const list = await api('/api/coupons');
      view.innerHTML = `<div class="row" style="align-items:flex-start"><div class="table-wrap panel" style="padding:0;flex:2"><table><thead><tr><th>Код</th><th>Жеңілдік</th><th>Ең аз сома</th><th></th></tr></thead><tbody>
      ${list.map((c) => `<tr><td><b>${esc(c.code)}</b></td><td>−${c.discount_percent}%</td><td data-kzt="${c.min_total}">${money(c.min_total)}</td><td><button class="btn danger small" data-del="${c.id}">Жою</button></td></tr>`).join('')}</tbody></table></div>
      <form class="panel" id="cf"><b>Жаңа промокод</b><label>Код</label><input name="code" placeholder="SPRING15" required pattern="[A-Z0-9_-]{3,20}" style="text-transform:uppercase">
        <label>Жеңілдік, %</label><input name="discount_percent" type="number" min="1" max="90" required>
        <label>Ең аз сома, ₸</label><input name="min_total" type="number" min="0" value="0"><button class="btn block" style="margin-top:14px">Қосу</button></form></div>`;
      $('#cf').onsubmit = async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target));
        try { await api('/api/coupons', { method: 'POST', body: { code: f.code.toUpperCase(), discount_percent: Number(f.discount_percent), min_total: Number(f.min_total || 0) } }); toast('Промокод қосылды ✓', 'ok'); show(); } catch (err) { fail(err); }
      };
      $$('[data-del]').forEach((b) => { b.onclick = async () => { try { await api(`/api/coupons/${b.dataset.del}`, { method: 'DELETE' }); show(); } catch (e) { fail(e); } }; });
    }
  };

  function productForm(p) {
    const f = $('#pform');
    const v = (k, d = '') => esc(p?.[k] ?? d);
    f.innerHTML = `<h2 style="margin-top:0">${p ? 'Тауарды өзгерту' : 'Жаңа тауар'}</h2>
      <label>Атауы *</label><input name="name" value="${v('name')}" required minlength="2">
      <div class="row"><div><label>Баға, ₸ *</label><input name="price" type="number" step="0.01" min="0.01" value="${v('price')}" required></div>
        <div><label>Ескі баға</label><input name="old_price" type="number" step="0.01" min="0" value="${v('old_price')}"></div></div>
      <div class="row"><div><label>Қойма</label><input name="stock" type="number" min="0" value="${v('stock', 0)}"></div>
        <div><label>SKU * (AA-001)</label><input name="sku" value="${v('sku')}" pattern="[A-Z]{2}-[0-9]{3,}" required></div></div>
      <div class="row"><div><label>Санат *</label><select name="category_id">${categories.map((c) => `<option value="${c.id}" ${p?.category_id === c.id ? 'selected' : ''}>${esc(c.icon || '')} ${esc(c.name)}</option>`).join('')}</select></div>
        <div><label>Бренд</label><input name="brand" value="${v('brand')}"></div>
        <div><label>Emoji</label><input name="emoji" value="${v('emoji')}" maxlength="8"></div></div>
      <label>Сипаттама</label><textarea name="description" rows="3">${v('description')}</textarea>
      <label class="check"><input type="checkbox" name="is_active" ${!p || p.is_active ? 'checked' : ''}> Сатылымда</label>
      <div id="perr"></div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:10px"><button type="button" class="btn ghost" id="cancel">Болдырмау</button><button class="btn" value="ok">Сақтау</button></div>`;
    $('#cancel').onclick = () => $('#dlg').close();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f));
      const body = { name: d.name, price: Number(d.price), stock: Number(d.stock || 0), sku: d.sku, category_id: Number(d.category_id), is_active: !!d.is_active };
      if (d.old_price) body.old_price = Number(d.old_price);
      ['brand', 'emoji', 'description'].forEach((k) => { if (d[k]) body[k] = d[k]; });
      try {
        await api(p ? `/api/products/${p.id}` : '/api/products', { method: p ? 'PUT' : 'POST', body });
        $('#dlg').close(); toast('Сақталды ✓', 'ok'); show();
      } catch (err) { $('#perr').innerHTML = `<div class="alert err">${esc(err.message)}</div>`; }
    };
    $('#dlg').showModal();
  }
  show();
})();
