// Router: все маршруты /students (CRUD из лабы 4, но на Express)
const express = require('express');
const { readStudents, saveStudents } = require('../modules/storage');

const router = express.Router();

const requiredFields = ['name', 'surname', 'age', 'course', 'specialty', 'email', 'gpa', 'subjects', 'skills'];

function notFound(res, id) {
  return res.status(404).json({ error: 'Not Found', message: 'Student with id ' + id + ' not found' });
}

// GET /students
router.get('/', (req, res) => {
  res.json(readStudents());
});

// GET /students/:id
router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const found = readStudents().find((s) => s.id === id);
  if (!found) {
    return notFound(res, id);
  }
  res.json(found);
});

// POST /students
router.post('/', (req, res) => {
  const data = req.body || {};
  if (!data.name) {
    return res.status(400).json({ error: 'Bad Request', message: 'Field "name" is required' });
  }

  const students = readStudents();
  let newId = 1;
  if (students.length > 0) {
    newId = Math.max(...students.map((s) => s.id)) + 1;
  }
  const newStudent = { ...data, id: newId };

  students.push(newStudent);
  saveStudents(students);
  res.status(201).json(newStudent);
});

// PUT /students/:id - полная замена
router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const data = req.body || {};
  const students = readStudents();
  const index = students.findIndex((s) => s.id === id);
  if (index === -1) {
    return notFound(res, id);
  }

  const missing = requiredFields.filter((field) => data[field] === undefined);
  if (missing.length > 0) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'PUT requires all fields. Missing: ' + missing.join(', ')
    });
  }

  students[index] = { ...data, id: id };
  saveStudents(students);
  res.json(students[index]);
});

// PATCH /students/:id - частичное изменение
router.patch('/:id', (req, res) => {
  const id = Number(req.params.id);
  const data = req.body || {};
  const students = readStudents();
  const index = students.findIndex((s) => s.id === id);
  if (index === -1) {
    return notFound(res, id);
  }

  students[index] = { ...students[index], ...data, id: id };
  saveStudents(students);
  res.json(students[index]);
});

// DELETE /students/:id
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const students = readStudents();
  const index = students.findIndex((s) => s.id === id);
  if (index === -1) {
    return notFound(res, id);
  }

  const removed = students.splice(index, 1)[0];
  saveStudents(students);
  res.json({ message: 'Student deleted', student: removed });
});

module.exports = router;
