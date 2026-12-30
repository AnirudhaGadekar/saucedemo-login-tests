const { expect } = require('@playwright/test');

class ProductsPage {
  constructor(page) {
    this.page = page;
    this.title = page.getByTestId('title');
    this.list = page.getByTestId('inventory-list');
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL('/inventory.html');
    await expect(this.title).toHaveText('Products');
    await expect(this.list).toBeVisible();
  }

  item(name) {
    return this.page.getByTestId('inventory-item').filter({ hasText: name });
  }

  async openItem(id) {
    await this.page.getByTestId(`item-${id}-title-link`).click();
  }

  details() {
    return this.page.getByTestId('inventory-item');
  }

  async logout() {
    await this.page.bringToFront();
    await this.page.getByRole('button', { name: 'Open Menu' }).click();
    await this.page.getByRole('button', { name: 'Logout' }).click();
    await expect(this.page).toHaveURL('/');
  }
}

module.exports = { ProductsPage };
