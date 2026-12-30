const { expect } = require('@playwright/test');
const { accounts, password } = require('../config');

class LoginPage {
  constructor(page) {
    this.page = page;
    this.username = page.getByPlaceholder('Username');
    this.password = page.getByPlaceholder('Password');
    this.submit = page.getByRole('button', { name: 'Login' });
    this.error = page.getByRole('alert');
  }

  async open() {
    await this.page.goto('/');
  }

  async fillUsername(username) {
    await this.username.fill(username);
  }

  async fillPassword(value) {
    await this.password.fill(value);
  }

  async signIn(username = accounts.standard, value = password) {
    await this.fillUsername(username);
    await this.fillPassword(value);
    await this.submit.click();
  }

  async dismissError() {
    await this.page.getByRole('button', { name: 'Dismiss error' }).click();
  }

  async expectSignedOut() {
    await expect(this.error).toContainText("You can only access '/inventory.html' when you are logged in.");
    await expect(this.page.getByRole('form', { name: 'Login' })).toBeVisible();
    await expect(this.page.getByTestId('inventory-list')).toBeHidden();
  }
}

module.exports = { LoginPage };
