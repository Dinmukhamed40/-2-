const { DatabaseSync } = require('node:sqlite'); // кірістірілген SQLite (Node 22+), компиляция қажет емес
const path = require('path');
const bcrypt = require('bcryptjs');
const config = require('./config');

const db = new DatabaseSync(process.env.DB_FILE || path.join(__dirname, '..', 'shop.db'));
db.exec('PRAGMA foreign_keys = ON');
// SQLite LIKE кириллицада регистрге сезімтал — Юникод-lowercase функциясын тіркейміз (іздеу үшін)
db.function('ulower', { deterministic: true }, (v) => (v == null ? '' : String(v).toLowerCase()));

// транзакция көмекшісі
db.transaction = (fn) => (...args) => {
  db.exec('BEGIN');
  try {
    const result = fn(...args);
    db.exec('COMMIT');
    return result;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
};

db.exec(`
CREATE TABLE IF NOT EXISTS categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL UNIQUE,
  description TEXT,
  icon        TEXT
);

CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  description TEXT,
  price       REAL    NOT NULL CHECK (price > 0),
  stock       INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  sku         TEXT    NOT NULL UNIQUE,
  image_url   TEXT,
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  created_at  TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  brand       TEXT,
  old_price   REAL,
  emoji       TEXT
);

CREATE TABLE IF NOT EXISTS customers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name  TEXT NOT NULL,
  email      TEXT NOT NULL UNIQUE,
  phone      TEXT,
  address    TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 1:1  Customer — Cart
CREATE TABLE IF NOT EXISTS carts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE
);

-- M:N  Cart — Product
CREATE TABLE IF NOT EXISTS cart_items (
  cart_id    INTEGER NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity   INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (cart_id, product_id)
);

-- 1:M  Customer — Order
CREATE TABLE IF NOT EXISTS orders (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  status      TEXT NOT NULL DEFAULT 'new'
              CHECK (status IN ('new','paid','shipped','delivered','cancelled')),
  total       REAL NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  address        TEXT,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  coupon_code    TEXT,
  discount       REAL NOT NULL DEFAULT 0
);

-- M:N  Order — Product
CREATE TABLE IF NOT EXISTS order_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity   INTEGER NOT NULL CHECK (quantity > 0),
  unit_price REAL    NOT NULL CHECK (unit_price > 0),
  UNIQUE (order_id, product_id)
);

-- СӨЖ №2: аутентификация және RBAC
-- Әр User бір Customer-мен байланысты (1:1), Admin-де customer_id болмауы мүмкін
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
  customer_id   INTEGER UNIQUE REFERENCES customers(id) ON DELETE SET NULL,
  created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Пікірлер мен рейтинг (бір пайдаланушы — бір тауарға бір пікір)
CREATE TABLE IF NOT EXISTS reviews (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (product_id, user_id)
);

-- Қалаулылар тізімі (M:N User — Product)
CREATE TABLE IF NOT EXISTS wishlist (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, product_id)
);

-- Жеңілдік промокодтары
CREATE TABLE IF NOT EXISTS coupons (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  code             TEXT NOT NULL UNIQUE,
  discount_percent INTEGER NOT NULL CHECK (discount_percent BETWEEN 1 AND 90),
  min_total        REAL NOT NULL DEFAULT 0,
  is_active        INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at       TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

// Ескі shop.db файлдары үшін жеңіл миграция (жаңа бағандарды қосу)
const addColumn = (table, col, ddl) => {
  const has = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col);
  if (!has) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl}`);
};
addColumn('products', 'brand', 'TEXT');
addColumn('products', 'old_price', 'REAL');
addColumn('products', 'emoji', 'TEXT');
addColumn('categories', 'icon', 'TEXT');
addColumn('orders', 'address', 'TEXT');
addColumn('orders', 'payment_method', "TEXT NOT NULL DEFAULT 'cash'");
addColumn('orders', 'coupon_code', 'TEXT');
addColumn('orders', 'discount', 'REAL NOT NULL DEFAULT 0');

// Бастапқы деректер / seed
if (db.prepare('SELECT COUNT(*) AS n FROM categories').get().n === 0) {
  const cat = db.prepare('INSERT INTO categories (name, description, icon) VALUES (?, ?, ?)');
  cat.run('Электроника', 'Смартфондар, ноутбуктер, аксессуарлар', '📱');
  cat.run('Киім', 'Ерлер мен әйелдерге арналған киім', '👕');
  cat.run('Кітаптар', 'Көркем және оқу әдебиеті', '📚');
  cat.run('Үй және бақ', 'Үйге арналған тауарлар', '🏠');
  cat.run('Спорт', 'Спорттық киім мен құрал-жабдық', '⚽');
  cat.run('Сұлулық', 'Күтім және косметика', '💄');

  const prod = db.prepare(
    'INSERT INTO products (name, description, price, stock, sku, category_id, brand, old_price, emoji) VALUES (?,?,?,?,?,?,?,?,?)'
  );
  // name, description, price, stock, sku, category, brand, old_price, emoji
  const items = [
    ['Смартфон X1', '6.5" AMOLED экран, 128 ГБ, 50 Мп камера, 5000 мА·сағ батарея', 149990, 25, 'EL-001', 1, 'Nova', 169990, '📱'],
    ['Ноутбук Pro 14', '14" экран, 16 ГБ RAM, 512 ГБ SSD, жеңіл алюминий корпус', 429990, 10, 'EL-002', 1, 'Nova', null, '💻'],
    ['Футболка', 'Таза мақта, S–XL өлшемдері, күнделікті киюге ыңғайлы', 6990, 100, 'CL-001', 2, 'Urban', null, '👕'],
    ['Node.js негіздері', 'Express, REST API және дерекқормен жұмыс бойынша оқулық', 8500, 40, 'BK-001', 3, 'TechPress', null, '📗'],
    ['Сымсыз құлаққап', 'Шуды басу, 30 сағат жұмыс, Bluetooth 5.3', 24990, 40, 'EL-003', 1, 'Sonic', 29990, '🎧'],
    ['Смарт-сағат', 'Пульс, ұйқы мониторы, су өткізбейді, 7 күн жұмыс', 39990, 18, 'EL-004', 1, 'Nova', null, '⌚'],
    ['Планшет 10"', '10.4" экран, 64 ГБ, stylus қолдауы', 89990, 14, 'EL-005', 1, 'Nova', 99990, '📲'],
    ['Портативті колонка', 'IPX7, 12 сағат ойнату, шынайы стерео', 15990, 55, 'EL-006', 1, 'Sonic', null, '🔊'],
    ['Power bank 20000', '65 Вт жылдам зарядтау, USB-C', 12990, 70, 'EL-007', 1, 'Voltix', null, '🔋'],
    ['Джинсы классик', 'Тікелей пішім, серпімді мата', 14990, 60, 'CL-002', 2, 'Denim Co', 18990, '👖'],
    ['Күрте қысқы', 'Жылы, желден қорғайды, -25°C дейін', 32990, 22, 'CL-003', 2, 'Urban', null, '🧥'],
    ['Кроссовка Run', 'Жеңіл, жүгіруге арналған, амортизациялы төменгі қабат', 28990, 35, 'CL-004', 2, 'Stride', 34990, '👟'],
    ['Көйлек жазғы', 'Жеңіл матадан, гүл өрнекті', 11990, 28, 'CL-005', 2, 'Flora', null, '👗'],
    ['Python: бастау', 'Бағдарламалауды нөлден үйренуге арналған кітап', 7900, 45, 'BK-002', 3, 'TechPress', null, '🐍'],
    ['Абай жолы', 'М. Әуезовтың романы — қатты мұқаба', 5500, 80, 'BK-003', 3, 'Жазушы', null, '📖'],
    ['Алгоритмдер мен деректер құрылымы', 'Студенттерге арналған толық нұсқаулық', 11900, 25, 'BK-004', 3, 'TechPress', 13900, '📘'],
    ['Робот-шаңсорғыш', 'Карта құру, ылғалды тазалау, 3000 Па', 89990, 9, 'HM-001', 4, 'CleanBot', 109990, '🤖'],
    ['Кофе машинасы', '15 бар қысым, капучино қоюлағышы', 54990, 12, 'HM-002', 4, 'Brewmaster', null, '☕'],
    ['Үстел шамы LED', 'Жарықтығы реттеледі, көз шаршатпайды', 7990, 90, 'HM-003', 4, 'Lumen', null, '💡'],
    ['Йога төсеніші', 'Тайғанамайтын, 6 мм қалыңдық', 9990, 50, 'SP-001', 5, 'Zenfit', null, '🧘'],
    ['Гантель жиынтығы 20 кг', 'Реттелмелі салмақ, хромды жабын', 24990, 16, 'SP-002', 5, 'IronGym', 27990, '🏋️'],
    ['Футбол добы', 'Бекітілген өлшем 5, кәсіби тігіс', 8990, 44, 'SP-003', 5, 'Stride', null, '⚽'],
    ['Бетке арналған крем', 'Ылғалдандыратын, SPF 30', 6490, 75, 'BT-001', 6, 'Derma+', null, '🧴'],
    ['Хош иіс "Алматы"', 'Цитрус пен ағаш иісі, 50 мл', 19990, 30, 'BT-002', 6, 'Aroma', 22990, '🌸'],
    ['Шаш кептіргіш', 'Ион технологиясы, 2200 Вт', 13990, 3, 'BT-003', 6, 'Flora', null, '💨']
  ];
  items.forEach((i) => prod.run(...i));

  db.prepare('INSERT INTO customers (full_name, email, phone, address) VALUES (?,?,?,?)')
    .run('Алия Сериккызы', 'aliya@example.com', '+77001112233', 'Алматы, Абай д-лы 10');
  db.prepare('INSERT INTO carts (customer_id) VALUES (1)').run();

  const coupon = db.prepare('INSERT INTO coupons (code, discount_percent, min_total) VALUES (?,?,?)');
  coupon.run('WELCOME10', 10, 0);
  coupon.run('SALE20', 20, 50000);

  // Демо-пікірлер (тек test режимінен басқасында): пікір авторлары кіре алмайтын аккаунттар
  if (process.env.NODE_ENV !== 'test') {
    const unusable = bcrypt.hashSync(require('crypto').randomBytes(16).toString('hex'), 4);
    const mkUser = (name, email) => {
      const c = db.prepare('INSERT INTO customers (full_name, email) VALUES (?,?)').run(name, email);
      db.prepare('INSERT INTO carts (customer_id) VALUES (?)').run(c.lastInsertRowid);
      return db.prepare("INSERT INTO users (email, password_hash, role, customer_id) VALUES (?,?, 'user', ?)")
        .run(email, unusable, c.lastInsertRowid).lastInsertRowid;
    };
    const authors = [mkUser('Айгерім Ж.', 'aigerim.demo@example.com'), mkUser('Данияр К.', 'daniyar.demo@example.com'),
      mkUser('Әсел Т.', 'asel.demo@example.com'), mkUser('Ерлан Б.', 'erlan.demo@example.com')];
    const rev = db.prepare('INSERT OR IGNORE INTO reviews (product_id, user_id, rating, comment) VALUES (?,?,?,?)');
    const comments = [
      [5, 'Керемет сапа, жылдам жеткізді. Ұсынамын!'], [4, 'Бағасына сай, бірақ қаптамасы жұпыны.'],
      [5, 'Күткеннен де жақсы шықты.'], [3, 'Орташа, бірақ жарайды.'], [5, 'Екінші рет алдым, өте ұнады.'],
      [4, 'Жақсы тауар, ұсынамын.']
    ];
    for (let pid = 1; pid <= items.length; pid++) {
      const n = 1 + (pid % 4); // 1–4 пікір
      for (let k = 0; k < n; k++) {
        const [r, c] = comments[(pid + k) % comments.length];
        rev.run(pid, authors[k % authors.length], r, c);
      }
    }
  }
}

// Бастапқы Admin: ADMIN_EMAIL / ADMIN_PASSWORD ортa айнымалыларынан
if (!db.prepare("SELECT 1 FROM users WHERE role = 'admin'").get()) {
  const email = process.env.ADMIN_EMAIL || (config.isProd ? null : 'admin@shop.kz');
  const password = process.env.ADMIN_PASSWORD || (config.isProd ? null : 'Admin123!');
  if (email && password) {
    db.prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'admin')")
      .run(email.toLowerCase(), bcrypt.hashSync(password, config.bcryptRounds));
    console.log(`Бастапқы admin жасалды: ${email.toLowerCase()}`);
  } else {
    console.warn('ЕСКЕРТУ: ADMIN_EMAIL/ADMIN_PASSWORD берілмеген — admin жасалмады');
  }
}

// Демо User (тек dev режимінде немесе SEED_DEMO_USER=1): user@shop.kz / User123!
if ((!config.isProd || process.env.SEED_DEMO_USER === '1') && process.env.NODE_ENV !== 'test'
    && !db.prepare("SELECT 1 FROM users WHERE email = 'user@shop.kz'").get()) {
  const c = db.prepare('INSERT INTO customers (full_name, email, phone, address) VALUES (?,?,?,?)')
    .run('Демо Пайдаланушы', 'user@shop.kz', '+77005553322', 'Астана, Мәңгілік Ел 1');
  db.prepare('INSERT INTO carts (customer_id) VALUES (?)').run(c.lastInsertRowid);
  db.prepare("INSERT INTO users (email, password_hash, role, customer_id) VALUES ('user@shop.kz', ?, 'user', ?)")
    .run(bcrypt.hashSync('User123!', config.bcryptRounds), c.lastInsertRowid);
  console.log('Демо user жасалды: user@shop.kz / User123!');
}

module.exports = db;
