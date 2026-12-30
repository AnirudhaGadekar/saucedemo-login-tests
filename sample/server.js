const express = require('express');
const { once } = require('node:events');
const { DatabaseSync } = require('node:sqlite');
const { createIssuer } = require('./access');
const { orderRoutes } = require('./orders');
const { registerSettings } = require('./settings');
const { registerPreview } = require('./preview');
const { registerShipping } = require('./shipping');
const { registerStreams } = require('./streams');

async function startSample() {
  const issuer = await createIssuer();
  const db = new DatabaseSync(':memory:');
  const settings = { readScopes: 'orders:read', expressFirst: true };
  const app = express();
  const history = [];
  let time = 0;

  app.use(express.urlencoded({ extended: false }));
  registerSettings(app, settings, history);
  registerPreview(app);
  registerShipping(app, settings, db, () => time);
  const publish = registerStreams(app);

  app.use('/orders', (req, res, next) => {
    const path = req.originalUrl.split('?')[0];
    res.on('finish', () => history.push({ method: req.method, path, status: res.statusCode }));
    next();
  }, issuer.authorize(settings), express.json(), orderRoutes(db));

  app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON' });
    }
    res.status(500).json({ error: 'Server error' });
  });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    issue: issuer.issue,
    db,
    publish,
    advance(ms) { time += ms; },
    async close() {
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await closed;
      db.close();
    },
  };
}

module.exports = { startSample };
