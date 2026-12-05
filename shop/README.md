# Online Shop API — СӨЖ №2 (қауіпсіз және интеграцияланған REST API)

СӨЖ №1-дегі интернет-дүкен жобасының жалғасы (сол код, сол репозиторий). Қосылғандар: **JWT аутентификация**, **RBAC (admin/user)**,
**сыртқы валюта API-мен интеграция**, **Swagger/OpenAPI**, **Postman тесттері**, **Render-ге deployment** және толыққанды **дүкен сайты**
(іздеу, сүзгі, себет, checkout, пікірлер, қалаулылар, промокод, жеке кабинет, админ-панель).

Стек: Node.js 22+, Express 5, SQLite (`node:sqlite`), EJS, bcryptjs, jsonwebtoken, swagger-ui-express, helmet, express-rate-limit.

- 🌐 Жарияланған сервис: `https://<сіздің-қосымша>.onrender.com`
- 📖 Swagger UI: `https://<сіздің-қосымша>.onrender.com/api-docs`

## Іске қосу (локальды)

```bash
npm install
npm start            # http://localhost:3000  ·  Swagger: http://localhost:3000/api-docs
npm test             # автотест (110+ тексеру, интернетсіз жұмыс істейді)
```
Алғашқы іске қосуда `shop.db` жасалып, бастапқы деректер (6 санат, 25 тауар, демо-пікірлер, промокодтар) қосылады.

**Демо-аккаунттар (тек dev режимінде):**

| Рөл | Email | Құпиясөз |
|---|---|---|
| admin | `admin@shop.kz` | `Admin123!` |
| user | `user@shop.kz` | `User123!` |

Промокодтар: `WELCOME10` (−10%), `SALE20` (−20%, 50 000 ₸-ден).

## Сайт (интерфейс)

| Бет | Мүмкіндіктер |
|---|---|
| `/` | Каталог: іздеу (кириллица), санаттар, баға/қойма сүзгісі, 7 сұрыптау түрі, пагинация, жеңілдік белгілері, рейтинг, **валюта ауыстырғыш (KZT/USD/EUR/RUB — сыртқы API курсы)** |
| `/products/:id` | Тауар беті: сипаттама, қойма, санын таңдау, пікірлер мен рейтинг (қалдыру/жою), қалаулыларға қосу, ұқсас тауарлар |
| `/cart` | Себет: санын өзгерту, промокод, жеткізу мекенжайы, төлем әдісі (қолма-қол/карта — имитация), тапсырыс беру |
| `/orders` | User — өз тапсырыстары, статус сызығы, бас тарту; Admin — барлығы + статусты өзгерту |
| `/login`, `/register` | Тіркелу / кіру (JWT браузерде сақталады) |
| `/profile` | Профильді өңдеу, қалаулылар тізімі |
| `/admin` | Тек Admin: шолу (түсім, үздік тауарлар, қойма), тауарлар CRUD, тапсырыстар, пайдаланушылар мен рөлдер, промокодтар |
| `/api-docs` | Swagger UI |

Барлық беттер сол REST API арқылы жұмыс істейді (JWT `Authorization: Bearer`). Рөлдік шектеу серверде, сондықтан User `/admin` бетін ашса да API 403 қайтарады.

## Environment Variables

| Айнымалы | Міндетті | Сипаттама |
|---|---|---|
| `NODE_ENV` | – | `production` болса, `JWT_SECRET` міндетті, әдепкі admin жасалмайды |
| `JWT_SECRET` | production-да ✔ | JWT-ге қол қоятын құпия кілт |
| `JWT_EXPIRES_IN` | – | токен мерзімі (әдепкі `1h`) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | production-да ✔ | бастапқы admin (ДҚ-да admin жоқ болса жасалады) |
| `EXTERNAL_RATES_URL` | – | сыртқы API URL (әдепкі `https://open.er-api.com/v6/latest`) |
| `EXTERNAL_TIMEOUT_MS` | – | сыртқы API күту уақыты (әдепкі 5000) |
| `SEED_DEMO_USER` | – | `1` болса production-да да демо user (`user@shop.kz`) жасалады |
| `DB_FILE` | – | SQLite файл жолы |
| `PORT` | – | порт (Render өзі береді) |

Құпия мәндер репозиторийде **сақталмайды** (`.env` — `.gitignore`-да, үлгі: `.env.example`).

## Қауіпсіздік

- Құпиясөз **bcrypt** арқылы хэштеледі (cost 10); хэш ешқашан API жауабында қайтарылмайды.
- Логин қатесінде email немесе құпиясөздің қайсысы қате екені айтылмайды; бар емес email үшін де bcrypt салыстыру жасалады (timing-шабуылдан қорғау).
- JWT: HS256, мерзімі бар; әр сұраныста пайдаланушы мен **рөл ДҚ-дан** қайта оқылады (рөл өзгерсе/пайдаланушы жойылса бірден күшіне енеді).
- `/auth/register` әрқашан `role = user` жасайды (body-дегі `role` еленбейді). Admin тағайындауды тек admin жасайды.
- `helmet` қауіпсіздік тақырыптары, `/auth/*` үшін rate-limit (15 мин / 30 сұраныс), JSON ақаулары мен ішкі қателер мәліметі жасырылады.

## Рөлдер және қолжетімділік (RBAC)

| Ресурс | Анонимді | User | Admin |
|---|:--:|:--:|:--:|
| `POST /auth/register`, `POST /auth/login` | ✔ | ✔ | ✔ |
| `GET /api/products` (іздеу/сүзгі/пагинация), `/products/:id`, `/categories`, `GET /products/:id/reviews` | ✔ | ✔ | ✔ |
| `POST /api/products/:id/reviews`, `/api/wishlist` (өз тізімі) | 401 | ✔ | ✔ |
| `DELETE /api/reviews/:id` | 401 | тек өз пікірі | кез келген |
| `GET /api/coupons/check` | 401 | ✔ | ✔ |
| `GET/POST/DELETE /api/coupons`, `GET /api/admin/stats` | 401 | **403** | ✔ |
| `POST/PUT/DELETE /api/products`, `POST /api/categories` | 401 | **403** | ✔ |
| `GET /api/customers`, `POST /api/customers` | 401 | **403** | ✔ |
| `GET /api/customers/:id`, себет (`/cart`, `/cart/items`) | 401 | тек өзінікі (басқасы **403**) | барлығы |
| `GET /api/orders`, `GET /api/orders/:id` | 401 | тек өз тапсырыстары | барлығы |
| `POST /api/orders` | 401 | өз атынан (клиент токеннен) | кез келген клиент үшін |
| `PATCH /api/orders/:id/status` | 401 | тек өз `new` тапсырысын `cancelled` ету | кез келген статус |
| `GET /api/users`, `PATCH /api/users/:id/role` | 401 | **403** | ✔ |
| `GET /api/external/rates` | ✔ (ашық) | ✔ | ✔ |
| `GET /api/external/products/:id/price` | 401 | ✔ | ✔ |

## Сыртқы API интеграциясы

Валюта бағамы: **[open.er-api.com](https://www.exchangerate-api.com)** (кілт керек емес, "Rates By Exchange Rate API").
Тауарлар бағасы теңгеде, сондықтан сайттағы **валюта ауыстырғыш** бағаларды USD/EUR/RUB-ке аударады (курс браузерде 10 минутқа кэштеледі). Сервис қолжетімсіз болса, сайт бағаларды теңгемен көрсете береді.

| Endpoint | Сипаттама |
|---|---|
| `GET /api/external/rates?base=KZT&symbols=USD,EUR,RUB` | бағамдар (ашық) |
| `GET /api/external/products/:id/price?currencies=USD,EUR` | тауар бағасын валютаға аудару (токен керек) |

Қателерді өңдеу: желі қатесі/timeout (5 с) → **503**; сервис күтпеген жауап қайтарса → **502**;
жарамсыз валюта коды → **400**. Бағамдар 10 минутқа кэштеледі.

## Қателер форматы

```json
{ "error": { "status": 403, "message": "Рұқсат жоқ: қажетті рөл — admin" } }
```
`400` валидация · `401` токен жоқ/жарамсыз/мерзімі өткен · `403` рұқсат жоқ · `404` табылмады · `409` қайшылық ·
`429` сұраныс көп · `500` ішкі қате · `502/503` сыртқы сервис.

## Postman

`postman/online-shop-api.postman_collection.json` файлын Postman-ға импорттаңыз (Import).
Коллекция айнымалылары: `baseUrl` (локальды `http://localhost:3000` немесе Render URL), `adminEmail`, `adminPassword`.
**Runner** арқылы папкаларды ретімен іске қосыңыз — токендер мен ID-лер автоматты сақталады, тесттер (`pm.test`) 401/403/404/500 сценарийлерін қамтиды.
500 қатесін тексеру үшін admin-ге арналған `GET /api/admin/simulate-error` бар.

## Deployment (Render)

1. Жобаны GitHub-қа жүктеңіз (`node_modules`, `shop.db`, `.env` жүктелмейді).
2. [render.com](https://render.com) → **New → Blueprint** (немесе **Web Service**) → репозиторийді таңдаңыз. `render.yaml` баптауларды өзі алады.
   Қолмен жасасаңыз: Build `npm ci`, Start `npm start`, Health check path `/health`.
3. **Environment** бөлімінде `NODE_ENV=production`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` енгізіңіз.
4. Deploy біткен соң `https://<қосымша>.onrender.com/api-docs` ашып, Postman-да `baseUrl`-ды ауыстырып тестілеңіз.

> ⚠️ Render free жоспарында файлдық жүйе уақытша: қайта іске қосылғанда SQLite деректері бастапқы күйге оралады
> (admin мен seed-деректер қайта жасалады). Деректерді сақтау үшін Persistent Disk қосып, `DB_FILE=/var/data/shop.db` беріңіз.
> Free сервис 15 минут белсенділіксіз «ұйықтайды» — алғашқы сұраныс ~30–60 с созылуы мүмкін.

## Архитектура

```mermaid
flowchart TD
    C[Client: браузер / Postman / Swagger] -->|HTTP| E[Express]
    E --> H[helmet · rate-limit · JSON]
    H --> A[/auth: register · login · me/]
    H --> M{{authenticate: JWT}}
    M --> R{{requireRole / owner check}}
    R --> API[/api/*: products · cart · orders · users/]
    R --> X[/api/external/*/]
    X -->|fetch + timeout| EXT[(open.er-api.com)]
    API --> DB[(SQLite)]
    A --> DB
    E --> V[EJS views: /, /products/:id]
    E --> S[/api-docs Swagger UI/]
```

## ER-диаграмма

```mermaid
erDiagram
    CATEGORY ||--o{ PRODUCT : "1:M"
    CUSTOMER ||--|| CART : "1:1"
    CUSTOMER ||--o{ ORDER : "1:M"
    CUSTOMER ||--o| USER : "1:1"
    CART ||--o{ CART_ITEM : has
    PRODUCT ||--o{ CART_ITEM : "M:N"
    ORDER ||--o{ ORDER_ITEM : has
    PRODUCT ||--o{ ORDER_ITEM : "M:N"
    PRODUCT ||--o{ REVIEW : "1:M"
    USER ||--o{ REVIEW : "1:M"
    USER }o--o{ PRODUCT : "wishlist M:N"
    USER {
        int id PK
        text email "UNIQUE"
        text password_hash "bcrypt"
        text role "admin/user"
        int customer_id FK
    }
```

## Құрылым

```
src/server.js         Express қосымшасы (helmet, /api-docs, /health)
src/config.js         ортa айнымалылары
src/auth.js           JWT, authenticate, requireRole, assertOwnerOrAdmin
src/db.js             схема + seed + бастапқы admin
src/openapi.js        OpenAPI 3 сипаттамасы
src/routes/           auth · users · api (products/reviews/wishlist/cart/coupons/orders/stats) · external · views
src/catalog.js        іздеу/сүзгі/сұрыптау/пагинация
views/ public/        EJS шаблондар, style.css, public/js/*.js (клиенттік логика)
src/services/rates.js сыртқы валюта API клиенті (timeout, кэш, қате өңдеу)
postman/              Postman collection
test.js               автотест (mock-сервермен)
render.yaml           Render Blueprint
```
