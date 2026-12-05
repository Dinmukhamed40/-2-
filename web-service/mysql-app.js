// Лабка 7 + Лаба 8: MySQL и Express, валидация жане обработка ошибок
//  npm run mysql  (порт 3004)

const express = require('express');
const mysql = require('mysql2/promise');
const config = require('./config');
const ensureDatabase = require('./modules/ensureDb');
const { readStudents } = require('./modules/storage');
const { errors, errorHandler, notFoundHandler } = require('./modules/errors');
const { assertValidStudent, parseId, parseNumberQuery } = require('./modules/validate');
const { requireRole, rateLimit } = require('./modules/security');
const errorDemo = require('./modules/errorDemo');

const app = express();
const PORT = process.argv[2] || 3004;

const canWrite = requireRole('editor', 'admin');
const canDelete = requireRole('admin');

let pool;

const createTableSql = `
CREATE TABLE IF NOT EXISTS students (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  surname VARCHAR(100),
  age INT,
  course INT,
  specialty VARCHAR(100),
  email VARCHAR(100) UNIQUE,
  gpa DOUBLE,
  subjects TEXT,
  skills TEXT
) CHARACTER SET utf8mb4`;

// массивы (subjects, skills) храним в MySQL как текст JSON
function toList(text) {
  if (!text) {
    return [];
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    return [];
  }
}

function fromRow(row) {
  return { ...row, subjects: toList(row.subjects), skills: toList(row.skills) };
}

function toValues(s) {
  return [
    s.name,
    s.surname || null,
    s.age || null,
    s.course || null,
    s.specialty || null,
    s.email || null,
    s.gpa === undefined ? null : s.gpa,
    JSON.stringify(s.subjects || []),
    JSON.stringify(s.skills || [])
  ];
}

const columns = 'name, surname, age, course, specialty, email, gpa, subjects, skills';
const fields = ['name', 'surname', 'age', 'course', 'specialty', 'email', 'gpa', 'subjects', 'skills'];

function pick(body) {
  const result = {};
  fields.forEach((field) => {
    if (body && body[field] !== undefined) {
      result[field] = body[field];
    }
  });
  return result;
}

async function findStudent(id) {
  const [rows] = await pool.query('SELECT * FROM students WHERE id = ?', [id]);
  return rows.length > 0 ? fromRow(rows[0]) : null;
}

async function findStudentOr404(id) {
  const student = await findStudent(id);
  if (!student) {
    throw errors.notFound('Student with id ' + id + ' not found');
  }
  return student;
}

// бизнес-правило: email не должен повторяться (409)
async function assertEmailFree(email, exceptId) {
  if (!email) {
    return;
  }
  const [rows] = await pool.query('SELECT id FROM students WHERE email = ? AND id <> ?', [email, exceptId || 0]);
  if (rows.length > 0) {
    throw errors.conflict('Student with email "' + email + '" already exists', [{ field: 'email', message: 'Already in use' }]);
  }
}

app.use((req, res, next) => {
  console.log('Method:', req.method);
  console.log('URL:', req.url);
  next();
});
app.use(rateLimit(config.rateLimit));      // 429
app.use(express.json());                   // сломанный JSON даст 400

app.use('/errors', errorDemo);

// проверка состояния: 200 или 503
app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
  } catch (err) {
    throw errors.unavailable('Database is not available');
  }
  res.json({ status: 'ok', database: 'up' });
});

// GET /students (можно ?course=3)
app.get('/students', async (req, res) => {
  const course = parseNumberQuery(req.query.course, 'course', 1, 6, true);
  let rows;
  if (course !== undefined) {
    [rows] = await pool.query('SELECT * FROM students WHERE course = ? ORDER BY id', [course]);
  } else {
    [rows] = await pool.query('SELECT * FROM students ORDER BY id');
  }
  res.json(rows.map(fromRow));
});

// GET /students/stats - агрегатные функции SQL
app.get('/students/stats', async (req, res) => {
  const [rows] = await pool.query('SELECT COUNT(*) AS count, AVG(gpa) AS avgGpa, MAX(gpa) AS maxGpa FROM students');
  res.json(rows[0]);
});

// GET /students/:id
app.get('/students/:id', async (req, res) => {
  res.json(await findStudentOr404(parseId(req.params.id)));
});

// POST /students
app.post('/students', canWrite, async (req, res) => {
  assertValidStudent(req.body, { partial: false });
  const data = pick(req.body);
  await assertEmailFree(data.email);

  const [result] = await pool.query('INSERT INTO students (' + columns + ') VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', toValues(data));
  res.status(201).json(await findStudent(result.insertId));
});

// PUT /students/:id - заменить (нужны все обязательные поля)
app.put('/students/:id', canWrite, async (req, res) => {
  const id = parseId(req.params.id);
  await findStudentOr404(id);

  assertValidStudent(req.body, { partial: false });
  const data = pick(req.body);
  await assertEmailFree(data.email, id);

  await pool.query(
    'UPDATE students SET name = ?, surname = ?, age = ?, course = ?, specialty = ?, email = ?, gpa = ?, subjects = ?, skills = ? WHERE id = ?',
    [...toValues(data), id]
  );
  res.json(await findStudent(id));
});

// PATCH /students/:id - изменить только присланные поля
app.patch('/students/:id', canWrite, async (req, res) => {
  const id = parseId(req.params.id);
  const old = await findStudentOr404(id);

  assertValidStudent(req.body, { partial: true });
  const data = pick(req.body);
  if (Object.keys(data).length === 0) {
    throw errors.badRequest('Request body has no fields to update');
  }
  await assertEmailFree(data.email, id);

  const merged = { ...old, ...data };
  await pool.query(
    'UPDATE students SET name = ?, surname = ?, age = ?, course = ?, specialty = ?, email = ?, gpa = ?, subjects = ?, skills = ? WHERE id = ?',
    [...toValues(merged), id]
  );
  res.json(await findStudent(id));
});

// DELETE /students/:id - только admin
app.delete('/students/:id', canDelete, async (req, res) => {
  const student = await findStudentOr404(parseId(req.params.id));
  await pool.query('DELETE FROM students WHERE id = ?', [student.id]);
  res.json({ message: 'Student deleted', student: student });
});

app.use(notFoundHandler);
app.use(errorHandler);

async function start() {
  await ensureDatabase();
  pool = mysql.createPool({ ...config.mysql, waitForConnections: true, connectionLimit: 5 });
  await pool.query(createTableSql);

  // если таблица пустая, заполняем её данными из students.json
  const [count] = await pool.query('SELECT COUNT(*) AS n FROM students');
  if (count[0].n === 0) {
    const values = readStudents().map((s) => [s.id, ...toValues(s)]);
    await pool.query('INSERT INTO students (id, ' + columns + ') VALUES ?', [values]);
    console.log('Добавлено студентов из students.json:', values.length);
  }

  app.listen(PORT, () => {
    console.log('MySQL server started: http://localhost:' + PORT);
  });
}

start().catch((err) => {
  console.log('Не удалось подключиться к MySQL:', err.message);
  process.exit(1);
});
