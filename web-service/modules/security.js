// Лаба 8: доступ по ключу (401, 403) и ограничение частоты запросов (429)
const config = require('../config');
const { errors } = require('./errors');

// requireRole('editor', 'admin'): пускает только эти роли
//   нет ключа или ключ неверный -> 401
//   ключ верный, но роль не подходит -> 403
function requireRole(...roles) {
  return (req, res, next) => {
    const key = req.get('X-API-Key');
    if (!key) {
      throw errors.unauthorized('Header X-API-Key is required');
    }
    const role = config.apiKeys[key];
    if (!role) {
      throw errors.unauthorized('Invalid API key');
    }
    if (!roles.includes(role)) {
      throw errors.forbidden('Role "' + role + '" is not allowed to do this');
    }
    req.user = { role: role };
    next();
  };
}

// не больше max запросов с одного адреса за windowMs миллисекунд, иначе 429
function rateLimit(options) {
  const windowMs = options.windowMs;
  const max = options.max;
  const hits = new Map();

  // чистим старые записи
  setInterval(() => {
    const now = Date.now();
    hits.forEach((entry, ip) => {
      if (entry.resetAt <= now) {
        hits.delete(ip);
      }
    });
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    let entry = hits.get(req.ip);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(req.ip, entry);
    }
    entry.count += 1;

    res.set('X-RateLimit-Limit', String(max));
    res.set('X-RateLimit-Remaining', String(Math.max(0, max - entry.count)));

    if (entry.count > max) {
      return next(errors.tooManyRequests(Math.ceil((entry.resetAt - now) / 1000)));
    }
    next();
  };
}

module.exports = { requireRole, rateLimit };
