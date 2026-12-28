import {
  Browser,
  ChromeReleaseChannel,
  computeSystemExecutablePath,
  detectBrowserPlatform,
  getInstalledBrowsers,
  getVersionComparator,
} from "@puppeteer/browsers";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { homedir, tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

// PermawebOS wallet extension, Chrome build: provides window.arweaveWallet
const walletExtension = fileURLToPath(
  new URL("../fixtures/permawebos-chrome-0.3.0.zip", import.meta.url)
);

// unzip, or Windows' own tar.exe, which reads zip
function unzip(zip: string, dir: string) {
  const [command, args] =
    process.platform === "win32"
      ? [
          join(process.env.SystemRoot!, "System32", "tar.exe"),
          ["-xf", zip, "-C", dir],
        ]
      : ["unzip", ["-q", zip, "-d", dir]];
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(
      `${command} could not unpack ${zip}: ${
        result.error ?? `exit ${result.status}`
      }`
    );
  }
}

/**
 * PUPPETEER_EXECUTABLE_PATH, else the installed Google Chrome, else the newest
 * Chrome for Testing in ~/.cache/puppeteer.
 */
async function findChrome(): Promise<string> {
  const fromEnv = process.env.PUPPETEER_EXECUTABLE_PATH;
  if (fromEnv) return fromEnv;
  try {
    return computeSystemExecutablePath({
      browser: Browser.CHROME,
      channel: ChromeReleaseChannel.STABLE,
    });
  } catch (error) {
    const cacheDir = join(homedir(), ".cache", "puppeteer");
    const platform = detectBrowserPlatform();
    const installed = (await getInstalledBrowsers({ cacheDir }))
      .filter(
        (b) =>
          b.browser === Browser.CHROME &&
          b.platform === platform &&
          existsSync(b.executablePath)
      )
      .sort((a, b) =>
        getVersionComparator(Browser.CHROME)(a.buildId, b.buildId)
      );
    if (!installed.length) {
      throw new Error(
        `${(error as Error).message}\n` +
          `No Chrome for Testing in ${cacheDir} either. Install one with:\n` +
          `  npx @puppeteer/browsers install chrome@stable --path ${cacheDir}`
      );
    }
    return installed[installed.length - 1].executablePath;
  }
}

const types: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".json": "application/json",
};

/**
 * Serves the packed package from the harness's consumer project and opens
 * test/web/index.html in headless Chrome, with the wallet extension installed.
 * test/web/sw.js is served at /sw.js.
 * `open(path)` opens another page. ARWEAVE_HEADED shows the browser, slowed down.
 */
export async function openPage() {
  const pkgDir = process.env.ARWEAVE_PACKAGE_DIR;
  if (!pkgDir) throw new Error("ARWEAVE_PACKAGE_DIR is not set: run npm test");
  const modules = resolve(pkgDir, "node_modules");
  const index = new URL("./index.html", import.meta.url);
  const serviceWorker = new URL("./sw.js", import.meta.url);

  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url!, "http://x").pathname);
    if (path === "/blank") {
      res.setHeader("content-type", "text/html");
      return res.end("<!DOCTYPE html>");
    }
    let file: string | URL | undefined;
    if (path === "/") file = index;
    else if (path === "/sw.js") file = serviceWorker;
    else if (path.startsWith("/node_modules/")) {
      const local = resolve(modules, path.slice("/node_modules/".length));
      if (local.startsWith(modules + sep)) file = local;
    }
    try {
      if (!file) throw new Error(`not served: ${path}`);
      const body = await readFile(file);
      const type = types[extname(String(file))];
      res.setHeader("content-type", type ?? "application/octet-stream");
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const extensionDir = mkdtempSync(join(tmpdir(), "arweave-wallet-extension-"));
  unzip(walletExtension, extensionDir);

  const headed = Boolean(process.env.ARWEAVE_HEADED);
  const browser = await puppeteer.launch({
    executablePath: await findChrome(),
    enableExtensions: true,
    pipe: true,
    ...(headed && { headless: false, slowMo: 100, defaultViewport: null }),
  });
  // installed before any page opens, so its content script reaches them all
  const { id: extensionId } = await browser.installExtension(extensionDir);

  const open = async (path: string) => {
    const page = await browser.newPage();
    await page.goto(origin + path);
    return page;
  };

  const errors: string[] = [];
  const page = await browser.newPage();
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on(
    "console",
    (msg) => msg.type() === "error" && errors.push(msg.text())
  );
  await page.goto(origin + "/");
  await page
    .waitForFunction(() => "arweave" in globalThis, { timeout: 10_000 })
    .catch((error) => {
      throw new Error(`index.html did not load: ${errors.join("; ") || error}`);
    });

  const close = async () => {
    await browser.close();
    server.close();
    rmSync(extensionDir, { recursive: true, force: true });
  };

  return { page, open, close, browser, extensionId };
}
