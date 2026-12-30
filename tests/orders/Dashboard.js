const { expect } = require('@playwright/test');

class Dashboard {
  constructor(page, url) {
    this.page = page;
    this.url = url;
    this.scopes = page.getByRole('combobox', { name: 'Required scopes for reads' });
    this.priority = page.getByRole('checkbox', { name: 'Match express before standard delivery' });
    this.save = page.getByRole('button', { name: 'Save settings' });
    this.log = this.entries('Request log');
  }

  entries(name) {
    return this.page.getByRole('list', { name }).getByRole('listitem');
  }

  result(name) {
    return this.page.getByRole('status', { name });
  }

  async open() {
    await this.page.goto(this.url);
    await expect(this.save).toBeEnabled();
  }

  async change({ scopes, expressFirst }) {
    await this.open();
    if (scopes !== undefined) await this.scopes.selectOption({ label: scopes });
    if (expressFirst !== undefined) await this.priority.setChecked(expressFirst);
    await this.save.click();
    await expect(this.result('Policy result')).toHaveText('Saved');
    await this.page.reload();
    await expect(this.save).toBeEnabled();
  }

  async importSpec(path) {
    await this.open();
    await this.page.getByLabel('OpenAPI 3.0 file').setInputFiles(path);
    await this.page.getByRole('button', { name: 'Import examples' }).click();
  }

  async importCsv(content) {
    await this.page.getByLabel('Pickup locations CSV').setInputFiles({
      name: 'locations.csv', mimeType: 'text/csv', buffer: Buffer.from(content),
    });
    await this.page.getByRole('button', { name: 'Import locations' }).click();
  }

  async filter(field, value) {
    await this.page.getByRole('combobox', { name: field, exact: true }).selectOption(value);
  }

  async clearFilters() {
    await this.page.getByRole('button', { name: 'Clear filters' }).click();
    for (const name of ['Method', 'Status']) {
      await expect(this.page.getByRole('combobox', { name, exact: true })).toHaveValue('');
    }
  }

  async followOrders() {
    await this.open();
    await this.page.getByRole('button', { name: 'Follow both orders' }).click();
    await expect(this.result('Connected feeds')).toHaveText('2');
  }
}

module.exports = { Dashboard };
