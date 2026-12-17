import { execFileSync } from "node:child_process";
import { cpSync, readFileSync, rmSync } from "node:fs";
import { buildSync, type BuildOptions } from "esbuild";

const step = (msg: string) => console.log(`> ${msg}`);
const rm = (path: string) => rmSync(path, { recursive: true, force: true });
const run = (script: string, ...args: string[]) =>
  execFileSync(process.execPath, [script, ...args], { stdio: "inherit" });

step("clean dist, node, web, bundles");
for (const dir of ["dist", "node", "web", "bundles"]) rm(dir);
if (process.argv.includes("--clean")) process.exit(0);

step("tsc node");
run("node_modules/typescript/bin/tsc", "-p", "tsconfig.node.json");
step("tsc web");
run("node_modules/typescript/bin/tsc", "-p", "tsconfig.web.json");

// src/common and src/<platform> are one tree under rootDirs; merge them
for (const platform of ["node", "web"]) {
  step(`merge common + ${platform} -> ${platform}/`);
  cpSync(`dist/${platform}/common`, platform, { recursive: true });
  cpSync(`dist/${platform}/${platform}`, platform, { recursive: true });
}
step("tsc-alias web");
run("node_modules/tsc-alias/dist/bin/index.js", "-p", "tsconfig.web.json", "-f", "--dir", "web");
rm("dist");

// noble ships inside the package: no runtime dependency, import map entry or import()
const noble = "lib/crypto/key-types/noble";
const version = (pkg: string) =>
  JSON.parse(readFileSync(`node_modules/${pkg}/package.json`, "utf8")).version;
const nobleBanner = `/*! @noble/curves ${version("@noble/curves")}, @noble/hashes ${version("@noble/hashes")}\n${readFileSync("node_modules/@noble/curves/LICENSE", "utf8").trim()}\n*/`;
for (const [dir, format, platform] of [
  ["node", "cjs", "node"],
  ["web", "esm", "browser"],
] as const) {
  step(`bundle @noble/curves -> ${dir}/${noble}.js`);
  buildSync({
    entryPoints: [`src/common/${noble}.ts`],
    bundle: true,
    minify: true,
    format,
    platform,
    target: "es2022",
    legalComments: "none",
    banner: { js: nobleBanner },
    outfile: `${dir}/${noble}.js`,
    allowOverwrite: true,
  });
  rm(`${dir}/${noble}.d.ts`);
}

step("bundle web");
const bundle: BuildOptions = {
  entryPoints: ["web/index.js"],
  bundle: true,
  format: "iife",
  target: "es2022",
  logLevel: "info",
};
buildSync({ ...bundle, sourcemap: "inline", outfile: "bundles/web.bundle.js" });
buildSync({ ...bundle, minify: true, outfile: "bundles/web.bundle.min.js" });
