const { expect } = require('@playwright/test');

const service = 'https://jsonplaceholder.typicode.com';

class PublicApi {
  constructor(request) {
    this.request = request;
  }

  async posts() {
    const response = await this.request.get(service + '/posts');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/json');
    return response.json();
  }

  async post(id) {
    const response = await this.request.get(service + '/posts/' + id);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/json');
    return response.json();
  }

  async comments(postId) {
    const response = await this.request.get(service + '/comments', { params: { postId } });
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/json');
    return response.json();
  }
}

module.exports = { PublicApi };
