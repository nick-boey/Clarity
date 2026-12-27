import assert from "node:assert/strict";
import { test } from "node:test";
import type { Architecture, Connection, Element, Level } from "@clarity/architecture";
import type { SurveyedModule } from "@clarity/architecture/module-map";
import { misfits, undrawnDependencies } from "../src/architecture-survey.ts";

const module = (name: string, on: string[] = []): SurveyedModule => ({
  name,
  path: `src/${name}`,
  heading: null,
  role: "domain",
  builtFor: [],
  note: "",
  source: { file: "MODULE-MAP.md", line: 1 },
  terms: [],
  dependencies: on.map((other) => ({
    on: `src/${other}`,
    references: [{ file: `src/${name}/package.json`, line: 4 }],
  })),
});

const element = (id: string, level: Level | null, modules: string[] = []): Element => ({
  id,
  name: id.split(".").at(-1)!,
  parent: id.includes(".") ? id.slice(0, id.lastIndexOf(".")) : null,
  level,
  kind: "box",
  technology: "",
  description: "",
  modules: modules.map((m) => `src/${m}`),
});
const model = (elements: Element[], connections: [string, string][] = []): Architecture => ({
  elements,
  connections: connections.map(([from, to]): Connection => ({ from, to, label: "" })),
  diagrams: [],
});
const told = (a: Architecture, modules: SurveyedModule[] = []): string[] =>
  misfits(a, modules).map((f) => `${f.severity} ${f.code}`);

test("Elements that follow the levels of C4 and the Module Map give no Finding", () => {
  const a = model(
    [
      element("team", "system"),
      element("team.shop", "system"),
      element("team.shop.api", "container"),
      element("team.shop.api.group", null),
      element("team.shop.api.group.routing", "component", ["routing"]),
      element("team.shop.api.group.routing.legs", "component"),
    ],
    [],
  );
  assert.deepEqual(told(a, [module("routing")]), []);
});

test("an Element that lies where its Level does not allow is misplaced, whatever groups lie between", () => {
  const a = model([
    element("shop", "container"),
    element("shop.group", null),
    element("shop.group.api", "container"),
    element("shop.all", "system"),
  ]);
  const found = misfits(a, []);
  assert.deepEqual(
    found.map((f) => f.code),
    ["misplaced-element", "misplaced-element"],
  );
  assert.match(found[0].message, /The container "api" \(shop\.group\.api\) lies in the container "shop"/);
});

test("components straight in a system are told of once, and so are Modules that nothing names", () => {
  const a = model([
    element("shop", "system"),
    element("shop.a", "component"),
    element("shop.b", "component", ["gone"]),
  ]);
  const found = misfits(a, [module("routing"), module("billing")]);
  assert.deepEqual(
    found.map((f) => `${f.severity} ${f.code}`),
    ["error unknown-element-module", "info component-without-container", "info module-without-element"],
  );
  assert.match(found[1].message, /^2 components lie .*shop\.a, shop\.b\.$/);
  assert.match(found[2].message, /these 2 Modules: routing, billing/);
});

test("a dependency is drawn by a Connection of either Element, what is in it or what holds it", () => {
  const modules = [module("routing", ["store"]), module("store")];
  const elements = [
    element("shop", "system"),
    element("shop.api", "container"),
    element("shop.api.routing", "component", ["routing"]),
    element("shop.api.routing.legs", "component"),
    element("shop.data", "container"),
    element("shop.data.store", "component", ["store"]),
    element("clerk", "person"),
  ];
  const undrawn = (connections: [string, string][]): string[] =>
    undrawnDependencies(model(elements, connections), modules).map((f) => `${f.code} ${f.file}:${f.line}`);
  const missing = ["undrawn-dependency src/routing/package.json:4"];

  assert.deepEqual(undrawn([]), missing);
  assert.deepEqual(undrawn([["shop.api.routing", "shop.data.store"]]), []);
  assert.deepEqual(undrawn([["shop.api.routing.legs", "shop.data"]]), []);
  assert.deepEqual(undrawn([["shop.api", "shop.data.store"]]), []);
  assert.deepEqual(undrawn([["shop.data.store", "shop.api.routing"]]), missing, "the other way round says nothing");
  assert.deepEqual(undrawn([["shop", "shop.data.store"]]), missing, "what holds both says nothing");
  assert.deepEqual(undrawn([["clerk", "shop.data.store"]]), missing);
});

test("a dependency needs no Connection inside one Element, or where an Element is missing", () => {
  const modules = [module("routing", ["store"]), module("store")];
  const one = model([element("shop", "container", ["routing", "store"])]);
  const within = model([element("shop", "container", ["routing"]), element("shop.store", "component", ["store"])]);
  const half = model([element("shop", "container", ["routing"])]);
  for (const a of [one, within, half]) assert.deepEqual(undrawnDependencies(a, modules), []);
});
