(async () => {
  const { $, esc, api, store, toast, money, applyCurrency, statusLabel } = Shop;
  const root = $('#root');
  const u = store.user;
  if (!u) { root.innerHTML = `<div class="empty panel"><div class="big">🔒</div><h2>Тапсырыстарды көру үшін кіріңіз</h2><a class="btn" href="/login?next=/orders">Кіру</a></div>`; return; }
  const isAdmin = u.role === 'admin';
  const flow = ['new', 'paid', 'shipped', 'delivered'];
  const justOrdered = new URLSearchParams(location.search).get('new');
  let filter = '';

  async function load() {
    const orders = await api('/api/orders' + (filter ? `?status=${filter}` : ''));
    root.innerHTML = `<h1>${isAdmin ? 'Барлық тапсырыстар' : 'Менің тапсырыстарым'}</h1>
      ${justOrdered ? `<div class="alert ok"><b>Тапсырыс #${esc(justOrdered)} қабылданды!</b> Рахмет, жақын арада хабарласамыз.</div>` : ''}
      ${isAdmin ? `<div class="toolbar"><label style="margin:0">Статус: <select id="f"><option value="">Барлығы</option>${Object.keys(statusLabel).map((s) => `<option value="${s}" ${s === filter ? 'selected' : ''}>${statusLabel[s]}</option>`).join('')}</select></label></div>` : ''}
      ${orders.map((o) => {
        const idx = flow.indexOf(o.status);
        return `<article class="panel order">
          <header><div><b>Тапсырыс #${o.id}</b> <span class="badge ${o.status}">${statusLabel[o.status]}</span><br>
            <small class="muted">${new Date(o.created_at.replace(' ', 'T') + 'Z').toLocaleString('ru-RU')}${isAdmin ? ` · ${esc(o.customer_name)} (${esc(o.customer_email)})` : ''}</small></div>
            <div style="text-align:right"><b style="font-size:1.2rem" data-kzt="${o.total}">${money(o.total)}</b>${o.discount ? `<br><small class="muted">жеңілдік: <span data-kzt="${o.discount}">${money(o.discount)}</span> (${esc(o.coupon_code)})</small>` : ''}</div></header>
          ${o.status !== 'cancelled' ? `<div class="steps" aria-label="Статус">${flow.map((s, i) => `<i class="${i <= idx ? 'on' : ''}" title="${statusLabel[s]}"></i>`).join('')}</div>` : ''}
          <div class="items-mini">${o.items.map((i) => `<span>${esc(i.emoji || '')} ${esc(i.name)} × ${i.quantity}</span>`).join('')}</div>
          <p class="muted" style="margin:10px 0 0;font-size:.88rem">📍 ${esc(o.address || 'Мекенжай көрсетілмеген')} · ${o.payment_method === 'card' ? '💳 Карта' : '💵 Қолма-қол'}</p>
          <div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            ${isAdmin && o.status !== 'cancelled' ? `<select data-st="${o.id}">${Object.keys(statusLabel).map((s) => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${statusLabel[s]}</option>`).join('')}</select>` : ''}
            ${!isAdmin && o.status === 'new' ? `<button class="btn danger small" data-cancel="${o.id}">Тапсырыстан бас тарту</button>` : ''}
          </div></article>`;
      }).join('') || `<div class="empty panel"><div class="big">📦</div><h2>Тапсырыс жоқ</h2><a class="btn" href="/">Сатып алуды бастау</a></div>`}`;
    applyCurrency();
    $('#f')?.addEventListener('change', (e) => { filter = e.target.value; load(); });
    root.querySelectorAll('[data-st]').forEach((s) => s.addEventListener('change', async () => {
      try { await api(`/api/orders/${s.dataset.st}/status`, { method: 'PATCH', body: { status: s.value } }); toast('Статус жаңартылды ✓', 'ok'); load(); }
      catch (e) { toast(e.message, 'err'); load(); }
    }));
    root.querySelectorAll('[data-cancel]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Тапсырыстан бас тарту керек пе?')) return;
      try { await api(`/api/orders/${b.dataset.cancel}/status`, { method: 'PATCH', body: { status: 'cancelled' } }); toast('Тапсырыс бас тартылды', 'ok'); load(); }
      catch (e) { toast(e.message, 'err'); }
    }));
  }
  load().catch((e) => { root.innerHTML = `<div class="alert err">${esc(e.message)}</div>`; });
})();
