# Clearing both filters left two requests hidden

**Status** Fixed in the local Order desk demo. Reproduced in Chromium while writing [A07](../tests/orders/orders.spec.js).

The request log showed one row even though both dropdowns said **All**. Someone looking through the log could conclude that the create request and the successful read never happened.

## Reproduction

1. Create an order. Read it by ID, then request an ID that does not exist. Confirm the log shows POST 201, GET 200 and GET 404 in order.
2. Select **GET**. Both GET rows should remain.
3. Select **201** as well. The only 201 belongs to POST, so the intersection should be empty.
4. Change the status to **404**. Only the failed read should remain.
5. Click **Clear filters**.

| Before the fix | After the fix |
| --- | --- |
| ![All selected in both controls but only GET 404 is visible](images/log-before.png) | ![All selected with the original three rows restored](images/log-after.png) |

## Why the controls and rows disagreed

The reset handler queued a render in a microtask. During the failing browser run it read the previous filter values before the native reset finished. The browser then reset the controls without another render.

The button now calls `form.reset()` before rendering the log. The [page object](../tests/orders/Dashboard.js) checks both dropdown values. The test separately compares all three rows with their original order, so it will catch a stale list even if the controls look correct.

## Retest

```sh
npm run test:orders -- --grep A07 --repeat-each 3
```

The original assertion failed with only `GET /orders/2 404` visible. All three runs passed after the fix.
