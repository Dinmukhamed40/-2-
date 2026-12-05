const jwt = require('jsonwebtoken');
const db = require('./db');
const config = require('./config');
const { HttpError } = require('./errors');

// JWT қалыптастыру (payload: sub = user id, role)
function signToken(user) {
  return jwt.sign({ sub: String(user.id), role: user.role }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn
  });
}

// Middleware: токенді тексеру -> req.user. Токен жоқ / жарамсыз болса 401.
function authenticate(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Токен жоқ. "Authorization: Bearer <token>" тақырыбын жіберіңіз');
  }
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch (e) {
    throw new HttpError(401, e.name === 'TokenExpiredError' ? 'Токеннің мерзімі өткен' : 'Жарамсыз токен');
  }
  // рөл токеннен емес, ДҚ-дан алынады: рөл өзгерсе/пайдаланушы жойылса бірден әсер етеді
  const user = db.prepare('SELECT id, email, role, customer_id FROM users WHERE id = ?').get(Number(payload.sub));
  if (!user) throw new HttpError(401, 'Токенге сәйкес пайдаланушы табылмады');
  req.user = user;
  next();
}

// Токен берілсе тексереді, берілмесе анонимді өткізеді
const optionalAuth = (req, res, next) => (req.headers.authorization ? authenticate(req, res, next) : next());

// Middleware: рөл бойынша шектеу. Рұқсат жоқ болса 403.
const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    throw new HttpError(403, `Рұқсат жоқ: қажетті рөл — ${roles.join(' / ')}`);
  }
  next();
};

// User тек өз ресурсына қол жеткізеді, Admin — кез келгеніне
function assertOwnerOrAdmin(user, customerId) {
  if (user.role !== 'admin' && user.customer_id !== customerId) {
    throw new HttpError(403, 'Рұқсат жоқ: бұл басқа пайдаланушының ресурсы');
  }
}

module.exports = { signToken, authenticate, optionalAuth, requireRole, assertOwnerOrAdmin };
