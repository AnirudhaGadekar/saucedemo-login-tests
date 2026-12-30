const path = require('node:path');

function registerSettings(app, settings, history) {
  app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'dashboard.html')));
  app.get('/settings', (req, res) => res.json(settings));
  app.get('/history', (req, res) => res.json(history));
  app.post('/settings', (req, res) => {
    if (req.get('origin') !== 'http://' + req.get('host')) return res.sendStatus(403);
    if (!['orders:read', 'orders:read orders:write'].includes(req.body?.readScopes)) {
      return res.sendStatus(400);
    }
    settings.readScopes = req.body.readScopes;
    settings.expressFirst = req.body.expressFirst === 'on';
    res.sendStatus(204);
  });
}

module.exports = { registerSettings };
