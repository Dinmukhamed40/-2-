class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
const notFound = (what) => new HttpError(404, `${what} табылмады`);

// SQLite қателерін HTTP статусына аудару (node:sqlite хабарламасы бойынша)
function normalize(err) {
  if (err instanceof HttpError) return err;
  if (err.type === 'entity.parse.failed') return new HttpError(400, 'Жарамсыз JSON');
  const msg = String(err.message || '');
  if (/UNIQUE constraint failed/i.test(msg)) {
    return new HttpError(409, 'Мұндай мән бұрыннан бар (қайталанатын мән)', msg);
  }
  if (/FOREIGN KEY constraint failed/i.test(msg)) {
    return new HttpError(409, 'Байланысты жазба бұзылады (FOREIGN KEY)');
  }
  if (/constraint failed/i.test(msg)) {
    return new HttpError(400, 'Дерек шектеуді бұзады', msg);
  }
  return null;
}

function errorHandler(err, req, res, next) {
  const known = normalize(err);
  const e = known || new HttpError(500, 'Сервердің ішкі қатесі');
  if (!known) console.error(err);
  if (/^\/(api|auth)(\/|\?|$)/.test(req.originalUrl)) {
    if (e.status === 401) res.set('WWW-Authenticate', 'Bearer');
    return res.status(e.status).json({
      error: { status: e.status, message: e.message, details: e.details }
    });
  }
  res.status(e.status).render('error', { status: e.status, message: e.message });
}

function notFoundHandler(req, res, next) {
  next(new HttpError(404, `Маршрут табылмады: ${req.method} ${req.originalUrl}`));
}

module.exports = { HttpError, notFound, errorHandler, notFoundHandler };
