(() => {
  const { $, esc, api, store, toast } = Shop;
  const root = $('#root');
  const isRegister = location.pathname === '/register';
  const next = new URLSearchParams(location.search).get('next');
  const dest = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
  if (store.token) { location.href = dest; return; }

  async function login(email, password) {
    const d = await api('/auth/login', { method: 'POST', body: { email, password } });
    store.set(d.token, d.user);
    toast('Қош келдіңіз! ✓', 'ok');
    setTimeout(() => { location.href = d.user.role === 'admin' && dest === '/' ? '/admin' : dest; }, 500);
  }

  root.innerHTML = `<div class="auth panel">
    <div class="tabs"><button class="${isRegister ? '' : 'on'}" onclick="location.href='/login${next ? '?next=' + encodeURIComponent(next) : ''}'">Кіру</button>
      <button class="${isRegister ? 'on' : ''}" onclick="location.href='/register${next ? '?next=' + encodeURIComponent(next) : ''}'">Тіркелу</button></div>
    <form id="f" novalidate>
      ${isRegister ? `<label for="full_name">Аты-жөні *</label><input id="full_name" name="full_name" autocomplete="name" required>` : ''}
      <label for="email">Email *</label><input id="email" name="email" type="email" autocomplete="email" required>
      <label for="password">Құпиясөз *</label><input id="password" name="password" type="password" autocomplete="${isRegister ? 'new-password' : 'current-password'}" required>
      ${isRegister ? `<small class="muted">Кемінде 8 таңба, әріп және сан қамтуы керек</small>
        <label for="phone">Телефон</label><input id="phone" name="phone" placeholder="+77001234567" autocomplete="tel">
        <label for="address">Мекенжай</label><input id="address" name="address" autocomplete="street-address">` : ''}
      <div id="err"></div>
      <button class="btn block" style="margin-top:18px">${isRegister ? 'Тіркелу' : 'Кіру'}</button>
    </form></div>`;

  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    $('#err').innerHTML = '';
    try {
      if (isRegister) {
        const body = { email: f.email, password: f.password, full_name: f.full_name };
        if (f.phone) body.phone = f.phone;
        if (f.address) body.address = f.address;
        await api('/auth/register', { method: 'POST', body });
        toast('Тіркелу сәтті ✓', 'ok');
      }
      await login(f.email, f.password);
    } catch (err) { $('#err').innerHTML = `<div class="alert err">${esc(err.message)}</div>`; }
  };
})();
