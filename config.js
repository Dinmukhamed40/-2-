
module.exports = {
  mongoUrl: process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/studentsdb',

  // API килттер для демонстрации ролей (401 и 403).
  apiKeys: {
    'admin-123': 'admin',     
    'editor-456': 'editor'    
  },

  // Лаба 9: аутентификация (JWT и bcrypt)
  auth: {
    jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',   // в настоящем проекте только из переменной окружения
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
    bcryptRounds: 10,
    // администратор создаётся сервером при запуске (роль admin нельзя получить через регистрацию)
    adminName: 'Administrator',
    adminEmail: process.env.ADMIN_EMAIL || 'admin@example.com',
    adminPassword: process.env.ADMIN_PASSWORD || 'Admin123!',
    loginLimit: Number(process.env.LOGIN_LIMIT_MAX) || 10          // попыток входа в минуту
  },

  // ограничение частоты запросов (429)
  rateLimit: {
    windowMs: 60 * 1000,
    max: Number(process.env.RATE_LIMIT_MAX) || 100
  },

  mysql: {
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT) || 3306,
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || 'Lab_12345!',
    database: process.env.MYSQL_DATABASE || 'studentsdb'
  }
};
