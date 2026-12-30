let cachedHandler = null;

async function getHandler() {
  if (cachedHandler) return cachedHandler;
  let mod;
  try {
    mod = require('../netlify/functions/tmdb.js');
  } catch (err) {
    if (err && err.code === 'ERR_REQUIRE_ESM') {
      mod = await import('../netlify/functions/tmdb.js');
    } else {
      throw err;
    }
  }
  cachedHandler = mod.handler || mod.default;
  return cachedHandler;
}

module.exports = async (req, res) => {
  let handler;
  try {
    handler = await getHandler();
  } catch (err) {
    return res.status(500).json({
      error: 'Gagal memuat handler TMDB.',
      message: err && err.message ? err.message : String(err),
    });
  }

  if (typeof handler !== 'function') {
    return res.status(500).json({ error: 'Handler TMDB tidak ditemukan.' });
  }

  const rawProto = req.headers && req.headers['x-forwarded-proto'];
  const proto = rawProto ? String(rawProto).split(',')[0].trim() : 'https';
  const host = (req.headers && req.headers.host) || 'localhost';
  const url = new URL(req.url || '/api/tmdb', `${proto}://${host}`);
  const queryStringParameters = Object.fromEntries(url.searchParams.entries());

  const body =
    typeof req.body === 'string'
      ? req.body
      : req.body !== undefined && req.body !== null
        ? JSON.stringify(req.body)
        : null;

  const event = {
    httpMethod: req.method || 'GET',
    path: url.pathname,
    rawQuery: url.search.startsWith('?') ? url.search.slice(1) : '',
    queryStringParameters,
    headers: req.headers || {},
    body,
    isBase64Encoded: false,
  };

  try {
    const result = await handler(event, {});
    const statusCode = (result && result.statusCode) || 200;

    if (result && result.headers && typeof result.headers === 'object') {
      for (const [key, value] of Object.entries(result.headers)) {
        if (value !== undefined && key.toLowerCase() !== 'content-length') {
          res.setHeader(key, value);
        }
      }
    }

    if (result && result.multiValueHeaders && typeof result.multiValueHeaders === 'object') {
      for (const [key, values] of Object.entries(result.multiValueHeaders)) {
        if (values !== undefined && key.toLowerCase() !== 'content-length') {
          res.setHeader(key, values);
        }
      }
    }

    res.status(statusCode);
    const responseBody = result && result.body !== undefined ? result.body : '';
    return result && result.isBase64Encoded
      ? res.send(Buffer.from(responseBody, 'base64'))
      : res.send(responseBody);
  } catch (err) {
    return res.status(500).json({
      error: 'TMDB proxy error',
      message: err && err.message ? err.message : String(err),
    });
  }
};
