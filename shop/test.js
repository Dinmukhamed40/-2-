// Автотест: npm test  (уақытша ДҚ + сыртқы API-дің жергілікті mock-сервері)
process.env.NODE_ENV = 'test';
process.env.DB_FILE = ':memory:';
process.env.ADMIN_EMAIL = 'admin@shop.kz';
process.env.ADMIN_PASSWORD = 'Admin123!';
process.env.EXTERNAL_TIMEOUT_MS = '1500';

const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');

// ---- сыртқы валюта API-нің mock-ы (нақты интернетке тәуелсіз тест) ----
let mockMode = 'ok';
const mock = http.createServer((req, res) => {
  if (mockMode === 'hang') return; // жауап бермейді -> timeout
  if (mockMode === 'error') { res.statusCode = 500; return res.end('boom'); }
  const base = req.url.split('/').pop();
  if (base === 'XXX') {
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ result: 'error', 'error-type': 'unsupported-code' }));
  }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({
    result: 'success', base_code: base, time_last_update_utc: 'Wed, 25 Nov 2026 00:00:00 +0000',
    rates: { KZT: 1, USD: 0.002, EUR: 0.0018, RUB: 0.15 }
  }));
});

mock.listen(0, () => {
  process.env.EXTERNAL_RATES_URL = `http://localhost:${mock.address().port}/v6/latest`;
  const app = require('./src/server');
  const { clearCache } = require('./src/services/rates');
  const server = app.listen(0, () => run());
  async function run() {
    const base = `http://localhost:${server.address().port}`;
    const call = async (method, url, body, token, extraHeaders = {}) => {
      const headers = { 'Content-Type': 'application/json', ...extraHeaders };
      if (token) headers.Authorization = `Bearer ${token}`;
      const r = await fetch(base + url, { method, headers, body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined });
      const text = await r.text();
      let json; try { json = JSON.parse(text); } catch { json = null; }
      return { status: r.status, json, text, type: r.headers.get('content-type'), headers: r.headers };
    };
    const ok = (name) => console.log('✓', name);
    try {
      // ================= AUTH =================
      let r = await call('POST', '/auth/register', { email: 'bad', password: '123' });
      assert.equal(r.status, 400); assert.ok(r.json.error.details.length >= 3); ok('register: validation -> 400');

      const newUser = { email: 'Student@Example.com', password: 'Passw0rd123', full_name: 'Айдар Нұрланұлы' };
      r = await call('POST', '/auth/register', newUser);
      assert.equal(r.status, 201); assert.equal(r.json.role, 'user'); assert.ok(!('password_hash' in r.json));
      assert.equal(r.json.email, 'student@example.com'); ok('register -> 201, role=user, hash жасырылған');

      r = await call('POST', '/auth/register', { ...newUser, email: 'student@example.com' });
      assert.equal(r.status, 409); ok('register: duplicate email -> 409');

      r = await call('POST', '/auth/register', { ...newUser, email: 'x@example.com', role: 'admin' });
      assert.equal(r.status, 201); assert.equal(r.json.role, 'user'); ok('register: role=admin жіберу еленбейді');

      // құпиясөз шынымен хэштелген
      const db = require('./src/db');
      const row = db.prepare("SELECT password_hash FROM users WHERE email='student@example.com'").get();
      assert.match(row.password_hash, /^\$2[aby]\$/); assert.notEqual(row.password_hash, newUser.password);
      ok('құпиясөз bcrypt хэші ретінде сақталған');

      r = await call('POST', '/auth/login', { email: 'student@example.com', password: 'wrong' });
      assert.equal(r.status, 401); assert.match(r.headers.get('www-authenticate'), /Bearer/); ok('login: қате құпиясөз -> 401');
      r = await call('POST', '/auth/login', { email: 'nobody@example.com', password: 'Passw0rd123' });
      assert.equal(r.status, 401); ok('login: бар емес email -> 401');
      r = await call('POST', '/auth/login', {});
      assert.equal(r.status, 400); ok('login: бос body -> 400');

      r = await call('POST', '/auth/login', { email: 'ADMIN@shop.kz', password: 'Admin123!' });
      assert.equal(r.status, 200); const admin = r.json.token; assert.equal(r.json.user.role, 'admin'); ok('login admin -> JWT');
      r = await call('POST', '/auth/login', { email: 'student@example.com', password: 'Passw0rd123' });
      assert.equal(r.status, 200); const user = r.json.token; const userInfo = r.json.user; ok('login user -> JWT');
      r = await call('POST', '/auth/login', { email: 'x@example.com', password: 'Passw0rd123' });
      const user2 = r.json.token; const user2Info = r.json.user;

      // ================= 401 =================
      r = await call('GET', '/auth/me');
      assert.equal(r.status, 401); ok('токенсіз -> 401');
      r = await call('GET', '/auth/me', null, 'abc.def.ghi');
      assert.equal(r.status, 401); ok('жарамсыз токен -> 401');
      const expired = jwt.sign({ sub: '1', role: 'admin' }, require('./src/config').jwtSecret, { expiresIn: -10 });
      r = await call('GET', '/auth/me', null, expired);
      assert.equal(r.status, 401); assert.match(r.json.error.message, /мерзімі/); ok('мерзімі өткен токен -> 401');
      const forged = jwt.sign({ sub: '1', role: 'admin' }, 'wrong-secret');
      r = await call('GET', '/api/users', null, forged);
      assert.equal(r.status, 401); ok('басқа кілтпен қол қойылған токен -> 401');
      r = await call('GET', '/auth/me', null, user);
      assert.equal(r.status, 200); assert.equal(r.json.email, 'student@example.com'); ok('GET /auth/me -> 200');

      // ================= RBAC =================
      r = await call('GET', '/api/users', null, user);
      assert.equal(r.status, 403); ok('user: GET /api/users -> 403');
      r = await call('GET', '/api/users', null, admin);
      assert.equal(r.status, 200); assert.ok(r.json.length >= 3); assert.ok(!('password_hash' in r.json[0])); ok('admin: GET /api/users -> 200');

      const good = { name: 'Наушник', price: 15000, stock: 5, sku: 'EL-010', category_id: 1 };
      r = await call('POST', '/api/products', good);
      assert.equal(r.status, 401); ok('POST /api/products токенсіз -> 401');
      r = await call('POST', '/api/products', good, user);
      assert.equal(r.status, 403); ok('user: POST /api/products -> 403');
      r = await call('POST', '/api/products', good, admin);
      assert.equal(r.status, 201); const pid = r.json.id; ok('admin: POST /api/products -> 201');
      r = await call('POST', '/api/products', { price: 'abc', sku: 'x' }, admin);
      assert.equal(r.status, 400); assert.ok(r.json.error.details.length >= 3); ok('validation -> 400');
      r = await call('POST', '/api/products', good, admin);
      assert.equal(r.status, 409); ok('duplicate sku -> 409');
      r = await call('PUT', `/api/products/${pid}`, { ...good, price: 16000 }, user);
      assert.equal(r.status, 403); ok('user: PUT product -> 403');
      r = await call('PUT', `/api/products/${pid}`, { ...good, price: 16000 }, admin);
      assert.equal(r.status, 200); assert.equal(r.json.price, 16000); ok('admin: PUT -> 200');
      r = await call('DELETE', `/api/products/${pid}`, null, user);
      assert.equal(r.status, 403); ok('user: DELETE product -> 403');
      r = await call('POST', '/api/categories', { name: 'Спорт' }, user);
      assert.equal(r.status, 403); ok('user: POST category -> 403');

      r = await call('GET', '/api/products');
      assert.equal(r.status, 200); assert.ok(r.json.length >= 4); ok('GET /api/products ашық -> 200');
      r = await call('GET', '/api/products/1?format=xml');
      assert.match(r.type, /xml/); ok('XML response');
      r = await call('GET', '/api/products/999');
      assert.equal(r.status, 404); ok('GET unknown id -> 404');
      r = await call('GET', '/api/nothing', null, admin);
      assert.equal(r.status, 404); ok('белгісіз маршрут -> 404');

      // өз ресурстары / басқаның ресурсы
      r = await call('GET', '/api/customers', null, user);
      assert.equal(r.status, 403); ok('user: GET /api/customers -> 403');
      r = await call('GET', `/api/customers/${userInfo.customer_id}/cart`, null, user);
      assert.equal(r.status, 200); ok('user: өз себеті -> 200');
      r = await call('GET', `/api/customers/${user2Info.customer_id}/cart`, null, user);
      assert.equal(r.status, 403); ok('user: басқа адамның себеті -> 403');
      r = await call('GET', `/api/customers/${user2Info.customer_id}/cart`, null, admin);
      assert.equal(r.status, 200); ok('admin: кез келген себет -> 200');
      r = await call('POST', `/api/customers/${userInfo.customer_id}/cart/items`, { product_id: 1, quantity: 2 }, user);
      assert.equal(r.status, 201); ok('user: өз себетіне тауар қосу');
      r = await call('POST', `/api/customers/${userInfo.customer_id}/cart/items`, { product_id: 1, quantity: 9999 }, user);
      assert.equal(r.status, 409); ok('cart: қоймада жеткіліксіз -> 409');
      r = await call('POST', `/api/customers/${user2Info.customer_id}/cart/items`, { product_id: 1, quantity: 1 }, user);
      assert.equal(r.status, 403); ok('user: басқаның себетіне қосу -> 403');

      // ================= ORDERS =================
      r = await call('POST', '/api/orders', { customer_id: user2Info.customer_id }, user);
      assert.equal(r.status, 403); ok('user: басқа атынан тапсырыс -> 403');
      r = await call('POST', '/api/orders', null, user);
      assert.equal(r.status, 201); assert.equal(r.json.total, 299980); assert.equal(r.json.customer_id, userInfo.customer_id);
      const oid = r.json.id; ok('user: тапсырыс жасау (customer_id токеннен)');
      r = await call('POST', '/api/orders', null, user);
      assert.equal(r.status, 409); ok('бос себет -> 409');

      r = await call('GET', '/api/orders', null, user);
      assert.equal(r.json.length, 1); ok('user: тек өз тапсырыстарын көреді');
      r = await call('GET', '/api/orders', null, user2);
      assert.equal(r.json.length, 0); ok('user2: басқаның тапсырысы көрінбейді');
      r = await call('GET', `/api/orders/${oid}`, null, user2);
      assert.equal(r.status, 403); ok('user2: басқаның тапсырысы -> 403');
      r = await call('GET', '/api/orders', null, admin);
      assert.equal(r.json.length, 1); ok('admin: барлық тапсырыс');

      r = await call('PATCH', `/api/orders/${oid}/status`, { status: 'paid' }, user);
      assert.equal(r.status, 403); ok('user: статусты "paid" ету -> 403');
      r = await call('PATCH', `/api/orders/${oid}/status`, { status: 'paid' }, admin);
      assert.equal(r.json.status, 'paid'); ok('admin: статус -> paid');
      r = await call('PATCH', `/api/orders/${oid}/status`, { status: 'weird' }, admin);
      assert.equal(r.status, 400); ok('bad status -> 400');
      r = await call('PATCH', `/api/orders/${oid}/status`, { status: 'cancelled' }, user);
      assert.equal(r.status, 409); ok('user: paid тапсырысты болдырмау -> 409');
      r = await call('DELETE', '/api/products/1', null, admin);
      assert.equal(r.status, 409); ok('тапсырыстағы тауарды жою -> 409');

      // user өз new-тапсырысынан бас тартады -> қоймаға қайтады
      const stockBefore = (await call('GET', '/api/products/2')).json.stock;
      await call('POST', `/api/customers/${userInfo.customer_id}/cart/items`, { product_id: 2, quantity: 3 }, user);
      r = await call('POST', '/api/orders', null, user); const oid2 = r.json.id;
      assert.equal((await call('GET', '/api/products/2')).json.stock, stockBefore - 3);
      r = await call('PATCH', `/api/orders/${oid2}/status`, { status: 'cancelled' }, user);
      assert.equal(r.status, 200); assert.equal(r.json.status, 'cancelled');
      assert.equal((await call('GET', '/api/products/2')).json.stock, stockBefore);
      ok('user: өз тапсырысын болдырмау, қойма қалпына келді');

      // ================= РӨЛ ТАҒАЙЫНДАУ =================
      r = await call('PATCH', `/api/users/${user2Info.id}/role`, { role: 'admin' }, user);
      assert.equal(r.status, 403); ok('user: рөл тағайындау -> 403');
      r = await call('PATCH', `/api/users/${user2Info.id}/role`, { role: 'superman' }, admin);
      assert.equal(r.status, 400); ok('рөл: жарамсыз мән -> 400');
      r = await call('PATCH', `/api/users/${user2Info.id}/role`, { role: 'admin' }, admin);
      assert.equal(r.status, 200); assert.equal(r.json.role, 'admin'); ok('admin: рөл тағайындау');
      r = await call('GET', '/api/users', null, user2); // токен бұрынғы, бірақ рөл ДҚ-дан оқылады
      assert.equal(r.status, 200); ok('рөл өзгерісі токенді қайта шығармай-ақ күшіне енеді');
      r = await call('PATCH', `/api/users/${user2Info.id}/role`, { role: 'user' }, admin);
      assert.equal(r.status, 200);
      r = await call('PATCH', '/api/users/1/role', { role: 'user' }, admin);
      assert.equal(r.status, 409); ok('admin өз рөлін өзгерте алмайды -> 409');
      r = await call('PATCH', '/api/users/9999/role', { role: 'user' }, admin);
      assert.equal(r.status, 404); ok('рөл: бар емес user -> 404');

      // ================= СЫРТҚЫ API =================
      r = await call('GET', '/api/external/products/1/price');
      assert.equal(r.status, 401); ok('external: баға аудару токенсіз -> 401');
      r = await call('GET', '/api/external/rates?symbols=USD');
      assert.equal(r.status, 200); ok('external: /rates ашық (каталогтағы валюта ауыстырғыш үшін)');
      r = await call('GET', '/api/external/rates?base=KZT&symbols=USD,EUR', null, user);
      assert.equal(r.status, 200); assert.deepEqual(Object.keys(r.json.rates), ['USD', 'EUR']);
      assert.equal(r.json.rates.USD, 0.002); ok('external: /rates -> 200');
      r = await call('GET', '/api/external/products/1/price?currencies=USD', null, user);
      assert.equal(r.status, 200); assert.equal(r.json.converted.USD, 299.98); assert.equal(r.json.currency, 'KZT');
      ok('external: баға аудару (149990 KZT * 0.002 = 299.98 USD)');
      r = await call('GET', '/api/external/products/999/price', null, user);
      assert.equal(r.status, 404); ok('external: бар емес тауар -> 404');
      r = await call('GET', '/api/external/rates?symbols=US1', null, user);
      assert.equal(r.status, 400); ok('external: жарамсыз код -> 400');
      r = await call('GET', '/api/external/rates?symbols=ZZZ', null, user);
      assert.equal(r.status, 400); ok('external: белгісіз валюта -> 400');
      r = await call('GET', '/api/external/rates?base=XXX', null, user);
      assert.equal(r.status, 400); ok('external: сыртқы сервис "unsupported-code" -> 400');

      clearCache(); mockMode = 'error';
      r = await call('GET', '/api/external/rates', null, user);
      assert.equal(r.status, 502); ok('external: сыртқы сервис 500 қайтарды -> 502');
      clearCache(); mockMode = 'hang';
      r = await call('GET', '/api/external/rates', null, user);
      assert.equal(r.status, 503); ok('external: сыртқы сервис жауап бермейді (timeout) -> 503');
      mockMode = 'ok'; clearCache();
      mock.close(); mock.closeAllConnections?.();
      r = await call('GET', '/api/external/rates', null, user);
      assert.equal(r.status, 503); ok('external: сервис өшірулі (connection refused) -> 503');

      // ================= ЖАҢА МҮМКІНДІКТЕР: каталог, пікір, қалаулы, купон, статистика =================
      r = await call('GET', '/api/products?q=смарт');
      assert.ok(r.json.length >= 2 && r.json.every((p) => /смарт/i.test(p.name + p.description))); ok('іздеу ?q=');
      r = await call('GET', '/api/products?category_id=2&sort=price_desc');
      assert.ok(r.json.length >= 3); assert.ok(r.json[0].price >= r.json[1].price); ok('санат сүзгісі + сұрыптау');
      r = await call('GET', '/api/products?min_price=10000&max_price=20000&in_stock=1');
      assert.ok(r.json.length > 0 && r.json.every((p) => p.price >= 10000 && p.price <= 20000 && p.stock > 0)); ok('баға диапазоны + in_stock');
      r = await call('GET', '/api/products?page=2&limit=5');
      assert.equal(r.json.length, 5); assert.ok(Number(r.headers.get('x-total-count')) >= 25); ok('пагинация + X-Total-Count');
      r = await call('GET', '/api/products?sort=hack');
      assert.equal(r.status, 400); ok('жарамсыз sort -> 400');

      r = await call('POST', '/api/products/3/reviews', { rating: 5, comment: 'Өте жақсы' });
      assert.equal(r.status, 401); ok('пікір: токенсіз -> 401');
      r = await call('POST', '/api/products/3/reviews', { rating: 9 }, user);
      assert.equal(r.status, 400); ok('пікір: рейтинг 9 -> 400');
      r = await call('POST', '/api/products/3/reviews', { rating: 5, comment: 'Өте жақсы' }, user);
      assert.equal(r.status, 201); const rvId = r.json.id; ok('пікір қалдыру -> 201');
      r = await call('POST', '/api/products/3/reviews', { rating: 4 }, user);
      assert.equal(r.status, 409); ok('пікір: қайталау -> 409');
      r = await call('GET', '/api/products/3/reviews');
      assert.equal(r.json.count, 1); assert.equal(r.json.average, 5); ok('пікірлер тізімі + орташа рейтинг');
      r = await call('GET', '/api/products/3');
      assert.equal(r.json.avg_rating, 5); assert.equal(r.json.reviews_count, 1); ok('тауарда avg_rating/reviews_count');
      r = await call('DELETE', `/api/reviews/${rvId}`, null, user2);
      assert.equal(r.status, 403); ok('басқаның пікірін жою -> 403');
      r = await call('DELETE', `/api/reviews/${rvId}`, null, user);
      assert.equal(r.status, 200); ok('өз пікірін жою -> 200');

      r = await call('GET', '/api/wishlist');
      assert.equal(r.status, 401); ok('wishlist: токенсіз -> 401');
      r = await call('POST', '/api/wishlist', { product_id: 5 }, user);
      assert.equal(r.status, 201);
      r = await call('GET', '/api/wishlist', null, user);
      assert.equal(r.json.length, 1); assert.equal(r.json[0].id, 5);
      r = await call('GET', '/api/wishlist', null, user2);
      assert.equal(r.json.length, 0); ok('wishlist: қосу, өз тізімі ғана көрінеді');
      r = await call('DELETE', '/api/wishlist/5', null, user);
      assert.equal(r.status, 200);
      r = await call('DELETE', '/api/wishlist/5', null, user);
      assert.equal(r.status, 404); ok('wishlist: алып тастау / қайта -> 404');

      const cid = userInfo.customer_id;
      r = await call('PUT', `/api/customers/${cid}`, { full_name: 'Айдар Н.', phone: '+77001234567', address: 'Алматы, Абай 1' }, user);
      assert.equal(r.status, 200); assert.equal(r.json.address, 'Алматы, Абай 1'); ok('профильді жаңарту (өзі)');
      r = await call('PUT', `/api/customers/${user2Info.customer_id}`, { full_name: 'Хакер' }, user);
      assert.equal(r.status, 403); ok('басқаның профилін жаңарту -> 403');

      await call('POST', `/api/customers/${cid}/cart/items`, { product_id: 5, quantity: 1 }, user);
      r = await call('PATCH', `/api/customers/${cid}/cart/items/5`, { quantity: 3 }, user);
      assert.equal(r.status, 200); assert.equal(r.json.items[0].quantity, 3); ok('себет: санын өзгерту');
      r = await call('PATCH', `/api/customers/${cid}/cart/items/5`, { quantity: 9999 }, user);
      assert.equal(r.status, 409); ok('себет: санын өзгерту, қоймада жоқ -> 409');
      r = await call('PATCH', `/api/customers/${cid}/cart/items/77`, { quantity: 1 }, user);
      assert.equal(r.status, 404); ok('себет: бар емес жол -> 404');

      r = await call('GET', '/api/coupons/check?code=WELCOME10&total=100000', null, user);
      assert.equal(r.json.discount, 10000); assert.equal(r.json.total_after, 90000); ok('промокод WELCOME10 = -10%');
      r = await call('GET', '/api/coupons/check?code=SALE20&total=1000', null, user);
      assert.equal(r.status, 409); ok('промокод: ең аз сома -> 409');
      r = await call('GET', '/api/coupons/check?code=NOPE&total=1000', null, user);
      assert.equal(r.status, 404); ok('промокод: бар емес -> 404');
      r = await call('POST', '/api/coupons', { code: 'TEST15', discount_percent: 15 }, user);
      assert.equal(r.status, 403); ok('user: купон жасау -> 403');
      r = await call('POST', '/api/coupons', { code: 'TEST15', discount_percent: 15 }, admin);
      assert.equal(r.status, 201); const cpId = r.json.id;
      r = await call('POST', '/api/coupons', { code: 'bad code', discount_percent: 15 }, admin);
      assert.equal(r.status, 400);
      r = await call('DELETE', `/api/coupons/${cpId}`, null, admin);
      assert.equal(r.status, 200); ok('admin: купон жасау/жою');

      const priceOf5 = (await call('GET', '/api/products/5')).json.price; // 24990
      r = await call('POST', '/api/orders', { address: 'Алматы, Абай 1', payment_method: 'card', coupon_code: 'welcome10' }, user);
      assert.equal(r.status, 201);
      assert.equal(r.json.discount, Math.round(priceOf5 * 3 * 0.1)); assert.equal(r.json.total, priceOf5 * 3 - r.json.discount);
      assert.equal(r.json.payment_method, 'card'); assert.equal(r.json.address, 'Алматы, Абай 1'); assert.equal(r.json.coupon_code, 'WELCOME10');
      assert.equal(r.json.customer_name, 'Айдар Н.'); ok('checkout: мекенжай + карта + промокод, жеңілдік есептелді');
      await call('POST', `/api/customers/${cid}/cart/items`, { product_id: 5, quantity: 1 }, user);
      r = await call('POST', '/api/orders', { payment_method: 'bitcoin' }, user);
      assert.equal(r.status, 400); ok('checkout: жарамсыз төлем әдісі -> 400');
      r = await call('POST', '/api/orders', { coupon_code: 'SALE20' }, user);
      assert.equal(r.status, 409); ok('checkout: купонның ең аз сомасы -> 409');

      r = await call('GET', '/api/admin/stats', null, user);
      assert.equal(r.status, 403); ok('user: статистика -> 403');
      r = await call('GET', '/api/admin/stats', null, admin);
      assert.equal(r.status, 200); assert.ok(r.json.revenue > 0); assert.ok(r.json.top_products.length >= 1);
      assert.ok(r.json.low_stock.some((p) => p.stock <= 5)); ok('admin: статистика (түсім, топ тауарлар, аз қалған тауар)');
      r = await call('GET', '/api/orders?status=paid', null, admin);
      assert.ok(r.json.every((o) => o.status === 'paid')); ok('тапсырыстарды статус бойынша сүзу');
      r = await call('GET', '/api/products?all=1', null, admin);
      assert.equal(r.status, 200);

      // ================= 500 =================
      r = await call('GET', '/api/admin/simulate-error', null, user);
      assert.equal(r.status, 403);
      r = await call('GET', '/api/admin/simulate-error', null, admin);
      assert.equal(r.status, 500); assert.ok(!/Әдейі/.test(r.text)); ok('500: ішкі қате мәліметі клиентке жарияланбайды');

      r = await call('POST', '/api/products', '{bad', admin);
      assert.equal(r.status, 400); ok('жарамсыз JSON -> 400');

      // ================= HTML + docs =================
      for (const p of ['/', '/products/1']) {
        r = await call('GET', p); assert.equal(r.status, 200); assert.match(r.type, /html/);
      }
      ok('HTML беттер');
      r = await call('GET', '/products/999'); assert.equal(r.status, 404); ok('HTML 404 page');
      r = await call('GET', '/api-docs/'); assert.equal(r.status, 200); assert.match(r.text, /swagger/i); ok('GET /api-docs (Swagger UI)');
      r = await call('GET', '/api-docs.json'); assert.equal(r.json.openapi, '3.0.3'); ok('GET /api-docs.json');
      r = await call('GET', '/health'); assert.equal(r.json.status, 'ok'); ok('GET /health');
      for (const p of ['/cart', '/orders', '/login', '/register', '/profile', '/admin']) {
        r = await call('GET', p); assert.equal(r.status, 200); assert.match(r.type, /html/);
        assert.ok(!/Алия|aliya@/.test(r.text)); // қабықта жеке дерек жоқ
      }
      ok('қабық беттер (cart/orders/login/register/profile/admin) — дерексіз HTML');
      r = await call('GET', '/?q=смарт&sort=price_asc&page=1');
      assert.equal(r.status, 200); assert.match(r.text, /Смартфон/); assert.ok(!/Футболка/.test(r.text)); ok('каталог беті: кириллица іздеуі');
      r = await call('GET', '/?category=2&min_price=10000&in_stock=1');
      assert.equal(r.status, 200); assert.match(r.text, /Джинсы/); ok('каталог беті: санат + баға сүзгісі');
      r = await call('GET', '/?page=2'); assert.equal(r.status, 200); assert.match(r.text, /aria-current="page"/); ok('каталог беті: пагинация');
      r = await call('GET', '/?sort=hack'); assert.equal(r.status, 400); ok('каталог: жарамсыз sort -> 400');
      r = await call('GET', '/js/cart.js'); assert.equal(r.status, 200); ok('статикалық JS');

      console.log('\nБарлық тест өтті');
    } catch (e) { console.error('✗', e.stack); process.exitCode = 1; }
    server.close(); mock.close();
  }
});
