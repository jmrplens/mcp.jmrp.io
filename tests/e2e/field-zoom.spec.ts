import { expect, type Page, test } from "@playwright/test";

/**
iOS Safari zooms the page in when a field set below 16px takes focus, and
leaves it off-kilter. The two search fields outside the inspector were 14px;
they grow to 16px where there is a touch screen and keep 14px with a mouse.
*/

/** The computed font size of a field, in pixels. */
async function fontSize(page: Page, path: string, field: string) {
  await page.goto(path);
  const input = page.locator(field);
  await expect(input).toBeVisible();
  return input.evaluate((el) =>
    Number.parseFloat(getComputedStyle(el).fontSize),
  );
}

const SEARCH_FIELDS = [
  { path: "/servers/gitlab/", field: "#action-search-q" },
  { path: "/servers/gitlab/actions/group/", field: "#domain-filter-q" },
];

test.describe("on a touch screen", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });

  for (const { path, field } of [
    ...SEARCH_FIELDS,
    { path: "/inspector/", field: "#mcp-server" },
  ]) {
    test(`${field} does not make iOS zoom in on focus`, async ({ page }) => {
      expect(await fontSize(page, path, field)).toBeGreaterThanOrEqual(16);
    });
  }
});

test.describe("with a mouse", () => {
  for (const { path, field } of SEARCH_FIELDS) {
    test(`${field} keeps the size of the text around it`, async ({ page }) => {
      expect(await fontSize(page, path, field)).toBe(14);
    });
  }
});
