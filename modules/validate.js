// Лаба 8: проверка входных данных (валидация запросов)
const rules = require('./rules');
const { errors } = require('./errors');

function isText(value) {
  return typeof value === 'string';
}

// проверяет поля студента, возвращает список проблем [{ field, message }]
// partial = true: для PATCH, обязательные поля не требуются
function checkStudent(data, partial) {
  const problems = [];
  const add = (field, message) => problems.push({ field: field, message: message });
  const has = (field) => data[field] !== undefined;

  // 1. обязательные поля (required)
  if (!partial) {
    rules.requiredFields.forEach((field) => {
      if (data[field] === undefined || data[field] === null || data[field] === '') {
        add(field, 'Field is required');
      }
    });
  }

  // 2. имя и фамилия: тип, длина, формат (регулярное выражение)
  if (has('name') && data.name !== '') {
    if (!isText(data.name)) {
      add('name', 'Must be a string');
    } else if (data.name.trim().length < 2 || data.name.trim().length > 100) {
      add('name', 'Length must be from 2 to 100 characters');
    } else if (!rules.namePattern.test(data.name.trim())) {
      add('name', 'Only letters, spaces, hyphens and apostrophes are allowed');
    }
  }
  if (has('surname') && data.surname !== '' && data.surname !== null) {
    if (!isText(data.surname)) {
      add('surname', 'Must be a string');
    } else if (data.surname.trim().length > 100) {
      add('surname', 'Length must be up to 100 characters');
    } else if (!rules.namePattern.test(data.surname.trim())) {
      add('surname', 'Only letters, spaces, hyphens and apostrophes are allowed');
    }
  }

  // 3. числа: целое число и диапазон
  if (has('age') && data.age !== null) {
    if (!Number.isInteger(data.age)) {
      add('age', 'Must be an integer');
    } else if (data.age < 15 || data.age > 100) {
      add('age', 'Must be between 15 and 100');
    }
  }
  if (has('course') && data.course !== null) {
    if (!Number.isInteger(data.course)) {
      add('course', 'Must be an integer');
    } else if (data.course < 1 || data.course > 6) {
      add('course', 'Must be between 1 and 6');
    }
  }
  if (has('gpa') && data.gpa !== null) {
    if (typeof data.gpa !== 'number' || !Number.isFinite(data.gpa)) {
      add('gpa', 'Must be a number');
    } else if (data.gpa < 0 || data.gpa > 4) {
      add('gpa', 'Must be between 0 and 4');
    }
  }

  // 4. email: формат
  if (has('email') && data.email !== '' && data.email !== null) {
    if (!isText(data.email)) {
      add('email', 'Must be a string');
    } else if (data.email.length > 100 || !rules.emailPattern.test(data.email)) {
      add('email', 'Must be a valid email address');
    }
  }

  // 5. специальность: значение из списка (enum)
  if (has('specialty') && data.specialty !== null) {
    if (!rules.specialties.includes(data.specialty)) {
      add('specialty', 'Must be one of: ' + rules.specialties.join(', '));
    }
  }

  // 6. списки: массив строк, ограничение размера
  ['subjects', 'skills'].forEach((field) => {
    if (!has(field) || data[field] === null) {
      return;
    }
    if (!Array.isArray(data[field])) {
      add(field, 'Must be an array');
    } else if (data[field].length > rules.maxListItems) {
      add(field, 'No more than ' + rules.maxListItems + ' items allowed');
    } else if (data[field].some((item) => !isText(item) || item.trim() === '' || item.length > 50)) {
      add(field, 'Every item must be a non-empty string up to 50 characters');
    }
  });

  return problems;
}

// выбрасывает 400 (тело не объект) или 422 (поля неверные)
function assertValidStudent(data, options) {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw errors.badRequest('Request body must be a JSON object');
  }
  const problems = checkStudent(data, options && options.partial === true);
  if (problems.length > 0) {
    throw errors.unprocessable('Validation failed', problems);
  }
}

// id из адреса: целое положительное число, иначе 400
function parseId(value) {
  if (!/^[1-9]\d{0,9}$/.test(String(value))) {
    throw errors.badRequest('Id must be a positive integer');
  }
  return Number(value);
}

// числовой параметр строки запроса (?course=3), иначе 400
function parseNumberQuery(value, name, min, max, integer) {
  if (value === undefined) {
    return undefined;
  }
  const number = Number(value);
  if (value === '' || Number.isNaN(number) || (integer && !Number.isInteger(number)) || number < min || number > max) {
    throw errors.badRequest('Query parameter "' + name + '" must be ' + (integer ? 'an integer' : 'a number') + ' from ' + min + ' to ' + max);
  }
  return number;
}

module.exports = { checkStudent, assertValidStudent, parseId, parseNumberQuery };
