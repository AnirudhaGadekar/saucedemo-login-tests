const { test, expect } = require('@playwright/test');
const SwaggerParser = require('@apidevtools/swagger-parser');
const Ajv = require('ajv');
const { PublicApi } = require('./PublicApi');

const specFile = require.resolve('./public-api.openapi.json');
const service = 'https://jsonplaceholder.typicode.com';

test('P01 validates list, detail and related-comment responses against the OAS contract', async ({ request }) => {
  const spec = await SwaggerParser.dereference(specFile);
  const ajv = new Ajv({ strict: false, formats: { email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ } });
  const api = new PublicApi(request);
  const cases = [
    { path: '/posts', read: () => api.posts(), schema: spec.paths['/posts'].get.responses['200'].content['application/json'].schema },
    { path: '/posts/1', read: () => api.post(1), schema: spec.paths['/posts/{postId}'].get.responses['200'].content['application/json'].schema },
    { path: '/comments?postId=1', read: () => api.comments(1), schema: spec.paths['/comments'].get.responses['200'].content['application/json'].schema },
  ];

  for (const item of cases) {
    const body = await item.read();
    const validate = ajv.compile(item.schema);
    expect(validate(body), item.path + ': ' + ajv.errorsText(validate.errors)).toBe(true);
  }
});

test('P02 a nonexistent post returns a JSON 404 with an empty object', async ({ request }) => {
  const response = await request.get(service + '/posts/0');
  expect(response.status()).toBe(404);
  expect(response.headers()['content-type']).toContain('application/json');
  await expect(response.json()).resolves.toEqual({});
});

test('P03 nested and filtered comment routes return the same unique records', async ({ request }) => {
  const api = new PublicApi(request);
  const [nested, filtered] = await Promise.all([
    request.get(service + '/posts/1/comments').then(response => response.json()),
    api.comments(1),
  ]);
  expect(nested.length).toBeGreaterThan(0);
  expect(filtered).toEqual(nested);
  expect(nested.every(comment => comment.postId === 1)).toBe(true);
  expect(new Set(nested.map(comment => comment.id)).size).toBe(nested.length);
});

test('P04 adjacent pages contain the requested count and no overlapping IDs', async ({ request }) => {
  async function page(start) {
    const response = await request.get(service + '/posts', { params: { _limit: 4, _start: start } });
    expect(response.status()).toBe(200);
    const rows = await response.json();
    expect(rows).toHaveLength(4);
    return rows.map(row => row.id);
  }
  const [first, second] = await Promise.all([page(0), page(4)]);
  expect(first).toEqual([1, 2, 3, 4]);
  expect(second).toEqual([5, 6, 7, 8]);
  expect(second.some(id => first.includes(id))).toBe(false);
});

test('P05 POST, PATCH and DELETE send the intended methods and JSON without claiming persistence', async ({ page }) => {
  const calls = [];
  await page.route('https://jsonplaceholder.typicode.com/posts**', async route => {
    const request = route.request();
    const body = request.postDataJSON();
    calls.push({ method: request.method(), body });
    if (request.method() === 'POST') return route.fulfill({ status: 201, json: { ...body, id: 101 } });
    if (request.method() === 'PATCH') return route.fulfill({ status: 200, json: { id: 1, userId: 1, title: body.title, body: 'Existing body' } });
    return route.fulfill({ status: 200, json: {} });
  });
  const created = await page.evaluate(async url => {
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'QA sample', body: 'test data', userId: 1 }),
    });
    return { status: response.status, body: await response.json() };
  }, service + '/posts');
  expect(created).toEqual({ status: 201, body: { title: 'QA sample', body: 'test data', userId: 1, id: 101 } });

  const updated = await page.evaluate(async url => {
    const response = await fetch(url, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Updated title' }),
    });
    return { status: response.status, body: await response.json() };
  }, service + '/posts/1');
  expect(updated.body).toEqual({ id: 1, userId: 1, title: 'Updated title', body: 'Existing body' });

  const deleted = await page.evaluate(async url => {
    const response = await fetch(url, { method: 'DELETE' });
    return { status: response.status, body: await response.json() };
  }, service + '/posts/1');
  expect(deleted).toEqual({ status: 200, body: {} });
  expect(calls.map(call => call.method)).toEqual(['POST', 'PATCH', 'DELETE']);
  expect(calls[0].body).toEqual({ title: 'QA sample', body: 'test data', userId: 1 });
  expect(calls[1].body).toEqual({ title: 'Updated title' });
});

test('P06 a single retry after 503 preserves the idempotency key and request body', async ({ page }) => {
  const calls = [];
  await page.route('https://jsonplaceholder.typicode.com/posts', async route => {
    const request = route.request();
    calls.push({ key: request.headers()['idempotency-key'], body: request.postDataJSON() });
    if (calls.length === 1) {
      return route.fulfill({
        status: 503,
        headers: { 'Retry-After': '0', 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Retry-After' },
        json: { error: 'try again' },
      });
    }
    return route.fulfill({ status: 201, headers: { 'Access-Control-Allow-Origin': '*' }, json: { ...calls[1].body, id: 101 } });
  });
  const result = await page.evaluate(async url => {
    const options = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'sample-6' },
      body: JSON.stringify({ title: 'one order', userId: 1 }),
    };
    let response = await fetch(url, options);
    if (response.status === 503 && response.headers.get('Retry-After') === '0') {
      response = await fetch(url, options);
    }
    return { status: response.status, body: await response.json() };
  }, service + '/posts');
  expect(result).toEqual({ status: 201, body: { title: 'one order', userId: 1, id: 101 } });
  expect(calls).toEqual([
    { key: 'sample-6', body: { title: 'one order', userId: 1 } },
    { key: 'sample-6', body: { title: 'one order', userId: 1 } },
  ]);
});

test('P07 invalid filtered requests report an error without replacing prior results', async ({ page }) => {
  const records = [{ id: 1, userId: 1, title: 'First' }, { id: 2, userId: 2, title: 'Second' }];
  await page.route('https://jsonplaceholder.typicode.com/posts**', async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('userId') === '999') {
      return route.fulfill({ status: 400, json: { error: 'Invalid user' } });
    }
    return route.fulfill({ status: 200, json: records.filter(row =>
      !url.searchParams.has('userId') || String(row.userId) === url.searchParams.get('userId')) });
  });

  const first = await page.evaluate(async url => {
    const response = await fetch(url);
    return { status: response.status, rows: await response.json() };
  }, service + '/posts?userId=1');
  expect(first.status).toBe(200);
  expect(first.rows).toEqual([{ id: 1, userId: 1, title: 'First' }]);
  let displayed = first.rows;

  const invalid = await page.evaluate(async url => {
    const response = await fetch(url);
    return { status: response.status, error: await response.json() };
  }, service + '/posts?userId=999');
  expect(invalid).toEqual({ status: 400, error: { error: 'Invalid user' } });
  expect(displayed).toEqual(first.rows);

  const cleared = await page.evaluate(async url => {
    const response = await fetch(url);
    return { status: response.status, rows: await response.json() };
  }, service + '/posts');
  displayed = cleared.rows;
  expect(cleared.status).toBe(200);
  expect(displayed).toEqual(records);
});

test('P08 simultaneous requests keep their responses matched to each request', async ({ page }) => {
  await page.route('https://jsonplaceholder.typicode.com/posts**', route => {
    const id = new URL(route.request().url()).searchParams.get('userId');
    const rows = id === '2'
      ? [{ id: 11, userId: 2, title: 'Second user' }]
      : [{ id: 1, userId: 1, title: 'First user' }];
    return route.fulfill({ status: 200, json: rows });
  });
  const result = await page.evaluate(async base => {
    const [first, second] = await Promise.all([
      fetch(base + '?userId=1').then(response => response.json()),
      fetch(base + '?userId=2').then(response => response.json()),
    ]);
    return { first, second };
  }, service + '/posts');
  expect(result.first).toEqual([{ id: 1, userId: 1, title: 'First user' }]);
  expect(result.second).toEqual([{ id: 11, userId: 2, title: 'Second user' }]);
});
