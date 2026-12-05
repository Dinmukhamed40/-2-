const { HttpError } = require('./errors');

const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';

// Өріс сипаттамасы бойынша тексеру. partial=true болса міндеттілік тексерілмейді.
function check(body, rules, partial = false) {
  const errors = [];
  body = body || {};
  for (const [field, r] of Object.entries(rules)) {
    const v = body[field];
    if (isBlank(v)) {
      if (r.required && !partial) errors.push({ field, message: `"${field}" міндетті өріс` });
      continue;
    }
    if (r.type === 'string' && typeof v !== 'string')
      errors.push({ field, message: `"${field}" мәтін болуы керек` });
    else if (r.type === 'number' && (typeof v !== 'number' || !Number.isFinite(v)))
      errors.push({ field, message: `"${field}" сан болуы керек` });
    else if (r.type === 'integer' && !Number.isInteger(v))
      errors.push({ field, message: `"${field}" бүтін сан болуы керек` });
    else if (r.type === 'boolean' && typeof v !== 'boolean')
      errors.push({ field, message: `"${field}" boolean болуы керек` });
    else {
      if (r.min !== undefined && v < r.min) errors.push({ field, message: `"${field}" кемінде ${r.min} болуы керек` });
      if (r.maxLen && String(v).length > r.maxLen) errors.push({ field, message: `"${field}" көбі ${r.maxLen} таңба болуы керек` });
      if (r.minLen && String(v).trim().length < r.minLen) errors.push({ field, message: `"${field}" кемінде ${r.minLen} таңба болуы керек` });
      if (r.pattern && !r.pattern.test(v)) errors.push({ field, message: r.patternMsg || `"${field}" форматы қате` });
      if (r.oneOf && !r.oneOf.includes(v)) errors.push({ field, message: `"${field}" мәні: ${r.oneOf.join(', ')}` });
    }
  }
  if (errors.length) throw new HttpError(400, 'Валидация қатесі', errors);
}

const rules = {
  product: {
    name: { required: true, type: 'string', minLen: 2 },
    description: { type: 'string' },
    price: { required: true, type: 'number', min: 0.01 },
    stock: { type: 'integer', min: 0 },
    sku: { required: true, type: 'string', pattern: /^[A-Z]{2}-\d{3,}$/, patternMsg: '"sku" форматы: AA-001' },
    image_url: { type: 'string' },
    is_active: { type: 'boolean' },
    brand: { type: 'string' },
    old_price: { type: 'number', min: 0.01 },
    emoji: { type: 'string', maxLen: 8 },
    category_id: { required: true, type: 'integer', min: 1 }
  },
  category: {
    name: { required: true, type: 'string', minLen: 2 },
    description: { type: 'string' },
    icon: { type: 'string', maxLen: 8 }
  },
  profile: {
    full_name: { required: true, type: 'string', minLen: 2 },
    phone: { type: 'string', pattern: /^\+?\d{10,15}$/, patternMsg: '"phone" форматы қате' },
    address: { type: 'string' }
  },
  review: {
    rating: { required: true, type: 'integer', min: 1 },
    comment: { type: 'string', maxLen: 1000 }
  },
  coupon: {
    code: { required: true, type: 'string', pattern: /^[A-Z0-9_-]{3,20}$/, patternMsg: '"code" форматы: бас әріптер/сандар, 3–20 таңба' },
    discount_percent: { required: true, type: 'integer', min: 1 },
    min_total: { type: 'number', min: 0 }
  },
  checkout: {
    address: { type: 'string', maxLen: 300 },
    payment_method: { type: 'string', oneOf: ['cash', 'card'] },
    coupon_code: { type: 'string', maxLen: 20 }
  },
  cartQty: {
    quantity: { required: true, type: 'integer', min: 1 }
  },
  customer: {
    full_name: { required: true, type: 'string', minLen: 2 },
    email: { required: true, type: 'string', pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternMsg: '"email" форматы қате' },
    phone: { type: 'string', pattern: /^\+?\d{10,15}$/, patternMsg: '"phone" форматы қате' },
    address: { type: 'string' }
  },
  cartItem: {
    product_id: { required: true, type: 'integer', min: 1 },
    quantity: { required: true, type: 'integer', min: 1 }
  },
  register: {
    email: { required: true, type: 'string', pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternMsg: '"email" форматы қате' },
    password: {
      required: true, type: 'string', minLen: 8, maxLen: 72,
      pattern: /^(?=.*[A-Za-z])(?=.*\d).+$/, patternMsg: '"password" кемінде бір әріп пен бір сан қамтуы керек'
    },
    full_name: { required: true, type: 'string', minLen: 2 },
    phone: { type: 'string', pattern: /^\+?\d{10,15}$/, patternMsg: '"phone" форматы қате' },
    address: { type: 'string' }
  },
  login: {
    email: { required: true, type: 'string' },
    password: { required: true, type: 'string' }
  },
  role: {
    role: { required: true, type: 'string', oneOf: ['admin', 'user'] }
  },
  orderStatus: {
    status: { required: true, type: 'string', oneOf: ['new', 'paid', 'shipped', 'delivered', 'cancelled'] }
  }
};

const parseId = (value) => {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'ID оң бүтін сан болуы керек');
  return id;
};

module.exports = { check, rules, parseId };
