(async () => {
  const { $, esc, api, store, toast, money, applyCurrency } = Shop;
  const root = $('#root');
  const u = store.user;
  if (!u) { root.innerHTML = `<div class="empty panel"><div class="big">🔒</div><h2>Себетті көру үшін кіріңіз</h2><a class="btn" href="/login?next=/cart">Кіру</a></div>`; return; }
  if (!u.customer_id) { root.innerHTML = `<div class="empty panel"><div class="big">⚙️</div><h2>Admin аккаунтында себет жоқ</h2><p>Тапсырыс беру үшін User ретінде кіріңіз.</p><a class="btn" href="/admin">Басқару панелі</a></div>`; return; }

  const base = `/api/customers/${u.customer_id}/cart`;
  let cart, coupon = null, profile = {};
  try { profile = await api(`/api/customers/${u.customer_id}`); } catch { /* ignore */ }

  async function load() {
    cart = await api(base);
    if (coupon) { // себет өзгергенде купонды қайта тексереміз
      try { coupon = await api(`/api/coupons/check?code=${encodeURIComponent(coupon.code)}&total=${cart.total}`); }
      catch (e) { toast(e.message, 'err'); coupon = null; }
    }
    render();
  }

  function render() {
    if (!cart.items.length) {
      root.innerHTML = `<div class="empty panel"><div class="big">🛒</div><h2>Себет бос</h2><p>Каталогтан ұнаған тауарды қосыңыз.</p><a class="btn" href="/">Каталогқа өту</a></div>`;
      Shop.refreshCartCount(); return;
    }
    const discount = coupon ? coupon.discount : 0;
    root.innerHTML = `<h1>Себет</h1>
    <div class="cart-grid">
      <div class="panel">${cart.items.map((i) => `
        <div class="line" data-id="${i.product_id}">
          <div class="thumb">${esc(i.emoji || '🛍️')}</div>
          <div><a href="/products/${i.product_id}"><b>${esc(i.name)}</b></a><br><small class="muted"><span data-kzt="${i.price}">${money(i.price)}</span> / дана · қоймада ${i.stock}</small></div>
          <div class="qty"><button data-d="-1" aria-label="Азайту">−</button><input value="${i.quantity}" data-q aria-label="Саны"><button data-d="1" aria-label="Көбейту">+</button></div>
          <b data-kzt="${i.subtotal}">${money(i.subtotal)}</b>
          <button class="x" data-rm aria-label="Алып тастау" title="Алып тастау">✕</button>
        </div>`).join('')}</div>
      <aside class="panel">
        <h2 style="margin-top:0">Тапсырыс</h2>
        <div class="sum"><span>Тауарлар (${cart.items.reduce((s, i) => s + i.quantity, 0)})</span><span data-kzt="${cart.total}">${money(cart.total)}</span></div>
        ${coupon ? `<div class="sum" style="color:var(--brand)"><span>Промокод ${esc(coupon.code)} (−${coupon.discount_percent}%)</span><span>−<span data-kzt="${discount}">${money(discount)}</span></span></div>` : ''}
        <div class="sum"><span>Жеткізу</span><span>Тегін</span></div>
        <div class="sum total"><span>Жиыны</span><span data-kzt="${cart.total - discount}">${money(cart.total - discount)}</span></div>
        <label for="coupon">Промокод</label>
        <div class="row" style="flex-wrap:nowrap"><input id="coupon" placeholder="WELCOME10" value="${esc(coupon?.code || '')}" style="text-transform:uppercase"><button class="btn ghost small" id="apply" style="flex:0 0 auto">Қолдану</button></div>
        <label for="address">Жеткізу мекенжайы *</label>
        <textarea id="address" rows="2" placeholder="Қала, көше, үй, пәтер">${esc(profile.address || '')}</textarea>
        <label>Төлем әдісі</label>
        <div class="pay"><label><input type="radio" name="pay" value="cash" checked> 💵 Қолма-қол</label><label><input type="radio" name="pay" value="card"> 💳 Карта</label></div>
        <button class="btn block" id="order" style="margin-top:16px">Тапсырыс беру</button>
        <p class="muted" style="font-size:.8rem;margin-bottom:0">Төлем оқу мақсатында имитацияланған — нақты ақша алынбайды.</p>
      </aside>
    </div>`;
    applyCurrency();
    root.querySelectorAll('.line').forEach((line) => {
      const pid = line.dataset.id;
      const set = async (qty) => {
        try {
          if (qty < 1) await api(`${base}/items/${pid}`, { method: 'DELETE' });
          else await api(`${base}/items/${pid}`, { method: 'PATCH', body: { quantity: qty } });
          await load();
        } catch (e) { toast(e.message, 'err'); load(); }
      };
      const input = line.querySelector('[data-q]');
      line.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => set(Number(input.value) + Number(b.dataset.d)); });
      input.onchange = () => set(Number(input.value) || 1);
      line.querySelector('[data-rm]').onclick = () => set(0);
    });
    $('#apply').onclick = async () => {
      const code = $('#coupon').value.trim();
      if (!code) { coupon = null; return render(); }
      try { coupon = await api(`/api/coupons/check?code=${encodeURIComponent(code)}&total=${cart.total}`); toast('Промокод қолданылды ✓', 'ok'); render(); }
      catch (e) { coupon = null; toast(e.message, 'err'); }
    };
    $('#order').onclick = async (ev) => {
      const address = $('#address').value.trim();
      if (address.length < 5) { toast('Жеткізу мекенжайын толтырыңыз', 'err'); $('#address').focus(); return; }
      ev.target.disabled = true;
      try {
        const o = await api('/api/orders', { method: 'POST', body: { address, payment_method: root.querySelector('[name=pay]:checked').value, ...(coupon ? { coupon_code: coupon.code } : {}) } });
        location.href = '/orders?new=' + o.id;
      } catch (e) { toast(e.message, 'err'); ev.target.disabled = false; }
    };
    Shop.refreshCartCount();
  }
  load().catch((e) => { root.innerHTML = `<div class="alert err">${esc(e.message)}</div>`; });
})();
