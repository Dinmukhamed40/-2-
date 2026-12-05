// Лаба 7, глава 6: Express и MongoDB (драйвер без Mongoose)
// запуск: npm run mongo:native  (порт 3006)
const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const config = require('../config');

const app = express();
const PORT = process.argv[2] || 3006;

const client = new MongoClient(config.mongoUrl, { serverSelectionTimeoutMS: 5000 });
let students;

app.use(express.json());

function badId(res) {
  return res.status(400).json({ error: 'Bad Request', message: 'Invalid id' });
}

// GET /students
app.get('/students', async (req, res) => {
  const list = await students.find().toArray();
  res.json(list);
});

// GET /students/:id
app.get('/students/:id', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return badId(res);
  }
  const student = await students.findOne({ _id: new ObjectId(req.params.id) });
  if (!student) {
    return res.status(404).json({ error: 'Not Found' });
  }
  res.json(student);
});

// POST /students
app.post('/students', async (req, res) => {
  if (!req.body || !req.body.name) {
    return res.status(400).json({ error: 'Bad Request', message: 'Field "name" is required' });
  }
  const result = await students.insertOne(req.body);
  res.status(201).json({ _id: result.insertedId, ...req.body });
});

// PUT /students/:id
app.put('/students/:id', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return badId(res);
  }
  const result = await students.updateOne({ _id: new ObjectId(req.params.id) }, { $set: req.body });
  if (result.matchedCount === 0) {
    return res.status(404).json({ error: 'Not Found' });
  }
  res.json(await students.findOne({ _id: new ObjectId(req.params.id) }));
});

// DELETE /students/:id
app.delete('/students/:id', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return badId(res);
  }
  const result = await students.deleteOne({ _id: new ObjectId(req.params.id) });
  if (result.deletedCount === 0) {
    return res.status(404).json({ error: 'Not Found' });
  }
  res.json({ message: 'Student deleted' });
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Bad Request', message: 'Invalid JSON' });
  }
  res.status(500).json({ error: 'Server Error', message: err.message });
});

async function start() {
  await client.connect();
  students = client.db().collection('students_native');
  app.listen(PORT, () => {
    console.log('Express + MongoDB started: http://localhost:' + PORT);
  });
}

start().catch((err) => {
  console.log('Не удалось подключиться к MongoDB:', err.message);
  process.exit(1);
});
