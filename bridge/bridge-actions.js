import { SAMPLE_BROKEN_HTML, analyzeHtml, planSprint } from "../audit-core.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register(BridgeActions.getStateAction());
    actions.register(BridgeActions.analyzeAction());
  }

  static getStateAction() {
    return {
      name: "get_fix_desk_state",
      description: "Read Accessibility Fix Desk capabilities and the public sample report. Call it before answering what this site can analyze or plan. It returns no visitor page data.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => {
        const report = analyzeHtml(SAMPLE_BROKEN_HTML, "Sample bakery page");
        return {
          product: "Accessibility Fix Desk",
          purpose: "Analyze HTML supplied by a caller, prioritize accessibility repairs, and plan a capacity aware sprint.",
          version: 1,
          pageName: report.pageName,
          report: {
            score: report.score,
            totalFindings: report.totalFindings,
            counts: report.counts,
            estimatedMinutes: report.estimatedMinutes,
            topFindings: report.findings.slice(0, 12),
            limits: report.limits,
          },
          sprint: planSprint(report, 6, "balanced"),
          comparison: null,
          committed: null,
          sampleAvailable: true,
          cannotDo: ["Certify legal compliance", "Crawl a private website", "Replace keyboard and screen reader testing", "Edit or deploy the visitor website"],
        };
      },
    };
  }

  static analyzeAction() {
    return {
      name: "analyze_html",
      description: "Analyze HTML supplied by the calling agent as data and return prioritized accessibility findings with evidence, fixes, WCAG references, and effort estimates. It does not run pasted scripts, crawl a website, edit code, or certify compliance.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["html"],
        properties: {
          html: { type: "string", minLength: 20, maxLength: 120000, description: "HTML supplied by the calling agent." },
          pageName: { type: "string", minLength: 1, maxLength: 120, description: "Short page name supplied by the calling agent." },
        },
      },
      execute: (args) => {
        const report = analyzeHtml(args.html, args.pageName || "Caller supplied page");
        return {
          ok: true,
          report: {
            pageName: report.pageName,
            score: report.score,
            totalFindings: report.totalFindings,
            counts: report.counts,
            estimatedMinutes: report.estimatedMinutes,
            topFindings: report.findings.slice(0, 20),
            limits: report.limits,
          },
          sprint: planSprint(report, 6, "balanced"),
        };
      },
    };
  }
}

export const registerActions = BridgeActions.registerActions;
