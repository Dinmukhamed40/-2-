(() => {
  const { $, esc, api, store, toast, requireLogin } = Shop;
  // саны
  const q = $('#q');
  const max = Number(q.max) || 1;
  $('#q-minus').onclick = () => { q.value = Math.max(1, Number(q.value) - 1); };
  $('#q-plus').onclick = () => { q.value = Math.min(max, Number(q.value) + 1); };
  q.onchange = () => { q.value = Math.min(max, Math.max(1, Number(q.value) || 1)); };

  // пікірлер
  const section = $('#reviews'), pid = section.dataset.product, root = $('#rev-root');
  const fmtDate = (s) => new Date(s.replace(' ', 'T') + 'Z').toLocaleDateString('ru-RU');

  async function load() {
    const d = await api(`/api/products/${pid}/reviews`);
    const u = store.user;
    const mine = u && d.reviews.some((r) => r.user_id === u.id);
    const bars = [5, 4, 3, 2, 1].map((n) => {
      const pct = d.count ? Math.round((d.distribution[n] / d.count) * 100) : 0;
      return `<div><span>${n} ★</span><div class="bar-bg"><div class="bar-fg" style="width:${pct}%"></div></div><span>${d.distribution[n]}</span></div>`;
    }).join('');
    root.innerHTML = `
      <div class="rev-summary">
        <div><div class="rev-score">${d.count ? d.average : '–'}</div><div class="stars">${Shop.stars(d.average)}</div><small class="muted">${d.count} пікір</small></div>
        <div class="bars">${bars}</div>
      </div>
      <div id="rev-form-slot" style="margin-top:20px"></div>
      <div id="rev-list">${d.reviews.map((r) => `
        <div class="review">
          <header><div><b>${esc(r.author)}</b> <span class="stars">${Shop.stars(r.rating)}</span></div>
            <small class="muted">${fmtDate(r.created_at)}${u && (u.id === r.user_id || u.role === 'admin') ? ` · <a href="#" data-del="${r.id}">жою</a>` : ''}</small></header>
          <p style="margin:6px 0 0">${esc(r.comment || '')}</p>
        </div>`).join('') || '<p class="muted">Әзірге пікір жоқ.</p>'}</div>`;
    const slot = $('#rev-form-slot');
    if (!u) slot.innerHTML = `<div class="alert">Пікір қалдыру үшін <a href="/login?next=${encodeURIComponent(location.pathname)}">жүйеге кіріңіз</a>.</div>`;
    else if (mine) slot.innerHTML = '<div class="alert ok">Сіз бұл тауарға пікір қалдырдыңыз. Рахмет!</div>';
    else {
      slot.innerHTML = `<form id="rev-form"><b>Пікір қалдыру</b>
        <div class="starpick" role="radiogroup" aria-label="Рейтинг">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="rating" id="s${n}" value="${n}" ${n === 5 ? 'checked' : ''}><label for="s${n}" title="${n}">★</label>`).join('')}</div>
        <textarea name="comment" rows="3" maxlength="1000" placeholder="Тауар туралы пікіріңіз…"></textarea>
        <button class="btn" style="margin-top:10px">Жариялау</button></form>`;
      $('#rev-form').onsubmit = async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        try {
          await api(`/api/products/${pid}/reviews`, { method: 'POST', body: { rating: Number(f.get('rating')), comment: f.get('comment') || undefined } });
          toast('Пікір жарияланды ✓', 'ok'); load();
        } catch (err) { toast(err.message, 'err'); }
      };
    }
    Shop.applyCurrency();
  }
  root.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-del]');
    if (!a) return;
    e.preventDefault();
    if (!confirm('Пікірді жою керек пе?')) return;
    try { await api(`/api/reviews/${a.dataset.del}`, { method: 'DELETE' }); toast('Пікір жойылды'); load(); }
    catch (err) { toast(err.message, 'err'); }
  });
  load().catch((e) => { root.textContent = e.message; });
})();
