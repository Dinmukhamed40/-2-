const http = require('http');
const { readStudents, saveStudents } = require('./modules/storage');
const logger = require('./modules/logger');

// порт можно передать так: node server.js 4000
const PORT = process.argv[2] || 3000;

const student = {
  id: 1,
  name: 'Student Name',
  course: 3,
  specialty: 'Computer Science'
};

// поля, которые обязательны при PUT (полная замена)
const requiredFields = ['name', 'surname', 'age', 'course', 'specialty', 'email', 'gpa', 'subjects', 'skills'];

const subjects = {
  subjects: ['Web Services', 'Database', 'Software Engineering']
};

const mainPage = `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>Simple Student Web Service</title>
  <style>
    body { font-family: Arial, sans-serif; max-width: 700px; margin: 30px auto; padding: 0 15px; }
    img { width: 200px; border-radius: 8px; }
    li { margin: 6px 0; }
  </style>
</head>
<body>
  <h1>Simple Student Web Service</h1>

  <img src="https://picsum.photos/200" alt="foto">

  <h2>Обо мне</h2>
  <p>Меня зовут Student Name, я студент 3 курса, специальность Computer Science.
  Учусь делать веб-сервисы на Node.js. Интересуюсь программированием и базами данных.</p>

  <h2>Ссылки</h2>
  <ul>
    <li><a href="/api/student">Данные студента (JSON)</a></li>
    <li><a href="/api/subjects">Предметы (JSON)</a></li>
    <li><a href="/text">Текстовый ответ</a></li>
    <li><a href="/hello?name=Ali&surname=Nurlanov&age=20&year=3">Приветствие для Ali (с фамилией, возрастом и годом)</a></li>
    <li><a href="/about">Подробнее обо мне (HTML)</a></li>
    <li><a href="/students">Список студентов (REST API)</a></li>
    <li><a href="/students/1">Студент с id = 1</a></li>
    <li><a href="/qwerty">Несуществующая страница (404)</a></li>
  </ul>
</body>
</html>`;

const aboutPage = `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>О студенте</title>
</head>
<body>
  <h1>Student Name</h1>
  <p>Курс: 3</p>
  <p>Специальность: Computer Science</p>
  <p>Хобби: программирование, музыка, спорт.</p>
  <a href="/">← На главную</a>
</body>
</html>`;

function send(res, status, type, body) {
  res.writeHead(status, { 'Content-Type': type + '; charset=utf-8' });
  res.end(body);
}

function sendJson(res, status, data) {
  send(res, status, 'application/json', JSON.stringify(data));
}

// читаем тело запроса
function readBody(req, callback) {
  let data = '';
  req.on('data', (chunk) => {
    data += chunk;
  });
  req.on('end', () => callback(data));
}

// ---------- REST: /students ----------
function handleStudents(req, res, id) {
  const students = readStudents();

  // GET /students
  if (req.method === 'GET' && id === null) {
    return sendJson(res, 200, students);
  }

  // GET /students/:id
  if (req.method === 'GET') {
    const found = students.find((s) => s.id === id);
    if (!found) {
      return sendJson(res, 404, { error: 'Not Found', message: 'Student with id ' + id + ' not found' });
    }
    return sendJson(res, 200, found);
  }

  // POST /students
  if (req.method === 'POST' && id === null) {
    return readBody(req, (body) => {
      let data;
      try {
        data = JSON.parse(body);
      } catch (e) {
        return sendJson(res, 400, { error: 'Bad Request', message: 'Invalid JSON' });
      }
      if (!data.name) {
        return sendJson(res, 400, { error: 'Bad Request', message: 'Field "name" is required' });
      }

      let newId = 1;
      if (students.length > 0) {
        newId = Math.max(...students.map((s) => s.id)) + 1;
      }
      const newStudent = { ...data, id: newId };

      students.push(newStudent);
      saveStudents(students);
      sendJson(res, 201, newStudent);
    });
  }

  // PUT /students/:id - полная замена, PATCH /students/:id - частичное изменение
  if ((req.method === 'PUT' || req.method === 'PATCH') && id !== null) {
    return readBody(req, (body) => {
      let data;
      try {
        data = JSON.parse(body);
      } catch (e) {
        return sendJson(res, 400, { error: 'Bad Request', message: 'Invalid JSON' });
      }
      if (typeof data !== 'object' || data === null || Array.isArray(data)) {
        return sendJson(res, 400, { error: 'Bad Request', message: 'Body must be a JSON object' });
      }

      const index = students.findIndex((s) => s.id === id);
      if (index === -1) {
        return sendJson(res, 404, { error: 'Not Found', message: 'Student with id ' + id + ' not found' });
      }

      if (req.method === 'PUT') {
        // PUT: нужны все поля, старый объект заменяется целиком
        const missing = requiredFields.filter((field) => data[field] === undefined);
        if (missing.length > 0) {
          return sendJson(res, 400, {
            error: 'Bad Request',
            message: 'PUT requires all fields. Missing: ' + missing.join(', ')
          });
        }
        data.id = id;
        students[index] = { id: id, ...data };
      } else {
        // PATCH: меняем только присланные поля
        students[index] = { ...students[index], ...data, id: id };
      }

      saveStudents(students);
      sendJson(res, 200, students[index]);
    });
  }

  // DELETE /students/:id
  if (req.method === 'DELETE' && id !== null) {
    const index = students.findIndex((s) => s.id === id);
    if (index === -1) {
      return sendJson(res, 404, { error: 'Not Found', message: 'Student with id ' + id + ' not found' });
    }
    const removed = students.splice(index, 1)[0];
    saveStudents(students);
    return sendJson(res, 200, { message: 'Student deleted', student: removed });
  }

  sendJson(res, 405, { error: 'Method Not Allowed' });
}

// ---------- сервер ----------
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost:' + PORT);
  const path = url.pathname;

  logger.emit('request', req.method, req.url);

  // /students и /students/5
  const match = path.match(/^\/students(?:\/(\d+))?$/);
  if (match) {
    const id = match[1] ? Number(match[1]) : null;
    return handleStudents(req, res, id);
  }

  if (req.method === 'POST' && path === '/') {
    return send(res, 200, 'text/plain', 'POST request received');
  }

  if (req.method !== 'GET') {
    return send(res, 405, 'text/plain', 'Method not allowed');
  }

  if (path === '/') {
    send(res, 200, 'text/html', mainPage);
  } else if (path === '/about') {
    send(res, 200, 'text/html', aboutPage);
  } else if (path === '/text') {
    send(res, 200, 'text/plain', 'Hello, Web Services!');
  } else if (path === '/json') {
    sendJson(res, 200, { message: 'JSON data' });
  } else if (path === '/html') {
    send(res, 200, 'text/html', '<h1>HTML page</h1>');
  } else if (path === '/api/student') {
    sendJson(res, 200, student);
  } else if (path === '/api/subjects') {
    sendJson(res, 200, subjects);
  } else if (path === '/hello') {
    const name = url.searchParams.get('name') || 'Student';
    const surname = url.searchParams.get('surname');
    const age = url.searchParams.get('age');
    const year = url.searchParams.get('year');

    let text = 'Hello, ' + name;
    if (surname) {
      text += ' ' + surname;
    }
    text += '!';
    if (age) {
      text += ' Age: ' + age + '.';
    }
    if (year) {
      text += ' Year of study: ' + year + '.';
    }
    send(res, 200, 'text/plain', text);
  } else {
    send(res, 404, 'text/plain', 'Resource not found');
  }
});

server.listen(PORT, () => {
  console.log('Server started: http://localhost:' + PORT);
});
