// Лаба 7, глава 7: MySQL через драйвер mysql2
// запуск: npm run demo:mysql
const mysql = require('mysql2');
const mysqlPromise = require('mysql2/promise');
const config = require('../config');
const ensureDatabase = require('../modules/ensureDb');

// ---------- 1. createConnection и обычные запросы (callback) ----------
function callbackDemo(next) {
  console.log('--- 1. createConnection (callback) ---');

  const connection = mysql.createConnection(config.mysql);

  connection.connect((err) => {
    if (err) {
      console.log('Ошибка подключения:', err.message);
      return;
    }
    console.log('Подключились к MySQL');

    connection.query('SELECT 1 + 1 AS result', (err, results) => {
      if (err) {
        console.log('Ошибка запроса:', err.message);
      } else {
        console.log('1 + 1 =', results[0].result);
      }

      // закрываем подключение, потом идём дальше
      connection.end(() => {
        console.log('Подключение закрыто');
        next();
      });
    });
  });
}

// ---------- 2. Promise API и основные операции (CRUD) ----------
async function promiseDemo() {
  console.log('--- 2. Promise API (async/await) ---');

  const connection = await mysqlPromise.createConnection(config.mysql);

  await connection.query('DROP TABLE IF EXISTS demo_students');
  await connection.query(
    'CREATE TABLE demo_students (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL, course INT)'
  );
  console.log('Таблица demo_students создана');

  // INSERT: знаки ? защищают от SQL-инъекций
  const [insertResult] = await connection.query(
    'INSERT INTO demo_students (name, course) VALUES (?, ?)',
    ['Ali', 3]
  );
  console.log('INSERT, новый id:', insertResult.insertId);

  await connection.query('INSERT INTO demo_students (name, course) VALUES ?', [[['Aigerim', 3], ['Dias', 2]]]);

  // SELECT
  const [rows] = await connection.query('SELECT * FROM demo_students');
  console.log('SELECT:', rows);

  // UPDATE
  await connection.query('UPDATE demo_students SET course = ? WHERE name = ?', [4, 'Ali']);
  const [updated] = await connection.query('SELECT * FROM demo_students WHERE name = ?', ['Ali']);
  console.log('UPDATE:', updated[0]);

  // DELETE
  const [deleteResult] = await connection.query('DELETE FROM demo_students WHERE name = ?', ['Dias']);
  console.log('DELETE, удалено строк:', deleteResult.affectedRows);

  await connection.query('DROP TABLE demo_students');
  await connection.end();
  console.log('Подключение закрыто');
}

// ---------- 3. Пул подключений ----------
async function poolDemo() {
  console.log('--- 3. Пул подключений ---');

  const pool = mysqlPromise.createPool({ ...config.mysql, waitForConnections: true, connectionLimit: 5 });

  // три запроса одновременно, пул сам раздаёт подключения
  const results = await Promise.all([
    pool.query('SELECT 1 AS n'),
    pool.query('SELECT 2 AS n'),
    pool.query('SELECT 3 AS n')
  ]);
  results.forEach(([rows]) => console.log('Ответ пула:', rows[0].n));

  await pool.end();
  console.log('Пул закрыт');
}

async function main() {
  try {
    await ensureDatabase();
    callbackDemo(async () => {
      try {
        await promiseDemo();
        await poolDemo();
      } catch (err) {
        console.log('Ошибка:', err.message);
      }
    });
  } catch (err) {
    console.log('Не удалось подключиться к MySQL:', err.message);
  }
}

main();
