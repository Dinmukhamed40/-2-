const express = require('express');
const db = require('../db');
const { HttpError, notFound } = require('../errors');
const { check, rules, parseId } = require('../validate');
const { respond } = require('../xml');
const { authenticate, optionalAuth, requireRole, assertOwnerOrAdmin } = require('../auth');
const { getProduct, listProducts } = require('../catalog');

const router = express.Router();
const adminOnly = [authenticate, requireRole('admin')];

// ---------- helpers ----------
const requireCategory = (id) => {
  if (!db.prepare('SELECT 1 FROM categories WHERE id = ?').get(id))
    throw new HttpError(400, 'Валидация қатесі', [{ field: 'category_id', message: 'Мұндай санат жоқ' }]);
};
const requireCustomer = (id) => {
  const c = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!c) throw notFound('Клиент');
  return c;
};
const getOrder = (id) => {
  const o = db.prepare(`SELECT o.*, c.full_name AS customer_name, c.email AS customer_email
                        FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.id = ?`).get(id);
  if (!o) return null;
  o.items = db.prepare(`SELECT oi.product_id, p.name, p.emoji, oi.quantity, oi.unit_price
                        FROM order_items oi JOIN products p ON p.id = oi.product_id
                        WHERE oi.order_id = ?`).all(id);
  return o;
};
const getCart = (customerId) => {
  const cart = db.prepare('SELECT * FROM carts WHERE customer_id = ?').get(customerId);
  const items = db.prepare(`SELECT ci.product_id, p.name, p.emoji, p.price, p.stock, ci.quantity, p.price * ci.quantity AS subtotal
                            FROM cart_items ci JOIN products p ON p.id = ci.product_id
                            WHERE ci.cart_id = ? ORDER BY p.name`).all(cart.id);
  return { id: cart.id, customer_id: customerId, items, total: items.reduce((s, i) => s + i.subtotal, 0) };
};
const productValues = (b) => [b.name.trim(), b.description ?? null, b.price, b.stock ?? 0, b.sku, b.image_url ?? null,
  b.is_active === false ? 0 : 1, b.category_id, b.brand ?? null, b.old_price ?? null, b.emoji ?? null];

// купонды тексеру: жарамды болса { coupon, discount } қайтарады
function applyCoupon(code, total) {
  const c = db.prepare('SELECT * FROM coupons WHERE code = ?').get(String(code).trim().toUpperCase());
  if (!c) throw notFound('Промокод');
  if (!c.is_active) throw new HttpError(409, 'Промокод белсенді емес');
  if (total < c.min_total) throw new HttpError(409, `Промокод тапсырыс сомасы кемінде ${c.min_total} ₸ болғанда жұмыс істейді`);
  return { coupon: c, discount: Math.round((total * c.discount_percent) / 100) };
}

// ================= PRODUCTS (толық CRUD + іздеу/сүзгі/сұрыптау/пагинация) =================
// GET /api/products?q=&category_id=&min_price=&max_price=&in_stock=1&sort=price_asc&page=1&limit=12&format=xml
// page/limit берілсе — бөліп қайтарады, жалпы саны X-Total-Count тақырыбында
router.get('/products', optionalAuth, (req, res) => {
  const paginate = req.query.page !== undefined || req.query.limit !== undefined;
  const { rows, total, page, limit } = listProducts({
    ...req.query, paginate,
    includeInactive: req.query.all === '1' && req.user?.role === 'admin'
  });
  res.set('X-Total-Count', String(total));
  if (paginate) res.set('X-Page', String(page)).set('X-Per-Page', String(limit));
  respond(req, res, rows, 'products', 'product');
});

router.get('/products/:id', (req, res) => {
  const p = getProduct(parseId(req.params.id));
  if (!p) throw notFound('Тауар');
  respond(req, res, p, 'product');
});

router.post('/products', ...adminOnly, (req, res) => {
  check(req.body, rules.product);
  requireCategory(req.body.category_id);
  const info = db.prepare(`INSERT INTO products (name, description, price, stock, sku, image_url, is_active, category_id, brand, old_price, emoji)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(...productValues(req.body));
  res.status(201).location(`/api/products/${info.lastInsertRowid}`).json(getProduct(info.lastInsertRowid));
});

router.put('/products/:id', ...adminOnly, (req, res) => {
  const id = parseId(req.params.id);
  if (!getProduct(id)) throw notFound('Тауар');
  check(req.body, rules.product);
  requireCategory(req.body.category_id);
  db.prepare(`UPDATE products SET name=?, description=?, price=?, stock=?, sku=?, image_url=?, is_active=?, category_id=?,
    brand=?, old_price=?, emoji=? WHERE id=?`).run(...productValues(req.body), id);
  res.json(getProduct(id));
});

router.delete('/products/:id', ...adminOnly, (req, res) => {
  const id = parseId(req.params.id);
  if (!getProduct(id)) throw notFound('Тауар');
  db.prepare('DELETE FROM products WHERE id = ?').run(id); // тапсырыста болса -> 409
  res.json({ message: 'Тауар жойылды', id });
});

// ================= REVIEWS =================
router.get('/products/:id/reviews', (req, res) => {
  const id = parseId(req.params.id);
  if (!getProduct(id)) throw notFound('Тауар');
  const reviews = db.prepare(`SELECT r.id, r.product_id, r.user_id, r.rating, r.comment, r.created_at,
      COALESCE(c.full_name, substr(u.email, 1, instr(u.email, '@') - 1)) AS author
    FROM reviews r JOIN users u ON u.id = r.user_id LEFT JOIN customers c ON c.id = u.customer_id
    WHERE r.product_id = ? ORDER BY r.id DESC`).all(id);
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  reviews.forEach((r) => { distribution[r.rating]++; });
  const avg = reviews.length ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10 : null;
  res.json({ product_id: id, average: avg, count: reviews.length, distribution, reviews });
});

router.post('/products/:id/reviews', authenticate, (req, res) => {
  const id = parseId(req.params.id);
  if (!getProduct(id)) throw notFound('Тауар');
  check(req.body, rules.review);
  if (req.body.rating > 5) throw new HttpError(400, 'Валидация қатесі', [{ field: 'rating', message: '"rating" 1-ден 5-ке дейін болуы керек' }]);
  if (db.prepare('SELECT 1 FROM reviews WHERE product_id = ? AND user_id = ?').get(id, req.user.id))
    throw new HttpError(409, 'Сіз бұл тауарға пікір қалдырғансыз');
  const info = db.prepare('INSERT INTO reviews (product_id, user_id, rating, comment) VALUES (?,?,?,?)')
    .run(id, req.user.id, req.body.rating, req.body.comment?.trim() || null);
  res.status(201).json(db.prepare('SELECT * FROM reviews WHERE id = ?').get(info.lastInsertRowid));
});

router.delete('/reviews/:id', authenticate, (req, res) => {
  const id = parseId(req.params.id);
  const r = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  if (!r) throw notFound('Пікір');
  if (req.user.role !== 'admin' && r.user_id !== req.user.id) throw new HttpError(403, 'Рұқсат жоқ: бұл басқа пайдаланушының пікірі');
  db.prepare('DELETE FROM reviews WHERE id = ?').run(id);
  res.json({ message: 'Пікір жойылды', id });
});

// ================= WISHLIST (өз тізімі) =================
router.get('/wishlist', authenticate, (req, res) => {
  const ids = db.prepare('SELECT product_id FROM wishlist WHERE user_id = ? ORDER BY rowid DESC').all(req.user.id);
  res.json(ids.map((w) => getProduct(w.product_id)).filter(Boolean));
});
router.post('/wishlist', authenticate, (req, res) => {
  check(req.body, { product_id: { required: true, type: 'integer', min: 1 } });
  if (!getProduct(req.body.product_id)) throw notFound('Тауар');
  db.prepare('INSERT OR IGNORE INTO wishlist (user_id, product_id) VALUES (?,?)').run(req.user.id, req.body.product_id);
  res.status(201).json({ message: 'Қалаулыларға қосылды', product_id: req.body.product_id });
});
router.delete('/wishlist/:productId', authenticate, (req, res) => {
  const info = db.prepare('DELETE FROM wishlist WHERE user_id = ? AND product_id = ?').run(req.user.id, parseId(req.params.productId));
  if (!info.changes) throw notFound('Қалаулылардағы тауар');
  res.json({ message: 'Қалаулылардан алынды' });
});

// ================= CATEGORIES =================
router.get('/categories', (req, res) => {
  res.json(db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_active = 1) AS product_count
                       FROM categories c ORDER BY c.id`).all());
});
router.post('/categories', ...adminOnly, (req, res) => {
  check(req.body, rules.category);
  const info = db.prepare('INSERT INTO categories (name, description, icon) VALUES (?,?,?)')
    .run(req.body.name.trim(), req.body.description ?? null, req.body.icon ?? null);
  res.status(201).json(db.prepare('SELECT * FROM categories WHERE id = ?').get(info.lastInsertRowid));
});

// ================= CUSTOMERS + CART (1:1) =================
router.get('/customers', ...adminOnly, (req, res) => {
  res.json(db.prepare('SELECT * FROM customers ORDER BY id').all());
});
router.get('/customers/:id', authenticate, (req, res) => {
  const id = parseId(req.params.id);
  assertOwnerOrAdmin(req.user, id);
  res.json(requireCustomer(id));
});
// профильді жаңарту (email өзгермейді)
router.put('/customers/:id', authenticate, (req, res) => {
  const id = parseId(req.params.id);
  assertOwnerOrAdmin(req.user, id);
  requireCustomer(id);
  check(req.body, rules.profile);
  const b = req.body;
  db.prepare('UPDATE customers SET full_name = ?, phone = ?, address = ? WHERE id = ?')
    .run(b.full_name.trim(), b.phone ?? null, b.address ?? null, id);
  res.json(requireCustomer(id));
});
// User-лер /auth/register арқылы тіркеледі; бұл — Admin үшін
router.post('/customers', ...adminOnly, (req, res) => {
  check(req.body, rules.customer);
  const b = req.body;
  const create = db.transaction(() => {
    const info = db.prepare('INSERT INTO customers (full_name, email, phone, address) VALUES (?,?,?,?)')
      .run(b.full_name.trim(), b.email.toLowerCase(), b.phone ?? null, b.address ?? null);
    db.prepare('INSERT INTO carts (customer_id) VALUES (?)').run(info.lastInsertRowid);
    return info.lastInsertRowid;
  });
  res.status(201).json(requireCustomer(create()));
});

router.get('/customers/:id/cart', authenticate, (req, res) => {
  const id = parseId(req.params.id);
  assertOwnerOrAdmin(req.user, id);
  requireCustomer(id);
  res.json(getCart(id));
});

// себетке тауар қосу (бар болса — санын арттырады)
router.post('/customers/:id/cart/items', authenticate, (req, res) => {
  const id = parseId(req.params.id);
  assertOwnerOrAdmin(req.user, id);
  requireCustomer(id);
  check(req.body, rules.cartItem);
  const product = getProduct(req.body.product_id);
  if (!product) throw notFound('Тауар');
  if (!product.is_active) throw new HttpError(409, 'Тауар сатылымда емес');
  const cart = getCart(id);
  const existing = cart.items.find((i) => i.product_id === product.id);
  const newQty = (existing ? existing.quantity : 0) + req.body.quantity;
  if (newQty > product.stock) throw new HttpError(409, `Қоймада жеткіліксіз: бар ${product.stock} дана`);
  db.prepare(`INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?,?,?)
    ON CONFLICT(cart_id, product_id) DO UPDATE SET quantity = excluded.quantity`).run(cart.id, product.id, newQty);
  res.status(201).json(getCart(id));
});

// санын нақты мәнге ауыстыру
router.patch('/customers/:id/cart/items/:productId', authenticate, (req, res) => {
  const id = parseId(req.params.id);
  assertOwnerOrAdmin(req.user, id);
  requireCustomer(id);
  check(req.body, rules.cartQty);
  const productId = parseId(req.params.productId);
  const cart = getCart(id);
  if (!cart.items.find((i) => i.product_id === productId)) throw notFound('Себеттегі тауар');
  const product = getProduct(productId);
  if (req.body.quantity > product.stock) throw new HttpError(409, `Қоймада жеткіліксіз: бар ${product.stock} дана`);
  db.prepare('UPDATE cart_items SET quantity = ? WHERE cart_id = ? AND product_id = ?').run(req.body.quantity, cart.id, productId);
  res.json(getCart(id));
});

router.delete('/customers/:id/cart/items/:productId', authenticate, (req, res) => {
  const id = parseId(req.params.id);
  assertOwnerOrAdmin(req.user, id);
  requireCustomer(id);
  const cart = getCart(id);
  const info = db.prepare('DELETE FROM cart_items WHERE cart_id = ? AND product_id = ?')
    .run(cart.id, parseId(req.params.productId));
  if (!info.changes) throw notFound('Себеттегі тауар');
  res.json(getCart(id));
});

// ================= COUPONS =================
// GET /api/coupons/check?code=WELCOME10&total=50000 — кез келген тіркелген пайдаланушы
router.get('/coupons/check', authenticate, (req, res) => {
  check(req.query, { code: { required: true, type: 'string' } });
  const total = Number(req.query.total);
  if (!Number.isFinite(total) || total < 0) throw new HttpError(400, 'Валидация қатесі', [{ field: 'total', message: '"total" оң сан болуы керек' }]);
  const { coupon, discount } = applyCoupon(req.query.code, total);
  res.json({ code: coupon.code, discount_percent: coupon.discount_percent, discount, total_after: total - discount });
});
router.get('/coupons', ...adminOnly, (req, res) => res.json(db.prepare('SELECT * FROM coupons ORDER BY id').all()));
router.post('/coupons', ...adminOnly, (req, res) => {
  check(req.body, rules.coupon);
  if (req.body.discount_percent > 90) throw new HttpError(400, 'Валидация қатесі', [{ field: 'discount_percent', message: '"discount_percent" 90-нан аспауы керек' }]);
  const info = db.prepare('INSERT INTO coupons (code, discount_percent, min_total) VALUES (?,?,?)')
    .run(req.body.code, req.body.discount_percent, req.body.min_total ?? 0);
  res.status(201).json(db.prepare('SELECT * FROM coupons WHERE id = ?').get(info.lastInsertRowid));
});
router.delete('/coupons/:id', ...adminOnly, (req, res) => {
  const id = parseId(req.params.id);
  const info = db.prepare('DELETE FROM coupons WHERE id = ?').run(id);
  if (!info.changes) throw notFound('Промокод');
  res.json({ message: 'Промокод жойылды', id });
});

// ================= ORDERS =================
router.get('/orders', authenticate, (req, res) => {
  // Admin — барлығын (?status= сүзгісімен), User — тек өз тапсырыстарын көреді
  const status = req.query.status;
  if (status) check({ status }, rules.orderStatus);
  const rows = req.user.role === 'admin'
    ? db.prepare(`SELECT id FROM orders ${status ? 'WHERE status = ?' : ''} ORDER BY id DESC`).all(...(status ? [status] : []))
    : db.prepare(`SELECT id FROM orders WHERE customer_id = ? ${status ? 'AND status = ?' : ''} ORDER BY id DESC`)
        .all(req.user.customer_id ?? -1, ...(status ? [status] : []));
  res.json(rows.map((o) => getOrder(o.id)));
});
router.get('/orders/:id', authenticate, (req, res) => {
  const o = getOrder(parseId(req.params.id));
  if (req.user.role !== 'admin' && (!o || o.customer_id !== req.user.customer_id))
    throw new HttpError(403, 'Рұқсат жоқ: бұл басқа пайдаланушының тапсырысы');
  if (!o) throw notFound('Тапсырыс');
  res.json(o);
});

// тапсырыс жасау: себеттегі тауарлар -> order + order_items (транзакция)
// User: customer_id токеннен алынады; Admin: body-де customer_id беріледі
// Қосымша: address, payment_method (cash|card), coupon_code
router.post('/orders', authenticate, (req, res) => {
  let customerId;
  if (req.user.role === 'admin') {
    check(req.body, { customer_id: { required: true, type: 'integer', min: 1 } });
    customerId = req.body.customer_id;
  } else {
    if (!req.user.customer_id) throw new HttpError(409, 'Пайдаланушыға клиент профилі байланыспаған');
    if (req.body && req.body.customer_id !== undefined && req.body.customer_id !== req.user.customer_id)
      throw new HttpError(403, 'Рұқсат жоқ: тек өз атыңызға тапсырыс бере аласыз');
    customerId = req.user.customer_id;
  }
  check(req.body, rules.checkout);
  const customer = requireCustomer(customerId);
  const b = req.body || {};
  const make = db.transaction(() => {
    const cart = getCart(customerId);
    if (!cart.items.length) throw new HttpError(409, 'Себет бос');
    let discount = 0, couponCode = null;
    if (b.coupon_code) {
      const r = applyCoupon(b.coupon_code, cart.total);
      discount = r.discount; couponCode = r.coupon.code;
    }
    const order = db.prepare(`INSERT INTO orders (customer_id, total, address, payment_method, coupon_code, discount)
      VALUES (?,?,?,?,?,?)`).run(customerId, cart.total - discount, b.address?.trim() || customer.address || null,
      b.payment_method || 'cash', couponCode, discount);
    for (const it of cart.items) {
      const upd = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?')
        .run(it.quantity, it.product_id, it.quantity);
      if (!upd.changes) throw new HttpError(409, `"${it.name}" тауары қоймада жеткіліксіз`);
      db.prepare('INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (?,?,?,?)')
        .run(order.lastInsertRowid, it.product_id, it.quantity, it.price);
    }
    db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cart.id);
    return order.lastInsertRowid;
  });
  res.status(201).json(getOrder(make()));
});

// статусты өзгерту: Admin — кез келген статус; User — тек өз 'new' тапсырысын 'cancelled' ету
router.patch('/orders/:id/status', authenticate, (req, res) => {
  const id = parseId(req.params.id);
  const order = getOrder(id);
  const isAdmin = req.user.role === 'admin';
  if (!isAdmin && (!order || order.customer_id !== req.user.customer_id))
    throw new HttpError(403, 'Рұқсат жоқ: бұл басқа пайдаланушының тапсырысы');
  if (!order) throw notFound('Тапсырыс');
  check(req.body, rules.orderStatus);
  const status = req.body.status;
  if (!isAdmin) {
    if (status !== 'cancelled') throw new HttpError(403, 'User тек өз тапсырысынан бас тарта алады (cancelled)');
    if (order.status !== 'new') throw new HttpError(409, 'Тек "new" статусындағы тапсырыстан бас тартуға болады');
  }
  if (order.status === 'cancelled') throw new HttpError(409, 'Бас тартылған тапсырыстың статусын өзгертуге болмайды');
  db.transaction(() => {
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, id);
    if (status === 'cancelled') { // тауарды қоймаға қайтару
      for (const it of order.items)
        db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(it.quantity, it.product_id);
    }
  })();
  res.json(getOrder(id));
});

// ================= ADMIN: статистика =================
router.get('/admin/stats', ...adminOnly, (req, res) => {
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const byStatus = {};
  db.prepare('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').all().forEach((r) => { byStatus[r.status] = r.n; });
  res.json({
    revenue: one("SELECT COALESCE(SUM(total), 0) AS v FROM orders WHERE status != 'cancelled'").v,
    orders_total: one('SELECT COUNT(*) AS v FROM orders').v,
    orders_by_status: byStatus,
    users_total: one('SELECT COUNT(*) AS v FROM users').v,
    products_total: one('SELECT COUNT(*) AS v FROM products').v,
    reviews_total: one('SELECT COUNT(*) AS v FROM reviews').v,
    low_stock: db.prepare('SELECT id, name, emoji, stock FROM products WHERE stock <= 5 ORDER BY stock, id').all(),
    top_products: db.prepare(`SELECT p.id, p.name, p.emoji, SUM(oi.quantity) AS sold, SUM(oi.quantity * oi.unit_price) AS revenue
      FROM order_items oi JOIN products p ON p.id = oi.product_id JOIN orders o ON o.id = oi.order_id
      WHERE o.status != 'cancelled' GROUP BY p.id ORDER BY sold DESC LIMIT 5`).all()
  });
});

// Тек Admin: 500 қатесін тексеруге арналған (Postman тестілеуі үшін)
router.get('/admin/simulate-error', ...adminOnly, () => {
  throw new Error('Әдейі шақырылған қате (500 тесті)');
});

router.use('/users', require('./users'));
router.use('/external', require('./external'));

module.exports = router;
