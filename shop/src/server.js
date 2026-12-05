const express = require('express');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');
const path = require('path');
const db = require('./db');
const apiRoutes = require('./routes/api');
const authRoutes = require('./routes/auth');
const openapi = require('./openapi');
const config = require('./config');
const viewRoutes = require('./routes/views');
const { errorHandler, notFoundHandler } = require('./errors');

const app = express();
app.disable('x-powered-by');
if (config.isProd) app.set('trust proxy', 1); // Render/Railway proxy артында (rate-limit дұрыс IP көру үшін)
app.set('view engine', 'ejs');
// EJS көмекшілері
app.locals.money = (n) => Number(n).toLocaleString('ru-RU') + ' ₸';
app.locals.stars = (r) => '★'.repeat(Math.round(r || 0)) + '☆'.repeat(5 - Math.round(r || 0));
app.set('views', path.join(__dirname, '..', 'views'));

// CSP өшірілген: Swagger UI inline-скрипт қолданады
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use((req, res, next) => { // қарапайым логгер
  console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl}`);
  next();
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.get('/api-docs.json', (req, res) => res.json(openapi));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapi, {
  customSiteTitle: 'Online Shop API',
  swaggerOptions: { persistAuthorization: true }
}));
app.use('/auth', authRoutes);
app.use('/api/auth', authRoutes); // бірдей маршрут, баламалы жол
app.use('/api', apiRoutes);
app.use('/', viewRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`Server: http://localhost:${PORT}`));
}
module.exports = app;
