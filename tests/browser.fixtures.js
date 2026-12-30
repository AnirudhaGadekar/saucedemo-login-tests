const { test: base, expect } = require('@playwright/test');
const { LoginPage } = require('./pages/LoginPage');
const { ProductsPage } = require('./pages/ProductsPage');

const test = base.extend({
  login: async ({ page }, use) => use(new LoginPage(page)),
  products: async ({ page }, use) => use(new ProductsPage(page)),
});

module.exports = { test, expect };
