// What every browser test of the Site needs: a Site started with `clarity serve`, a model in a
// directory of its own to change, and a page that remembers everything that went wrong on it.

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Model } from "@clarity/model";
import type { Browser, BrowserContextOptions, Page } from "playwright";
import type { ModelPayload } from "../../payload.ts";

export const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
export const EXAMPLE = join(ROOT, "examples/cargo-shipping");
const BIN = join(ROOT, "apps/cli/bin/clarity.ts");
/** Where a picture of a page is kept when a test fails on it. CI uploads this directory. */
const RESULTS = join(ROOT, "test-results");

/** How long anything on a page may take. Drawing a diagram is the slowest thing a page does. */
export const TIMEOUT = 15_000;

/** A Site started with `clarity serve`, as a person would start it. */
export interface RunningSite {
  url: string;
  /** The model the Site read when it started. */
  model: Model;
  stop: () => Promise<void>;
}

/** Start `clarity serve` on a model, on a port nothing else has. */
export async function startSite(modelDir: string, env: NodeJS.ProcessEnv = {}): Promise<RunningSite> {
  const child = spawn(process.execPath, [BIN, "serve", "--model", modelDir, "--port", "0"], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  const url = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`clarity serve did not start:\n${output}`)), TIMEOUT);
    const read = (chunk: Buffer): void => {
      output += chunk.toString("utf8");
      const found = /^Clarity\s+(http:\/\/\S+)/m.exec(output);
      if (!found) return;
      clearTimeout(timer);
      resolve(found[1]);
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`clarity serve stopped with code ${code}:\n${output}`));
    });
  });
  const stop = (): Promise<void> =>
    new Promise((done) => {
      if (child.exitCode !== null || child.signalCode !== null) return done();
      child.once("exit", () => done());
      child.kill();
    });
  try {
    const response = await fetch(`${url}api/model`);
    const payload: ModelPayload = JSON.parse(await response.text());
    assert.ok(payload.model, `the Site could not load the model: ${payload.error?.message}`);
    return { url, model: payload.model, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

/** A copy of the example model in a directory of its own, for a test to change. */
export interface Fixture {
  dir: string;
  /** Start the Site on this model. Git looks no higher than the fixture, so one made without Git is in no repository. */
  serve: () => Promise<RunningSite>;
  /** Write files, relative to the model. Null takes a file away. */
  write: (files: Record<string, string | null>) => void;
  /** Save a file as many editors do: write another file beside it, then rename that over it. */
  saveByRename: (path: string, text: string) => void;
  /** Write the files and commit everything. Only in a fixture made with `git: true`. */
  commit: (subject: string, files?: Record<string, string | null>) => void;
  remove: () => void;
}

export function fixture({ git = false }: { git?: boolean } = {}): Fixture {
  const top = mkdtempSync(join(tmpdir(), "clarity-site-"));
  const dir = join(top, "model");
  cpSync(EXAMPLE, dir, { recursive: true });
  const run = (...args: string[]): void => {
    execFileSync("git", args, {
      cwd: dir,
      stdio: "pipe",
      env: {
        ...process.env,
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_AUTHOR_NAME: "Ada",
        GIT_AUTHOR_EMAIL: "ada@example.com",
        GIT_COMMITTER_NAME: "Ada",
        GIT_COMMITTER_EMAIL: "ada@example.com",
      },
    });
  };
  const write: Fixture["write"] = (files) => {
    for (const [path, text] of Object.entries(files)) {
      if (text === null) rmSync(join(dir, path));
      else {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), text);
      }
    }
  };
  if (git) run("init", "--quiet", "--initial-branch=main");
  return {
    dir,
    serve: () => startSite(dir, { GIT_CEILING_DIRECTORIES: top }),
    write,
    saveByRename: (path, text) => {
      const beside = join(dir, `${path}.saving`);
      writeFileSync(beside, text);
      renameSync(beside, join(dir, path));
    },
    commit: (subject, files = {}) => {
      assert.ok(git, "this fixture is not a Git repository");
      write(files);
      run("add", "--all");
      run("commit", "--quiet", "--message", subject);
    },
    remove: () => rmSync(top, { recursive: true, force: true, maxRetries: 4 }),
  };
}

/** A page of the Site, and everything that went wrong on it. */
export interface Watched {
  page: Page;
  /** Every console error, uncaught error, failed request and refused request so far. */
  problems: string[];
  /** Go to an address of the Site ("#/review") and wait until its view is drawn in full. */
  show: (hash: string, selector: string) => Promise<void>;
  /** Fail, with a picture of the page kept, if anything has gone wrong on it. */
  check: (what: string) => Promise<void>;
  close: () => Promise<void>;
}

export async function openPage(browser: Browser, site: RunningSite, options: BrowserContextOptions = {}) {
  const context = await browser.newContext(options);
  context.setDefaultTimeout(TIMEOUT);
  const page = await context.newPage();
  const problems: string[] = [];
  let closing = false;
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console error: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`uncaught error: ${error.stack ?? error.message}`));
  page.on("requestfailed", (request) => {
    // Closing the page ends the stream of reload events, which is not a failure.
    if (!closing) problems.push(`request failed: ${request.url()} ${request.failure()?.errorText ?? ""}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400) problems.push(`request refused: ${response.status()} ${response.url()}`);
  });

  let shown = 0;
  const picture = async (what: string): Promise<string> => {
    mkdirSync(RESULTS, { recursive: true });
    const name = `${basename(process.argv[1] ?? "", ".browser.ts")} ${what}`;
    const path = join(RESULTS, `${name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}.png`);
    await page.screenshot({ path, fullPage: true }).catch(() => {});
    return path;
  };
  const check: Watched["check"] = async (what) => {
    // A view that throws is drawn as an alarm, as is a model that could not be loaded.
    // A diagram that cannot be drawn says so in its place.
    const alarms = await page.locator("#main .alarm, #main .diagram-error").allInnerTexts();
    const wrong = [...problems, ...alarms.map((text) => `alarm on the page: ${text}`)];
    if (!wrong.length) return;
    assert.fail(`${what}: ${wrong.length} problem(s), picture at ${await picture(what)}\n${wrong.join("\n")}`);
  };
  const show: Watched["show"] = async (hash, selector) => {
    shown += 1;
    // Going from one address to another redraws the page without loading it again. What is drawn
    // now is marked, so that the wait below is for the new drawing and not for this one.
    await page.evaluate((address) => {
      if (location.hash === address) return;
      for (const child of document.querySelectorAll("#main > *")) child.setAttribute("data-before", "");
    }, hash);
    await page.goto(`${site.url}${hash}`);
    try {
      // Drawn in full: the view is there, and nothing on it is still waiting for the model or the History.
      await page.waitForFunction(
        ([wanted, address]) =>
          location.hash === address &&
          document.querySelector("#main > [data-before]") === null &&
          // A view that could not be drawn is an alarm; the check below reports it at once.
          (document.querySelector("#main > .alarm") !== null ||
            (document.querySelector(`#main ${wanted}`) !== null && document.querySelector("#main .loading") === null)),
        [selector, hash] as const,
      );
    } catch (error) {
      const path = await picture(`${shown} ${hash}`);
      const text = await page
        .locator("#main")
        .innerText()
        .catch(() => "");
      assert.fail(
        `${hash} never showed ${selector} (picture at ${path}).\n${problems.join("\n")}\nThe page says:\n${text.slice(0, 2000)}\n${String(error)}`,
      );
    }
    await check(`${shown} ${hash}`);
  };
  const watched: Watched = {
    page,
    problems,
    show,
    check,
    close: async () => {
      closing = true;
      await context.close();
    },
  };
  return watched;
}

/** The address of a term's page, as the Site writes it. */
export const termHash = (id: string): string => `#/term/${id.split("/").map(encodeURIComponent).join("/")}`;
export const contextHash = (id: string): string => `#/context/${encodeURIComponent(id)}`;

/** Whether the page is wider than its window, so that it would scroll sideways. */
export const scrollsSideways = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
