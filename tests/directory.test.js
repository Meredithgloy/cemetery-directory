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
