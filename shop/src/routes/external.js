const express = require('express');
const db = require('../db');
const { authenticate } = require('../auth');
const { HttpError, notFound } = require('../errors');
const { parseId } = require('../validate');
const { getRates } = require('../services/rates');

const router = express.Router();
// /rates — ашық (каталогта валюта ауыстырғыш үшін), баға аудару — токен талап етеді

const CODE = /^[A-Za-z]{3}$/;
const parseCodes = (raw, fallback) => {
  const list = (raw ? String(raw).split(',') : fallback).map((c) => c.trim().toUpperCase());
  if (!list.length || list.some((c) => !CODE.test(c))) {
    throw new HttpError(400, 'Валюта кодтары 3 әріптен тұруы керек (мыс.: USD,EUR,RUB)');
  }
  return [...new Set(list)];
};

// GET /api/external/rates?base=KZT&symbols=USD,EUR,RUB
router.get('/rates', async (req, res) => {
  const [base] = parseCodes(req.query.base, ['KZT']);
  const symbols = parseCodes(req.query.symbols, ['USD', 'EUR', 'RUB']);
  const data = await getRates(base);
  const rates = {};
  for (const s of symbols) {
    if (data.rates[s] === undefined) throw new HttpError(400, `Белгісіз валюта коды: ${s}`);
    rates[s] = data.rates[s];
  }
  res.json({ base: data.base, updated_at: data.updated_at, source: data.source, rates });
});

// GET /api/external/products/:id/price?currencies=USD,EUR — тауар бағасын басқа валютаға аудару
router.get('/products/:id/price', authenticate, async (req, res) => {
  const id = parseId(req.params.id);
  const product = db.prepare('SELECT id, name, price FROM products WHERE id = ?').get(id);
  if (!product) throw notFound('Тауар');
  const currencies = parseCodes(req.query.currencies, ['USD', 'EUR', 'RUB']);
  const data = await getRates('KZT');
  const converted = {};
  for (const c of currencies) {
    if (data.rates[c] === undefined) throw new HttpError(400, `Белгісіз валюта коды: ${c}`);
    converted[c] = Math.round(product.price * data.rates[c] * 100) / 100;
  }
  res.json({
    product_id: product.id, name: product.name,
    price: product.price, currency: 'KZT',
    converted, rates_updated_at: data.updated_at, source: data.source
  });
});

module.exports = router;
