# Лабораторные работы №2–10: Node.js, HTTP, REST API, Express, View Engine, базы данных, валидация и ошибки, аутентификация

## Запуск
```
npm install          # ставит nodemon
npm start            # обычный запуск (порт 3000)
npm run dev          # запуск через nodemon (авто-перезапуск)
node server.js 4000  # порт можно передать параметром
npm run demo         # демо из лабораторной №2
npm run express      # лаба 5, Express (порт 3001)
npm run dev:express  # то же через nodemon
npm run views        # лаба 6, View Engine (порт 3002)
npm run dev:views    # то же через nodemon
```
Перед этим: `node --version` (v22.x.x) и `npm --version` (10.x.x).

## Структура
| Файл | Что делает |
|------|-----------|
| `server.js` | HTTP-сервер: страницы и JSON (ЛР 3) + REST API (ЛР 4) |
| `students.json` | Хранилище студентов (вместо БД), 10 полей, 2 массива |
| `modules/storage.js` | Чтение и запись students.json через `fs` |
| `modules/logger.js` | Логирование запросов через `events` и запись в `server.log` |
| `lab2/demo.js` | Модули, `global`, `process.argv`, потоки, `pipe` |

## Лаб. 3 — endpoint-ы
| Метод | URL | Результат |
|-------|-----|-----------|
| GET | `/` | HTML-страница |
| GET | `/about` | HTML-страница |
| GET | `/text` | text/plain |
| GET | `/api/student` | JSON студента |
| GET | `/api/subjects` | JSON предметов |
| GET | `/hello?name=Ali` | `Hello, Ali!` |
| POST | `/` | `POST request received` |
| любой другой | — | 404 |

## Лаб. 4 — проектирование REST API (ресурс students)
| Метод | URI | Request Body | Ответ |
|-------|-----|--------------|-------|
| GET | `/students` | не нужен | 200, массив всех студентов |
| GET | `/students/:id` | не нужен | 200, один студент / 404 |
| POST | `/students` | нужен (JSON, поле `name` обязательно) | 201, созданный студент / 400 |
| PUT | `/students/:id` | нужен (JSON, все поля) | 200, студент заменён целиком / 404 / 400 |
| PATCH | `/students/:id` | нужен (JSON, только изменяемые поля) | 200, обновлённый студент / 404 / 400 |
| DELETE | `/students/:id` | не нужен | 200, сообщение об удалении / 404 |

## Status Code
| Ситуация | Код |
|----------|-----|
| GET выполнен успешно | 200 |
| Студент создан (POST) | 201 |
| Студент не найден | 404 |
| Неизвестный endpoint | 404 |
| Неверный JSON | 400 |

## Примеры (Postman / curl)
```
curl http://localhost:3000/students
curl http://localhost:3000/students/4
curl -X POST http://localhost:3000/students -H "Content-Type: application/json" -d "{\"name\":\"Test\",\"age\":18}"
curl -X PATCH http://localhost:3000/students/4 -H "Content-Type: application/json" -d "{\"gpa\":4.0}"
curl -X DELETE http://localhost:3000/students/4
```

## Архитектурная логика
```
Client
  |
Postman
  |
HTTP Request
  v
Node.js HTTP Server (server.js)
  |
URI + Method
  v
REST API Logic (handleStudents)
  |
students (modules/storage.js, fs)
  |
students.json
  v
HTTP Response (JSON)
  v
Client
```

CRUD: Create - POST, Read - GET, Update - PUT, Delete - DELETE (ресурс `/students`).

## Лаб. 5 — Express (app.js, порт 3001)
Файлы: `app.js`, `routes/students.js`, папка `public/` (index.html, form.html, ajax.html, ajax.js, style.css).

| Тема руководства | Где в коде |
|------------------|-----------|
| Начало работы с Express | `express()`, `app.listen` в `app.js` |
| Конвейер и middleware | `app.use(...)`: свой логгер с `next()`, `express.json()`, `express.urlencoded()`, обработчик ошибок |
| Отправка ответа | `res.send`, `res.json`, `res.status`, `res.type`, `res.sendFile` |
| Статические файлы | `express.static('public')` |
| Маршрутизация | `app.get('/about')`, `/text`, `/api/info` |
| Переадресация | `/old-about` (302), `/moved` (301) -> `/about` |
| Параметры строки запроса | `req.query`: `/hello?name=Ali&surname=...`, `/search?q=...` |
| POST и формы | `public/form.html` -> `app.post('/register')`, `req.body` |
| Параметры маршрута | `req.params`: `/users/:id`, `/courses/:course/subjects/:subject` |
| Router | `routes/students.js`, подключён как `app.use('/students', ...)` |
| JSON и AJAX | `public/ajax.html` + `ajax.js` (fetch: GET, POST, DELETE) |

REST API `/students` на Express работает так же, как в лабе 4: GET, GET по id, POST, PUT (полная замена), PATCH (частично), DELETE.

## Лаб. 6 — View Engine (views-app.js, порт 3002)
Файлы: `views-app.js`, папка `views/` (hbs, ejs, pug), `public/views.css`.
Одни и те же страницы (главная, список студентов, один студент) сделаны тремя шаблонизаторами: `/hbs`, `/ejs`, `/pug`.

| Тема | Где в коде |
|------|-----------|
| Представления и движок Handlebars | `section.set('view engine', 'hbs')`, `res.render('students', модель)`, файлы `views/hbs/*.hbs` |
| Частичные представления в Handlebars | `hbs.registerPartials(...)`, `views/hbs/partials/` (`{{> header}}`, `{{> studentCard}}`) |
| Layout в Handlebars | `views/hbs/layout.hbs` с `{{{body}}}` |
| Хелперы в Handlebars | `hbs.registerHelper`: `upper`, `gpaLevel`, `join`, `year` |
| Движок EJS | `views/ejs/*.ejs`, вставки `<%= %>`, `<%- %>`, условия и циклы на JS |
| Движок Pug | `views/pug/*.pug`, отступы вместо тегов |
| Partials и layout в Pug | `extends layout` + `block content`, `include partials/header`, `mixin studentCard` |
| Создание API | `/api`, `/api/stats`, `/api/students` (тот же Router, что в лабе 5) |

В EJS нет встроенного layout, поэтому шапка и подвал подключаются через `include` (partials/header и partials/footer).

### Темы оформления (лаба 6)
Каждый движок имеет свой стиль, подключённый в шаблоне после `views.css`:

| Раздел | Файл стиля | Стиль |
|--------|-----------|-------|
| `/hbs` | `public/themes/hbs.css` | блочный, как в игре-песочнице |
| `/ejs` | `public/themes/ejs.css` | яркий и наклонный, как в королевской битве |
| `/pug` | `public/themes/pug.css` | милый мопс (pug по-английски порода собак) |

## Лаб. 7 — базы данных (MongoDB, MySQL, Sequelize)
Настройки подключения: `config.js` (или переменные окружения `MONGO_URL`, `MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`).
Нужны запущенные MongoDB (порт 27017) и MySQL (порт 3306). База `studentsdb` в MySQL создаётся сама, таблицы и данные тоже (из `students.json`).

| Глава | Команда | Файл | Порт |
|-------|---------|------|------|
| 6. MongoDB, драйвер: подключение, insert, find, update, delete | `npm run demo:mongo` | `lab7/mongo-native.js` | - |
| 6. Express и MongoDB (драйвер) | `npm run mongo:native` | `lab7/mongo-express-native.js` | 3006 |
| 6. Mongoose: схема, CRUD, Express | `npm run mongo` | `mongo-app.js` | 3003 |
| 7. MySQL: createConnection, Promise API, CRUD, пул | `npm run demo:mysql` | `lab7/mysql-demo.js` | - |
| 7. MySQL и Express (пул подключений) | `npm run mysql` | `mysql-app.js` | 3004 |
| 8. Sequelize: модели, запросы, Express, связи | `npm run sequelize` | `sequelize-app.js`, `models/index.js` | 3005 |

Связи в Sequelize: один-ко-многим (группа и студенты), один-к-одному (студент и профиль), многие-ко-многим (студенты и курсы через таблицу `enrollments`).

## Лаб. 8 — валидация и обработка ошибок (встроена в приложения лабы 7)
Приложения `sequelize-app.js` (3005), `mysql-app.js` (3004) и `mongo-app.js` (3003) используют общие модули:

| Файл | Что делает |
|------|-----------|
| `modules/errors.js` | класс `AppError`, фабрика `errors` (по функции на каждый код), `toAppError` (ошибки Sequelize, Mongoose, mysql2, Express превращаются в нужный код), `errorHandler` |
| `modules/validate.js` | проверка полей студента (обязательные, тип, длина, диапазон, формат, список значений, массивы), `parseId`, `parseNumberQuery` |
| `modules/rules.js` | общие правила: список специальностей, шаблоны имени, email, телефона, лимиты |
| `modules/security.js` | `requireRole` (401 и 403 по заголовку `X-API-Key`), `rateLimit` (429) |
| `modules/errorDemo.js` | `GET /errors` и `GET /errors/:code`: вызывает любую ошибку из таблицы для демонстрации |
| `models/index.js` | валидаторы моделей Sequelize (`allowNull`, `unique`, `len`, `is`, `isIn`, `isEmail`, `min`, `max`, свой `validate`) |

Ключи для записи (заголовок `X-API-Key`, GET-запросы открыты):
`admin-123` (всё, включая DELETE) и `editor-456` (создание и изменение, но не удаление).

| Код | Бизнес-ситуация в проекте |
|-----|---------------------------|
| 400 | сломанный JSON, id не число, неверный параметр запроса (`?course=9`), пустое тело PATCH |
| 401 | запись без заголовка `X-API-Key` или с неверным ключом |
| 403 | ключ `editor-456` пытается удалить студента (DELETE только для admin) |
| 404 | нет студента, группы, курса или адреса |
| 409 | повторный email, повторное имя группы, студент уже на курсе, удаление группы со студентами |
| 422 | поля не прошли проверку (имя, возраст, email, GPA, специальность), группы не существует, больше 5 курсов у студента |
| 429 | больше 100 запросов в минуту с одного адреса (`RATE_LIMIT_MAX` меняет лимит) |
| 500 | неожиданная ошибка, наружу уходит только общее сообщение (`GET /errors/500`) |
| 503 | база данных недоступна (`GET /health` и любые запросы к базе) |

Формат любой ошибки: `{ status, error, message, details?, path, timestamp }`.

## Лаб. 9-10 — аутентификация и авторизация (auth-app.js, порт 3007)
Запуск: `npm run auth`, затем в браузере `http://localhost:3007` (страница `public/auth`) или Postman.
Пользователи хранятся в MySQL (таблица `users`), пароли только в виде хэша bcrypt (`bcryptjs`), токены JWT (`jsonwebtoken`).

| Файл | Что делает |
|------|-----------|
| `modules/auth.js` | `hashPassword`, `verifyPassword`, `signToken`, middleware `authenticate` (токен, подпись, срок, `req.user`) и `authorize('admin')` (роль, 403) |
| `models/index.js` | модель `User` (name, email, passwordHash, role: customer или admin) |
| `auth-app.js` | маршруты и создание администратора при запуске |
| `public/auth/` | страница для браузера: регистрация, вход, запросы с токеном |
| `config.js` | секрет JWT, срок токена, данные администратора, лимит попыток входа |

| № | Метод | Маршрут | Доступ |
|---|-------|---------|--------|
| 1 | POST | `/api/register` | все (роль всегда customer) |
| 2 | POST | `/api/login` | все (возвращает JWT) |
| 3 | GET | `/api/students` | все |
| 4 | GET | `/api/profile` | вошедшие (токен) |
| 5 | POST | `/api/students` | только admin |
| 6 | PUT | `/api/students/:id` | только admin |
| 7 | DELETE | `/api/students/:id` | только admin |
| + | GET | `/api/users` | только admin |
| + | PUT | `/api/users/:id/role` | только admin (так выдаётся роль admin) |

Администратор создаётся сервером при первом запуске: `admin@example.com` и пароль `Admin123!` (меняются через `ADMIN_EMAIL`, `ADMIN_PASSWORD`).
Секрет токена задаётся переменной `JWT_SECRET` (в настоящем проекте обязательно).
Токен передаётся в заголовке: `Authorization: Bearer <токен>`.
