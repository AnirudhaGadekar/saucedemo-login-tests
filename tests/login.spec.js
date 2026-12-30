const { test, expect } = require('./browser.fixtures');
const { accounts, password } = require('./config');
const { LoginPage } = require('./pages/LoginPage');
const { ProductsPage } = require('./pages/ProductsPage');

test.beforeEach(async ({ login }) => login.open());

test('L01 signs in with the standard account', async ({ login, products }) => {
  await login.signIn();
  await products.expectLoaded();
});

const mismatch = 'Username and password do not match any user in this service';
const cases = [
  ['L02 both fields empty', '', '', 'Username is required'],
  ['L03 missing username', '', password, 'Username is required'],
  ['L04 missing password', accounts.standard, '', 'Password is required'],
  ['L05 incorrect password', accounts.standard, 'wrong_password', mismatch],
  ['L06 unknown username', accounts.unknown, password, mismatch],
  ['L07 locked account', accounts.locked, password, 'Sorry, this user has been locked out.'],
];

for (const [title, username, value, reason] of cases) {
  test(title, async ({ login, page, products }) => {
    await login.signIn(username, value);
    await expect(login.error).toHaveText('Epic sadface: ' + reason);
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('form', { name: 'Login' })).toBeVisible();
    await expect(products.list).toBeHidden();
  });
}

test('L08 masks the password while typing', async ({ login }) => {
  await login.fillPassword(password);
  await expect(login.password).toHaveValue(password);
  await expect(login.password).toHaveAttribute('type', 'password');
});

test('L09 submits from the keyboard', async ({ login, page, products }) => {
  await login.fillUsername(accounts.standard);
  await page.keyboard.press('Tab');
  await expect(login.password).toBeFocused();
  await page.keyboard.type(password);
  await page.keyboard.press('Enter');
  await products.expectLoaded();
});

test('L10 corrects a wrong password without retyping the username', async ({ login, products }) => {
  await login.signIn(accounts.standard, 'wrong_password');
  await expect(login.error).toContainText(mismatch);
  await login.dismissError();
  await expect(login.error).toBeHidden();
  await expect(login.username).toHaveValue(accounts.standard);
  await login.fillPassword(password);
  await login.submit.click();
  await products.expectLoaded();
});

test('L11 keeps the session and the selected item after refresh', async ({ login, page, products }) => {
  await login.signIn();
  await products.expectLoaded();
  const backpack = products.item('Sauce Labs Backpack');
  const price = await backpack.getByTestId('inventory-item-price').innerText();
  await backpack.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByTestId('shopping-cart-badge')).toHaveText('1');

  await page.reload();
  await products.expectLoaded();
  await expect(page.getByTestId('shopping-cart-badge')).toHaveText('1');
  await page.getByTestId('shopping-cart-link').click();
  const cart = page.getByTestId('cart-list');
  await expect(cart.getByTestId('inventory-item')).toHaveCount(1);
  await expect(cart.getByTestId('inventory-item-name')).toHaveText('Sauce Labs Backpack');
  await expect(cart.getByTestId('item-quantity')).toHaveText('1');
  await expect(cart.getByTestId('inventory-item-price')).toHaveText(price);
});

test('L12 Back after logout requires a fresh login', async ({ login, page, products }) => {
  await login.signIn();
  await products.expectLoaded();
  await products.logout();
  await page.goBack();
  await login.expectSignedOut();
  await login.signIn();
  await products.expectLoaded();
});

test('L13 replaces each validation error as the form is corrected', async ({ login, products }) => {
  await login.submit.click();
  await expect(login.error).toHaveText('Epic sadface: Username is required');
  await login.fillUsername(accounts.standard);
  await login.submit.click();
  await expect(login.error).toHaveText('Epic sadface: Password is required');
  await login.fillPassword(password);
  await login.submit.click();
  await products.expectLoaded();
  await expect(login.error).toBeHidden();
});

test('L14 switches from a locked account to a valid one without reloading', async ({ login, products }) => {
  await login.signIn(accounts.locked);
  await expect(login.error).toContainText('locked out');
  await login.fillUsername(accounts.standard);
  await login.submit.click();
  await products.expectLoaded();
  await expect(login.error).toBeHidden();
});

test('L15 removing just the trailing space makes the password valid', async ({ login, products }) => {
  await login.signIn(accounts.standard, password + ' ');
  await expect(login.error).toContainText(mismatch);
  await login.password.press('End');
  await login.password.press('Backspace');
  await expect(login.password).toHaveValue(password);
  await login.password.press('Enter');
  await products.expectLoaded();
});

test('L16 a second tab reflects logout on refresh', async ({ login, page, context, products }) => {
  await login.signIn();
  await products.expectLoaded();
  const tab = await context.newPage();
  await tab.goto(page.url());
  const secondProducts = new ProductsPage(tab);
  await secondProducts.expectLoaded();

  await products.logout();
  await tab.reload();
  await new LoginPage(tab).expectSignedOut();
});

test('L17 logout leaves a separate browser session signed in', async ({ login, page, browser, baseURL, products }) => {
  await login.signIn();
  await products.expectLoaded();
  const other = await browser.newContext({ baseURL });
  try {
    const second = await other.newPage();
    const secondLogin = new LoginPage(second);
    const secondProducts = new ProductsPage(second);
    await secondLogin.open();
    await secondLogin.signIn();
    await secondProducts.expectLoaded();
    await products.logout();
    await second.reload();
    await secondProducts.expectLoaded();
  } finally {
    await other.close();
  }
});

test('L18 long error and retry controls fit a 320px screen', async ({ login, page, products }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await login.signIn(accounts.standard, 'wrong_password');
  const dismiss = page.getByRole('button', { name: 'Dismiss error' });
  for (const element of [login.error, dismiss, login.submit]) {
    await expect(element).toBeInViewport({ ratio: 1 });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await login.dismissError();
  await login.fillPassword(password);
  await login.submit.click();
  await products.expectLoaded();
});
