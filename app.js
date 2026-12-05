// Лаба 5: Express
// запуск: npm run express  (или npm run dev:express)
const express = require('express');
const path = require('path');
const studentsRouter = require('./routes/students');

const app = express();
const PORT = process.argv[2] || 3001;

// ---------- 1. middleware (конвейер обработки запроса) ----------

// свой middleware: пишет в консоль каждый запрос и передаёт дальше через next()
app.use((req, res, next) => {
  console.log('Method:', req.method);
  console.log('URL:', req.url);
  next();
});

// разбор тела запроса: JSON и данные из HTML-форм
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ---------- 2. статические файлы (папка public) ----------
app.use(express.static(path.join(__dirname, 'public')));

// ---------- 3. маршрутизация и отправка ответа ----------

// res.send - текст или HTML
app.get('/about', (req, res) => {
  res.send('<h1>Sarkytbai Dinmukhamed</h1><p>Курс: 4</p><p>Специальность: Computer Science</p><a href="/">На главную</a>');
});

// res.type - указать Content-Type
app.get('/text', (req, res) => {
  res.type('text/plain').send('Hello, Express!');
});

// res.json - JSON
app.get('/api/info', (req, res) => {
  res.json({ project: 'Student Web Service', framework: 'Express', lab: 5 });
});

// res.status - свой статус-код
app.get('/error-demo', (req, res) => {
  res.status(500).send('Это тестовая ошибка сервера');
});

// res.sendFile - отправить файл
app.get('/form', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'form.html'));
});

// ---------- 4. переадресация ----------
app.get('/old-about', (req, res) => {
  res.redirect('/about');            // временная (302)
});

app.get('/moved', (req, res) => {
  res.redirect(301, '/about');       // постоянная (301)
});

// ---------- 5. параметры строки запроса (query) ----------
// /hello?name=Ali&surname=Nurlanov&age=20&year=3
app.get('/hello', (req, res) => {
  const name = req.query.name || 'Student';
  let text = 'Hello, ' + name;
  if (req.query.surname) {
    text += ' ' + req.query.surname;
  }
  text += '!';
  if (req.query.age) {
    text += ' Age: ' + req.query.age + '.';
  }
  if (req.query.year) {
    text += ' Year of study: ' + req.query.year + '.';
  }
  res.send(text);
});

// /search?q=node
app.get('/search', (req, res) => {
  const q = req.query.q || '';
  res.send('Вы искали: ' + q);
});

// ---------- 6. POST-запросы и отправка форм ----------
// форма из public/form.html отправляет данные сюда
app.post('/register', (req, res) => {
  const body = req.body || {};
  const name = body.name || 'no name';
  const surname = body.surname || '';
  const year = body.year || '';
  res.send('<h2>Данные получены</h2>' +
    '<p>Имя: ' + escapeHtml(name) + '</p>' +
    '<p>Фамилия: ' + escapeHtml(surname) + '</p>' +
    '<p>Год обучения: ' + escapeHtml(year) + '</p>' +
    '<a href="/form">Назад</a>');
});

// POST с JSON (его шлёт Postman или fetch)
app.post('/api/echo', (req, res) => {
  res.status(201).json({ received: req.body });
});

// ---------- 7. параметры маршрута ----------
// /users/5
app.get('/users/:id', (req, res) => {
  res.send('ID пользователя: ' + req.params.id);
});

// /courses/3/subjects/Database
app.get('/courses/:course/subjects/:subject', (req, res) => {
  res.send('Курс: ' + req.params.course + ', предмет: ' + req.params.subject);
});

// ---------- 8. Router: все маршруты /students вынесены в отдельный файл ----------
app.use('/students', studentsRouter);

// ---------- 9. 404 и обработка ошибок ----------
app.use((req, res) => {
  res.status(404).send('Resource not found');
});

// middleware с 4 параметрами - обработчик ошибок (например, сломанный JSON)
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Bad Request', message: 'Invalid JSON' });
  }
  console.log('Error:', err.message);
  res.status(500).json({ error: 'Server Error' });
});

// защита от HTML в данных формы
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

app.listen(PORT, () => {
  console.log('Express server started: http://localhost:' + PORT);
});
