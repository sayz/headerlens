import { inspectHeaders, markdownReport, MAX_INPUT, type Report } from "./inspect.ts";
import { example, reviewExample } from "./examples.ts";
import "./style.css";
function byId<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Missing UI element: ${id}`);
  return e as T;
}
const form = byId<HTMLFormElement>("form"),
  input = byId<HTMLTextAreaElement>("headers"),
  report = byId("report"),
  error = byId("error"),
  status = byId("report-status"),
  copy = byId<HTMLButtonElement>("copy"),
  count = byId("char-count");
let current: Report | null = null;
const labels = { pass: "Looks good", review: "Review", missing: "Missing", info: "Context" };
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text: string,
  cls?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function resetReport(message = "Ready to inspect"): void {
  current = null;
  copy.disabled = true;
  status.textContent = message;
  const box = el("div", "", "empty");
  box.append(
    el("span", "↳", "empty-icon"),
    el("h3", "Start with a header block"),
    el("p", "Use an example to see the review, or paste your own. No external request is made."),
  );
  report.replaceChildren(box);
}
function draw(r: Report): void {
  current = r;
  copy.disabled = false;
  const groups = Object.entries(labels).map(([k, label]) => {
    const n = r.findings.filter((f) => f.status === k).length;
    const block = el("div", "", "metric");
    block.append(el("strong", String(n), `metric-${k}`), el("span", label));
    return block;
  });
  const metrics = el("div", "", "metrics");
  metrics.append(...groups);
  const list = el("div", "", "findings");
  for (const f of r.findings) {
    const section = el("article", "", "finding");
    const top = el("div", "", "finding-top");
    top.append(el("h3", f.title), el("span", labels[f.status], `pill ${f.status}`));
    section.append(top, el("p", f.detail), el("p", f.action, "recommendation"));
    list.append(section);
  }
  report.replaceChildren(metrics, list);
  status.textContent = `${r.headerCount} headers inspected${r.statusCode === null ? "" : ` · HTTP ${r.statusCode}`}`;
}
function analyze(): void {
  error.hidden = true;
  input.removeAttribute("aria-invalid");
  const result = inspectHeaders(input.value);
  if (!result.ok) {
    resetReport("Input needs attention");
    error.textContent = result.error.message;
    error.hidden = false;
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }
  draw(result.report);
}
function changed(): void {
  count.textContent = `${input.value.length.toLocaleString("en-US")} / ${MAX_INPUT.toLocaleString("en-US")}`;
  error.hidden = true;
  input.removeAttribute("aria-invalid");
  if (current) resetReport("Input changed · inspect again");
}
form.addEventListener("submit", (e) => {
  e.preventDefault();
  analyze();
});
input.addEventListener("input", changed);
input.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    analyze();
  }
});
function loadSample(s: string): void {
  input.value = s;
  changed();
  analyze();
}
byId("sample").addEventListener("click", () => loadSample(example));
byId("review-sample").addEventListener("click", () => loadSample(reviewExample));
byId("clear").addEventListener("click", () => {
  input.value = "";
  changed();
  resetReport();
  input.focus();
});
copy.addEventListener("click", async () => {
  if (!current) return;
  const output = markdownReport(current);
  try {
    await navigator.clipboard.writeText(output);
    status.textContent = "Sanitized report copied.";
  } catch {
    const blob = new Blob([output], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "headerlens-report.md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = "Clipboard unavailable; sanitized report downloaded.";
  }
});
