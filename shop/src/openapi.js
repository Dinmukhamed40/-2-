// OpenAPI 3.0 сипаттамасы — /api-docs (Swagger UI) және /api-docs.json
const ref = (n) => ({ $ref: `#/components/schemas/${n}` });
const res = (n) => ({ $ref: `#/components/responses/${n}` });
const body = (schema, example) => ({
  required: true, content: { 'application/json': { schema, example } }
});
const ok = (description, schema, example) => ({
  description, content: { 'application/json': { schema, ...(example !== undefined && { example }) } }
});
const idParam = (name = 'id', description = 'Жазба идентификаторы') =>
  ({ name, in: 'path', required: true, description, schema: { type: 'integer', minimum: 1 }, example: 1 });
const auth = [{ bearerAuth: [] }];

const productExample = {
  id: 1, name: 'Смартфон X1', description: '6.5" экран, 128 ГБ', price: 149990, stock: 25,
  sku: 'EL-001', image_url: null, is_active: true, category_id: 1, category_name: 'Электроника',
  created_at: '2026-11-25 10:00:00'
};
const cartExample = {
  id: 1, customer_id: 1, total: 299980,
  items: [{ product_id: 1, name: 'Смартфон X1', price: 149990, quantity: 2, subtotal: 299980 }]
};
const orderExample = {
  id: 1, customer_id: 1, status: 'new', total: 299980, created_at: '2026-11-25 10:30:00',
  items: [{ product_id: 1, name: 'Смартфон X1', quantity: 2, unit_price: 149990 }]
};
const userExample = { id: 2, email: 'student@example.com', role: 'user', customer_id: 2 };

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'Online Shop REST API',
    version: '2.0.0',
    description:
      'СӨЖ №2 — қауіпсіз REST API.\n\n' +
      '**Қалай авторизациялану керек:** `POST /auth/login` арқылы токен алыңыз, оң жақ жоғарыдағы ' +
      '**Authorize** батырмасын басып, токенді енгізіңіз (`Bearer` сөзінсіз).\n\n' +
      '**Рөлдер:** `admin` — барлық ресурстарды басқарады; `user` — тек өз ресурстарын (себет, тапсырыс) көреді/басқарады. ' +
      'Рұқсат жоқ болса — `403`, токен жоқ/жарамсыз болса — `401`.\n\n' +
      'Валюта бағамдары: [Exchange Rate API](https://www.exchangerate-api.com) (open.er-api.com).'
  },
  servers: [{ url: '/', description: 'Ағымдағы сервер' }],
  tags: [
    { name: 'Auth', description: 'Тіркеу және жүйеге кіру' },
    { name: 'Users', description: 'Пайдаланушылар мен рөлдер (тек Admin)' },
    { name: 'Products', description: 'Тауарлар (GET — ашық, өзгерту — тек Admin)' },
    { name: 'Categories', description: 'Санаттар' },
    { name: 'Customers & Cart', description: 'Клиенттер және себет' },
    { name: 'Orders', description: 'Тапсырыстар' },
    { name: 'External API', description: 'Сыртқы валюта сервисімен интеграция' },
    { name: 'Service', description: 'Қызметтік endpoint-тер' }
  ],
  paths: {
    '/auth/register': {
      post: {
        tags: ['Auth'], summary: 'Жаңа пайдаланушыны тіркеу (role = user)',
        description: 'Құпиясөз bcrypt арқылы хэштеліп сақталады. Клиент профилі мен бос себет автоматты жасалады.',
        requestBody: body(ref('RegisterRequest'), {
          email: 'student@example.com', password: 'Passw0rd123', full_name: 'Айдар Нұрланұлы',
          phone: '+77001234567', address: 'Алматы, Абай д-лы 10'
        }),
        responses: {
          201: ok('Пайдаланушы тіркелді', ref('User'), userExample),
          400: res('ValidationError'), 409: res('Conflict'), 429: res('TooManyRequests')
        }
      }
    },
    '/auth/login': {
      post: {
        tags: ['Auth'], summary: 'Жүйеге кіру — JWT алу',
        requestBody: body(ref('LoginRequest'), { email: 'admin@shop.kz', password: 'Admin123!' }),
        responses: {
          200: ok('Сәтті кіру', ref('LoginResponse'), {
            token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...', token_type: 'Bearer', expires_in: '1h',
            user: { id: 1, email: 'admin@shop.kz', role: 'admin', customer_id: null }
          }),
          400: res('ValidationError'), 401: res('Unauthorized'), 429: res('TooManyRequests')
        }
      }
    },
    '/auth/me': {
      get: {
        tags: ['Auth'], summary: 'Ағымдағы пайдаланушы (токен бойынша)', security: auth,
        responses: { 200: ok('Ағымдағы пайдаланушы', ref('User'), userExample), 401: res('Unauthorized') }
      }
    },

    '/api/users': {
      get: {
        tags: ['Users'], summary: 'Барлық пайдаланушылар (Admin)', security: auth,
        responses: { 200: ok('Тізім', { type: 'array', items: ref('User') }, [userExample]), 401: res('Unauthorized'), 403: res('Forbidden') }
      }
    },
    '/api/users/{id}': {
      get: {
        tags: ['Users'], summary: 'Бір пайдаланушы (Admin)', security: auth, parameters: [idParam()],
        responses: { 200: ok('Пайдаланушы', ref('User'), userExample), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound') }
      }
    },
    '/api/users/{id}/role': {
      patch: {
        tags: ['Users'], summary: 'Пайдаланушыға рөл тағайындау (Admin)', security: auth, parameters: [idParam()],
        requestBody: body(ref('RoleRequest'), { role: 'admin' }),
        responses: {
          200: ok('Рөл өзгертілді', ref('User'), { ...userExample, role: 'admin' }),
          400: res('ValidationError'), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound'),
          409: { description: 'Өз рөліңізді өзгертуге болмайды', ...res('Conflict') }
        }
      }
    },

    '/api/products': {
      get: {
        tags: ['Products'], summary: 'Тауарлар тізімі (ашық)',
        parameters: [
          { name: 'category_id', in: 'query', schema: { type: 'integer' }, description: 'Санат бойынша сүзгі' },
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Атауы бойынша іздеу' },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'xml'] }, description: 'Жауап форматы' }
        ],
        responses: {
          200: {
            description: 'Тауарлар тізімі',
            content: {
              'application/json': { schema: { type: 'array', items: ref('Product') }, example: [productExample] },
              'application/xml': { schema: { type: 'string' } }
            }
          },
          400: res('ValidationError')
        }
      },
      post: {
        tags: ['Products'], summary: 'Тауар қосу (Admin)', security: auth,
        requestBody: body(ref('ProductInput'), { name: 'Наушник', price: 15000, stock: 5, sku: 'EL-010', category_id: 1 }),
        responses: {
          201: ok('Тауар жасалды', ref('Product'), productExample),
          400: res('ValidationError'), 401: res('Unauthorized'), 403: res('Forbidden'), 409: res('Conflict')
        }
      }
    },
    '/api/products/{id}': {
      get: {
        tags: ['Products'], summary: 'Бір тауар (ашық)',
        parameters: [idParam(), { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'xml'] } }],
        responses: { 200: ok('Тауар', ref('Product'), productExample), 400: res('ValidationError'), 404: res('NotFound') }
      },
      put: {
        tags: ['Products'], summary: 'Тауарды жаңарту (Admin)', security: auth, parameters: [idParam()],
        requestBody: body(ref('ProductInput'), { name: 'Смартфон X1', price: 139990, stock: 20, sku: 'EL-001', category_id: 1 }),
        responses: {
          200: ok('Жаңартылды', ref('Product'), productExample),
          400: res('ValidationError'), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound'), 409: res('Conflict')
        }
      },
      delete: {
        tags: ['Products'], summary: 'Тауарды жою (Admin)', security: auth, parameters: [idParam()],
        responses: {
          200: ok('Жойылды', ref('Message'), { message: 'Тауар жойылды', id: 5 }),
          401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound'),
          409: { description: 'Тауар тапсырыста бар — жоюға болмайды', ...res('Conflict') }
        }
      }
    },

    '/api/categories': {
      get: {
        tags: ['Categories'], summary: 'Санаттар тізімі (ашық)',
        responses: { 200: ok('Тізім', { type: 'array', items: ref('Category') }, [{ id: 1, name: 'Электроника', description: 'Смартфондар, ноутбуктер' }]) }
      },
      post: {
        tags: ['Categories'], summary: 'Санат қосу (Admin)', security: auth,
        requestBody: body(ref('CategoryInput'), { name: 'Спорт', description: 'Спорттық тауарлар' }),
        responses: {
          201: ok('Жасалды', ref('Category'), { id: 4, name: 'Спорт', description: 'Спорттық тауарлар' }),
          400: res('ValidationError'), 401: res('Unauthorized'), 403: res('Forbidden'), 409: res('Conflict')
        }
      }
    },

    '/api/customers': {
      get: {
        tags: ['Customers & Cart'], summary: 'Барлық клиенттер (Admin)', security: auth,
        responses: { 200: ok('Тізім', { type: 'array', items: ref('Customer') }), 401: res('Unauthorized'), 403: res('Forbidden') }
      },
      post: {
        tags: ['Customers & Cart'], summary: 'Клиент жасау + бос себет (Admin)', security: auth,
        requestBody: body(ref('CustomerInput'), { full_name: 'Алия Сериккызы', email: 'aliya2@example.com', phone: '+77001112233' }),
        responses: { 201: ok('Жасалды', ref('Customer')), 400: res('ValidationError'), 401: res('Unauthorized'), 403: res('Forbidden'), 409: res('Conflict') }
      }
    },
    '/api/customers/{id}': {
      get: {
        tags: ['Customers & Cart'], summary: 'Бір клиент (өзі немесе Admin)', security: auth,
        parameters: [idParam('id', 'Клиент ID')],
        responses: { 200: ok('Клиент', ref('Customer')), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound') }
      }
    },
    '/api/customers/{id}/cart': {
      get: {
        tags: ['Customers & Cart'], summary: 'Себетті көру (өзі немесе Admin)', security: auth,
        parameters: [idParam('id', 'Клиент ID')],
        responses: { 200: ok('Себет', ref('Cart'), cartExample), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound') }
      }
    },
    '/api/customers/{id}/cart/items': {
      post: {
        tags: ['Customers & Cart'], summary: 'Себетке тауар қосу (өзі немесе Admin)', security: auth,
        parameters: [idParam('id', 'Клиент ID')],
        requestBody: body(ref('CartItemInput'), { product_id: 1, quantity: 2 }),
        responses: {
          201: ok('Себет жаңартылды', ref('Cart'), cartExample),
          400: res('ValidationError'), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound'),
          409: { description: 'Қоймада тауар жеткіліксіз / тауар сатылымда емес', ...res('Conflict') }
        }
      }
    },
    '/api/customers/{id}/cart/items/{productId}': {
      delete: {
        tags: ['Customers & Cart'], summary: 'Себеттен тауарды алып тастау (өзі немесе Admin)', security: auth,
        parameters: [idParam('id', 'Клиент ID'), idParam('productId', 'Тауар ID')],
        responses: { 200: ok('Себет', ref('Cart'), cartExample), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound') }
      }
    },

    '/api/orders': {
      get: {
        tags: ['Orders'], summary: 'Тапсырыстар: Admin — барлығы, User — тек өзінікі', security: auth,
        responses: { 200: ok('Тізім', { type: 'array', items: ref('Order') }, [orderExample]), 401: res('Unauthorized') }
      },
      post: {
        tags: ['Orders'], summary: 'Себеттен тапсырыс жасау',
        description: 'User: клиент токеннен анықталады (body бос болуы мүмкін). Admin: `customer_id` міндетті.',
        security: auth,
        requestBody: { required: false, content: { 'application/json': { schema: { type: 'object', properties: { customer_id: { type: 'integer', description: 'Тек Admin үшін' } } }, example: { customer_id: 1 } } } },
        responses: {
          201: ok('Тапсырыс жасалды', ref('Order'), orderExample),
          400: res('ValidationError'), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound'),
          409: { description: 'Себет бос / қоймада жеткіліксіз', ...res('Conflict') }
        }
      }
    },
    '/api/orders/{id}': {
      get: {
        tags: ['Orders'], summary: 'Бір тапсырыс (өзі немесе Admin)', security: auth, parameters: [idParam()],
        responses: { 200: ok('Тапсырыс', ref('Order'), orderExample), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound') }
      }
    },
    '/api/orders/{id}/status': {
      patch: {
        tags: ['Orders'], summary: 'Статусты өзгерту',
        description: 'Admin — кез келген статус. User — тек өз `new` тапсырысын `cancelled` ете алады (тауар қоймаға қайтады).',
        security: auth, parameters: [idParam()],
        requestBody: body(ref('StatusRequest'), { status: 'paid' }),
        responses: {
          200: ok('Жаңартылды', ref('Order'), { ...orderExample, status: 'paid' }),
          400: res('ValidationError'), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound'), 409: res('Conflict')
        }
      }
    },

    '/api/external/rates': {
      get: {
        tags: ['External API'], summary: 'Валюта бағамдары (сыртқы API: open.er-api.com)', security: auth,
        parameters: [
          { name: 'base', in: 'query', schema: { type: 'string', default: 'KZT' }, example: 'KZT', description: 'Базалық валюта' },
          { name: 'symbols', in: 'query', schema: { type: 'string', default: 'USD,EUR,RUB' }, example: 'USD,EUR,RUB', description: 'Үтірмен бөлінген валюта кодтары' }
        ],
        responses: {
          200: ok('Бағамдар', ref('Rates'), { base: 'KZT', updated_at: 'Wed, 25 Nov 2026 00:02:31 +0000', source: 'open.er-api.com', rates: { USD: 0.00192, EUR: 0.00165, RUB: 0.15 } }),
          400: res('ValidationError'), 401: res('Unauthorized'),
          502: res('BadGateway'), 503: res('ServiceUnavailable')
        }
      }
    },
    '/api/external/products/{id}/price': {
      get: {
        tags: ['External API'], summary: 'Тауар бағасын басқа валютаға аудару', security: auth,
        parameters: [
          idParam('id', 'Тауар ID'),
          { name: 'currencies', in: 'query', schema: { type: 'string', default: 'USD,EUR,RUB' }, example: 'USD,EUR' }
        ],
        responses: {
          200: ok('Түрлендірілген баға', ref('ConvertedPrice'), {
            product_id: 1, name: 'Смартфон X1', price: 149990, currency: 'KZT',
            converted: { USD: 287.98, EUR: 247.48 }, rates_updated_at: 'Wed, 25 Nov 2026 00:02:31 +0000', source: 'open.er-api.com'
          }),
          400: res('ValidationError'), 401: res('Unauthorized'), 404: res('NotFound'),
          502: res('BadGateway'), 503: res('ServiceUnavailable')
        }
      }
    },

    '/health': {
      get: { tags: ['Service'], summary: 'Сервердің күйін тексеру', responses: { 200: ok('OK', { type: 'object', properties: { status: { type: 'string' } } }, { status: 'ok' }) } }
    },
    '/api/admin/simulate-error': {
      get: {
        tags: ['Service'], summary: '500 қатесін әдейі шақыру (Admin, тест үшін)', security: auth,
        responses: { 401: res('Unauthorized'), 403: res('Forbidden'), 500: res('ServerError') }
      }
    }
  },

  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: '`/auth/login` қайтарған токен' }
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              status: { type: 'integer' }, message: { type: 'string' },
              details: { description: 'Валидация қателерінің тізімі (болса)' }
            }
          }
        }
      },
      Message: { type: 'object', properties: { message: { type: 'string' }, id: { type: 'integer' } } },
      RegisterRequest: {
        type: 'object', required: ['email', 'password', 'full_name'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 8, maxLength: 72, description: 'Кемінде 8 таңба, әріп және сан' },
          full_name: { type: 'string' }, phone: { type: 'string' }, address: { type: 'string' }
        }
      },
      LoginRequest: {
        type: 'object', required: ['email', 'password'],
        properties: { email: { type: 'string', format: 'email' }, password: { type: 'string' } }
      },
      LoginResponse: {
        type: 'object',
        properties: { token: { type: 'string' }, token_type: { type: 'string' }, expires_in: { type: 'string' }, user: ref('User') }
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, email: { type: 'string' },
          role: { type: 'string', enum: ['admin', 'user'] }, customer_id: { type: 'integer', nullable: true }
        }
      },
      RoleRequest: { type: 'object', required: ['role'], properties: { role: { type: 'string', enum: ['admin', 'user'] } } },
      Category: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string' }, description: { type: 'string', nullable: true } } },
      CategoryInput: { type: 'object', required: ['name'], properties: { name: { type: 'string' }, description: { type: 'string' } } },
      Product: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, name: { type: 'string' }, description: { type: 'string', nullable: true },
          price: { type: 'number' }, stock: { type: 'integer' }, sku: { type: 'string', example: 'EL-001' },
          image_url: { type: 'string', nullable: true }, is_active: { type: 'boolean' },
          category_id: { type: 'integer' }, category_name: { type: 'string' }, created_at: { type: 'string' }
        }
      },
      ProductInput: {
        type: 'object', required: ['name', 'price', 'sku', 'category_id'],
        properties: {
          name: { type: 'string', minLength: 2 }, description: { type: 'string' },
          price: { type: 'number', minimum: 0.01 }, stock: { type: 'integer', minimum: 0 },
          sku: { type: 'string', pattern: '^[A-Z]{2}-\\d{3,}$', example: 'EL-010' },
          image_url: { type: 'string' }, is_active: { type: 'boolean' }, category_id: { type: 'integer', minimum: 1 }
        }
      },
      Customer: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, full_name: { type: 'string' }, email: { type: 'string' },
          phone: { type: 'string', nullable: true }, address: { type: 'string', nullable: true }, created_at: { type: 'string' }
        }
      },
      CustomerInput: {
        type: 'object', required: ['full_name', 'email'],
        properties: { full_name: { type: 'string' }, email: { type: 'string', format: 'email' }, phone: { type: 'string' }, address: { type: 'string' } }
      },
      CartItemInput: {
        type: 'object', required: ['product_id', 'quantity'],
        properties: { product_id: { type: 'integer', minimum: 1 }, quantity: { type: 'integer', minimum: 1 } }
      },
      Cart: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, customer_id: { type: 'integer' }, total: { type: 'number' },
          items: { type: 'array', items: { type: 'object', properties: { product_id: { type: 'integer' }, name: { type: 'string' }, price: { type: 'number' }, quantity: { type: 'integer' }, subtotal: { type: 'number' } } } }
        }
      },
      Order: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, customer_id: { type: 'integer' },
          status: { type: 'string', enum: ['new', 'paid', 'shipped', 'delivered', 'cancelled'] },
          total: { type: 'number' }, created_at: { type: 'string' },
          items: { type: 'array', items: { type: 'object', properties: { product_id: { type: 'integer' }, name: { type: 'string' }, quantity: { type: 'integer' }, unit_price: { type: 'number' } } } }
        }
      },
      StatusRequest: { type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['new', 'paid', 'shipped', 'delivered', 'cancelled'] } } },
      Rates: {
        type: 'object',
        properties: { base: { type: 'string' }, updated_at: { type: 'string' }, source: { type: 'string' }, rates: { type: 'object', additionalProperties: { type: 'number' } } }
      },
      ConvertedPrice: {
        type: 'object',
        properties: {
          product_id: { type: 'integer' }, name: { type: 'string' }, price: { type: 'number' }, currency: { type: 'string' },
          converted: { type: 'object', additionalProperties: { type: 'number' } }, rates_updated_at: { type: 'string' }, source: { type: 'string' }
        }
      }
    },
    responses: {
      ValidationError: { description: '400 — валидация қатесі / жарамсыз JSON', content: { 'application/json': { schema: ref('Error'), example: { error: { status: 400, message: 'Валидация қатесі', details: [{ field: 'price', message: '"price" сан болуы керек' }] } } } } },
      Unauthorized: { description: '401 — токен жоқ, жарамсыз немесе мерзімі өткен', content: { 'application/json': { schema: ref('Error'), example: { error: { status: 401, message: 'Токен жоқ. "Authorization: Bearer <token>" тақырыбын жіберіңіз' } } } } },
      Forbidden: { description: '403 — рөл бойынша рұқсат жоқ', content: { 'application/json': { schema: ref('Error'), example: { error: { status: 403, message: 'Рұқсат жоқ: қажетті рөл — admin' } } } } },
      NotFound: { description: '404 — ресурс табылмады', content: { 'application/json': { schema: ref('Error'), example: { error: { status: 404, message: 'Тауар табылмады' } } } } },
      Conflict: { description: '409 — қайталанатын мән / бизнес-ереже бұзылды', content: { 'application/json': { schema: ref('Error'), example: { error: { status: 409, message: 'Мұндай мән бұрыннан бар (қайталанатын мән)' } } } } },
      TooManyRequests: { description: '429 — сұраныс саны шектен асты', content: { 'application/json': { schema: ref('Error'), example: { error: { status: 429, message: 'Тым көп сұраныс. Кейінірек қайталаңыз' } } } } },
      ServerError: { description: '500 — сервердің ішкі қатесі', content: { 'application/json': { schema: ref('Error'), example: { error: { status: 500, message: 'Сервердің ішкі қатесі' } } } } },
      BadGateway: { description: '502 — сыртқы сервис күтпеген жауап қайтарды', content: { 'application/json': { schema: ref('Error'), example: { error: { status: 502, message: 'Сыртқы сервис күтпеген жауап қайтарды (HTTP 500)' } } } } },
      ServiceUnavailable: { description: '503 — сыртқы сервис қолжетімсіз', content: { 'application/json': { schema: ref('Error'), example: { error: { status: 503, message: 'Сыртқы валюта сервисі қолжетімсіз. Кейінірек қайталап көріңіз' } } } } }
    }
  }
};

// ---------- Қосымша мүмкіндіктер: каталог, пікірлер, қалаулы, промокод, checkout, статистика ----------
const P = spec.paths;
spec.tags.splice(5, 0,
  { name: 'Reviews', description: 'Тауар пікірлері мен рейтингі' },
  { name: 'Wishlist', description: 'Қалаулылар тізімі (өз тізімі)' },
  { name: 'Coupons', description: 'Промокодтар' },
  { name: 'Admin', description: 'Статистика (тек Admin)' });

P['/api/products'].get.description = 'Іздеу (кириллицада регистрге тәуелсіз), сүзгі, сұрыптау және пагинация. `page`/`limit` берілсе — бөліп қайтарады; жалпы саны `X-Total-Count` тақырыбында. Токенмен `all=1` — Admin үшін жасырын тауарлармен.';
P['/api/products'].get.parameters.push(
  { name: 'min_price', in: 'query', schema: { type: 'number' }, example: 10000 },
  { name: 'max_price', in: 'query', schema: { type: 'number' }, example: 50000 },
  { name: 'in_stock', in: 'query', schema: { type: 'string', enum: ['1'] }, description: 'Тек қоймада барлары' },
  { name: 'sort', in: 'query', schema: { type: 'string', enum: ['id', 'newest', 'price_asc', 'price_desc', 'name', 'rating', 'popular'] } },
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 }, example: 1 },
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 }, example: 12 },
  { name: 'all', in: 'query', schema: { type: 'string', enum: ['1'] }, description: 'Admin: жасырын тауарларды да көрсету' });

const S = spec.components.schemas;
Object.assign(S.Product.properties, {
  brand: { type: 'string', nullable: true }, old_price: { type: 'number', nullable: true }, emoji: { type: 'string', nullable: true },
  category_icon: { type: 'string', nullable: true }, avg_rating: { type: 'number', nullable: true, example: 4.5 }, reviews_count: { type: 'integer' }
});
Object.assign(S.ProductInput.properties, {
  brand: { type: 'string' }, old_price: { type: 'number', minimum: 0.01 }, emoji: { type: 'string', maxLength: 8 }
});
Object.assign(S.Order.properties, {
  customer_name: { type: 'string' }, customer_email: { type: 'string' }, address: { type: 'string', nullable: true },
  payment_method: { type: 'string', enum: ['cash', 'card'] }, coupon_code: { type: 'string', nullable: true }, discount: { type: 'number' }
});
S.Review = { type: 'object', properties: { id: { type: 'integer' }, product_id: { type: 'integer' }, user_id: { type: 'integer' }, rating: { type: 'integer', minimum: 1, maximum: 5 }, comment: { type: 'string', nullable: true }, created_at: { type: 'string' } } };
S.ReviewInput = { type: 'object', required: ['rating'], properties: { rating: { type: 'integer', minimum: 1, maximum: 5 }, comment: { type: 'string', maxLength: 1000 } } };
S.Coupon = { type: 'object', properties: { id: { type: 'integer' }, code: { type: 'string', example: 'WELCOME10' }, discount_percent: { type: 'integer' }, min_total: { type: 'number' }, is_active: { type: 'integer' } } };
S.CouponInput = { type: 'object', required: ['code', 'discount_percent'], properties: { code: { type: 'string', pattern: '^[A-Z0-9_-]{3,20}$', example: 'SPRING15' }, discount_percent: { type: 'integer', minimum: 1, maximum: 90 }, min_total: { type: 'number', minimum: 0 } } };
S.CheckoutRequest = { type: 'object', properties: {
  customer_id: { type: 'integer', description: 'Тек Admin үшін міндетті' }, address: { type: 'string' },
  payment_method: { type: 'string', enum: ['cash', 'card'], default: 'cash' }, coupon_code: { type: 'string', example: 'WELCOME10' } } };
S.ProfileInput = { type: 'object', required: ['full_name'], properties: { full_name: { type: 'string' }, phone: { type: 'string' }, address: { type: 'string' } } };

P['/api/products/{id}/reviews'] = {
  get: { tags: ['Reviews'], summary: 'Тауар пікірлері + орташа рейтинг (ашық)', parameters: [idParam()],
    responses: { 200: ok('Пікірлер', { type: 'object' }, { product_id: 1, average: 4.5, count: 2, distribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 }, reviews: [{ id: 1, rating: 5, comment: 'Керемет!', author: 'Айгерім Ж.' }] }), 404: res('NotFound') } },
  post: { tags: ['Reviews'], summary: 'Пікір қалдыру (бір тауарға бір рет)', security: auth, parameters: [idParam()],
    requestBody: body(ref('ReviewInput'), { rating: 5, comment: 'Өте жақсы тауар' }),
    responses: { 201: ok('Пікір жарияланды', ref('Review')), 400: res('ValidationError'), 401: res('Unauthorized'), 404: res('NotFound'), 409: res('Conflict') } }
};
P['/api/reviews/{id}'] = { delete: { tags: ['Reviews'], summary: 'Пікірді жою (автор немесе Admin)', security: auth, parameters: [idParam()],
  responses: { 200: ok('Жойылды', ref('Message')), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound') } } };

P['/api/wishlist'] = {
  get: { tags: ['Wishlist'], summary: 'Менің қалаулыларым', security: auth, responses: { 200: ok('Тауарлар', { type: 'array', items: ref('Product') }), 401: res('Unauthorized') } },
  post: { tags: ['Wishlist'], summary: 'Қалаулыларға қосу', security: auth, requestBody: body({ type: 'object', required: ['product_id'], properties: { product_id: { type: 'integer' } } }, { product_id: 3 }),
    responses: { 201: ok('Қосылды', ref('Message')), 400: res('ValidationError'), 401: res('Unauthorized'), 404: res('NotFound') } }
};
P['/api/wishlist/{productId}'] = { delete: { tags: ['Wishlist'], summary: 'Қалаулылардан алып тастау', security: auth, parameters: [idParam('productId', 'Тауар ID')],
  responses: { 200: ok('Алынды', ref('Message')), 401: res('Unauthorized'), 404: res('NotFound') } } };

P['/api/customers/{id}'].put = { tags: ['Customers & Cart'], summary: 'Профильді жаңарту (өзі немесе Admin)', security: auth, parameters: [idParam('id', 'Клиент ID')],
  requestBody: body(ref('ProfileInput'), { full_name: 'Айдар Нұрланұлы', phone: '+77001234567', address: 'Алматы, Абай 10' }),
  responses: { 200: ok('Жаңартылды', ref('Customer')), 400: res('ValidationError'), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound') } };
P['/api/customers/{id}/cart/items/{productId}'].patch = { tags: ['Customers & Cart'], summary: 'Себеттегі тауар санын өзгерту', security: auth,
  parameters: [idParam('id', 'Клиент ID'), idParam('productId', 'Тауар ID')], requestBody: body({ type: 'object', required: ['quantity'], properties: { quantity: { type: 'integer', minimum: 1 } } }, { quantity: 3 }),
  responses: { 200: ok('Себет', ref('Cart'), cartExample), 400: res('ValidationError'), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound'), 409: res('Conflict') } };

P['/api/coupons/check'] = { get: { tags: ['Coupons'], summary: 'Промокодты тексеру және жеңілдікті есептеу', security: auth,
  parameters: [{ name: 'code', in: 'query', required: true, schema: { type: 'string' }, example: 'WELCOME10' }, { name: 'total', in: 'query', required: true, schema: { type: 'number' }, example: 100000 }],
  responses: { 200: ok('Жарамды', { type: 'object' }, { code: 'WELCOME10', discount_percent: 10, discount: 10000, total_after: 90000 }), 400: res('ValidationError'), 401: res('Unauthorized'), 404: res('NotFound'), 409: res('Conflict') } } };
P['/api/coupons'] = {
  get: { tags: ['Coupons'], summary: 'Барлық промокодтар (Admin)', security: auth, responses: { 200: ok('Тізім', { type: 'array', items: ref('Coupon') }), 401: res('Unauthorized'), 403: res('Forbidden') } },
  post: { tags: ['Coupons'], summary: 'Промокод жасау (Admin)', security: auth, requestBody: body(ref('CouponInput'), { code: 'SPRING15', discount_percent: 15, min_total: 20000 }),
    responses: { 201: ok('Жасалды', ref('Coupon')), 400: res('ValidationError'), 401: res('Unauthorized'), 403: res('Forbidden'), 409: res('Conflict') } }
};
P['/api/coupons/{id}'] = { delete: { tags: ['Coupons'], summary: 'Промокодты жою (Admin)', security: auth, parameters: [idParam()],
  responses: { 200: ok('Жойылды', ref('Message')), 401: res('Unauthorized'), 403: res('Forbidden'), 404: res('NotFound') } } };

P['/api/orders'].get.parameters = [{ name: 'status', in: 'query', schema: { type: 'string', enum: ['new', 'paid', 'shipped', 'delivered', 'cancelled'] } }];
P['/api/orders'].post.description = 'User: клиент токеннен анықталады. Admin: `customer_id` міндетті. Қосымша: `address`, `payment_method` (cash|card), `coupon_code` — жеңілдік автоматты есептеледі.';
P['/api/orders'].post.requestBody = body(ref('CheckoutRequest'), { address: 'Алматы, Абай 10', payment_method: 'card', coupon_code: 'WELCOME10' });
P['/api/orders'].post.responses[400] = res('ValidationError');

P['/api/admin/stats'] = { get: { tags: ['Admin'], summary: 'Дүкен статистикасы (Admin)', security: auth,
  responses: { 200: ok('Статистика', { type: 'object' }, { revenue: 179973, orders_total: 1, orders_by_status: { new: 1 }, users_total: 7, products_total: 25, reviews_total: 63,
    low_stock: [{ id: 25, name: 'Шаш кептіргіш', stock: 3 }], top_products: [{ id: 5, name: 'Сымсыз құлаққап', sold: 2, revenue: 49980 }] }), 401: res('Unauthorized'), 403: res('Forbidden') } } };

// сыртқы бағамдар — ашық (каталогтағы валюта ауыстырғыш үшін)
delete P['/api/external/rates'].get.security;
P['/api/external/rates'].get.summary = 'Валюта бағамдары (сыртқы API: open.er-api.com) — ашық';

module.exports = spec;
