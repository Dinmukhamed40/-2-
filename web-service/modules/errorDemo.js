// Лаба 8: демонстрация всех кодов из таблицы
//   GET /errors        - список кодов
//   GET /errors/:code  - вызывает ошибку с этим кодом
const express = require('express');
const { errors } = require('./errors');

const router = express.Router();

const samples = {
  400: { when: 'сломанный JSON, неверный id, неверный параметр запроса', make: () => errors.badRequest('Example: invalid request') },
  401: { when: 'нет ключа X-API-Key или он неверный', make: () => errors.unauthorized('Example: header X-API-Key is required') },
  403: { when: 'ключ верный, но роли не хватает (editor пытается удалить)', make: () => errors.forbidden('Example: role "editor" is not allowed to delete') },
  404: { when: 'студента, группы или курса нет', make: () => errors.notFound('Example: student not found') },
  409: { when: 'повторный email, повторное имя группы, студент уже на курсе', make: () => errors.conflict('Example: email is already used') },
  422: { when: 'поля не прошли проверку, превышен лимит курсов', make: () => errors.unprocessable('Example: validation failed', [{ field: 'gpa', message: 'Must be between 0 and 4' }]) },
  429: { when: 'слишком много запросов за минуту', make: () => errors.tooManyRequests(30) },
  500: { when: 'неожиданная ошибка в коде сервера', make: () => new Error('Example: unexpected crash') },
  503: { when: 'база данных недоступна', make: () => errors.unavailable('Example: database is not available') }
};

router.get('/', (req, res) => {
  const list = Object.keys(samples).map((code) => ({ code: Number(code), when: samples[code].when, try: 'GET /errors/' + code }));
  res.json(list);
});

router.get('/:code', (req, res) => {
  const sample = samples[req.params.code];
  if (!sample) {
    throw errors.notFound('No demo for code ' + req.params.code);
  }
  throw sample.make();
});

module.exports = router;
