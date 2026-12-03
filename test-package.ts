/**
 * npm test                      # typecheck, build, pack, install, node --test
 * npm test -- --no-build        # fast loop for test-only edits
 * npm test -- --keep            # leave the consumer project for inspection
 * npm run test:web              # browser suite, still running utils.test.ts
 */
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
  const { devDependencies } = JSON.parse(readFileSync("package.json", "utf8"));
  writeFileSync(
    join(tmp, "package.json"),
    JSON.stringify({ private: true, type: "module" })
  );
  npm(
    tmp,
    "install",
    "--no-audit",
    "--no-fund",
    join(tmp, filename),
    `chai@${devDependencies.chai}`
  );

  step("copy test/");
  cpSync("test", join(tmp, "test"), {
    recursive: true,
    filter: (src) => src !== join("test", "web"),
  });

  step("node --test");
  const { status } = spawnSync(
    process.execPath,
    ["--test", "test/**/*.test.ts"],
    { cwd: tmp, stdio: "inherit" }
  );
  process.exitCode = status ?? 1;
  if (status === 0) console.log("NOW RUN => 'npm run test:web'");
} finally {
  if (args.includes("--keep")) console.log(`kept ${tmp}`);
  else rmSync(tmp, { recursive: true, force: true });
}
