// правила, общие для всех приложений (валидация и бизнес-логика)
module.exports = {
  specialties: ['Computer Science', 'Software Engineering', 'Information Systems'],
  namePattern: /^[\p{L}][\p{L}\s'-]*$/u,        // только буквы, пробел, дефис, апостроф
  emailPattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  phonePattern: /^\+?[0-9 ()-]{7,20}$/,
  requiredFields: ['name', 'email'],             // обязательные поля при создании студента
  maxListItems: 10,                              // не больше 10 предметов и 10 навыков
  maxCoursesPerStudent: 5                        // бизнес-правило: не больше 5 курсов
};
