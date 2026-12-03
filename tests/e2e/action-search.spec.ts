import { expect, test } from "@playwright/test";

import { serversPage } from "../../src/i18n/ui/servers-page";

/**
The catalog search on gitlab's page has to appear and find an action.

The island renders nothing on the server, so `client:visible` never started
it: Astro's directive observes the island's CHILDREN, and it had none. The
page looked complete without it, and from 2026-08-26 to 2026-12-03 nothing
noticed that the search was missing.
*/

for (const { lang, prefix } of [
  { lang: "en", prefix: "" },
  { lang: "es", prefix: "/es" },
] as const) {
  const path = `${prefix}/servers/gitlab/`;

  test(`${path} searches the whole action catalog`, async ({ page }) => {
    await page.goto(path);

    const input = page.getByLabel(serversPage[lang].searchLabel, {
      exact: true,
    });
    await expect(input).toBeVisible();
    await input.fill("environment.stop_stale");

    const result = page.getByRole("link", {
      name: "environment.stop_stale",
      exact: true,
    });
    await expect(result).toHaveAttribute(
      "href",
      `${prefix}/servers/gitlab/actions/environment/#environment.stop_stale`,
    );

    // The entry the result points at exists on the other page.
    await result.click();
    await expect(page).toHaveURL(/#environment\.stop_stale$/);
    await expect(
      page.locator(String.raw`#environment\.stop_stale`),
    ).toBeVisible();
  });
}

test("the search says so when nothing matches", async ({ page }) => {
  await page.goto("/servers/gitlab/");
  await page
    .getByLabel(serversPage.en.searchLabel, { exact: true })
    .fill("no-such-action");
  await expect(page.getByText(serversPage.en.searchNoResults)).toBeVisible();
});
