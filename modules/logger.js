// логгер на событиях (EventEmitter) + запись в файл через stream
const EventEmitter = require('events');
const fs = require('fs');
const path = require('path');

const emitter = new EventEmitter();
const logFile = fs.createWriteStream(path.join(__dirname, '..', 'server.log'), { flags: 'a' });

emitter.on('request', (method, url) => {
  const line = new Date().toISOString() + ' ' + method + ' ' + url;
  console.log('Method:', method);
  console.log('URL:', url);
  logFile.write(line + '\n');
});

emitter.on('error', (message) => {
  console.log('Error:', message);
  logFile.write(new Date().toISOString() + ' ERROR ' + message + '\n');
});

module.exports = emitter;
