/**
 * npm test                      # typecheck, build, pack, install, node + browser suites
 * npm test -- --no-build        # fast loop for test-only edits
 * npm test -- --keep            # leave the consumer project for inspection
 * npm test -- --web-only        # skip the node suite, run only the browser suite
 * npm test -- --headed          # show Chrome during the browser suite, slowed down
 */
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const step = (msg: string) => console.log(`> ${msg}`);

const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error("run through npm: npm test");

// npm via node, not the npm shim, so Windows needs no shell
const node = (cwd: string, ...argv: string[]) =>
  execFileSync(process.execPath, argv, { cwd, stdio: "inherit" });
const npm = (cwd: string, ...argv: string[]) => node(cwd, npmCli, ...argv);

if (!args.includes("--no-build")) {
  step("build");
  npm(".", "run", "build");
}

step("typecheck test/");
node(".", "node_modules/typescript/bin/tsc", "-p", "test/tsconfig.json");

const tmp = mkdtempSync(join(tmpdir(), "arweave-test-package-"));
try {
  step(`pack into ${tmp}`);
  const packed = execFileSync(
    process.execPath,
    [npmCli, "pack", "--json", "--pack-destination", tmp],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }
  );
  const [{ filename }] = JSON.parse(packed);

  step(`install ${filename}`);
  writeFileSync(
    join(tmp, "package.json"),
    JSON.stringify({ private: true, type: "module" })
  );
  npm(tmp, "install", "--no-audit", "--no-fund", join(tmp, filename));

  let nodeSuiteStatus: number | null = 0;
  if (!args.includes("--web-only")) {
    step("copy test/");
    // web/ and the wallet extension zip belong to the browser suite
    cpSync("test", join(tmp, "test"), {
      recursive: true,
      filter: (src) => src !== join("test", "web") && !src.endsWith(".zip"),
    });

    step("node --test: node suite, in the consumer");
    nodeSuiteStatus = spawnSync(
      process.execPath,
      ["--test", "test/**/*.test.ts"],
      { cwd: tmp, stdio: "inherit" }
    ).status;
  }

  // runs from the repo for puppeteer-core; the page loads the consumer's package
  const headed = args.includes("--headed");
  step(`node --test: browser suite, ${headed ? "headed" : "headless"} Chrome`);
  const browserSuite = spawnSync(
    process.execPath,
    ["--test", "test/web/*.test.ts"],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        ARWEAVE_PACKAGE_DIR: tmp,
        ...(headed && { ARWEAVE_HEADED: "1" }),
      },
    }
  );

  if (browserSuite.status !== 0) {
    console.log(
      "> browser suite failed. If Chrome could not be found, you may need to run:\n" +
        "  npx @puppeteer/browsers install chrome@stable --path ~/.cache/puppeteer"
    );
  }

  process.exitCode =
    nodeSuiteStatus === 0 && browserSuite.status === 0 ? 0 : 1;
} finally {
  if (args.includes("--keep")) console.log(`kept ${tmp}`);
  else rmSync(tmp, { recursive: true, force: true });
}
