const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const config = require('../config');
const { HttpError } = require('../errors');
const { check, rules } = require('../validate');
const { signToken, authenticate } = require('../auth');

const router = express.Router();

// brute-force қорғанысы: 15 минутта 30 сұраныс (тест режимінде өшірулі)
router.use(rateLimit({
  windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  handler: (req, res, next) => next(new HttpError(429, 'Тым көп сұраныс. Кейінірек қайталаңыз'))
}));

const publicUser = (u) => ({ id: u.id, email: u.email, role: u.role, customer_id: u.customer_id });
// пайдаланушы табылмағанда да bcrypt уақытын жұмсау (timing арқылы email анықтауға жол бермеу)
const DUMMY_HASH = bcrypt.hashSync('dummy-password-1', config.bcryptRounds);

// POST /auth/register — әрқашан role = 'user' (admin-ді тек бар admin тағайындайды)
router.post('/register', async (req, res) => {
  check(req.body, rules.register);
  const b = req.body;
  const email = b.email.trim().toLowerCase();
  const hash = await bcrypt.hash(b.password, config.bcryptRounds);
  const create = db.transaction(() => {
    const c = db.prepare('INSERT INTO customers (full_name, email, phone, address) VALUES (?,?,?,?)')
      .run(b.full_name.trim(), email, b.phone ?? null, b.address ?? null);
    db.prepare('INSERT INTO carts (customer_id) VALUES (?)').run(c.lastInsertRowid);
    const u = db.prepare("INSERT INTO users (email, password_hash, role, customer_id) VALUES (?,?,'user',?)")
      .run(email, hash, c.lastInsertRowid);
    return u.lastInsertRowid;
  });
  const id = create(); // email қайталанса -> UNIQUE -> 409
  res.status(201).json(publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id)));
});

// POST /auth/login — email+password дұрыс болса JWT қайтарады
router.post('/login', async (req, res) => {
  check(req.body, rules.login);
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(req.body.email.trim().toLowerCase());
  const valid = await bcrypt.compare(req.body.password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !valid) throw new HttpError(401, 'Email немесе құпиясөз қате');
  res.json({
    token: signToken(user), token_type: 'Bearer', expires_in: config.jwtExpiresIn,
    user: publicUser(user)
  });
});

// GET /auth/me — токен арқылы қорғалған endpoint
router.get('/me', authenticate, (req, res) => res.json(publicUser(req.user)));

module.exports = router;
