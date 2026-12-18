/**
 * npm test                      # build, typecheck, pack, install, node + browser suites
 * npm test -- --no-build        # fast loop for test-only edits
 * npm test -- --keep            # leave the consumer project for inspection
 * npm test -- --node-only       # skip the browser suite
 * npm test -- --web-only        # skip the node suite, run only the browser suite
 * npm test -- --headed          # show Chrome during the browser suite, slowed down
 * npm test -- --tarball <file>  # test a packed tarball: no build, typecheck or pack
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { styleText } from "node:util";

const args = process.argv.slice(2);
const step = (msg: string) => console.log(`> ${msg}`);

const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error("run through npm: npm test");

const nodeOnly = args.includes("--node-only");
const webOnly = args.includes("--web-only");
if (nodeOnly && webOnly) {
  throw new Error("--node-only and --web-only cannot be used together");
}

let tarball: string | undefined;
const tarballFlag = args.indexOf("--tarball");
if (tarballFlag !== -1) {
  const path = args[tarballFlag + 1];
  if (!path || path.startsWith("--")) {
    throw new Error("--tarball needs a file path");
  }
  tarball = resolve(path);
  if (!existsSync(tarball)) throw new Error(`--tarball: ${tarball} not found`);
}

// npm via node, not the npm shim, so Windows needs no shell
const node = (cwd: string, ...argv: string[]) =>
  execFileSync(process.execPath, argv, { cwd, stdio: "inherit" });
const npm = (cwd: string, ...argv: string[]) => node(cwd, npmCli, ...argv);

if (!tarball) {
  if (!args.includes("--no-build")) {
    step("build");
    npm(".", "run", "build");
  }

  step("typecheck");
  npm(".", "run", "typecheck");
}

const tmp = mkdtempSync(join(tmpdir(), "arweave-test-package-"));
try {
  if (!tarball) {
    step(`pack into ${tmp}`);
    const packed = execFileSync(
      process.execPath,
      [npmCli, "pack", "--json", "--pack-destination", tmp],
      { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }
    );
    tarball = join(tmp, JSON.parse(packed)[0].filename as string);
  }

  step(`install ${basename(tarball)}`);
  writeFileSync(
    join(tmp, "package.json"),
    JSON.stringify({ private: true, type: "module" })
  );
  npm(tmp, "install", "--no-audit", "--no-fund", tarball);

  let nodeSuiteStatus: number | null = 0;
  if (!webOnly) {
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

  let browserSuiteStatus: number | null = 0;
  if (!nodeOnly) {
    // runs from the repo for puppeteer-core; the page loads the consumer's package
    const headed = args.includes("--headed");
    step(
      `node --test: browser suite, ${headed ? "headed" : "headless"} Chrome`
    );
    browserSuiteStatus = spawnSync(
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
    ).status;

    if (browserSuiteStatus !== 0) {
      console.log(
        "> browser suite failed. If Chrome could not be found, you may need to run:\n" +
          "  npx @puppeteer/browsers install chrome@stable --path ~/.cache/puppeteer"
      );
    }
  }

  // the browser suite's output pushes the node suite's result off screen
  const suites = [
    ["node suite", webOnly, nodeSuiteStatus],
    ["browser suite", nodeOnly, browserSuiteStatus],
  ] as const;
  const failed = suites.some(([, skipped, status]) => !skipped && status !== 0);
  const color = failed ? "red" : "green";
  const rule = styleText(color, "═".repeat(48));
  console.log(`\n${rule}`);
  for (const [name, skipped, status] of suites) {
    if (skipped) console.log(styleText("gray", `  - ${name}: skipped`));
    else if (status === 0) console.log(styleText("green", `  ✔ ${name}: passed`));
    else console.log(styleText(["bold", "red"], `  ✖ ${name}: FAILED`));
  }
  console.log(
    styleText(["bold", color], failed ? "  ✖ npm test FAILED" : "  ✔ npm test passed")
  );
  console.log(`${rule}\n`);

  process.exitCode = failed ? 1 : 0;
} finally {
  if (args.includes("--keep")) console.log(`kept ${tmp}`);
  else rmSync(tmp, { recursive: true, force: true });
}
