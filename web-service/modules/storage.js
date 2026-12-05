// работа с students.json через fs
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'students.json');

function readStudents() {
  const text = fs.readFileSync(file, 'utf-8');
  return JSON.parse(text);
}

function saveStudents(students) {
  fs.writeFileSync(file, JSON.stringify(students, null, 2), 'utf-8');
}

module.exports = { readStudents, saveStudents };
