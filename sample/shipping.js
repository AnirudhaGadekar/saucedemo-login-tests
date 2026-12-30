const { parse } = require('csv-parse/sync');
const express = require('express');

function registerShipping(app, settings, db, now) {
  const rules = {
    express: req => req.query.speed === 'express' && { days: 1 },
    standard: () => ({ days: 5 }),
  };
  app.get('/estimate', (req, res) => {
    const priority = settings.expressFirst ? ['express', 'standard'] : ['standard', 'express'];
    for (const name of priority) {
      const quote = rules[name](req);
      if (quote) return res.json({ rule: name, ...quote });
    }
  });

  // Two tracking lookups per order in each ten-second window.
  const counts = new Map();
  app.get('/tracking/:id', (req, res) => {
    const id = req.params.id;
    const time = now();
    let bucket = counts.get(id);
    if (!bucket || time >= bucket.reset) {
      bucket = { reset: time + 10000, used: 0 };
      counts.set(id, bucket);
    }
    if (bucket.used >= 2) {
      res.set('Retry-After', String(Math.ceil((bucket.reset - time) / 1000)));
      return res.status(429).json({ error: 'Try again later' });
    }
    bucket.used++;
    res.json({ id, status: 'packed' });
  });

  db.exec('CREATE TABLE locations (code TEXT PRIMARY KEY, name TEXT NOT NULL)');
  app.put('/locations', express.text({ type: 'text/csv' }), (req, res) => {
    db.exec('BEGIN');
    try {
      const [columns, ...rows] = parse(req.body, { bom: true, skip_empty_lines: true });
      if (columns?.join(',') !== 'code,name' || !rows.length) throw Error('Missing columns or records');
      db.exec('DELETE FROM locations');
      const insert = db.prepare('INSERT INTO locations VALUES (?, ?)');
      for (const row of rows) insert.run(...row);
      db.exec('COMMIT');
      res.json({ count: rows.length });
    } catch {
      db.exec('ROLLBACK');
      res.status(422).json({ error: 'Invalid CSV or duplicate code' });
    }
  });
  app.get('/locations', (req, res) => {
    res.json(db.prepare('SELECT code, name FROM locations ORDER BY code').all());
  });
}

module.exports = { registerShipping };
