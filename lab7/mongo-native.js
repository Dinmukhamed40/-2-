// Лаба 7, глава 6: MongoDB через официальный драйвер (без Mongoose)
// запуск: npm run demo:mongo
const { MongoClient } = require('mongodb');
const config = require('../config');

async function main() {
  const client = new MongoClient(config.mongoUrl, { serverSelectionTimeoutMS: 5000 });

  try {
    // 1. подключение
    await client.connect();
    console.log('Подключились к MongoDB');

    const db = client.db();                         // база из адреса подключения
    const students = db.collection('demo_students');
    await students.deleteMany({});                  // чистим коллекцию перед демо

    // 2. добавление данных
    const one = await students.insertOne({ name: 'Ali', course: 3, gpa: 3.5, skills: ['JS', 'SQL'] });
    console.log('insertOne, _id:', one.insertedId);

    const many = await students.insertMany([
      { name: 'Aigerim', course: 3, gpa: 3.8, skills: ['Python'] },
      { name: 'Dias', course: 2, gpa: 3.1, skills: ['Java', 'HTML'] }
    ]);
    console.log('insertMany, добавлено:', many.insertedCount);

    // 3. получение данных
    const all = await students.find().toArray();
    console.log('find (все):', all.length, 'документа');

    const third = await students.find({ course: { $gte: 3 } }).toArray();
    console.log('course >= 3:', third.map((s) => s.name));

    const ali = await students.findOne({ name: 'Ali' });
    console.log('findOne:', ali);

    // 4. обновление
    const upd = await students.updateOne({ name: 'Ali' }, { $set: { gpa: 4.0 } });
    console.log('updateOne, изменено:', upd.modifiedCount);
    console.log('после обновления:', (await students.findOne({ name: 'Ali' })).gpa);

    // 5. удаление
    const del = await students.deleteOne({ name: 'Dias' });
    console.log('deleteOne, удалено:', del.deletedCount);
    console.log('осталось документов:', await students.countDocuments());

    await students.drop();
  } catch (err) {
    console.log('Ошибка MongoDB:', err.message);
  } finally {
    await client.close();
    console.log('Подключение закрыто');
  }
}

main();
