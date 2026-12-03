import { expect, test } from "@playwright/test";

/**
iOS Safari zooms the page in when a field set below 16px takes focus, and
leaves it off-kilter. The two search fields outside the inspector were 14px.
*/

for (const { path, field } of [
  { path: "/servers/gitlab/", field: "#action-search-q" },
  { path: "/servers/gitlab/actions/group/", field: "#domain-filter-q" },
  { path: "/inspector/", field: "#mcp-server" },
]) {
  test(`${field} does not make iOS zoom in on focus`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);

    const input = page.locator(field);
    await expect(input).toBeVisible();
    const size = await input.evaluate((el) =>
      Number.parseFloat(getComputedStyle(el).fontSize),
    );
    expect(size).toBeGreaterThanOrEqual(16);
  });
}
