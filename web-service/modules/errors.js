// Лаба 8: единая система ошибок
// AppError - наша ошибка с HTTP-кодом, errorHandler превращает любую ошибку в JSON-ответ

class AppError extends Error {
  constructor(status, name, message, details) {
    super(message);
    this.status = status;
    this.errorName = name;
    this.details = details;
    this.headers = {};
  }
}

// по одной функции на каждый код из таблицы лабы 8
const errors = {
  badRequest: (message, details) => new AppError(400, 'Bad Request', message || 'Bad request', details),
  unauthorized: (message, scheme) => {
    const err = new AppError(401, 'Unauthorized', message || 'Authentication required');
    err.headers['WWW-Authenticate'] = scheme || 'ApiKey';   // для JWT: Bearer
    return err;
  },
  forbidden: (message) => new AppError(403, 'Forbidden', message || 'Access denied'),
  notFound: (message) => new AppError(404, 'Not Found', message || 'Resource not found'),
  conflict: (message, details) => new AppError(409, 'Conflict', message || 'Conflict with current state', details),
  unprocessable: (message, details) => new AppError(422, 'Unprocessable Content', message || 'Validation failed', details),
  tooManyRequests: (seconds) => {
    const err = new AppError(429, 'Too Many Requests', 'Too many requests, try again in ' + seconds + ' seconds');
    err.headers['Retry-After'] = String(seconds);
    return err;
  },
  internal: (message) => new AppError(500, 'Internal Server Error', message || 'Internal server error'),
  unavailable: (message) => {
    const err = new AppError(503, 'Service Unavailable', message || 'Service is temporarily unavailable');
    err.headers['Retry-After'] = '10';
    return err;
  }
};

// превращаем ошибки библиотек (Sequelize, Mongoose, mysql2, Express) в AppError
function toAppError(err) {
  if (err instanceof AppError) {
    return err;
  }

  // Express: сломанный JSON или слишком большое тело
  if (err.type === 'entity.parse.failed') {
    return errors.badRequest('Invalid JSON in request body');
  }
  if (err.type === 'entity.too.large') {
    return errors.badRequest('Request body is too large');
  }

  const name = err.name || '';
  const code = err.code || (err.original && err.original.code) || (err.parent && err.parent.code);

  // база данных недоступна -> 503
  const connectionCodes = ['ECONNREFUSED', 'ETIMEDOUT', 'PROTOCOL_CONNECTION_LOST', 'ER_CON_COUNT_ERROR', 'ENOTFOUND'];
  if (name.startsWith('SequelizeConnection') || name === 'SequelizeHostNotFoundError' ||
      name === 'SequelizeHostNotReachableError' || name === 'SequelizeAccessDeniedError' ||
      name === 'MongooseServerSelectionError' || name === 'MongoNetworkError' ||
      connectionCodes.includes(code)) {
    return errors.unavailable('Database is not available');
  }

  // Sequelize: проверка данных не прошла -> 422
  if (name === 'SequelizeValidationError') {
    const details = err.errors.map((e) => ({ field: e.path, message: e.message }));
    return errors.unprocessable('Validation failed', details);
  }

  // Sequelize: нарушена уникальность -> 409
  if (name === 'SequelizeUniqueConstraintError' || code === 'ER_DUP_ENTRY') {
    const details = (err.errors || []).map((e) => ({ field: e.path, message: e.message }));
    return errors.conflict('Record with the same unique value already exists', details);
  }

  // внешний ключ: записи нет -> 422, на запись ссылаются -> 409
  if (name === 'SequelizeForeignKeyConstraintError') {
    if (code === 'ER_ROW_IS_REFERENCED_2') {
      return errors.conflict('Record is used by other records');
    }
    return errors.unprocessable('Related record does not exist');
  }

  // Mongoose
  if (name === 'ValidationError' && err.errors) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return errors.unprocessable('Validation failed', details);
  }
  if (name === 'CastError') {
    return errors.badRequest('Invalid value for field "' + err.path + '"');
  }
  if (code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return errors.conflict('Duplicate value for field "' + field + '"');
  }

  // всё остальное - неожиданная ошибка, детали наружу не отдаём
  return errors.internal();
}

// 404 для неизвестных адресов
function notFoundHandler(req, res, next) {
  next(errors.notFound('Route ' + req.method + ' ' + req.path + ' not found'));
}

// последний обработчик: формирует единый JSON-ответ
function errorHandler(err, req, res, next) {
  const appError = toAppError(err);

  if (appError.status >= 500) {
    console.log('Error:', err.message);
  }
  if (res.headersSent) {
    return next(err);
  }

  Object.keys(appError.headers).forEach((key) => res.set(key, appError.headers[key]));

  const body = {
    status: appError.status,
    error: appError.errorName,
    message: appError.message,
    path: req.originalUrl,
    timestamp: new Date().toISOString()
  };
  if (appError.details) {
    body.details = appError.details;
  }
  res.status(appError.status).json(body);
}

module.exports = { AppError, errors, toAppError, notFoundHandler, errorHandler };
