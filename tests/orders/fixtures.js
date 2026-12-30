const { test: base, expect } = require('@playwright/test');
const { startSample } = require('../../sample/server');
const { Dashboard } = require('./Dashboard');

const test = base.extend({
  sample: async ({}, use) => {
    const sample = await startSample();
    try {
      await use(sample);
    } finally {
      await sample.close();
    }
  },

  dashboard: async ({ page, sample }, use) => {
    await use(new Dashboard(page, sample.url));
  },

  api: async ({ playwright, sample }, use) => {
    const contexts = [];
    async function as(scope) {
      const token = await sample.issue(scope);
      const client = await playwright.request.newContext({
        baseURL: sample.url,
        extraHTTPHeaders: { Authorization: 'Bearer ' + token },
      });
      contexts.push(client);
      return client;
    }
    try {
      await use(as);
    } finally {
      await Promise.all(contexts.map(client => client.dispose()));
    }
  },

  orders: async ({ api }, use) => {
    await use(await api('orders:read orders:write'));
  },

  rows: async ({ sample }, use) => {
    const query = sample.db.prepare('SELECT id, item, quantity, note, createdAt FROM orders ORDER BY id');
    await use(() => query.all());
  },
});

module.exports = { test, expect };
