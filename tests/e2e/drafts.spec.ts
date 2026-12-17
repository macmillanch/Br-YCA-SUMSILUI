import { expect, test, type Page } from "@playwright/test";

const ADMIN = { email: "admin@test.yca.local", password: "branch-test-password" };
const EDITOR = { email: "editor@test.yca.local", password: "branch-test-password" };

/** Two runs on the same day must not collide with each other's rows. */
const RUN = Date.now().toString(36);

/**
 * A session ending is not something an office-bearer can see coming: they are
 * halfway through a notice, the meeting is at 9 pm, and the screen tells them to
 * sign in again. What they have typed is the part that must survive it, and the
 * screen they were on is the one they should land back on — a notice retyped
 * from memory is a notice that will not get written.
 */
/**
 * Filled in on whatever login screen the browser is already looking at. After a
 * session ends there is a `next` in the address, and navigating to `/login`
 * afresh would throw that address away — which is the thing under test.
 *
 * Development builds a screen the first time it is asked for, and a button on a
 * page React has not taken over yet does nothing at all when clicked — the form
 * falls back to its plain HTML submission. Waiting for the network to settle is
 * what says the page is live before anything is typed into it.
 */
async function typeSignIn(page: Page, user: { email: string; password: string }) {
  await page.waitForLoadState("networkidle");
  await expect(page.locator("form")).toHaveAttribute("data-hydrated", "true");
  await page.getByLabel(/email/i).fill(user.email);
  await page.getByLabel(/password/i).fill(user.password);
  await page.getByRole("button", { name: /^sign in$/i }).click();
  // Signed in means the browser has left the login screen and is standing in
  // front of the admin area. Without this a following `goto` would race the
  // navigation the sign-in itself started.
  await page.waitForURL(/\/admin/);
}

async function signIn(page: Page, user: { email: string; password: string }) {
  await page.goto("/login");
  await typeSignIn(page, user);
}

/** The cookie expiring between one keystroke and the next. */
async function endSession(page: Page) {
  await page.context().clearCookies();
}

async function startNotice(page: Page, title: string, body?: string) {
  await page.goto("/admin/notices/new");
  await page.getByLabel(/title in english/i).fill(title);
  if (body) await page.getByLabel(/text of the notice in english/i).fill(body);

  // A development build compiles a screen when it is first asked for, and until
  // React has taken the page over a click on Save is only a plain HTML form
  // submission — which saves nothing. Waiting for the words to appear in the tab
  // says the screen is live, and says it by the very thing these tests are about.
  await expect
    .poll(() =>
      page.evaluate(() => globalThis.sessionStorage.getItem("yca:draft:notice:new")),
    )
    .toContain(title);
}

test("a session that ends mid-notice keeps the words and the screen", async ({ page }) => {
  const title = `Community hall meeting ${RUN}`;
  const body = `The hall's new roof was agreed at the meeting on 4 October ${RUN}.`;

  await signIn(page, EDITOR);
  await startNotice(page, title, body);

  await endSession(page);
  await page.getByRole("button", { name: /save as draft/i }).click();

  // Sent to sign in again, and told which screen to come back to.
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fnotices%2Fnew$/);
  await typeSignIn(page, EDITOR);
  await expect(page).toHaveURL(/\/admin\/notices\/new$/);
  await expect(page.getByLabel(/title in english/i)).toHaveValue(title);
  await expect(page.getByLabel(/text of the notice in english/i)).toHaveValue(body);

  // The kept words are the words that get saved, not a copy of them.
  await page.getByRole("button", { name: /save as draft/i }).click();
  await expect(page.getByRole("heading", { name: "Edit notice" })).toBeVisible();
  await expect(page.getByLabel(/title in english/i)).toHaveValue(title);

  await page.goto("/admin/notices");
  await expect(page.getByRole("row", { name: new RegExp(title) })).toBeVisible();
});

test("signing in again brings back the screen the office-bearer was thrown out of", async ({
  page,
}) => {
  await signIn(page, EDITOR);
  await endSession(page);
  await page.goto("/admin/members");

  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fmembers$/);
  await typeSignIn(page, EDITOR);
  await expect(page).toHaveURL(/\/admin\/members$/);
  await expect(page.getByRole("heading", { name: "Members" })).toBeVisible();
});

test("a saved record leaves nothing waiting in the tab to be typed again", async ({ page }) => {
  await signIn(page, EDITOR);
  await startNotice(page, `Autumn collection ${RUN}`, "A line the draft needs before it will save.");
  await page.getByRole("button", { name: /save as draft/i }).click();
  await expect(page.getByRole("heading", { name: "Edit notice" })).toBeVisible();

  await page.goto("/admin/notices/new");
  await expect(page.getByLabel(/title in english/i)).toHaveValue("");
});

test("one record's half-typed words never open on another record's screen", async ({ page }) => {
  const first = `First record ${RUN}`;
  const second = `Second record ${RUN}`;
  await signIn(page, EDITOR);

  await startNotice(page, first, "The first record's own words.");
  await page.getByRole("button", { name: /save as draft/i }).click();
  await expect(page.getByRole("heading", { name: "Edit notice" })).toBeVisible();
  const firstAddress = new URL(page.url()).pathname;

  await startNotice(page, second, "The second record's own words.");
  await page.getByRole("button", { name: /save as draft/i }).click();
  await expect(page.getByRole("heading", { name: "Edit notice" })).toBeVisible();
  const secondAddress = new URL(page.url()).pathname;
  expect(secondAddress).not.toBe(firstAddress);

  // The words typed into the second record belong to that record alone.
  await expect(page.getByLabel(/title in english/i)).toHaveValue(second);
  await page.goto(firstAddress);
  await expect(page.getByLabel(/title in english/i)).toHaveValue(first);
});

test("an office-bearer who signs out leaves no half-written record in the tab", async ({
  page,
}) => {
  await signIn(page, EDITOR);
  await startNotice(page, `Nobody else's business ${RUN}`);

  await page.getByRole("button", { name: /sign out/i }).click();
  await expect(page.getByLabel(/email/i)).toBeVisible();

  // The next person to use this tab signs in as themselves and types their own
  // notice, not the one left behind.
  await typeSignIn(page, ADMIN);
  await page.goto("/admin/notices/new");
  await expect(page.getByLabel(/title in english/i)).toHaveValue("");
});
