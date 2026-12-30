# QA tests

[![Tests](https://github.com/AnirudhaGadekar/saucedemo-login-tests/actions/workflows/login.yml/badge.svg)](https://github.com/AnirudhaGadekar/saucedemo-login-tests/actions/workflows/login.yml)

Playwright examples for browser and API testing.

## Run

Requires Node.js 24.

The SauceDemo credentials are the public demo values. Copy `.env.example` to `.env` before running tests; `.env` is ignored by Git. The workflow copies the example file for its run. Keep private credentials out of `.env.example`.

```sh
cp .env.example .env
npm ci
npx playwright install chromium firefox
npm test
```

To run one suite:

```sh
npm run test:api
npm run test:login
npm run test:orders
npm run test:inventory
```

## API tests

The public API tests use [JSONPlaceholder](https://jsonplaceholder.typicode.com/). No account or API key is needed. The eight cases cover an OpenAPI contract, missing records, related comments, pagination, write requests, retry behavior, filtering and concurrent requests.

JSONPlaceholder doesn't save writes. Tests for writes, retries and errors use Playwright stubs. The read and relationship checks call the public API.

## Browser and local tests

The login suite has 18 cases for Chromium and Firefox. The product-link tests check the backpack detail for `standard_user` and SauceDemo's expected fleece-jacket result for `problem_user`.

The local cases cover rule priority, rate limits, OAuth scopes, CSV and OpenAPI imports, CRUD, request logs and server-sent events. They start a fresh server and in-memory database for each test.

## Positive, negative and corner cases

- **Positive:** valid login, accepted tokens, matching schemas, successful writes, readable records, valid imports and ordered event delivery.
- **Negative:** blank or wrong login details, locked accounts, insufficient scopes, invalid JSON, missing records, rejected CSV and unavailable request results.
- **Edge cases:** one missing field at a time, trailing password spaces, required scope changes with the same token, CSV values `007` and `7`, duplicate rows, overlapping pagination, retry after 503, filter reset and two simultaneous event streams.

The inventory checks also compare the two demo accounts. `standard_user` opens the backpack. `problem_user` opens the demo fleece jacket from the backpack title. Both are expected results for their respective accounts.

See the [product-link report](docs/backpack.md) and [filter reset report](docs/log-filters.md).

## Folders

```text
tests/public/   API client, OpenAPI file and public API tests
tests/orders/   local test helpers and order cases
tests/pages/    login and products page objects
tests/browser.fixtures.js shared page objects for browser specs
tests/config.js account values read from the environment
tests/*.spec.js browser tests
sample/         local app used by the order tests
docs/           bug reports and screenshots
```
