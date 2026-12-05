const esc = (s) => String(s).replace(/[<>&"']/g, (c) =>
  ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));

function node(name, value) {
  if (Array.isArray(value)) return value.map((v) => node(name, v)).join('');
  if (value && typeof value === 'object') {
    return `<${name}>${Object.entries(value).map(([k, v]) => node(k, v)).join('')}</${name}>`;
  }
  return `<${name}>${value === null || value === undefined ? '' : esc(value)}</${name}>`;
}

function toXml(root, item, data) {
  const inner = Array.isArray(data)
    ? data.map((d) => node(item, d)).join('')
    : Object.entries(data).map(([k, v]) => node(k, v)).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<${root}>${inner}</${root}>`;
}

// Content negotiation: ?format=xml немесе Accept: application/xml
function respond(req, res, data, root, item) {
  const wantsXml = req.query.format === 'xml' ||
    (req.query.format !== 'json' && req.accepts(['json', 'xml']) === 'xml');
  if (wantsXml) return res.type('application/xml').send(toXml(root, item, data));
  res.json(data);
}

module.exports = { toXml, respond };
