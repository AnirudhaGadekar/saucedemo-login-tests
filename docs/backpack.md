# SauceDemo product links

The product-link test checks two accounts because SauceDemo gives them different results.

- `standard_user` clicks the backpack title and gets Sauce Labs Backpack at $29.99.
- `problem_user` clicks the same title and gets Sauce Labs Fleece Jacket at $49.99.

The second result is part of the practice site's problem account behavior. It’s an expected outcome, so its test asserts the jacket and price as a pass.

![problem_user backpack listing](images/listing.png)

| standard_user | problem_user |
| --- | --- |
| ![Backpack detail](images/backpack.png) | ![Fleece jacket detail](images/jacket.png) |

Run both checks with:

```sh
npx playwright test tests/inventory.spec.js --project=chromium
```
