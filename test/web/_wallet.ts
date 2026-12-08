import type { Browser, ElementHandle, Page } from "puppeteer-core";

// BIP39 test vector: public and throwaway. Nothing signed with it is posted.
const PHRASE =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
const PASSWORD = "arweave-js test password";
// What the extension derives from PHRASE
export const WALLET_ADDRESS = "Q0-HfnsOcP9bEogxpWo6CDNXLIwN6JgCOfDCE5OZSZs";

// Clicks the visible, enabled button whose text or aria-label is `name`.
async function press(page: Page, name: string, timeout = 30_000) {
  const button = (await page.waitForFunction(
    (name) =>
      [
        ...document.querySelectorAll<HTMLButtonElement>(
          "button, [role=menuitem]"
        ),
      ].find(
        (b) =>
          (b.textContent?.trim() === name ||
            b.getAttribute("aria-label") === name) &&
          !b.disabled &&
          b.getBoundingClientRect().width > 0
      ),
    { timeout },
    name
  )) as ElementHandle<HTMLButtonElement>;
  await button.evaluate((b) => b.click());
}

// Sets the field labelled `label` the way typing would, so React sees it.
async function fill(page: Page, label: string, value: string) {
  const field = (await page.waitForFunction(
    (label) =>
      [...document.querySelectorAll("input")].find(
        (i) =>
          (i.labels?.[0]?.textContent?.trim() === label ||
            i.getAttribute("aria-label") === label) &&
          i.getBoundingClientRect().width > 0
      ),
    { timeout: 30_000 },
    label
  )) as ElementHandle<HTMLInputElement>;
  await field.evaluate((i, value) => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )!.set!.call(i, value);
    i.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}

/** Imports PHRASE into the extension, unlocked with a password. */
export async function setUpWallet(browser: Browser, extensionId: string) {
  const app = await browser.newPage();
  await app.goto(`chrome-extension://${extensionId}/index.html`);
  await press(app, "Import a seed or account");
  await press(app, "Type words");
  await fill(app, "Word 1", PHRASE);
  await press(app, "Continue");
  await press(app, "Password");
  await fill(app, "Password", PASSWORD);
  await fill(app, "Repeat password", PASSWORD);
  await press(app, "Review derived accounts");
  // appears once the key is derived
  await press(app, "Import seed", 120_000);
  await press(app, "Done", 60_000);
}

/**
 * Presses Connect in the extension's approval window. The extension's default
 * rule then signs without asking again while unlocked.
 */
export async function approveConnect(browser: Browser, extensionId: string) {
  const approval = `chrome-extension://${extensionId}/html/approval.html`;
  const target = await browser.waitForTarget(
    (t) => t.url().startsWith(approval),
    { timeout: 60_000 }
  );
  await press((await target.page())!, "Connect");
}
