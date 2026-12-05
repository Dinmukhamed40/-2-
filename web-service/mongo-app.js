// Лаба 7 (глава 6) + Лаба 8: Mongoose и Express, валидация и обработка ошибок
// запуск: npm run mongo  (порт 3003)
//

const express = require('express');
const mongoose = require('mongoose');
const config = require('./config');
const rules = require('./modules/rules');
const { readStudents } = require('./modules/storage');
const { errors, errorHandler, notFoundHandler } = require('./modules/errors');
const { assertValidStudent, parseNumberQuery } = require('./modules/validate');
const { requireRole, rateLimit } = require('./modules/security');
const errorDemo = require('./modules/errorDemo');

const canWrite = requireRole('editor', 'admin');
const canDelete = requireRole('admin');

// ---------- схема: какие поля бывают у студента и какие у них правила ----------
const integerRule = { validator: Number.isInteger, message: 'Must be an integer' };
const shortList = {
  validator: (list) => list.length <= rules.maxListItems,
  message: 'No more than ' + rules.maxListItems + ' items allowed'
};

const studentSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Field is required'],                       // обязательное поле
    trim: true,
    minlength: [2, 'Length must be from 2 to 100 characters'],   // длина
    maxlength: [100, 'Length must be from 2 to 100 characters'],
    match: [rules.namePattern, 'Only letters, spaces, hyphens and apostrophes are allowed']   // формат
  },
  surname: { type: String, trim: true, default: '', maxlength: [100, 'Length must be up to 100 characters'] },
  age: { type: Number, min: [15, 'Must be between 15 and 100'], max: [100, 'Must be between 15 and 100'], validate: integerRule },
  course: { type: Number, min: [1, 'Must be between 1 and 6'], max: [6, 'Must be between 1 and 6'], default: 1, validate: integerRule },
  specialty: {
    type: String,
    enum: { values: rules.specialties, message: 'Must be one of: ' + rules.specialties.join(', ') },   // значение из списка
    default: 'Computer Science'
  },
  email: {
    type: String,
    required: [true, 'Field is required'],
    unique: true,                                                // уникальность (индекс)
    lowercase: true,
    trim: true,
    match: [rules.emailPattern, 'Must be a valid email address']
  },
  gpa: { type: Number, min: [0, 'Must be between 0 and 4'], max: [4, 'Must be between 0 and 4'], default: 0 },
  subjects: { type: [String], validate: shortList },             // своя функция проверки
  skills: { type: [String], validate: shortList },
  createdAt: { type: Date, default: Date.now }
});

// модель: через неё мы работаем с коллекцией students
const Student = mongoose.model('Student', studentSchema);

// id в MongoDB это ObjectId (24 символа), иначе 400
function parseObjectId(value) {
  if (!mongoose.isValidObjectId(value) || String(value).length !== 24) {
    throw errors.badRequest('Id must be a valid ObjectId (24 hex characters)');
  }
  return String(value);
}

async function assertEmailFree(Model, email, exceptId) {
  if (!email) {
    return;
  }
  const found = await Model.findOne({ email: String(email).trim().toLowerCase() });
  if (found && String(found._id) !== String(exceptId)) {
    throw errors.conflict('Student with email "' + email + '" already exists', [{ field: 'email', message: 'Already in use' }]);
  }
}

// приложение собирается функцией, чтобы его можно было проверить и без MongoDB
function buildApp(Model) {
  const app = express();

  app.use((req, res, next) => {
    console.log('Method:', req.method);
    console.log('URL:', req.url);
    next();
  });
  app.use(rateLimit(config.rateLimit));      // 429
  app.use(express.json());                   // сломанный JSON даст 400

  app.use('/errors', errorDemo);

  // проверка состояния: 200 или 503
  app.get('/health', (req, res) => {
    if (mongoose.connection.readyState !== 1 && !app.locals.skipConnectionCheck) {
      throw errors.unavailable('Database is not available');
    }
    res.json({ status: 'ok', database: 'up' });
  });

  // GET /students (фильтры: ?course=3&minGpa=3.5)
  app.get('/students', async (req, res) => {
    const course = parseNumberQuery(req.query.course, 'course', 1, 6, true);
    const minGpa = parseNumberQuery(req.query.minGpa, 'minGpa', 0, 4, false);
    const filter = {};
    if (course !== undefined) {
      filter.course = course;
    }
    if (minGpa !== undefined) {
      filter.gpa = { $gte: minGpa };
    }
    res.json(await Model.find(filter).sort({ name: 1 }));
  });

  // GET /students/stats - агрегация
  app.get('/students/stats', async (req, res) => {
    const result = await Model.aggregate([
      { $group: { _id: null, count: { $sum: 1 }, avgGpa: { $avg: '$gpa' }, maxGpa: { $max: '$gpa' } } }
    ]);
    res.json(result[0] || { count: 0 });
  });

  // GET /students/:id
  app.get('/students/:id', async (req, res) => {
    const id = parseObjectId(req.params.id);
    const student = await Model.findById(id);
    if (!student) {
      throw errors.notFound('Student with id ' + id + ' not found');
    }
    res.json(student);
  });

  // POST /students
  app.post('/students', canWrite, async (req, res) => {
    assertValidStudent(req.body, { partial: false });
    await assertEmailFree(Model, req.body.email);
    res.status(201).json(await Model.create(req.body));
  });

  // PUT (нужны все обязательные поля) и PATCH (только изменяемые поля)
  function updateStudent(partial) {
    return async (req, res) => {
      const id = parseObjectId(req.params.id);
      if (!(await Model.findById(id))) {
        throw errors.notFound('Student with id ' + id + ' not found');
      }
      assertValidStudent(req.body, { partial: partial });
      if (partial && Object.keys(req.body).length === 0) {
        throw errors.badRequest('Request body has no fields to update');
      }
      await assertEmailFree(Model, req.body.email, id);

      const student = await Model.findByIdAndUpdate(id, req.body, {
        new: true,             // вернуть уже изменённый документ
        runValidators: true    // проверять правила схемы и при обновлении
      });
      res.json(student);
    };
  }
  app.put('/students/:id', canWrite, updateStudent(false));
  app.patch('/students/:id', canWrite, updateStudent(true));

  // DELETE /students/:id - только admin
  app.delete('/students/:id', canDelete, async (req, res) => {
    const id = parseObjectId(req.params.id);
    const student = await Model.findByIdAndDelete(id);
    if (!student) {
      throw errors.notFound('Student with id ' + id + ' not found');
    }
    res.json({ message: 'Student deleted', student: student });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

async function start() {
  await mongoose.connect(config.mongoUrl, { serverSelectionTimeoutMS: 5000 });
  console.log('Подключились к MongoDB');

  // если коллекция пустая, заполняем её данными из students.json
  if ((await Student.countDocuments()) === 0) {
    const list = readStudents().map((s) => {
      const copy = { ...s };
      delete copy.id;           // у MongoDB свой идентификатор _id
      return copy;
    });
    await Student.insertMany(list);
    console.log('Добавлено студентов из students.json:', list.length);
  }

  const PORT = process.argv[2] || 3003;
  buildApp(Student).listen(PORT, () => {
    console.log('Mongoose server started: http://localhost:' + PORT);
  });
}

if (require.main === module) {
  start().catch((err) => {
    console.log('Не удалось подключиться к MongoDB:', err.message);
    process.exit(1);
  });
}

module.exports = { buildApp, Student, studentSchema };
