import { App } from "./app.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getStateAction());
    actions.register(SiteActions.analyzeAction());
    actions.register(SiteActions.planAction());
    actions.register(SiteActions.compareAction());
    actions.register(SiteActions.commitAction());
  }

  static getStateAction() {
    return {
      name: "get_fix_desk_state",
      description: "Read the current Accessibility Fix Desk report, top findings, sprint plan, retest comparison, committed baseline, version, and limits. Call it before answering about the current report or sprint, and again in each turn that needs current values because the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static analyzeAction() {
    return {
      name: "analyze_html",
      description: "Call it only when the visitor asks to analyze HTML they provided. Parse the HTML as data, replace the visible report, rebuild the sprint, and return the grounded state. It does not run pasted scripts, crawl a website, edit code, or certify compliance.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["html"],
        properties: {
          html: { type: "string", minLength: 20, maxLength: 120000, description: "HTML supplied by the visitor." },
          pageName: { type: "string", minLength: 1, maxLength: 120, description: "Short page name supplied by the visitor or inferred from their request." },
        },
      },
      execute: (args) => App.page.analyze(args),
    };
  }

  static planAction() {
    return {
      name: "plan_sprint",
      description: "Call it only when the visitor asks for a repair plan or changes capacity or focus. Build a capacity aware sprint from the current report and return selected and deferred repair groups with the new version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["capacityHours", "focus"],
        properties: {
          capacityHours: { type: "number", minimum: 0.5, maximum: 40, description: "Available repair hours from the visitor." },
          focus: { type: "string", enum: ["balanced", "critical", "quick"], description: "Balanced impact and effort, highest impact first, or quick wins first." },
        },
      },
      execute: (args) => App.page.plan(args),
    };
  }

  static compareAction() {
    return {
      name: "compare_retest",
      description: "Call it only when the visitor asks to compare revised HTML with the current baseline report. Analyze the revised HTML as data and return fixed, introduced, and remaining finding counts with score change. It does not replace the baseline report.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["html"],
        properties: {
          html: { type: "string", minLength: 20, maxLength: 120000, description: "Revised HTML supplied by the visitor." },
        },
      },
      execute: (args) => App.page.compare(args),
    };
  }

  static commitAction() {
    return {
      name: "commit_sprint",
      description: "Commit the current sprint as a locked baseline record in this browser. First ask for the sprint owner name. In the turn you call it, first call website_get_fix_desk_state and wait for its result because expectedVersion must be current. The browser asks the visitor to confirm. Returns the committed record or a refusal.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["ownerName", "expectedVersion"],
        properties: {
          ownerName: { type: "string", minLength: 1, maxLength: 80, description: "Sprint owner name supplied by the visitor." },
          expectedVersion: { type: "integer", minimum: 0, description: "Latest version from website_get_fix_desk_state in this turn, or from a plan change made after that read." },
        },
      },
      execute: (args) => App.page.commit(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
