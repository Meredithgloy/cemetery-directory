const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const source = fs.readFileSync(path.join(root, "app.js"), "utf8")
  .replace(/\nstart\(\);\s*$/, "");
const app = vm.createContext({});
vm.runInContext(source, app);
const { plots } = JSON.parse(fs.readFileSync(path.join(root, "data/plots.json"), "utf8"));

test("the three sisters plots display their workbook names", () => {
  for (const [number, expected] of [
    ["26-1", "Engel Baby Twin Sisters"],
    ["36-7", "Haller Sisters"],
    ["36-8", "Haller Sisters"],
  ]) {
    const plot = plots.find((item) => `${item.section}-${item.subSection}` === number);
    assert.ok(plot, `Missing plot ${number}`);
    assert.equal(app.displayDirectoryName(plot), expected);
  }
});

test("other records retain last-name-first display", () => {
  assert.equal(app.displayDirectoryName({ section: "1", subSection: "1", name: "Jane Smith" }), "Smith, Jane");
  assert.equal(app.displayDirectoryName({ section: "1", subSection: "2", name: "Haller Sisters" }), "Sisters, Haller");
  assert.equal(app.displayDirectoryName({ section: "36", subSection: "7", name: "Jane Smith" }), "Smith, Jane");
});

test("the directory fetches current data instead of a cached response", async () => {
  let fetchOptions;
  const original = {
    fetch: app.fetch,
    createSectionMap: app.createSectionMap,
    setupFilters: app.setupFilters,
    renderDirectory: app.renderDirectory,
    setupTabs: app.setupTabs,
  };
  app.fetch = async (_url, options) => {
    fetchOptions = options;
    return { ok: true, json: async () => ({ plots: [] }) };
  };
  app.createSectionMap = () => {};
  app.setupFilters = () => {};
  app.renderDirectory = () => {};
  app.setupTabs = () => {};

  try {
    await app.start();
    assert.equal(fetchOptions.cache, "no-store");
  } finally {
    Object.assign(app, original);
  }
});

test("the directory renders the three sisters rows in their sorted positions", () => {
  function element() {
    return {
      children: [],
      append(child) { this.children.push(child); },
      replaceChildren() { this.children = []; },
    };
  }
  const elements = {
    "directory-rows": element(),
    "record-count": element(),
    "no-results": element(),
  };
  app.document = {
    getElementById(id) { return elements[id]; },
    createElement() { return element(); },
  };
  app.records = plots.filter((plot) =>
    (plot.section === "26" && plot.subSection === "1")
    || (plot.section === "36" && ["7", "8"].includes(plot.subSection)),
  );
  app.records.push({ section: "1", subSection: "1", name: "Jane Smith", status: "Occupied", notes: "" });
  vm.runInContext("peoplePlots = records; renderDirectory();", app);
  assert.deepEqual(
    elements["directory-rows"].children.map((row) => row.children[0].textContent),
    ["Engel Baby Twin Sisters", "Haller Sisters", "Haller Sisters", "Smith, Jane"],
  );
});
