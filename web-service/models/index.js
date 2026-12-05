// Лаба 7, глава 8: Sequelize - подключение, модели и связи
const { Sequelize, DataTypes } = require('sequelize');
const config = require('../config');
const rules = require('../modules/rules');

const cfg = config.mysql;

// ---------- подключение ----------
const sequelize = new Sequelize(cfg.database, cfg.user, cfg.password, {
  host: cfg.host,
  port: cfg.port,
  dialect: 'mysql',
  logging: false          
});

// поле-список: в базе лежит как текст JSON, в коде работает как массив
function listField(name) {
  return {
    type: DataTypes.TEXT,
    get() {
      const raw = this.getDataValue(name);
      return raw ? JSON.parse(raw) : [];
    },
    set(value) {
      this.setDataValue(name, JSON.stringify(value || []));
    }
  };
}

// ---------- модели (таблицы) ----------
const Group = sequelize.define('Group', {
  name: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true,
    validate: { notEmpty: true, len: [2, 50] }
  }
}, { tableName: 'student_groups' });

const Student = sequelize.define('Student', {
  name: {
    type: DataTypes.STRING(100),
    allowNull: false,                                  // обязательное поле
    validate: {
      notEmpty: true,                                  // не пустая строка
      len: [2, 100],                                   // длина
      is: rules.namePattern                            // формат: только буквы
    }
  },
  surname: { type: DataTypes.STRING(100), defaultValue: '', validate: { len: [0, 100] } },
  age: { type: DataTypes.INTEGER, validate: { isInt: true, min: 15, max: 100 } },
  course: { type: DataTypes.INTEGER, defaultValue: 1, validate: { isInt: true, min: 1, max: 6 } },
  specialty: {
    type: DataTypes.STRING(100),
    defaultValue: 'Computer Science',
    validate: { isIn: [rules.specialties] }           // значение из списка
  },
  email: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true,                                      // уникальность
    validate: { isEmail: true }                        // формат email
  },
  gpa: { type: DataTypes.FLOAT, defaultValue: 0, validate: { isFloat: true, min: 0, max: 4 } },
  subjects: listField('subjects'),
  skills: listField('skills')
}, {
  tableName: 'students_sq',
  // проверка на уровне всей модели (своя функция)
  validate: {
    listsNotTooLong() {
      if (this.subjects.length > rules.maxListItems || this.skills.length > rules.maxListItems) {
        throw new Error('Lists subjects and skills must contain no more than ' + rules.maxListItems + ' items');
      }
    }
  }
});

const Profile = sequelize.define('Profile', {
  bio: { type: DataTypes.TEXT, validate: { len: [0, 500] } },
  phone: { type: DataTypes.STRING(30), validate: { is: rules.phonePattern } }
}, { tableName: 'profiles' });

const Course = sequelize.define('Course', {
  title: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true,
    validate: { notEmpty: true, len: [2, 100] }
  }
}, { tableName: 'courses' });

// пользователь системы (лаба 9): пароль хранится только в виде хэша bcrypt
const User = sequelize.define('User', {
  name: {
    type: DataTypes.STRING(100),
    allowNull: false,
    validate: { notEmpty: true, len: [2, 100] }
  },
  email: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true,
    validate: { isEmail: true }
  },
  passwordHash: { type: DataTypes.STRING(100), allowNull: false },
  role: {
    type: DataTypes.ENUM('customer', 'admin'),
    allowNull: false,
    defaultValue: 'customer'                    // по умолчанию обычный пользователь
  }
}, { tableName: 'users' });

// ---------- связи ----------

// один-ко-многим: в одной группе много студентов
Group.hasMany(Student, { foreignKey: 'groupId', as: 'students' });
Student.belongsTo(Group, { foreignKey: 'groupId', as: 'group' });

// один-к-одному: у студента один профиль
Student.hasOne(Profile, { foreignKey: 'studentId', as: 'profile', onDelete: 'CASCADE' });
Profile.belongsTo(Student, { foreignKey: 'studentId', as: 'student' });

// многие-ко-многим: студент учится на многих курсах, на курсе много студентов
Student.belongsToMany(Course, { through: 'enrollments', as: 'courses', foreignKey: 'studentId', otherKey: 'courseId' });
Course.belongsToMany(Student, { through: 'enrollments', as: 'students', foreignKey: 'courseId', otherKey: 'studentId' });

module.exports = { sequelize, Group, Student, Profile, Course, User };
