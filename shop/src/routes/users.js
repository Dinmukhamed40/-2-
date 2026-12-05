const express = require('express');
const db = require('../db');
const { authenticate, requireRole } = require('../auth');
const { HttpError, notFound } = require('../errors');
const { check, rules, parseId } = require('../validate');

const router = express.Router();
router.use(authenticate, requireRole('admin')); // бұл бөлім тек Admin үшін

const COLS = 'id, email, role, customer_id, created_at'; // password_hash ешқашан қайтарылмайды
const getUser = (id) => db.prepare(`SELECT ${COLS} FROM users WHERE id = ?`).get(id);

router.get('/', (req, res) => res.json(db.prepare(
  `SELECT u.id, u.email, u.role, u.customer_id, u.created_at, c.full_name
   FROM users u LEFT JOIN customers c ON c.id = u.customer_id ORDER BY u.id`).all()));

router.get('/:id', (req, res) => {
  const u = getUser(parseId(req.params.id));
  if (!u) throw notFound('Пайдаланушы');
  res.json(u);
});

// PATCH /api/users/:id/role — рөл тағайындау
router.patch('/:id/role', (req, res) => {
  const id = parseId(req.params.id);
  if (!getUser(id)) throw notFound('Пайдаланушы');
  check(req.body, rules.role);
  if (id === req.user.id) throw new HttpError(409, 'Өз рөліңізді өзгертуге болмайды');
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(req.body.role, id);
  res.json(getUser(id));
});

module.exports = router;
