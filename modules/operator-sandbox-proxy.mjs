import {request} from 'node:http';

// Keep the ordinary webhook private; only the exact operator POST is forwarded.
export function createOperatorSandboxProxy({origin, internal}) {
  return function forward(req, res) {
    const pathname = req.url?.split('?')[0];
    const normalized = pathname?.toLowerCase().replace(/\/+$/, '');
    if (req.headers.host !== origin.host || !req.url?.startsWith('/') || req.url.startsWith('//') ||
        normalized === '/api/stripe/webhook') {
      res.writeHead(421).end();
      return;
    }
    if (normalized === '/api/stripe/webhook/operator' &&
        (req.method !== 'POST' || req.url !== '/api/stripe/webhook/operator')) {
      res.writeHead(404).end();
      return;
    }
    const headers = {...req.headers};
    for (const name of Object.keys(headers)) {
      if (name === 'forwarded' || name.startsWith('x-forwarded-')) delete headers[name];
    }
    const upstream = request({hostname:'127.0.0.1', port:internal, path:req.url === '/api/stripe/webhook/operator' ? '/api/stripe/webhook' : req.url, method:req.method, headers}, response => {
      res.writeHead(response.statusCode, response.headers);
      response.pipe(res);
    });
    upstream.on('error', () => {
      if (res.headersSent) res.destroy();
      else res.writeHead(503).end();
    });
    res.on('close', () => upstream.destroy());
    req.pipe(upstream);
  };
}
