const { test, expect } = require('./fixtures');
const Ajv = require('ajv');
const shipping = require('./shipping.openapi.json');

const order = { item: 'File folders', quantity: 2, note: 'Blue' };

async function createOrder(orders) {
  const response = await orders.post('/orders', { data: order });
  expect(response.status()).toBe(201);
  const saved = await response.json();
  expect(saved).toEqual({ ...order, id: expect.any(Number), createdAt: expect.any(String) });
  return saved;
}

test('A01 moving a fallback ahead of a specific rule changes only overlapping matches', async ({
  dashboard, request, sample,
}) => {
  async function estimate(speed) {
    const response = await request.get(sample.url + '/estimate', { params: { speed } });
    expect(response.status()).toBe(200);
    return response.json();
  }

  const standard = { rule: 'standard', days: 5 };
  const express = { rule: 'express', days: 1 };
  expect(await estimate('express')).toEqual(express);
  expect(await estimate('standard')).toEqual(standard);
  await dashboard.change({ expressFirst: false });
  await expect(dashboard.priority).not.toBeChecked();
  expect(await estimate('express')).toEqual(standard);
  expect(await estimate('standard')).toEqual(standard);
  await dashboard.change({ expressFirst: true });
  expect(await estimate('express')).toEqual(express);
});

test('A02 tracking quota resets exactly at the window boundary and is per order', async ({ request, sample }) => {
  const track = id => request.get(sample.url + '/tracking/' + id);
  expect((await track('A1')).status()).toBe(200);
  expect((await track('A1')).status()).toBe(200);
  const limited = await track('A1');
  expect(limited.status()).toBe(429);
  expect(limited.headers()['retry-after']).toBe('10');
  expect((await track('B2')).status()).toBe(200);

  sample.advance(9999);
  const early = await track('A1');
  expect(early.status()).toBe(429);
  expect(early.headers()['retry-after']).toBe('1');
  sample.advance(1);
  expect((await track('A1')).status()).toBe(200);
});

test('A03 tightening scopes rejects the same token and returns no orders', async ({ orders, api, dashboard }) => {
  const saved = await createOrder(orders);
  const reader = await api('orders:read');
  const before = await reader.get('/orders');
  expect(before.status()).toBe(200);
  expect(await before.json()).toEqual({ orders: [saved], authorizationPresent: false });

  await dashboard.change({ scopes: 'orders:read orders:write' });
  await expect(dashboard.scopes).toHaveValue('orders:read orders:write');
  const denied = await reader.get('/orders');
  expect(denied.status()).toBe(403);
  expect(await denied.json()).toEqual({ error: 'Insufficient scope' });

  const allowed = await orders.get('/orders');
  expect(allowed.status()).toBe(200);
  expect((await allowed.json()).orders).toEqual([saved]);
});

test('A04 CSV import keeps quoted commas and leading zeros, then rolls back a duplicate key', async ({
  dashboard, request, sample,
}) => {
  await dashboard.open();
  await dashboard.importCsv('code,name\n007,"West, Gate 2"\n7,East');
  await expect(dashboard.result('CSV result')).toHaveText('Imported 2');
  const expected = [{ code: '007', name: 'West, Gate 2' }, { code: '7', name: 'East' }];
  const locations = async () => {
    const response = await request.get(sample.url + '/locations');
    expect(response.status()).toBe(200);
    return response.json();
  };
  expect(await locations()).toEqual(expected);
  await dashboard.importCsv('code,name\n008,North\n008,South');
  await expect(dashboard.result('CSV result')).toHaveText('Import rejected');
  expect(await locations()).toEqual(expected);
  expect(sample.db.prepare('SELECT code, name FROM locations ORDER BY code').all()).toEqual(expected);
});

test('A05 import one OpenAPI file and check each example twice against its schema', async ({
  dashboard, request, sample,
}) => {
  const ajv = new Ajv();
  const base = sample.url + '/preview';
  expect((await request.get(base + '/delivery')).status()).toBe(404);
  await dashboard.importSpec(require.resolve('./shipping.openapi.json'));
  await expect(dashboard.result('OpenAPI result')).toHaveText('Imported 2');

  for (const [path, operation] of Object.entries(shipping.paths)) {
    const { schema, example } = operation.get.responses['200'].content['application/json'];
    const validate = ajv.compile(schema);
    for (let attempt = 1; attempt <= 2; attempt++) {
      const response = await request.get(base + path);
      expect(response.status(), path).toBe(200);
      expect(response.headers()['content-type']).toContain('application/json');
      const body = await response.json();
      expect(validate(body), path + ' ' + ajv.errorsText(validate.errors)).toBe(true);
      expect(body, path + ' call ' + attempt).toEqual(example);
    }
  }
});

test('A06 PATCH preserves omitted fields, PUT replaces them and DELETE removes the row', async ({ orders, rows }) => {
  const saved = await createOrder(orders);
  const path = '/orders/' + saved.id;
  const patch = await orders.patch(path, { data: { quantity: 3 } });
  expect(patch.status()).toBe(200);
  expect(await patch.json()).toEqual({ ...saved, quantity: 3 });
  expect(rows()).toEqual([{ ...saved, quantity: 3 }]);

  const replacement = { item: 'Dividers', quantity: 1 };
  const put = await orders.put(path, { data: replacement });
  expect(put.status()).toBe(200);
  const expected = { ...saved, ...replacement, note: '' };
  expect(await put.json()).toEqual(expected);
  expect(rows()).toEqual([expected]);
  const read = await orders.get(path);
  expect(read.status()).toBe(200);
  expect(await read.json()).toEqual(expected);

  expect((await orders.delete(path)).status()).toBe(204);
  expect((await orders.get(path)).status()).toBe(404);
  expect(rows()).toEqual([]);
});

test('A07 combining log filters narrows results and reset restores the original sequence', async ({
  dashboard, orders,
}) => {
  const saved = await createOrder(orders);
  const existing = '/orders/' + saved.id;
  const missing = '/orders/' + (saved.id + 1);
  expect((await orders.get(existing)).status()).toBe(200);
  expect((await orders.get(missing)).status()).toBe(404);
  await dashboard.open();
  const entries = ['POST /orders 201', 'GET ' + existing + ' 200', 'GET ' + missing + ' 404'];
  await expect(dashboard.log).toHaveText(entries);
  await dashboard.filter('Method', 'GET');
  await expect(dashboard.log).toHaveText(entries.slice(1));
  await dashboard.filter('Status', '201');
  await expect(dashboard.log).toHaveCount(0);
  await dashboard.filter('Status', '404');
  await expect(dashboard.log).toHaveText([entries[2]]);
  await dashboard.clearFilters();
  await expect(dashboard.log).toHaveText(entries);
});

test('A08 simultaneous SSE feeds keep event order, UTF-8 text and order IDs separate', async ({
  dashboard, sample,
}) => {
  await dashboard.followOrders();
  const first = dashboard.entries('Order A1');
  const second = dashboard.entries('Order B2');
  sample.publish('A1', 'Packed');
  sample.publish('B2', 'तैयार');
  await expect(first).toHaveText(['A1 Packed']);
  await expect(second).toHaveText(['B2 तैयार']);

  sample.publish('B2', 'Collected');
  sample.publish('A1', 'Shipped');
  await expect(first).toHaveText(['A1 Packed', 'A1 Shipped']);
  await expect(second).toHaveText(['B2 तैयार', 'B2 Collected']);
});
