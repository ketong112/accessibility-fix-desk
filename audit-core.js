const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const SEVERITY_WEIGHT = { critical: 18, serious: 11, moderate: 6, minor: 3 };
const VAGUE_LINK_TEXT = new Set(["click here", "here", "read more", "more", "learn more", "link", "this", "go"]);

export const SAMPLE_BROKEN_HTML = `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">
<title></title>
<style>.promo { color: #9aa3ad; background: #ffffff; outline: none; }</style>
</head>
<body>
<header><div onclick="openMenu()">Menu</div></header>
<h1>Neighborhood Bakery</h1>
<h3>Fresh today</h3>
<img src="sourdough-loaf.jpg">
<img src="team.jpg" alt="team.jpg">
<p class="promo">Weekend sourdough is ready at 8 in the morning.</p>
<a href="/menu">Click here</a>
<a href="/order"><img src="order.png" alt=""></a>
<button></button>
<form>
<input id="email" type="email" placeholder="Email">
<input id="email" type="text" aria-labelledby="missing-label">
<select><option>Pickup</option><option>Delivery</option></select>
<textarea placeholder="Notes"></textarea>
</form>
<iframe src="https://maps.example/embed"></iframe>
<video autoplay src="bakery.mp4"></video>
<table><tr><td>Day</td><td>Hours</td></tr><tr><td>Saturday</td><td>8 to 2</td></tr></table>
<button style="width:18px;height:18px" aria-label="Close">x</button>
<div tabindex="4">Skip the line</div>
</body>
</html>`;

export const SAMPLE_FIXED_HTML = `<!doctype html>
<html lang="en">
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Neighborhood Bakery</title>
<style>.promo { color: #334155; background: #ffffff; }</style>
</head>
<body>
<header><button type="button">Menu</button></header>
<main>
<h1>Neighborhood Bakery</h1>
<h2>Fresh today</h2>
<img src="sourdough-loaf.jpg" alt="A scored sourdough loaf on a wooden board">
<img src="team.jpg" alt="Three bakers holding trays of bread">
<p class="promo">Weekend sourdough is ready at 8 in the morning.</p>
<a href="/menu">Read the bakery menu</a>
<a href="/order">Order bread for pickup</a>
<form>
<label for="email">Email</label>
<input id="email" type="email" autocomplete="email">
<label for="name">Name</label>
<input id="name" type="text" autocomplete="name">
<label for="method">Pickup method</label>
<select id="method"><option>Pickup</option><option>Delivery</option></select>
<label for="notes">Notes</label>
<textarea id="notes"></textarea>
</form>
<iframe title="Map to Neighborhood Bakery" src="https://maps.example/embed"></iframe>
<video controls src="bakery.mp4"><track kind="captions" src="bakery.en.vtt" srclang="en" label="English"></video>
<table><caption>Opening hours</caption><tr><th scope="col">Day</th><th scope="col">Hours</th></tr><tr><th scope="row">Saturday</th><td>8 to 2</td></tr></table>
<button style="width:44px;height:44px" aria-label="Close">x</button>
</main>
</body>
</html>`;

function decodeEntities(value) {
  return String(value || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function parseAttributes(source) {
  const attrs = {};
  const pattern = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>\/=]+)))?/g;
  let match;
  while ((match = pattern.exec(source))) {
    attrs[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attrs;
}

export function parseHtml(html) {
  const root = { tag: "#root", attrs: {}, children: [], parent: null, text: "", index: 0 };
  const stack = [root];
  let index = 0;
  const source = String(html || "").replace(/<!--[\s\S]*?-->/g, "");
  const tokenPattern = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[^<>]*?)?)(\/?)>|([^<]+)/g;
  let match;
  while ((match = tokenPattern.exec(source))) {
    if (match[5] !== undefined) {
      const text = decodeEntities(match[5]);
      for (const node of stack) node.text += text;
      continue;
    }
    const closing = match[1] === "/";
    const tag = match[2].toLowerCase();
    if (closing) {
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const node = {
      tag,
      attrs: parseAttributes(match[3] || ""),
      children: [],
      parent: stack[stack.length - 1],
      text: "",
      index: index += 1,
    };
    node.parent.children.push(node);
    if (!VOID_TAGS.has(tag) && match[4] !== "/") stack.push(node);
  }
  return root;
}

function walk(node, output = []) {
  for (const child of node.children) {
    output.push(child);
    walk(child, output);
  }
  return output;
}

function cleanText(value) {
  return decodeEntities(value).replace(/\s+/g, " ").trim();
}

function selectorFor(node) {
  if (node.attrs.id) return `${node.tag}#${node.attrs.id}`;
  const classes = cleanText(node.attrs.class || "").split(" ").filter(Boolean).slice(0, 2);
  return classes.length ? `${node.tag}.${classes.join(".")}` : `${node.tag}:nth(${node.index})`;
}

function accessibleName(node, byId) {
  const labelledBy = cleanText(node.attrs["aria-labelledby"] || "")
    .split(" ")
    .filter(Boolean)
    .map((id) => cleanText(byId.get(id)?.text || ""))
    .filter(Boolean)
    .join(" ");
  const imageAlt = walk(node)
    .filter((child) => child.tag === "img")
    .map((child) => cleanText(child.attrs.alt || ""))
    .filter(Boolean)
    .join(" ");
  return cleanText(
    node.attrs["aria-label"] || labelledBy || node.text || imageAlt || node.attrs.title || node.attrs.value || "",
  );
}

function parseColor(value) {
  const text = cleanText(value).toLowerCase();
  const named = { white: [255, 255, 255], black: [0, 0, 0], red: [255, 0, 0], blue: [0, 0, 255], gray: [128, 128, 128], grey: [128, 128, 128] };
  if (named[text]) return named[text];
  const hex = text.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const raw = hex[1].length === 3 ? hex[1].split("").map((part) => part + part).join("") : hex[1];
    return [0, 2, 4].map((offset) => Number.parseInt(raw.slice(offset, offset + 2), 16));
  }
  const rgb = text.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}

function luminance(rgb) {
  return rgb
    .map((channel) => {
      const value = channel / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    })
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
}

export function contrastRatio(foreground, background) {
  const first = parseColor(foreground);
  const second = parseColor(background);
  if (!first || !second) return null;
  const light = Math.max(luminance(first), luminance(second));
  const dark = Math.min(luminance(first), luminance(second));
  return (light + 0.05) / (dark + 0.05);
}

function styleValue(style, property) {
  const match = String(style || "").match(new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, "i"));
  return match ? cleanText(match[1].replace(/!important/gi, "")) : "";
}

function classStyles(root) {
  const styles = new Map();
  for (const node of walk(root).filter((item) => item.tag === "style")) {
    const pattern = /\.([a-zA-Z_][\w-]*)\s*\{([^}]*)\}/g;
    let match;
    while ((match = pattern.exec(node.text))) styles.set(match[1], match[2]);
  }
  return styles;
}

function finding(rule, severity, title, node, evidence, fix, wcag, effortMinutes) {
  const selector = node ? selectorFor(node) : "document";
  return {
    id: `${rule}:${selector}:${cleanText(evidence).slice(0, 48)}`,
    rule,
    severity,
    title,
    selector,
    evidence: cleanText(evidence),
    fix,
    wcag,
    effortMinutes,
    impact: SEVERITY_WEIGHT[severity],
  };
}

export function analyzeHtml(html, pageName = "Untitled page") {
  const source = String(html || "");
  const root = parseHtml(source);
  const nodes = walk(root);
  const byId = new Map();
  const findings = [];
  for (const node of nodes) {
    if (node.attrs.id && !byId.has(node.attrs.id)) byId.set(node.attrs.id, node);
  }
  const add = (...args) => findings.push(finding(...args));
  const htmlNode = nodes.find((node) => node.tag === "html");
  const titleNode = nodes.find((node) => node.tag === "title");
  const viewport = nodes.find((node) => node.tag === "meta" && cleanText(node.attrs.name).toLowerCase() === "viewport");
  const headings = nodes.filter((node) => /^h[1-6]$/.test(node.tag));
  const labels = nodes.filter((node) => node.tag === "label");
  const labelTargets = new Set(labels.map((node) => node.attrs.for).filter(Boolean));
  const stylesByClass = classStyles(root);

  if (!htmlNode || !cleanText(htmlNode.attrs.lang)) {
    add("document-language", "serious", "Page language is missing", htmlNode, "The html element has no lang value.", "Add the page language, for example lang=\"en\", to the html element.", "3.1.1 Language of Page", 5);
  }
  if (!titleNode || !cleanText(titleNode.text)) {
    add("document-title", "serious", "Page title is missing or empty", titleNode, "The title element has no readable text.", "Give the page a short title that names its purpose.", "2.4.2 Page Titled", 10);
  }
  if (viewport && /user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:\.0)?(?:\D|$)/i.test(viewport.attrs.content || "")) {
    add("viewport-zoom", "serious", "Zoom is blocked", viewport, viewport.attrs.content, "Remove user-scalable=no and maximum-scale limits from the viewport.", "1.4.4 Resize Text", 5);
  }
  if (!nodes.some((node) => node.tag === "main" || cleanText(node.attrs.role).toLowerCase() === "main")) {
    add("main-landmark", "moderate", "Main landmark is missing", null, "No main element or main role was found.", "Wrap the primary page content in one main element.", "1.3.1 Info and Relationships", 15);
  }
  if (!headings.some((node) => node.tag === "h1")) {
    add("heading-h1", "moderate", "Page has no level one heading", null, "No h1 heading was found.", "Add one h1 that names the page purpose.", "1.3.1 Info and Relationships", 15);
  }
  let previousHeading = 0;
  for (const heading of headings) {
    const level = Number(heading.tag.slice(1));
    if (previousHeading && level > previousHeading + 1) {
      add("heading-order", "moderate", "Heading level jumps", heading, `Heading moves from h${previousHeading} to h${level}: ${cleanText(heading.text)}`, "Use the next heading level or restructure the section.", "1.3.1 Info and Relationships", 10);
    }
    previousHeading = level;
  }

  const idCounts = new Map();
  for (const node of nodes) {
    if (node.attrs.id) idCounts.set(node.attrs.id, (idCounts.get(node.attrs.id) || 0) + 1);
  }
  for (const [id, count] of idCounts) {
    if (count > 1) {
      add("duplicate-id", "serious", "Duplicate id breaks references", byId.get(id), `id "${id}" appears ${count} times.`, "Give each element a unique id and update labels and ARIA references.", "4.1.1 Parsing", 15);
    }
  }

  for (const node of nodes) {
    const attrs = node.attrs;
    if (node.tag === "img") {
      if (!Object.hasOwn(attrs, "alt")) {
        add("image-alt-missing", "critical", "Image has no alt attribute", node, attrs.src || "Image source is missing.", "Add concise alt text, or alt=\"\" only when the image is decorative.", "1.1.1 Non-text Content", 10);
      } else if (/^[\w .()-]+\.(png|jpe?g|gif|webp|svg)$/i.test(cleanText(attrs.alt))) {
        add("image-alt-filename", "moderate", "Alt text is only a filename", node, attrs.alt, "Replace the filename with the information the image conveys.", "1.1.1 Non-text Content", 10);
      }
    }
    if (node.tag === "a" && attrs.href !== undefined) {
      const name = accessibleName(node, byId);
      if (!name) {
        add("link-name", "critical", "Link has no accessible name", node, attrs.href, "Add link text or an aria-label that names the destination.", "2.4.4 Link Purpose", 10);
      } else if (VAGUE_LINK_TEXT.has(name.toLowerCase())) {
        add("link-purpose", "moderate", "Link text does not name its purpose", node, name, "Rewrite the link so its destination is clear out of context.", "2.4.4 Link Purpose", 10);
      }
    }
    if ((node.tag === "button" || cleanText(attrs.role).toLowerCase() === "button") && !accessibleName(node, byId)) {
      add("button-name", "critical", "Button has no accessible name", node, "Button text and aria-label are empty.", "Add visible button text or an aria-label that names the action.", "4.1.2 Name, Role, Value", 10);
    }
    if (["input", "select", "textarea"].includes(node.tag)) {
      const type = cleanText(attrs.type || "text").toLowerCase();
      const exempt = node.tag === "input" && ["hidden", "submit", "button", "reset", "image"].includes(type);
      const wrapped = (() => {
        let parent = node.parent;
        while (parent) {
          if (parent.tag === "label") return true;
          parent = parent.parent;
        }
        return false;
      })();
      const named = cleanText(attrs["aria-label"]) || cleanText(attrs["aria-labelledby"]) || wrapped || (attrs.id && labelTargets.has(attrs.id));
      if (!exempt && !named) {
        add("form-label", "critical", "Form field has no label", node, attrs.placeholder || attrs.name || node.tag, "Connect a visible label with for and id, or provide a valid aria-label.", "3.3.2 Labels or Instructions", 15);
      }
      if (node.tag === "input" && ["email", "tel", "name"].includes(type) && !attrs.autocomplete) {
        add("form-autocomplete", "minor", "Personal field lacks autocomplete", node, type, `Add autocomplete="${type}" so browsers can help people complete the field.`, "1.3.5 Identify Input Purpose", 5);
      }
    }
    for (const referenceAttribute of ["aria-labelledby", "aria-describedby", "aria-controls", "aria-owns"]) {
      const references = cleanText(attrs[referenceAttribute] || "").split(" ").filter(Boolean);
      for (const reference of references) {
        if (!byId.has(reference)) {
          add("aria-reference", "serious", "ARIA reference points nowhere", node, `${referenceAttribute} references missing id "${reference}".`, "Point the ARIA attribute to an existing element or remove it.", "4.1.2 Name, Role, Value", 10);
        }
      }
    }
    const tabindex = Number.parseInt(attrs.tabindex, 10);
    if (Number.isFinite(tabindex) && tabindex > 0) {
      add("positive-tabindex", "serious", "Positive tabindex disrupts keyboard order", node, `tabindex="${attrs.tabindex}"`, "Use tabindex=\"0\" or fix the document order instead.", "2.4.3 Focus Order", 10);
    }
    if (attrs.onclick && !["a", "button", "input", "select", "textarea"].includes(node.tag) && !attrs.role) {
      add("clickable-noninteractive", "critical", "Clickable element is not keyboard operable", node, cleanText(node.text) || node.tag, "Use a native button or link. If custom behavior is unavoidable, add role, tabindex, and keyboard handling.", "2.1.1 Keyboard", 30);
    }
    if (node.tag === "iframe" && !cleanText(attrs.title)) {
      add("iframe-title", "serious", "Frame has no title", node, attrs.src || "Frame source is missing.", "Add a title that names the embedded content.", "4.1.2 Name, Role, Value", 5);
    }
    if (node.tag === "video") {
      if (Object.hasOwn(attrs, "autoplay") && !Object.hasOwn(attrs, "muted")) {
        add("media-autoplay", "serious", "Video autoplays with sound", node, attrs.src || "Video source is missing.", "Remove autoplay or mute the video and provide controls.", "1.4.2 Audio Control", 10);
      }
      if (!node.children.some((child) => child.tag === "track" && ["captions", "subtitles"].includes(cleanText(child.attrs.kind).toLowerCase()))) {
        add("video-captions", "serious", "Video has no captions track", node, attrs.src || "Video source is missing.", "Add a captions track and a transcript for spoken content.", "1.2.2 Captions", 60);
      }
    }
    if (node.tag === "meta" && cleanText(attrs["http-equiv"]).toLowerCase() === "refresh") {
      add("meta-refresh", "serious", "Page refreshes automatically", node, attrs.content || "Meta refresh is present.", "Remove automatic refresh or give people control over timing.", "2.2.1 Timing Adjustable", 15);
    }
    const classStyle = cleanText(attrs.class || "")
      .split(" ")
      .map((name) => stylesByClass.get(name) || "")
      .join(";");
    const combinedStyle = `${classStyle};${attrs.style || ""}`;
    const foreground = styleValue(combinedStyle, "color");
    const background = styleValue(combinedStyle, "background-color") || styleValue(combinedStyle, "background");
    const ratio = foreground && background ? contrastRatio(foreground, background) : null;
    if (ratio !== null && ratio < 4.5) {
      add("contrast", "serious", "Text contrast is below 4.5 to 1", node, `${foreground} on ${background} is ${ratio.toFixed(2)} to 1.`, "Darken the text or lighten the background until normal text reaches 4.5 to 1.", "1.4.3 Contrast Minimum", 20);
    }
    if (/outline\s*:\s*(none|0)\b/i.test(combinedStyle)) {
      add("focus-outline", "serious", "Focus outline is removed", node, selectorFor(node), "Restore a visible focus indicator with strong contrast.", "2.4.7 Focus Visible", 20);
    }
    if (["a", "button", "input", "select", "textarea"].includes(node.tag)) {
      const width = Number.parseFloat(styleValue(attrs.style, "width"));
      const height = Number.parseFloat(styleValue(attrs.style, "height"));
      if ((Number.isFinite(width) && width < 24) || (Number.isFinite(height) && height < 24)) {
        add("target-size", "moderate", "Pointer target is smaller than 24 CSS pixels", node, `Inline size is ${width || "auto"} by ${height || "auto"} pixels.`, "Make the target at least 24 by 24 CSS pixels, with 44 by 44 preferred.", "2.5.8 Target Size Minimum", 15);
      }
    }
  }

  for (const table of nodes.filter((node) => node.tag === "table")) {
    const descendants = walk(table);
    if (!descendants.some((node) => node.tag === "th")) {
      add("table-headers", "moderate", "Data table has no header cells", table, cleanText(table.text).slice(0, 90), "Mark row and column headers with th and scope.", "1.3.1 Info and Relationships", 20);
    }
    if (!descendants.some((node) => node.tag === "caption") && !cleanText(table.attrs["aria-label"])) {
      add("table-caption", "minor", "Table has no caption or label", table, cleanText(table.text).slice(0, 90), "Add a caption that names the table purpose.", "1.3.1 Info and Relationships", 10);
    }
  }

  findings.sort((a, b) => b.impact - a.impact || a.effortMinutes - b.effortMinutes || a.selector.localeCompare(b.selector));
  const penalty = findings.reduce((sum, item) => sum + item.impact, 0);
  const counts = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const item of findings) counts[item.severity] += 1;
  return {
    pageName: cleanText(pageName) || "Untitled page",
    score: Math.max(0, 100 - penalty),
    totalFindings: findings.length,
    counts,
    estimatedMinutes: findings.reduce((sum, item) => sum + item.effortMinutes, 0),
    findings,
    checkedAt: new Date().toISOString(),
    sourceCharacters: source.length,
    limits: [
      "Static HTML checks only. Layout, computed styles, focus order, screen reader output, and interaction states still need browser and human testing.",
      "This static report does not certify legal compliance and does not prove WCAG conformance.",
    ],
  };
}

export function planSprint(report, capacityHours = 6, focus = "balanced") {
  const capacityMinutes = Math.max(30, Math.min(2400, Math.round(Number(capacityHours || 6) * 60)));
  const groups = new Map();
  for (const item of report?.findings || []) {
    if (!groups.has(item.rule)) {
      groups.set(item.rule, {
        rule: item.rule,
        title: item.title,
        severity: item.severity,
        wcag: item.wcag,
        fix: item.fix,
        count: 0,
        effortMinutes: 0,
        impact: 0,
        selectors: [],
      });
    }
    const group = groups.get(item.rule);
    group.count += 1;
    group.effortMinutes += item.effortMinutes;
    group.impact += item.impact;
    group.selectors.push(item.selector);
  }
  const ranked = [...groups.values()].sort((a, b) => {
    if (focus === "critical") return b.impact - a.impact || a.effortMinutes - b.effortMinutes;
    if (focus === "quick") return b.impact / b.effortMinutes - a.impact / a.effortMinutes;
    return (b.impact * 1.6) / Math.sqrt(b.effortMinutes) - (a.impact * 1.6) / Math.sqrt(a.effortMinutes);
  });
  const selected = [];
  let usedMinutes = 0;
  for (const group of ranked) {
    if (usedMinutes + group.effortMinutes <= capacityMinutes) {
      selected.push(group);
      usedMinutes += group.effortMinutes;
    }
  }
  const totalPenalty = (report?.findings || []).reduce((sum, item) => sum + item.impact, 0);
  const selectedImpact = selected.reduce((sum, group) => sum + group.impact, 0);
  const projectedScore = Math.max(0, 100 - (totalPenalty - selectedImpact));
  return {
    capacityHours: capacityMinutes / 60,
    capacityMinutes,
    focus,
    usedMinutes,
    remainingMinutes: Math.max(0, capacityMinutes - usedMinutes),
    selected,
    deferred: ranked.filter((group) => !selected.includes(group)),
    projectedScore,
    expectedScoreGain: Math.max(0, projectedScore - (report?.score ?? 0)),
  };
}

export function compareReports(before, after) {
  const beforeIds = new Set((before?.findings || []).map((item) => item.id));
  const afterIds = new Set((after?.findings || []).map((item) => item.id));
  const fixed = (before?.findings || []).filter((item) => !afterIds.has(item.id));
  const introduced = (after?.findings || []).filter((item) => !beforeIds.has(item.id));
  const remaining = (after?.findings || []).filter((item) => beforeIds.has(item.id));
  return {
    beforeScore: before?.score ?? 0,
    afterScore: after?.score ?? 0,
    scoreChange: (after?.score ?? 0) - (before?.score ?? 0),
    scoreDelta: (after?.score ?? 0) - (before?.score ?? 0),
    fixedCount: fixed.length,
    introducedCount: introduced.length,
    remainingCount: remaining.length,
    fixed: fixed.slice(0, 30),
    introduced: introduced.slice(0, 30),
    remaining: remaining.slice(0, 30),
  };
}

export function reportMarkdown(report, sprint = null) {
  const lines = [
    `# Accessibility repair packet: ${report.pageName}`,
    "",
    `Score: ${report.score} out of 100`,
    `Findings: ${report.totalFindings}`,
    `Estimated repair time: ${report.estimatedMinutes} minutes`,
    "",
    "## Findings",
    "",
  ];
  for (const item of report.findings) {
    lines.push(`### ${item.severity.toUpperCase()}: ${item.title}`);
    lines.push("");
    lines.push(`Selector: \`${item.selector}\``);
    lines.push(`Evidence: ${item.evidence}`);
    lines.push(`Fix: ${item.fix}`);
    lines.push(`WCAG: ${item.wcag}`);
    lines.push(`Estimate: ${item.effortMinutes} minutes`);
    lines.push("Acceptance test: rerun Accessibility Fix Desk on the revised HTML and confirm this finding is gone, then check the same path by keyboard.");
    lines.push("");
  }
  if (sprint) {
    lines.push("## Sprint plan", "");
    lines.push(`Capacity: ${sprint.capacityHours} hours. Planned: ${sprint.usedMinutes} minutes.`);
    lines.push("");
    for (const group of sprint.selected) {
      lines.push(`- ${group.title}: ${group.count} finding${group.count === 1 ? "" : "s"}, ${group.effortMinutes} minutes, ${group.wcag}.`);
    }
    lines.push("");
  }
  lines.push("## Limits", "");
  for (const limit of report.limits) lines.push(`- ${limit}`);
  return lines.join("\n");
}

export function reportCsv(report) {
  const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const rows = [["severity", "rule", "title", "selector", "evidence", "fix", "wcag", "effort_minutes"]];
  for (const item of report.findings) {
    rows.push([item.severity, item.rule, item.title, item.selector, item.evidence, item.fix, item.wcag, item.effortMinutes]);
  }
  return rows.map((row) => row.map(escape).join(",")).join("\n");
}
