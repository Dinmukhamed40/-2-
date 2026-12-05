// Лаб. 2: модули, global, параметры командной строки, файлы, события, потоки, pipe
// запуск: node lab2/demo.js Ali 3
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const { readStudents } = require('../modules/storage');

// 1. параметры приложения
const name = process.argv[2] || 'Student';
const course = process.argv[3] || '1';
console.log('Привет, ' + name + '! Курс: ' + course);

// 2. global
global.appName = 'Student Web Service';
console.log('global.appName =', global.appName);

// 3. свой модуль + файл
const students = readStudents();
console.log('Студентов в файле:', students.length);

// 4. события
const emitter = new EventEmitter();
emitter.on('done', (text) => console.log('Событие done:', text));

// 5. потоки и pipe: копируем students.json в students.backup.json
const source = path.join(__dirname, '..', 'students.json');
const target = path.join(__dirname, '..', 'students.backup.json');

const reader = fs.createReadStream(source, 'utf-8');
const writer = fs.createWriteStream(target);

reader.on('data', (chunk) => console.log('Прочитано символов:', chunk.length));
reader.pipe(writer);

writer.on('finish', () => emitter.emit('done', 'копия создана -> students.backup.json'));
