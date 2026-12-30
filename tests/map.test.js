const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const source = fs.readFileSync(path.join(root, "app.js"), "utf8")
  .replace(/\nstart\(\);\s*$/, "");
const data = JSON.parse(fs.readFileSync(path.join(root, "data/plots.json"), "utf8"));

function setup() {
  function element(tag) {
    return {
      tagName: tag.toUpperCase(),
      children: [],
      events: {},
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      setAttribute() {},
      addEventListener(type, handler) { this.events[type] = handler; },
    };
  }
  const card = element("div");
  const app = vm.createContext({
    URL,
    window: { location: { href: "https://example.com/cemetery-directory/" } },
    document: {
      getElementById() { return card; },
      createElement: element,
      createElementNS(namespace, tag) { return element(tag); },
      createTextNode(text) { return { textContent: text }; },
    },
  });
  vm.runInContext(source, app);
  return { app, card };
}

test("map displays and links the workbook marker photo beside its plot details", () => {
  const { app, card } = setup();
  const plot = data.plots.find((item) => item.section === "30" && item.subSection === "8");
  app.renderSectionDetails("30", [plot], data);
  const detail = card.children.find((child) => child.className === "plot-detail");
  const link = detail.children.find((child) => child.className === "plot-photo");
  assert.equal(link.href, "https://example.com/cemetery-directory/photos/A.F.%20Boehmer%20(Small).JPG");
  assert.equal(link.children[0].src, link.href);
  assert.equal(link.children[0].alt, "Marker for A. F. Boehmer");
  link.children[0].events.error();
  assert.equal(link.textContent, "Marker photo unavailable");
});

test("map omits missing and reserved plot photos and reports invalid URLs", () => {
  const { app, card } = setup();
  const plot = data.plots.find((item) => item.section === "30" && item.subSection === "8");
  for (const tombstone of ["", "N/A"]) {
    app.renderSectionDetails("30", [{ ...plot, tombstone }], data);
    const detail = card.children.find((child) => child.className === "plot-detail");
    assert.equal(detail.children.length, 1);
  }
  app.renderSectionDetails("30", [{ ...plot, status: "Reserved" }], data);
  let detail = card.children.find((child) => child.className === "plot-detail");
  assert.equal(detail.children.length, 1);
  assert.equal(detail.children[0].children[0].textContent, "30-8");
  app.renderSectionDetails("30", [{ ...plot, tombstone: "javascript:alert(1)" }], data);
  detail = card.children.find((child) => child.className === "plot-detail");
  assert.equal(detail.children[1].textContent, "Marker photo unavailable");
});
