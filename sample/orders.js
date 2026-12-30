const { Router } = require('express');

function orderRoutes(db) {
  db.exec(`CREATE TABLE orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    note TEXT NOT NULL,
    createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  const orders = Router();
  const find = db.prepare('SELECT * FROM orders WHERE id = ?');

  orders.get('/', (req, res) => {
    res.json({
      orders: db.prepare('SELECT * FROM orders ORDER BY id').all(),
      authorizationPresent: req.get('authorization') !== undefined,
    });
  });

  orders.param('id', (req, res, next, id) => {
    req.order = find.get(id);
    if (!req.order) return res.status(404).json({ error: 'Order not found' });
    next();
  });

  orders.get('/:id', (req, res) => res.json(req.order));

  function save(req, res) {
    const values = req.method === 'PATCH' ? { ...req.order, ...req.body } : req.body;
    const { item, quantity, note = '' } = values ?? {};
    if (typeof item !== 'string' || !item.trim() || typeof note !== 'string' ||
        !Number.isSafeInteger(quantity) || quantity < 1) {
      return res.status(422).json({ error: 'Invalid order' });
    }

    if (req.order) {
      const id = req.order.id;
      db.prepare('UPDATE orders SET item = ?, quantity = ?, note = ? WHERE id = ?')
        .run(item, quantity, note, id);
      return res.json(find.get(id));
    }

    const result = db.prepare('INSERT INTO orders (item, quantity, note) VALUES (?, ?, ?)')
      .run(item, quantity, note);
    res.status(201).json(find.get(result.lastInsertRowid));
  }

  orders.post('/', save);
  orders.put('/:id', save);
  orders.patch('/:id', save);
  orders.delete('/:id', (req, res) => {
    db.prepare('DELETE FROM orders WHERE id = ?').run(req.order.id);
    res.sendStatus(204);
  });

  return orders;
}

module.exports = { orderRoutes };
