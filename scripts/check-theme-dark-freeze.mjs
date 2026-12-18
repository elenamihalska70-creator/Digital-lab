// DL-THEME-00-HARNESS — level 0: the Dark Mode sources are frozen.
// Fails when a frozen path differs from the base (committed, staged, unstaged or untracked changes).
// Base: THEME_BASE_REF, or `git merge-base HEAD origin/main`. No network access.
import { execFileSync } from "node:child_process";

const FROZEN = [
  "src/App.css",
  "src/index.css",
  "src/components/*.css",
  "src/components/HeroGlassVisual.jsx",
  "src/components/heroGlassSound.js",
  "public/videos",
  "public/projects",
  "media",
];

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const base = process.env.THEME_BASE_REF || git("merge-base", "HEAD", "origin/main");
const pathspec = FROZEN.map((p) => (p.includes("*") ? `:(glob)${p}` : p));

const changed = git("diff", "--name-status", base, "--", ...pathspec).split("\n").filter(Boolean);
const untracked = git("ls-files", "--others", "--exclude-standard", "--", ...pathspec).split("\n").filter(Boolean).map((f) => `??\t${f}`);
const problems = [...changed, ...untracked];

console.log(`check-theme-dark-freeze — base ${base}`);
console.log(`Frozen paths: ${FROZEN.join(", ")}`);
if (problems.length) {
  console.error(`FAIL — ${problems.length} frozen file(s) differ from the base:\n${problems.map((p) => `  ${p}`).join("\n")}`);
  process.exit(1);
}
console.log("OK — no frozen Dark Mode source differs from the base.");
