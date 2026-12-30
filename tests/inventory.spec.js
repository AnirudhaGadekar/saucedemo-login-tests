const { test, expect } = require('./browser.fixtures');
const { accounts } = require('./config');


async function checkBackpackDetails(login, products, user, testInfo) {
  await login.open();
  await login.signIn(user);
  await products.expectLoaded();

  const name = 'Sauce Labs Backpack';
  const card = products.item(name);
  const price = await card.getByTestId('inventory-item-price').innerText();
  await testInfo.attach('Listing', { body: await card.screenshot(), contentType: 'image/png' });
  await products.openItem(4);

  await expect(products.page.getByRole('button', { name: 'Back to products' })).toBeVisible();
  const details = products.details();
  await testInfo.attach('Details', { body: await details.screenshot(), contentType: 'image/png' });

  expect({
    name: await details.getByTestId('inventory-item-name').innerText(),
    price: await details.getByTestId('inventory-item-price').innerText(),
  }, products.page.url()).toEqual({ name, price });
}

test('backpack details match the listing for standard_user', async ({ login, products }, testInfo) => {
  await checkBackpackDetails(login, products, accounts.standard, testInfo);
});

test('problem_user backpack title opens the demo fleece jacket', async ({ login, products }) => {
  await login.open();
  await login.signIn(accounts.problem);
  await products.expectLoaded();

  await products.openItem(4);
  await expect(products.page).toHaveURL('/inventory-item.html?id=5');
  await expect(products.page.getByRole('button', { name: 'Back to products' })).toBeVisible();
  const details = products.details();
  await expect(details.getByTestId('inventory-item-name')).toHaveText('Sauce Labs Fleece Jacket');
  await expect(details.getByTestId('inventory-item-price')).toHaveText('$49.99');
});
