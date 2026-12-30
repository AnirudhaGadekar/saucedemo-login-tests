const express = require('express');
const SwaggerParser = require('@apidevtools/swagger-parser');

// Small preview for literal GET paths with 200 application/json examples.
function registerPreview(app) {
  let examples = new Map();
  app.put('/spec', express.json(), async (req, res) => {
    if (!req.body?.openapi?.startsWith('3.0.')) return res.sendStatus(400);
    try {
      const spec = await SwaggerParser.validate(req.body, {
        resolve: { external: false, file: false, http: false },
      });
      const next = new Map();
      for (const [path, operation] of Object.entries(spec.paths)) {
        const media = operation.get?.responses?.['200']?.content?.['application/json'];
        if (media?.example === undefined || path.includes('{')) return res.sendStatus(422);
        next.set(path, media.example);
      }
      examples = next;
      res.json({ count: examples.size });
    } catch {
      res.sendStatus(400);
    }
  });

  app.use('/preview', (req, res) => {
    if (req.method !== 'GET' || !examples.has(req.path)) return res.sendStatus(404);
    res.json(examples.get(req.path));
  });
}

module.exports = { registerPreview };
