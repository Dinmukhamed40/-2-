// Лаба 6: View Engine (Handlebars, EJS, Pug) и создание API
// запуск: npm run views  (порт 3002)
const express = require('express');
const path = require('path');
const hbs = require('hbs');
const { readStudents } = require('./modules/storage');
const studentsRouter = require('./routes/students');

const app = express();
const PORT = process.argv[2] || 3002;

// уровень успеваемости по GPA (используем и как helper, и в шаблонах EJS/Pug)
function gpaLevel(gpa) {
  if (gpa >= 3.5) {
    return 'отлично';
  }
  if (gpa >= 3.0) {
    return 'хорошо';
  }
  return 'удовлетворительно';
}

// ---------- Handlebars: partials и helpers ----------
hbs.registerPartials(path.join(__dirname, 'views', 'hbs', 'partials'));

hbs.registerHelper('upper', (text) => String(text).toUpperCase());
hbs.registerHelper('gpaLevel', (gpa) => gpaLevel(gpa));
hbs.registerHelper('join', (list) => (Array.isArray(list) ? list.join(', ') : ''));
hbs.registerHelper('year', () => new Date().getFullYear());

// ---------- один набор страниц для каждого движка ----------
const engineNames = { hbs: 'Handlebars', ejs: 'EJS', pug: 'Pug' };

function createSection(engine) {
  const section = express();
  section.set('views', path.join(__dirname, 'views', engine));
  section.set('view engine', engine);
  section.locals.gpaLevel = gpaLevel;

  const base = '/' + engine;
  const name = engineNames[engine];

  // главная страница раздела
  section.get('/', (req, res) => {
    const students = readStudents();
    const best = students.reduce((a, b) => (!a || b.gpa > a.gpa ? b : a), null);
    res.render('index', { title: 'Главная', engine: name, base: base, count: students.length, best: best });
  });

  // список студентов
  section.get('/students', (req, res) => {
    res.render('students', { title: 'Студенты', engine: name, base: base, students: readStudents() });
  });

  // один студент
  section.get('/students/:id', (req, res) => {
    const id = Number(req.params.id);
    const student = readStudents().find((s) => s.id === id);
    if (!student) {
      return res.status(404).send('Student not found');
    }
    res.render('student', { title: student.name, engine: name, base: base, student: student });
  });

  return section;
}

// ---------- middleware ----------
app.use((req, res, next) => {
  console.log('Method:', req.method);
  console.log('URL:', req.url);
  next();
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

// ---------- главная страница лабы 6 ----------
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>Lab 6: View Engine</title>
  <link rel="stylesheet" href="/views.css">
</head>
<body>
  <h1>Лаба 6: View Engine</h1>
  <p>Одни и те же страницы, сделанные тремя шаблонизаторами:</p>
  <ul>
    <li><a href="/hbs">Handlebars</a></li>
    <li><a href="/ejs">EJS</a></li>
    <li><a href="/pug">Pug</a></li>
  </ul>
  <p>API:</p>
  <ul>
    <li><a href="/api">Описание API</a></li>
    <li><a href="/api/students">GET /api/students</a></li>
    <li><a href="/api/stats">GET /api/stats</a></li>
  </ul>
</body>
</html>`);
});

// ---------- три движка ----------
app.use('/hbs', createSection('hbs'));
app.use('/ejs', createSection('ejs'));
app.use('/pug', createSection('pug'));

// ---------- создание API ----------
app.get('/api', (req, res) => {
  res.json({
    name: 'Student API',
    endpoints: [
      'GET /api/students',
      'GET /api/students/:id',
      'POST /api/students',
      'PUT /api/students/:id',
      'PATCH /api/students/:id',
      'DELETE /api/students/:id',
      'GET /api/stats'
    ]
  });
});

app.get('/api/stats', (req, res) => {
  const students = readStudents();
  let sum = 0;
  students.forEach((s) => {
    sum += s.gpa || 0;
  });
  let average = 0;
  if (students.length > 0) {
    average = Math.round((sum / students.length) * 100) / 100;
  }
  res.json({ count: students.length, averageGpa: average });
});

// тот же Router из лабы 5, только с другим префиксом
app.use('/api/students', studentsRouter);

// ---------- 404 и ошибки ----------
app.use((req, res) => {
  res.status(404).send('Resource not found');
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Bad Request', message: 'Invalid JSON' });
  }
  console.log('Error:', err.message);
  res.status(500).send('Server error');
});

app.listen(PORT, () => {
  console.log('Views server started: http://localhost:' + PORT);
});
