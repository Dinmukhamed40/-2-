// Тауарлар каталогы: іздеу, сүзгі, сұрыптау, пагинация (API мен EJS беттері ортақ пайдаланады)
const db = require('./db');
const { HttpError } = require('./errors');

const SELECT = `SELECT p.*, c.name AS category_name, c.icon AS category_icon,
  (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.product_id = p.id) AS avg_rating,
  (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) AS reviews_count
  FROM products p JOIN categories c ON c.id = p.category_id`;

const SORTS = {
  newest: 'p.id DESC',
  price_asc: 'p.price ASC, p.id',
  price_desc: 'p.price DESC, p.id',
  name: 'p.name COLLATE NOCASE ASC',
  rating: 'COALESCE(avg_rating, 0) DESC, reviews_count DESC, p.id',
  popular: '(SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi WHERE oi.product_id = p.id) DESC, p.id',
  id: 'p.id'
};

const row = (p) => p && { ...p, is_active: !!p.is_active };
const num = (v, name) => {
  if (v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new HttpError(400, `"${name}" оң сан болуы керек`);
  return n;
};
const posInt = (v, name, def, max) => {
  if (v === undefined || v === '') return def;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(400, `"${name}" оң бүтін сан болуы керек`);
  return Math.min(n, max);
};

function getProduct(id) {
  return row(db.prepare(`${SELECT} WHERE p.id = ?`).get(id));
}

// opts: q, category_id, min_price, max_price, in_stock, sort, page, limit, paginate, includeInactive
function listProducts(opts = {}) {
  const where = [];
  const params = [];
  if (!opts.includeInactive) where.push('p.is_active = 1');
  if (opts.category_id) { where.push('p.category_id = ?'); params.push(Number(opts.category_id)); }
  if (opts.q) {
    where.push('(ulower(p.name) LIKE ? OR ulower(p.description) LIKE ? OR ulower(p.brand) LIKE ?)');
    const like = `%${String(opts.q).toLowerCase()}%`;
    params.push(like, like, like);
  }
  const min = num(opts.min_price, 'min_price');
  const max = num(opts.max_price, 'max_price');
  if (min !== null) { where.push('p.price >= ?'); params.push(min); }
  if (max !== null) { where.push('p.price <= ?'); params.push(max); }
  if (opts.in_stock === '1' || opts.in_stock === true) where.push('p.stock > 0');
  const sort = opts.sort || 'id';
  if (!SORTS[sort]) throw new HttpError(400, `"sort" мәні: ${Object.keys(SORTS).join(', ')}`);
  const clause = where.length ? ' WHERE ' + where.join(' AND ') : '';

  const total = db.prepare(`SELECT COUNT(*) AS n FROM products p${clause}`).get(...params).n;
  let sql = `${SELECT}${clause} ORDER BY ${SORTS[sort]}`;
  let page = 1, limit = total;
  if (opts.paginate) {
    page = posInt(opts.page, 'page', 1, 1e6);
    limit = posInt(opts.limit, 'limit', 12, 100);
    sql += ` LIMIT ${limit} OFFSET ${(page - 1) * limit}`;
  }
  return { rows: db.prepare(sql).all(...params).map(row), total, page, limit };
}

module.exports = { SELECT, getProduct, listProducts, SORTS };
