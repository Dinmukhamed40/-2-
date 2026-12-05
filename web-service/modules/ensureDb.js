// создаёт базу данных MySQL, если её ещё нет
const mysql = require('mysql2/promise');
const config = require('../config');

async function ensureDatabase() {
  const cfg = config.mysql;
  const connection = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password
  });
  await connection.query('CREATE DATABASE IF NOT EXISTS `' + cfg.database + '` CHARACTER SET utf8mb4');
  await connection.end();
}

module.exports = ensureDatabase;
