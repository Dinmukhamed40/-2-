// Лаба 9-10: аутентификация и авторизация (bcrypt, JWT, роли admin и customer)
// запуск: npm run auth  (порт 3007), в браузере: http://localhost:3007
//
// Маршруты:
//   POST /api/register         все
//   POST /api/login            все
//   GET  /api/students         все
//   GET  /api/profile          только вошедшие (нужен токен)
//   POST, PUT, DELETE /api/students   только admin
const express = require('express');
const path = require('path');
const config = require('./config');
const rules = require('./modules/rules');
const { sequelize, Student, User } = require('./models');
const ensureDatabase = require('./modules/ensureDb');
const { readStudents } = require('./modules/storage');
const { errors, errorHandler, notFoundHandler } = require('./modules/errors');
const { assertValidStudent, parseId } = require('./modules/validate');
const { rateLimit } = require('./modules/security');
const { hashPassword, verifyPassword, dummyHash, signToken, authenticate, authorize } = require('./modules/auth');

const app = express();
const PORT = process.argv[2] || 3007;

const ROLES = ['customer', 'admin'];
const adminOnly = [authenticate, authorize('admin')];     // сначала токен (401), потом роль (403)

const studentFields = ['name', 'surname', 'age', 'course', 'specialty', 'email', 'gpa', 'subjects', 'skills'];

// пользователь без пароля и хэша: только то, что можно показывать
function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function pick(body, fields) {
  const result = {};
  fields.forEach((field) => {
    if (body && body[field] !== undefined) {
      result[field] = body[field];
    }
  });
  return result;
}

function assertObject(body) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw errors.badRequest('Request body must be a JSON object');
  }
}

// ---------- проверка данных регистрации (ошибки дают 400) ----------
function checkRegistration(body) {
  assertObject(body);
  const problems = [];
  const add = (field, message) => problems.push({ field: field, message: message });

  // все обязательные поля заполнены
  ['name', 'email', 'password'].forEach((field) => {
    if (body[field] === undefined || body[field] === null || body[field] === '') {
      add(field, 'Field is required');
    }
  });

  if (body.name) {
    if (typeof body.name !== 'string') {
      add('name', 'Must be a string');
    } else if (body.name.trim().length < 2 || body.name.trim().length > 100) {
      add('name', 'Length must be from 2 to 100 characters');
    } else if (!rules.namePattern.test(body.name.trim())) {
      add('name', 'Only letters, spaces, hyphens and apostrophes are allowed');
    }
  }

  if (body.email) {
    if (typeof body.email !== 'string' || body.email.length > 100 || !rules.emailPattern.test(body.email.trim())) {
      add('email', 'Must be a valid email address');
    }
  }

  if (body.password) {
    if (typeof body.password !== 'string') {
      add('password', 'Must be a string');
    } else if (body.password.length < 8 || body.password.length > 72) {
      add('password', 'Length must be from 8 to 72 characters');    // 72 - предел bcrypt
    } else if (!/[A-Za-z]/.test(body.password) || !/\d/.test(body.password)) {
      add('password', 'Must contain at least one letter and one digit');
    }
  }

  if (body.role !== undefined && !ROLES.includes(body.role)) {
    add('role', 'Must be one of: ' + ROLES.join(', '));
  }

  if (problems.length > 0) {
    throw errors.badRequest('Validation failed', problems);
  }
}

async function assertEmailFree(email, exceptId) {
  const found = await Student.findOne({ where: { email: email } });
  if (found && found.id !== exceptId) {
    throw errors.conflict('Student with email "' + email + '" already exists', [{ field: 'email', message: 'Already in use' }]);
  }
}

// ---------- middleware ----------
app.use((req, res, next) => {
  console.log('Method:', req.method);
  console.log('URL:', req.url);
  next();
});
app.use(rateLimit(config.rateLimit));                      // 429
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public', 'auth')));    // страница для браузера

// ---------- 1. регистрация ----------
app.post('/api/register', async (req, res) => {
  checkRegistration(req.body);

  const email = req.body.email.trim().toLowerCase();
  if (await User.findOne({ where: { email: email } })) {
    throw errors.conflict('User with this email already exists', [{ field: 'email', message: 'Already in use' }]);
  }

  // роль выбирает сервер, а не клиент: все новые пользователи только customer
  const user = await User.create({
    name: req.body.name.trim(),
    email: email,
    passwordHash: await hashPassword(req.body.password),
    role: 'customer'
  });

  const result = { message: 'User registered', user: publicUser(user) };
  if (req.body.role !== undefined && req.body.role !== 'customer') {
    result.notice = 'Requested role was ignored: new users always get role "customer"';
  }
  res.status(201).json(result);
});

// ---------- 2. вход ----------
// не больше N попыток в минуту (защита от подбора пароля)
const loginLimiter = rateLimit({ windowMs: 60 * 1000, max: config.auth.loginLimit });

app.post('/api/login', loginLimiter, async (req, res) => {
  assertObject(req.body);
  const problems = [];
  ['email', 'password'].forEach((field) => {
    if (req.body[field] === undefined || req.body[field] === null || req.body[field] === '') {
      problems.push({ field: field, message: 'Field is required' });
    } else if (typeof req.body[field] !== 'string') {
      problems.push({ field: field, message: 'Must be a string' });
    }
  });
  if (problems.length > 0) {
    throw errors.badRequest('Validation failed', problems);
  }

  const user = await User.findOne({ where: { email: req.body.email.trim().toLowerCase() } });
  const passwordOk = await verifyPassword(req.body.password, user ? user.passwordHash : dummyHash);

  // одинаковое сообщение для неверного email и неверного пароля
  if (!user || !passwordOk) {
    throw errors.unauthorized('Invalid email or password', 'Bearer');
  }

  res.json({
    message: 'Login successful',
    tokenType: 'Bearer',
    expiresIn: config.auth.jwtExpiresIn,
    token: signToken(user),
    user: publicUser(user)
  });
});

// ---------- 3. профиль: только вошедшие ----------
app.get('/api/profile', authenticate, async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) {
    throw errors.unauthorized('User no longer exists', 'Bearer');
  }
  res.json(publicUser(user));
});

// ---------- 4. ресурс students: чтение для всех, изменение только admin ----------
app.get('/api/students', async (req, res) => {
  res.json(await Student.findAll({ order: [['id', 'ASC']] }));
});

app.get('/api/students/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const student = await Student.findByPk(id);
  if (!student) {
    throw errors.notFound('Student with id ' + id + ' not found');
  }
  res.json(student);
});

app.post('/api/students', adminOnly, async (req, res) => {
  assertValidStudent(req.body, { partial: false });
  const data = pick(req.body, studentFields);
  await assertEmailFree(data.email);
  res.status(201).json(await Student.create(data));
});

app.put('/api/students/:id', adminOnly, async (req, res) => {
  const id = parseId(req.params.id);
  const student = await Student.findByPk(id);
  if (!student) {
    throw errors.notFound('Student with id ' + id + ' not found');
  }
  assertValidStudent(req.body, { partial: false });
  const data = pick(req.body, studentFields);
  await assertEmailFree(data.email, id);
  await student.update(data);
  res.json(student);
});

app.delete('/api/students/:id', adminOnly, async (req, res) => {
  const id = parseId(req.params.id);
  const student = await Student.findByPk(id);
  if (!student) {
    throw errors.notFound('Student with id ' + id + ' not found');
  }
  await student.destroy();
  res.json({ message: 'Student deleted' });
});

// ---------- 5. управление пользователями: только admin ----------
// так выдаётся роль admin: безопасно, через уже вошедшего администратора
app.get('/api/users', adminOnly, async (req, res) => {
  const users = await User.findAll({ order: [['id', 'ASC']] });
  res.json(users.map(publicUser));
});

app.put('/api/users/:id/role', adminOnly, async (req, res) => {
  const id = parseId(req.params.id);
  assertObject(req.body);
  if (!ROLES.includes(req.body.role)) {
    throw errors.badRequest('Validation failed', [{ field: 'role', message: 'Must be one of: ' + ROLES.join(', ') }]);
  }
  if (id === req.user.id) {
    throw errors.conflict('You cannot change your own role');
  }
  const user = await User.findByPk(id);
  if (!user) {
    throw errors.notFound('User with id ' + id + ' not found');
  }
  await user.update({ role: req.body.role });
  res.json(publicUser(user));
});

app.get('/api/health', async (req, res) => {
  try {
    await sequelize.authenticate();
  } catch (err) {
    throw errors.unavailable('Database is not available');
  }
  res.json({ status: 'ok', database: 'up' });
});

// ---------- ошибки (всегда в конце) ----------
app.use(notFoundHandler);
app.use(errorHandler);

// ---------- первый запуск ----------
// администратор создаётся сервером: его email и пароль берутся из config.js или переменных окружения
async function ensureAdmin() {
  const email = config.auth.adminEmail.toLowerCase();
  if (!(await User.findOne({ where: { email: email } }))) {
    await User.create({
      name: config.auth.adminName,
      email: email,
      passwordHash: await hashPassword(config.auth.adminPassword),
      role: 'admin'
    });
    console.log('Создан администратор:', email);
  }
}

// если студентов нет, заполняем таблицу из students.json
async function ensureStudents() {
  if ((await Student.count()) > 0) {
    return;
  }
  for (const data of readStudents()) {
    await Student.create(pick(data, studentFields));
  }
  console.log('Студенты добавлены из students.json');
}

async function start() {
  await ensureDatabase();
  await sequelize.authenticate();
  console.log('Подключились к MySQL через Sequelize');

  await sequelize.sync();
  await ensureAdmin();
  await ensureStudents();

  if (config.auth.jwtSecret === 'dev-secret-change-me') {
    console.log('Предупреждение: используется секрет JWT по умолчанию, задайте JWT_SECRET');
  }

  app.listen(PORT, () => {
    console.log('Auth server started: http://localhost:' + PORT);
  });
}

start().catch((err) => {
  console.log('Не удалось запустить сервер:', err.message);
  process.exit(1);
});
