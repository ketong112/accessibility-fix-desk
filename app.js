import {
  SAMPLE_BROKEN_HTML,
  SAMPLE_FIXED_HTML,
  analyzeHtml,
  compareReports,
  planSprint,
  reportCsv,
  reportMarkdown,
} from "./audit-core.js";

const STORAGE_KEY = "accessibilityFixDesk.v1";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function element(id) {
  return typeof document === "undefined" ? null : document.getElementById(id);
}

function text(id, value) {
  const node = element(id);
  if (node) node.textContent = String(value);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

class FixDeskPage {
  constructor() {
    this.version = 1;
    this.pageName = "Sample bakery page";
    this.html = SAMPLE_BROKEN_HTML;
    this.report = analyzeHtml(this.html, this.pageName);
    this.sprint = planSprint(this.report, 6, "balanced");
    this.comparison = null;
    this.committed = null;
    this.loadSaved();
  }

  loadSaved() {
    try {
      const saved = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) || "null");
      if (saved?.committed) this.committed = saved.committed;
    } catch {
      this.committed = null;
    }
  }

  saveCommitted() {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify({ committed: this.committed }));
    } catch {
      // The page still works when browser storage is unavailable.
    }
  }

  getState() {
    return clone({
      product: "Accessibility Fix Desk",
      purpose: "Analyze pasted HTML, prioritize accessibility repairs, plan a repair sprint, compare a retest, and export tickets.",
      version: this.version,
      pageName: this.pageName,
      report: {
        score: this.report.score,
        totalFindings: this.report.totalFindings,
        counts: this.report.counts,
        estimatedMinutes: this.report.estimatedMinutes,
        topFindings: this.report.findings.slice(0, 12),
        limits: this.report.limits,
      },
      sprint: this.sprint,
      comparison: this.comparison,
      committed: this.committed,
      sampleAvailable: true,
      cannotDo: [
        "Certify legal compliance",
        "Crawl a private website",
        "Replace keyboard and screen reader testing",
        "Edit or deploy the visitor website",
      ],
    });
  }

  analyze(args = {}) {
    const html = String(args.html || "");
    const pageName = String(args.pageName || "Pasted page").trim().slice(0, 120);
    if (html.trim().length < 20) {
      return { ok: false, reason: "Paste at least a small HTML document before analysis.", field: "html" };
    }
    if (html.length > 120000) {
      return { ok: false, reason: "HTML is limited to 120000 characters in this browser tool.", field: "html" };
    }
    this.html = html;
    this.pageName = pageName || "Pasted page";
    this.report = analyzeHtml(html, this.pageName);
    this.sprint = planSprint(this.report, this.sprint?.capacityHours || 6, this.sprint?.focus || "balanced");
    this.comparison = null;
    this.version += 1;
    this.render();
    return { ok: true, state: this.getState() };
  }

  loadSample(kind = "broken") {
    return this.analyze({
      html: kind === "fixed" ? SAMPLE_FIXED_HTML : SAMPLE_BROKEN_HTML,
      pageName: kind === "fixed" ? "Improved bakery page" : "Sample bakery page",
    });
  }

  plan(args = {}) {
    const capacityHours = Number(args.capacityHours ?? 6);
    const focus = String(args.focus || "balanced");
    if (!Number.isFinite(capacityHours) || capacityHours < 0.5 || capacityHours > 40) {
      return { ok: false, reason: "Capacity must be between 0.5 and 40 hours.", field: "capacityHours" };
    }
    if (!["balanced", "critical", "quick"].includes(focus)) {
      return { ok: false, reason: "Focus must be balanced, critical, or quick.", field: "focus" };
    }
    this.sprint = planSprint(this.report, capacityHours, focus);
    this.version += 1;
    this.render();
    return { ok: true, sprint: clone(this.sprint), version: this.version };
  }

  compare(args = {}) {
    const html = String(args.html || "");
    if (html.trim().length < 20) {
      return { ok: false, reason: "Paste the revised HTML before comparing a retest.", field: "html" };
    }
    if (html.length > 120000) {
      return { ok: false, reason: "HTML is limited to 120000 characters in this browser tool.", field: "html" };
    }
    const after = analyzeHtml(html, `${this.pageName} retest`);
    this.comparison = compareReports(this.report, after);
    this.version += 1;
    this.render();
    return { ok: true, comparison: clone(this.comparison), version: this.version };
  }

  checkCommit(args = {}) {
    const ownerName = String(args.ownerName || "").trim();
    const expectedVersion = Number(args.expectedVersion);
    if (!ownerName) return { ok: false, reason: "Owner name is required.", field: "ownerName" };
    if (ownerName.length > 80) return { ok: false, reason: "Owner name must be 80 characters or fewer.", field: "ownerName" };
    if (expectedVersion !== this.version) {
      return { ok: false, reason: "The report changed after it was read. Read the current state again before committing.", field: "expectedVersion" };
    }
    if (!this.sprint?.selected?.length) {
      return { ok: false, reason: "Plan a sprint with at least one repair before committing.", field: "sprint" };
    }
    return {
      ok: true,
      ownerName,
      pageName: this.pageName,
      score: this.report.score,
      findings: this.report.totalFindings,
      sprintItems: this.sprint.selected.length,
      plannedMinutes: this.sprint.usedMinutes,
      capacityHours: this.sprint.capacityHours,
      expectedScoreGain: this.sprint.expectedScoreGain,
    };
  }

  commit(args = {}) {
    const check = this.checkCommit(args);
    if (!check.ok) return check;
    const stamp = new Date().toISOString();
    const fingerprint = [...`${this.pageName}:${this.report.score}:${stamp}`]
      .reduce((hash, character) => ((hash * 31) + character.charCodeAt(0)) >>> 0, 7)
      .toString(36)
      .toUpperCase();
    this.committed = {
      id: `AFD-${fingerprint}`,
      ownerName: check.ownerName,
      pageName: this.pageName,
      baselineScore: this.report.score,
      baselineFindings: this.report.totalFindings,
      plannedMinutes: this.sprint.usedMinutes,
      capacityHours: this.sprint.capacityHours,
      sprint: clone(this.sprint.selected),
      committedAt: stamp,
    };
    this.version += 1;
    this.saveCommitted();
    this.render();
    return { ok: true, committed: clone(this.committed), version: this.version };
  }

  render() {
    if (typeof document === "undefined") return;
    text("score-value", this.report.score);
    text("finding-count", this.report.totalFindings);
    text("critical-count", this.report.counts.critical);
    text("repair-time", `${Math.floor(this.report.estimatedMinutes / 60)}h ${this.report.estimatedMinutes % 60}m`);
    text("report-title", this.pageName);
    text("score-note", this.report.totalFindings
      ? `${this.report.counts.critical} critical and ${this.report.counts.serious} serious findings need attention first.`
      : "No static findings. Browser and human testing are still required.");
    const scoreBar = element("score-bar");
    if (scoreBar) scoreBar.style.width = `${this.report.score}%`;

    const findingsNode = element("findings-list");
    if (findingsNode) {
      findingsNode.innerHTML = this.report.findings.length
        ? this.report.findings.map((item) => `
          <article class="finding severity-${escapeHtml(item.severity)}">
            <div class="finding-head">
              <span class="severity">${escapeHtml(item.severity)}</span>
              <span>${escapeHtml(item.wcag)}</span>
              <span>${item.effortMinutes} min</span>
            </div>
            <h3>${escapeHtml(item.title)}</h3>
            <p><code>${escapeHtml(item.selector)}</code></p>
            <p>${escapeHtml(item.evidence)}</p>
            <p class="fix"><strong>Fix:</strong> ${escapeHtml(item.fix)}</p>
          </article>`).join("")
        : `<div class="empty-state"><h3>No static findings</h3><p>Keep going with keyboard, zoom, contrast in the rendered page, and screen reader checks.</p></div>`;
    }

    const sprintNode = element("sprint-list");
    if (sprintNode) {
      sprintNode.innerHTML = this.sprint.selected.length
        ? this.sprint.selected.map((group, index) => `
          <li>
            <span class="step-number">${index + 1}</span>
            <div>
              <strong>${escapeHtml(group.title)}</strong>
              <p>${group.count} finding${group.count === 1 ? "" : "s"} · ${group.effortMinutes} minutes · ${escapeHtml(group.wcag)}</p>
              <p>${escapeHtml(group.fix)}</p>
            </div>
          </li>`).join("")
        : "<li>No repairs fit this sprint.</li>";
    }
    text("sprint-summary", `${this.sprint.usedMinutes} planned minutes inside ${this.sprint.capacityHours} hours. Expected static score gain ${this.sprint.expectedScoreGain} points.`);

    const comparisonNode = element("comparison-panel");
    if (comparisonNode) {
      comparisonNode.hidden = !this.comparison;
      if (this.comparison) {
        text("comparison-summary", `Score ${this.comparison.beforeScore} to ${this.comparison.afterScore}. ${this.comparison.fixedCount} fixed, ${this.comparison.introducedCount} introduced, ${this.comparison.remainingCount} remaining.`);
      }
    }
    const committedNode = element("committed-panel");
    if (committedNode) {
      committedNode.hidden = !this.committed;
      if (this.committed) {
        text("committed-summary", `${this.committed.id} committed for ${this.committed.ownerName}. Baseline score ${this.committed.baselineScore}. Planned ${this.committed.plannedMinutes} minutes.`);
      }
    }
  }
}

export class App {
  static page = new FixDeskPage();
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function showMessage(message) {
  text("page-message", message);
}

function bindPage() {
  const page = App.page;
  const htmlInput = element("html-input");
  const pageNameInput = element("page-name");
  const capacityInput = element("capacity-hours");
  const focusInput = element("focus-mode");
  const ownerInput = element("owner-name");
  if (htmlInput) htmlInput.value = page.html;
  if (pageNameInput) pageNameInput.value = page.pageName;
  page.render();

  element("analyze-button")?.addEventListener("click", () => {
    const result = page.analyze({ html: htmlInput?.value || "", pageName: pageNameInput?.value || "Pasted page" });
    showMessage(result.ok ? `Analyzed ${page.pageName}. ${page.report.totalFindings} findings.` : result.reason);
  });
  element("sample-broken")?.addEventListener("click", () => {
    page.loadSample("broken");
    if (htmlInput) htmlInput.value = page.html;
    if (pageNameInput) pageNameInput.value = page.pageName;
    showMessage("Broken sample loaded.");
  });
  element("sample-fixed")?.addEventListener("click", () => {
    const result = page.compare({ html: SAMPLE_FIXED_HTML });
    showMessage(result.ok ? "Retest comparison ready. The improved sample fixed the static findings." : result.reason);
  });
  element("html-file")?.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 120000) {
      showMessage("That file is larger than 120000 bytes. Paste the page HTML section you want checked.");
      return;
    }
    const content = await file.text();
    if (htmlInput) htmlInput.value = content;
    if (pageNameInput) pageNameInput.value = file.name;
    const result = page.analyze({ html: content, pageName: file.name });
    showMessage(result.ok ? `Analyzed ${file.name}.` : result.reason);
  });
  element("plan-button")?.addEventListener("click", () => {
    const result = page.plan({ capacityHours: Number(capacityInput?.value || 6), focus: focusInput?.value || "balanced" });
    showMessage(result.ok ? "Sprint plan updated." : result.reason);
  });
  element("compare-button")?.addEventListener("click", () => {
    const result = page.compare({ html: htmlInput?.value || "" });
    showMessage(result.ok ? "Retest comparison updated." : result.reason);
  });
  element("commit-button")?.addEventListener("click", () => {
    const result = page.commit({ ownerName: ownerInput?.value || "", expectedVersion: page.version });
    showMessage(result.ok ? `Sprint ${result.committed.id} committed in this browser.` : result.reason);
  });
  element("export-markdown")?.addEventListener("click", () => {
    download("accessibility-fix-desk-report.md", reportMarkdown(page.report, page.sprint), "text/markdown");
  });
  element("export-csv")?.addEventListener("click", () => {
    download("accessibility-fix-desk-tickets.csv", reportCsv(page.report), "text/csv");
  });
  element("export-json")?.addEventListener("click", () => {
    download("accessibility-fix-desk-report.json", JSON.stringify(page.getState(), null, 2), "application/json");
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindPage, { once: true });
  else bindPage();
}
