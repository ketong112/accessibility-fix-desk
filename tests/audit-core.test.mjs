import assert from "node:assert/strict";
import test from "node:test";
import {
  SAMPLE_BROKEN_HTML,
  SAMPLE_FIXED_HTML,
  analyzeHtml,
  compareReports,
  planSprint,
  reportCsv,
  reportMarkdown,
} from "../audit-core.js";

test("broken sample produces grounded findings across key classes", () => {
  const report = analyzeHtml(SAMPLE_BROKEN_HTML, "Sample bakery page");
  const rules = new Set(report.findings.map((finding) => finding.rule));
  assert.ok(report.totalFindings >= 15, `expected many findings, got ${report.totalFindings}`);
  assert.ok(report.score < 60);
  for (const rule of ["document-language", "image-alt-missing", "form-label", "button-name", "heading-order"]) {
    assert.ok(rules.has(rule), `missing ${rule}`);
  }
  for (const finding of report.findings) {
    assert.ok(finding.evidence.length > 3);
    assert.ok(finding.fix.length > 10);
    assert.ok(finding.wcag.length > 3);
    assert.ok(finding.effortMinutes > 0);
  }
});

test("improved sample scores higher and retest counts fixed work", () => {
  const before = analyzeHtml(SAMPLE_BROKEN_HTML, "Before");
  const after = analyzeHtml(SAMPLE_FIXED_HTML, "After");
  const comparison = compareReports(before, after);
  assert.ok(after.score > before.score, `${after.score} should beat ${before.score}`);
  assert.ok(comparison.fixedCount > 0);
  assert.equal(comparison.scoreDelta, after.score - before.score);
});

test("sprint respects capacity and defers overflow", () => {
  const report = analyzeHtml(SAMPLE_BROKEN_HTML, "Sample");
  const sprint = planSprint(report, 2, "balanced");
  assert.ok(sprint.selected.length > 0);
  assert.ok(sprint.usedMinutes <= 120);
  assert.equal(sprint.capacityMinutes, 120);
  assert.ok(sprint.deferred.length > 0);
});

test("exports carry evidence, fixes and limits without compliance promise", () => {
  const report = analyzeHtml(SAMPLE_BROKEN_HTML, "Sample bakery page");
  const sprint = planSprint(report, 6, "balanced");
  const markdown = reportMarkdown(report, sprint, null);
  const csv = reportCsv(report);
  assert.match(markdown, /Accessibility repair packet/);
  assert.match(markdown, /does not certify legal compliance/);
  assert.match(csv, /"severity","rule","title"/);
  assert.ok(csv.split("\n").length > report.totalFindings);
});

test("pasted script text is treated as data and never needed for analysis", () => {
  const html = `<!doctype html><html><head><title>Marker</title><script>globalThis.__afdPwned = true</script></head><body><p>Hello</p></body></html>`;
  const report = analyzeHtml(html, "Marker");
  assert.equal(globalThis.__afdPwned, undefined);
  assert.ok(report.totalFindings > 0);
});
