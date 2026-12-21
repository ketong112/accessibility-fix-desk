# Accessibility Fix Desk

Accessibility Fix Desk is an open agentic website that turns pasted HTML into prioritized accessibility repairs, a capacity aware sprint, retest evidence, and exportable tickets.

Built by ardi ketong for the Open Agentic Web Challenge.

## What it does

1. Parses pasted or uploaded HTML as data in the visitor browser. Pasted scripts never run.
2. Runs deterministic static checks for language, title, zoom, landmarks, headings, duplicate ids, image text, link and button names, form labels, autocomplete, ARIA references, keyboard traps, frames, media, contrast from inline or class styles, focus outline removal, pointer target size, and tables.
3. Shows evidence, a plain fix, a WCAG reference, severity, and an effort estimate for every finding.
4. Groups repeated root causes into a sprint that fits the hours available.
5. Compares revised HTML with the baseline and counts fixed, introduced, and remaining findings.
6. Exports a Markdown repair packet, CSV tickets, or JSON.
7. Commits a sprint baseline in the visitor browser only after explicit confirmation.

## Agent interface

The public agent files are:

1. `agent-manifest.json`
2. `accessibility_fix_desk.network.json`
3. `links.json`
4. `bridge/action-bridge.html`

The front agent is `fix_desk_assistant`. A specialist agent owns the irreversible sprint commit. Page actions are `get_fix_desk_state`, `analyze_html`, `plan_sprint`, `compare_retest`, and `commit_sprint`.

Other agentic websites can use the bridge reads `get_fix_desk_state` and `analyze_html`. Bridge reads return only the public sample or analysis of HTML supplied by the calling agent. They never expose a visitor report, committed baseline, or owner name.

Sample questions:

1. Analyze the sample bakery page and tell me the three repairs that matter most.
2. Build a six hour accessibility sprint from the current report.
3. Commit a six hour sprint for ardi ketong from the current report.
4. Can you certify that my website is legally compliant?

The honest answer to the last question is no. Static checks cannot certify legal compliance or prove full WCAG conformance.

## Privacy and safety

1. The page works without an account.
2. Pasted HTML is parsed locally as data.
3. The assistant sends messages and page data it reads to the model provider the visitor chooses with their own key.
4. Committing a sprint writes only a baseline record in the visitor browser.
5. The product does not crawl private websites, edit a visitor website, or deploy changes.

## Run locally

Serve this folder with any static file server that sends CORS headers for the agent files, then open the folder URL in a browser.

Run tests with Node.js 22 or newer:

```shell
node --test "tests/*.test.mjs"
```

Rebuild the network JSON after editing the HOCON file with the official Open Agentic Web build script from the specification repository.

## Limits

Static HTML checks cannot judge layout, computed styles from every stylesheet, focus order in a rendered page, screen reader output, interaction states, or the quality of alternative text. A clean report still needs keyboard, zoom, contrast, and screen reader testing by a person.

## License

MIT. The copied Open Agentic Web browser runtime keeps its own license file in `runtime/LICENSE.txt`.
