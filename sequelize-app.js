// Лаба 7 (глава 8) + Лаба 8: Sequelize и Express, валидация и обработка ошибок
// запуск: npm run sequelize  (порт 3005)
//
// Ключ для записи: заголовок X-API-Key
//   admin-123  - может всё (в том числе удалять)
//   editor-456 - может создавать и менять, но не удалять
const express = require('express');
const { Op } = require('sequelize');
const config = require('./config');
const rules = require('./modules/rules');
const { sequelize, Group, Student, Profile, Course } = require('./models');
const ensureDatabase = require('./modules/ensureDb');
const { readStudents } = require('./modules/storage');
const { errors, errorHandler, notFoundHandler } = require('./modules/errors');
const { assertValidStudent, parseId, parseNumberQuery } = require('./modules/validate');
const { requireRole, rateLimit } = require('./modules/security');
const errorDemo = require('./modules/errorDemo');

const app = express();
const PORT = process.argv[2] || 3005;

// роли: кто что может
const canWrite = requireRole('editor', 'admin');
const canDelete = requireRole('admin');

// что подгружать вместе со студентом (связи)
const withRelations = [
  { model: Group, as: 'group' },
  { model: Profile, as: 'profile' },
  { model: Course, as: 'courses', through: { attributes: [] } }
];

const studentFields = ['name', 'surname', 'age', 'course', 'specialty', 'email', 'gpa', 'subjects', 'skills', 'groupId'];

// берём из тела запроса только разрешённые поля
function pick(body, fields) {
  const result = {};
  fields.forEach((field) => {
    if (body && body[field] !== undefined) {
      result[field] = body[field];
    }
  });
  return result;
}

async function findStudentOr404(id) {
  const student = await Student.findByPk(id);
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
  const where = { email: email };
  if (exceptId) {
    where.id = { [Op.ne]: exceptId };
  }
  if (await Student.findOne({ where: where })) {
    throw errors.conflict('Student with email "' + email + '" already exists', [{ field: 'email', message: 'Already in use' }]);
  }
}

// бизнес-правило: группа должна существовать (422)
async function assertGroupExists(groupId) {
  if (groupId === undefined || groupId === null) {
    return;
  }
  if (!Number.isInteger(groupId) || !(await Group.findByPk(groupId))) {
    throw errors.unprocessable('Validation failed', [{ field: 'groupId', message: 'Group does not exist' }]);
  }
}

// ---------- middleware ----------
app.use((req, res, next) => {
  console.log('Method:', req.method);
  console.log('URL:', req.url);
  next();
});
app.use(rateLimit(config.rateLimit));          // 429
app.use(express.json());                       // сломанный JSON даст 400

// демонстрация всех кодов
app.use('/errors', errorDemo);

// проверка состояния сервиса: 200 или 503
app.get('/health', async (req, res) => {
  try {
    await sequelize.authenticate();
  } catch (err) {
    throw errors.unavailable('Database is not available');
  }
  res.json({ status: 'ok', database: 'up' });
});

// ---------- студенты ----------

// GET /students?course=3&minGpa=3.5&search=ai&sort=gpa&limit=10
app.get('/students', async (req, res) => {
  const course = parseNumberQuery(req.query.course, 'course', 1, 6, true);
  const minGpa = parseNumberQuery(req.query.minGpa, 'minGpa', 0, 4, false);
  const limit = parseNumberQuery(req.query.limit, 'limit', 1, 100, true);
  if (req.query.sort !== undefined && !['id', 'gpa'].includes(req.query.sort)) {
    throw errors.badRequest('Query parameter "sort" must be "id" or "gpa"');
  }

  const where = {};
  if (course !== undefined) {
    where.course = course;
  }
  if (minGpa !== undefined) {
    where.gpa = { [Op.gte]: minGpa };
  }
  if (req.query.search) {
    where.name = { [Op.like]: '%' + req.query.search + '%' };
  }

  const options = {
    where: where,
    order: req.query.sort === 'gpa' ? [['gpa', 'DESC']] : [['id', 'ASC']],
    include: withRelations
  };
  if (limit !== undefined) {
    options.limit = limit;
  }
  res.json(await Student.findAll(options));
});

// GET /students/:id
app.get('/students/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const student = await Student.findByPk(id, { include: withRelations });
  if (!student) {
    throw errors.notFound('Student with id ' + id + ' not found');
  }
  res.json(student);
});

// POST /students (401, 403, 422, 409)
app.post('/students', canWrite, async (req, res) => {
  assertValidStudent(req.body, { partial: false });
  const data = pick(req.body, studentFields);
  await assertGroupExists(data.groupId);
  await assertEmailFree(data.email);

  const student = await Student.create(data);
  res.status(201).json(student);
});

// PUT /students/:id - заменить данные (нужны все обязательные поля)
app.put('/students/:id', canWrite, async (req, res) => {
  const id = parseId(req.params.id);
  const student = await findStudentOr404(id);

  assertValidStudent(req.body, { partial: false });
  const data = pick(req.body, studentFields);
  await assertGroupExists(data.groupId);
  await assertEmailFree(data.email, id);

  await student.update(data);
  res.json(await Student.findByPk(id, { include: withRelations }));
});

// PATCH /students/:id - изменить только присланные поля
app.patch('/students/:id', canWrite, async (req, res) => {
  const id = parseId(req.params.id);
  const student = await findStudentOr404(id);

  assertValidStudent(req.body, { partial: true });
  const data = pick(req.body, studentFields);
  if (Object.keys(data).length === 0) {
    throw errors.badRequest('Request body has no fields to update');
  }
  await assertGroupExists(data.groupId);
  await assertEmailFree(data.email, id);

  await student.update(data);
  res.json(await Student.findByPk(id, { include: withRelations }));
});

// DELETE /students/:id - только admin (403 для editor)
app.delete('/students/:id', canDelete, async (req, res) => {
  const student = await findStudentOr404(parseId(req.params.id));
  await student.destroy();
  res.json({ message: 'Student deleted' });
});

// ---------- один-к-одному: профиль студента ----------

// GET /students/:id/profile
app.get('/students/:id/profile', async (req, res) => {
  const student = await findStudentOr404(parseId(req.params.id));
  const profile = await student.getProfile();
  if (!profile) {
    throw errors.notFound('Profile not found');
  }
  res.json(profile);
});

// PUT /students/:id/profile - создать или изменить профиль
app.put('/students/:id/profile', canWrite, async (req, res) => {
  const student = await findStudentOr404(parseId(req.params.id));
  const data = pick(req.body, ['bio', 'phone']);

  const problems = [];
  if (data.bio !== undefined && (typeof data.bio !== 'string' || data.bio.length > 500)) {
    problems.push({ field: 'bio', message: 'Must be a string up to 500 characters' });
  }
  if (data.phone !== undefined && (typeof data.phone !== 'string' || !rules.phonePattern.test(data.phone))) {
    problems.push({ field: 'phone', message: 'Must be a phone number, for example +7 701 123 45 67' });
  }
  if (problems.length > 0) {
    throw errors.unprocessable('Validation failed', problems);
  }

  let profile = await student.getProfile();
  if (profile) {
    await profile.update(data);
  } else {
    profile = await student.createProfile(data);
  }
  res.json(profile);
});

// ---------- многие-ко-многим: курсы студента ----------

// POST /students/:id/courses  {"courseId": 2}
app.post('/students/:id/courses', canWrite, async (req, res) => {
  const student = await findStudentOr404(parseId(req.params.id));

  const courseId = req.body && req.body.courseId;
  if (!Number.isInteger(courseId) || courseId < 1) {
    throw errors.unprocessable('Validation failed', [{ field: 'courseId', message: 'Must be a positive integer' }]);
  }
  const course = await Course.findByPk(courseId);
  if (!course) {
    throw errors.notFound('Course with id ' + courseId + ' not found');
  }

  // бизнес-правила: нельзя записаться дважды (409), не больше 5 курсов (422)
  if (await student.hasCourse(course)) {
    throw errors.conflict('Student is already enrolled in this course');
  }
  if ((await student.countCourses()) >= rules.maxCoursesPerStudent) {
    throw errors.unprocessable('A student cannot study more than ' + rules.maxCoursesPerStudent + ' courses');
  }

  await student.addCourse(course);
  res.status(201).json(await Student.findByPk(student.id, { include: withRelations }));
});

// DELETE /students/:id/courses/:courseId
app.delete('/students/:id/courses/:courseId', canWrite, async (req, res) => {
  const student = await findStudentOr404(parseId(req.params.id));
  const courseId = parseId(req.params.courseId);

  const course = await Course.findByPk(courseId);
  if (!course || !(await student.hasCourse(course))) {
    throw errors.notFound('Student is not enrolled in course ' + courseId);
  }
  await student.removeCourse(course);
  res.json(await Student.findByPk(student.id, { include: withRelations }));
});

// ---------- группы (один-ко-многим) ----------

// GET /groups
app.get('/groups', async (req, res) => {
  const groups = await Group.findAll({
    include: [{ model: Student, as: 'students', attributes: ['id', 'name', 'surname'] }],
    order: [['id', 'ASC']]
  });
  res.json(groups);
});

// POST /groups
app.post('/groups', canWrite, async (req, res) => {
  const name = req.body && req.body.name;
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 50) {
    throw errors.unprocessable('Validation failed', [{ field: 'name', message: 'Must be a string from 2 to 50 characters' }]);
  }
  if (await Group.findOne({ where: { name: name.trim() } })) {
    throw errors.conflict('Group "' + name.trim() + '" already exists', [{ field: 'name', message: 'Already in use' }]);
  }
  res.status(201).json(await Group.create({ name: name.trim() }));
});

// DELETE /groups/:id - нельзя удалить группу, в которой есть студенты (409)
app.delete('/groups/:id', canDelete, async (req, res) => {
  const id = parseId(req.params.id);
  const group = await Group.findByPk(id);
  if (!group) {
    throw errors.notFound('Group with id ' + id + ' not found');
  }
  if ((await Student.count({ where: { groupId: id } })) > 0) {
    throw errors.conflict('Group has students, move or delete them first');
  }
  await group.destroy();
  res.json({ message: 'Group deleted' });
});

// ---------- курсы ----------

// GET /courses
app.get('/courses', async (req, res) => {
  const courses = await Course.findAll({
    include: [{ model: Student, as: 'students', attributes: ['id', 'name'], through: { attributes: [] } }],
    order: [['id', 'ASC']]
  });
  res.json(courses);
});

// POST /courses
app.post('/courses', canWrite, async (req, res) => {
  const title = req.body && req.body.title;
  if (typeof title !== 'string' || title.trim().length < 2 || title.trim().length > 100) {
    throw errors.unprocessable('Validation failed', [{ field: 'title', message: 'Must be a string from 2 to 100 characters' }]);
  }
  if (await Course.findOne({ where: { title: title.trim() } })) {
    throw errors.conflict('Course "' + title.trim() + '" already exists', [{ field: 'title', message: 'Already in use' }]);
  }
  res.status(201).json(await Course.create({ title: title.trim() }));
});

// ---------- 404 и общий обработчик ошибок (всегда в самом конце) ----------
app.use(notFoundHandler);
app.use(errorHandler);

// ---------- заполнение таблиц при первом запуске ----------
async function seed() {
  if ((await Student.count()) > 0) {
    return;
  }

  const groups = [await Group.create({ name: 'CS-31' }), await Group.create({ name: 'SE-32' })];
  const courses = {};

  const list = readStudents();
  for (let i = 0; i < list.length; i++) {
    const data = list[i];
    const student = await Student.create({
      name: data.name,
      surname: data.surname,
      age: data.age,
      course: data.course,
      specialty: data.specialty,
      email: data.email,
      gpa: data.gpa,
      subjects: data.subjects,
      skills: data.skills,
      groupId: groups[i % 2].id
    });

    // курсы берём из предметов студента
    for (const title of data.subjects || []) {
      if (!courses[title]) {
        courses[title] = await Course.create({ title: title });
      }
      await student.addCourse(courses[title]);
    }

    // профиль только у первых трёх студентов
    if (i < 3) {
      await student.createProfile({ bio: 'Студент ' + data.name + ', специальность ' + data.specialty, phone: '+7 700 000 00 0' + i });
    }
  }
  console.log('Таблицы заполнены данными из students.json');
}

async function start() {
  await ensureDatabase();
  await sequelize.authenticate();
  console.log('Подключились к MySQL через Sequelize');

  await sequelize.sync();     // создаёт таблицы, если их ещё нет
  await seed();

  app.listen(PORT, () => {
    console.log('Sequelize server started: http://localhost:' + PORT);
  });
}

start().catch((err) => {
  console.log('Не удалось запустить Sequelize:', err.message);
  process.exit(1);
});
