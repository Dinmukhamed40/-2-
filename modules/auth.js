// Лаба 9: хэширование паролей (bcrypt), токены (JWT), middleware аутентификации и авторизации
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { errors } = require('./errors');

const settings = config.auth;

// ---------- пароли ----------
function hashPassword(password) {
  return bcrypt.hash(password, settings.bcryptRounds);
}

function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

// хэш-заглушка: при входе с несуществующим email всё равно выполняем проверку bcrypt,
// чтобы по времени ответа нельзя было угадать, есть ли такой email в системе
const dummyHash = bcrypt.hashSync('not-a-real-password', settings.bcryptRounds);

// ---------- токены ----------
// в токен кладём только то, что нужно для проверки: id, email и роль (пароль никогда)
function signToken(user) {
  return jwt.sign(
    { sub: String(user.id), email: user.email, role: user.role },
    settings.jwtSecret,
    { expiresIn: settings.jwtExpiresIn }
  );
}

// ---------- Authentication middleware ----------
// 1. берёт токен из заголовка Authorization: Bearer <токен>
// 2. проверяет подпись и срок действия
// 3. кладёт данные пользователя в req.user
// нет токена или он неверный -> 401
function authenticate(req, res, next) {
  const header = req.get('Authorization');
  if (!header) {
    throw errors.unauthorized('Header Authorization is required', 'Bearer');
  }

  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
    throw errors.unauthorized('Authorization header must look like: Bearer <token>', 'Bearer');
  }

  try {
    const payload = jwt.verify(parts[1], settings.jwtSecret, { algorithms: ['HS256'] });
    req.user = { id: Number(payload.sub), email: payload.email, role: payload.role };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw errors.unauthorized('Token has expired, please log in again', 'Bearer');
    }
    throw errors.unauthorized('Invalid token', 'Bearer');
  }
}

// ---------- Authorization middleware ----------
// authorize('admin'): пропускает только указанные роли, остальным 403
// всегда ставится после authenticate
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      throw errors.unauthorized('Authentication required', 'Bearer');
    }
    if (!roles.includes(req.user.role)) {
      throw errors.forbidden('Role "' + req.user.role + '" is not allowed to do this');
    }
    next();
  };
}

module.exports = { hashPassword, verifyPassword, dummyHash, signToken, authenticate, authorize };
