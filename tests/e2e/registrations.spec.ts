import { expect, test, type Page } from "@playwright/test";

const EDITOR = { email: "editor@test.yca.local", password: "branch-test-password" };

/** Two runs on the same day must not collide with each other's rows. */
const RUN = Date.now().toString(36);
const FIRST_ORG = `Test Branch ${RUN}`;
const SECOND_ORG = `Second Branch ${RUN}`;

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel(/email/i).fill(EDITOR.email);
  await page.getByLabel(/password/i).fill(EDITOR.password);
  await page.getByRole("button", { name: /^sign in$/i }).click();
  await page.waitForURL("**/admin");
}

/**
 * Filled in only after React has taken the form over. Before that, its `action`
 * is not attached and a click would reload the page without sending anything.
 */
async function fillRegistration(
  page: Page,
  options: { orgName: string; phone: string; accommodation?: "yes" | "no" },
) {
  await page.goto("/annual-meet-2027/register");
  await expect(page.locator('form[data-hydrated="true"]')).toBeVisible();

  await page.getByLabel(/organization type/i).selectOption("branch");
  await page.getByLabel(/name of branch or zone/i).fill(options.orgName);
  await page.getByLabel(/lead delegate name/i).fill("Test Delegate");
  await page.getByLabel(/total members attending/i).fill("6");
  await page.getByLabel(/^president$/i).fill(options.phone);
  await page
    .getByRole("radio", {
      name: options.accommodation === "no" ? /no accommodation/i : /require accommodation/i,
    })
    .check();
}

test("a delegation registers, the office confirms it, and the CSV carries it", async ({
  page,
}) => {
  await fillRegistration(page, { orgName: FIRST_ORG, phone: "+91 98765 43210" });
  await page.getByRole("button", { name: /send registration/i }).click();

  await expect(page).toHaveURL(/\/annual-meet-2027\/register\/success$/);
  await expect(page.getByRole("heading", { name: /registration received/i })).toBeVisible();

  await signIn(page);
  await page.goto("/admin/registrations");

  const row = page.getByRole("row", { name: new RegExp(FIRST_ORG) });
  await expect(row).toBeVisible();
  await expect(row.getByText("Pending", { exact: true })).toBeVisible();
  await expect(row.getByText("Test Delegate")).toBeVisible();
  await expect(row.getByText("6 members attending")).toBeVisible();

  await row.getByRole("button", { name: `Confirm ${FIRST_ORG}` }).click();
  await expect(row.getByText("Confirmed", { exact: true })).toBeVisible();

  const csv = await page.request.get("/api/registrations/export");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const body = await csv.text();
  expect(body).toContain(FIRST_ORG);
  expect(body).toContain("confirmed");
});

test("the same delegation or the same number cannot register twice", async ({ page }) => {
  await fillRegistration(page, { orgName: SECOND_ORG, phone: "9876543211", accommodation: "no" });
  await page.getByRole("button", { name: /send registration/i }).click();
  await expect(page).toHaveURL(/\/annual-meet-2027\/register\/success$/);

  // The same name with a different number is still the same delegation.
  await fillRegistration(page, { orgName: SECOND_ORG, phone: "9876543212" });
  await page.getByRole("button", { name: /send registration/i }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: /already registered/i }),
  ).toContainText(/already registered/i);
  await expect(page).toHaveURL(/\/annual-meet-2027\/register$/);

  // A different name carrying an office-bearer's number already on the
  // register is the same phone, and the phone belongs to one delegation.
  await fillRegistration(page, { orgName: `Third Branch ${RUN}`, phone: "9876543211" });
  await page.getByRole("button", { name: /send registration/i }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: /already registered for another delegation/i }),
  ).toContainText(/already registered for another delegation/i);
  await expect(page).toHaveURL(/\/annual-meet-2027\/register$/);
});

test("the register is not readable without signing in", async ({ request }) => {
  const csv = await request.get("/api/registrations/export");
  expect(csv.status()).toBe(401);
});
