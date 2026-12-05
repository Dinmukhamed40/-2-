// Сыртқы сервис: валюта бағамдары — https://open.er-api.com (API кілті керек емес)
// Дереккөз: "Rates By Exchange Rate API" (exchangerate-api.com)
const { HttpError } = require('../errors');

const DEFAULT_URL = 'https://open.er-api.com/v6/latest';
const TTL_MS = 10 * 60 * 1000; // 10 минут кэш — сыртқы API-ді артық жүктемеу үшін
const cache = new Map();

async function getRates(base = 'KZT') {
  base = base.toUpperCase();
  const hit = cache.get(base);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;

  const url = `${process.env.EXTERNAL_RATES_URL || DEFAULT_URL}/${encodeURIComponent(base)}`;
  let res;
  try {
    res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(Number(process.env.EXTERNAL_TIMEOUT_MS) || 5000)
    });
  } catch (e) {
    // желі қатесі, DNS, timeout
    throw new HttpError(503, 'Сыртқы валюта сервисі қолжетімсіз. Кейінірек қайталап көріңіз');
  }

  let body = null;
  try { body = await res.json(); } catch { /* JSON емес жауап */ }

  if (body && body.result === 'error' && body['error-type'] === 'unsupported-code') {
    throw new HttpError(400, `Белгісіз валюта коды: ${base}`);
  }
  if (!res.ok || !body || body.result !== 'success' || !body.rates) {
    throw new HttpError(502, `Сыртқы сервис күтпеген жауап қайтарды (HTTP ${res.status})`);
  }

  const data = {
    base: body.base_code || base,
    updated_at: body.time_last_update_utc || null,
    source: 'open.er-api.com',
    rates: body.rates
  };
  cache.set(base, { at: Date.now(), data });
  return data;
}

module.exports = { getRates, clearCache: () => cache.clear() };
