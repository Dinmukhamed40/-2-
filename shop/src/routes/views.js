const express = require('express');
const db = require('../db');
const { notFound } = require('../errors');
const { parseId } = require('../validate');
const { getProduct, listProducts } = require('../catalog');

const router = express.Router();
const PER_PAGE = 12;

// 1-бет: каталог (іздеу, санат, баға, сұрыптау, пагинация)
router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim();
  const catId = req.query.category ? parseId(req.query.category) : null;
  const sort = req.query.sort || 'id';
  const { rows, total, page } = listProducts({
    q, category_id: catId, min_price: req.query.min_price, max_price: req.query.max_price,
    in_stock: req.query.in_stock, sort, page: req.query.page, limit: PER_PAGE, paginate: true
  });
  const categories = db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_active = 1) AS product_count
    FROM categories c ORDER BY c.id`).all();
  // ағымдағы сұраныс параметрлерін сақтап, кейбірін ауыстыратын сілтеме жасаушы
  const qs = (changes) => {
    const p = new URLSearchParams();
    const base = { q, category: catId, sort: sort === 'id' ? null : sort, min_price: req.query.min_price,
      max_price: req.query.max_price, in_stock: req.query.in_stock, ...changes };
    Object.entries(base).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '') p.set(k, v); });
    const s = p.toString();
    return s ? `/?${s}` : '/';
  };
  res.render('index', {
    title: 'Каталог', page: 'catalog', q, catId, sort, qs, categories, products: rows, total, page_no: page,
    pages: Math.max(1, Math.ceil(total / PER_PAGE)), minPrice: req.query.min_price || '', maxPrice: req.query.max_price || '',
    inStock: req.query.in_stock === '1'
  });
});

// 2-бет: тауар беті (пікірлер клиентте API арқылы жүктеледі)
router.get('/products/:id', (req, res) => {
  const product = getProduct(parseId(req.params.id));
  if (!product) throw notFound('Тауар');
  const similar = listProducts({ category_id: product.category_id, sort: 'rating' }).rows.filter((p) => p.id !== product.id).slice(0, 4);
  res.render('product', { title: product.name, page: 'product', product, similar, scripts: ['product'] });
});

// Қалған беттер — қабық (shell). Деректер JWT арқылы API-ден алынады, сондықтан серверде құпия ақпарат жоқ.
const shell = (path, title, page) => router.get(path, (req, res) =>
  res.render('shell', { title, page, scripts: [page] }));
shell('/cart', 'Себет', 'cart');
shell('/orders', 'Тапсырыстар', 'orders');
shell('/login', 'Кіру', 'auth');
shell('/register', 'Тіркелу', 'auth');
shell('/profile', 'Профиль', 'profile');
shell('/admin', 'Басқару панелі', 'admin');

module.exports = router;
