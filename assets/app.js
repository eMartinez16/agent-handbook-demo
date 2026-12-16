(() => {
  const $ = (id) => document.getElementById(id);
  const SAMPLES = {
    "01-customer-support": { file: "01-customer-support.pdf" },
    "02-sales-outreach": { file: "02-sales-outreach.md", clarified: "02-sales-outreach-clarified" },
    "03-bookkeeping": { file: "03-bookkeeping.docx" },
  };
  const FORMATS = { claude: "SKILL.md", openai: "AGENTS.md", grok: "GROK-HANDBOOK.md" };
  const TIPS = { posting: "From the posting", suggested: "Suggested, not in the posting", needs_human: "Needs your decision", employer: "Answered by the employer" };
  const SECTIONS = { hard_guardrails: "Hard guardrails", escalation_rules: "Escalation", allowed_tools: "Allowed tools", never_do: "Never do", audit_trail: "Audit trail", duties: "Duties" };
  const SALES_ANSWER = {
    question: "Can the SDR send cold emails or LinkedIn messages on their own, or only draft them for approval?",
    answer: "The SDR may draft cold emails and LinkedIn messages for approval before sending them.",
  };

  const cache = {};
  const state = { sample: "01-customer-support", view: "base", format: "claude", content: "" };

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  async function loadJson(dir) {
    if (!cache[dir]) {
      const r = await fetch("data/" + dir + "/handbook.json");
      if (!r.ok) throw new Error("Could not load " + dir);
      cache[dir] = await r.json();
    }
    return cache[dir];
  }
  async function loadText(dir, file) {
    const key = dir + "/" + file;
    if (!cache[key]) {
      const r = await fetch("data/" + key);
      if (!r.ok) throw new Error("Could not load " + key);
      cache[key] = await r.text();
    }
    return cache[key];
  }

  function plainNote(note) {
    if (!note) return "";
    let m = note.match(/proposed a limit \(([^)]*)\)/);
    if (m) return (m[1].indexOf("$") >= 0 || /\d/.test(m[1]) && !/one|two/.test(m[1]) ? "Amount removed: not in the posting" : "Limit removed: not in the posting");
    if (/quoted words were not found/i.test(note)) return "Quote not found in the posting";
    if (/Not directly stated|Adds words not supported/i.test(note)) return "Not stated directly in the posting";
    if (/Off-topic/i.test(note)) return "May be off-topic, review before using";
    return note;
  }

  function dot(basis) {
    const tip = TIPS[basis] || basis;
    return '<span class="dot d-' + esc(basis) + '" title="' + esc(tip) + '" role="img" aria-label="' + esc(tip) + '"></span>';
  }

  let seq = 0;
  let needsItems = [];
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const displayText = (it) => (it.basis === "needs_human" ? cap(String(it.text).replace(/^NEEDS HUMAN:\s*/i, "")) : String(it.text));

  function item(it, field) {
    const details = [];
    if (it.basis === "posting" && it.quote) details.push("<p>Posting: \u201c" + esc(it.quote.replace(/^#+\s*/, "")) + "\u201d</p>");
    const pn = plainNote(it.note);
    if (pn) details.push("<p>" + esc(pn) + "</p>");
    const id = "det" + (++seq);
    const needs = it.basis === "needs_human";
    const shown = displayText(it);
    const nid = needs ? "needsItem" + needsItems.length : "";
    if (needs) needsItems.push({ id: nid, text: shown });
    const tip = needs ? ' title="Needs your decision"' : "";
    const text = (field ? '<span class="field">' + esc(field) + ": </span>" : "") + esc(shown);
    const inner = '<span class="rule-text">' + text + "</span>" + dot(it.basis);
    const row = details.length
      ? '<button type="button" class="rule-row" aria-expanded="false" aria-controls="' + id + '"' + tip + ">" + inner + "</button>"
      : '<div class="rule-row"' + tip + ">" + inner + "</div>";
    return '<li class="item' + (needs ? " needs" : "") + '"' + (needs ? ' id="' + nid + '"' : "") + ">" + row +
      (details.length ? '<div class="why-body" id="' + id + '" hidden>' + details.join("") + "</div>" : "") + "</li>";
  }
  function items(list) {
    if (!list || !list.length) return '<li class="empty">Nothing generated for this section.</li>';
    return list.map((it) => item(it)).join("");
  }

  function activeDir() {
    const s = SAMPLES[state.sample];
    return state.view === "clarified" && s.clarified ? s.clarified : state.sample;
  }

  function allItems(h) {
    let a = [h.role, h.tone, h.language].filter(Boolean);
    for (const k of ["duties", "allowed_tools", "hard_guardrails", "escalation_rules", "audit_trail", "never_do"]) a = a.concat(h[k] || []);
    return a;
  }

  // notifications bell
  const bellBtn = $("bellBtn");
  const bellPanel = $("bellPanel");

  function renderBell() {
    const n = needsItems.length;
    const badge = $("bellBadge");
    badge.hidden = n === 0;
    badge.textContent = n;
    bellBtn.classList.toggle("has-items", n > 0);
    bellBtn.setAttribute("aria-label", n === 0 ? "Items to review: none" : n === 1 ? "Items to review: 1" : "Items to review: " + n);
    $("bellPanelTitle").textContent = n === 0 ? "Nothing to review" : n === 1 ? "1 item to review" : n + " items to review";
    $("bellList").innerHTML = needsItems.map((x) => '<li><button type="button" class="bell-item" data-target="' + x.id + '" title="' + esc(x.text) + '">' + esc(x.text) + "</button></li>").join("");
    $("bellList").hidden = n === 0;
    closeBell(false);
  }

  function openBell() {
    bellPanel.hidden = false;
    bellBtn.setAttribute("aria-expanded", "true");
    const first = bellPanel.querySelector(".bell-item");
    (first || bellPanel).focus();
  }
  function closeBell(refocus) {
    if (bellPanel.hidden) return;
    bellPanel.hidden = true;
    bellBtn.setAttribute("aria-expanded", "false");
    if (refocus) bellBtn.focus();
  }
  bellPanel.tabIndex = -1;
  bellBtn.addEventListener("click", () => {
    if (bellPanel.hidden) openBell(); else closeBell(false);
  });
  bellBtn.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" && bellPanel.hidden) { e.preventDefault(); openBell(); }
  });
  bellPanel.addEventListener("click", (e) => {
    const b = e.target.closest(".bell-item");
    if (!b) return;
    closeBell(false);
    jumpToRule(b.dataset.target);
  });
  bellPanel.addEventListener("keydown", (e) => {
    const list = [...bellPanel.querySelectorAll(".bell-item")];
    const i = list.indexOf(document.activeElement);
    if (e.key === "ArrowDown" && list.length) { e.preventDefault(); list[(i + 1) % list.length].focus(); }
    if (e.key === "ArrowUp" && list.length) { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
  });
  document.addEventListener("click", (e) => {
    if (!bellPanel.hidden && !e.target.closest("#bellWrap")) closeBell(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !bellPanel.hidden) { e.preventDefault(); closeBell(true); }
  });

  function jumpToRule(id) {
    const el = $(id);
    if (!el) return;
    let p = el.parentElement;
    while (p) { if (p.tagName === "DETAILS") p.open = true; p = p.parentElement; }
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.remove("flash");
    void el.offsetWidth;
    el.classList.add("flash");
    const row = el.querySelector(".rule-row");
    if (row && row.tagName === "BUTTON") row.focus({ preventScroll: true });
    setTimeout(() => el.classList.remove("flash"), 2200);
  }

  async function render() {
    const base = await loadJson(state.sample);
    const dir = activeDir();
    const data = dir === state.sample ? base : await loadJson(dir);
    const h = data.handbook;
    const clarified = dir !== state.sample;
    seq = 0;

    document.querySelectorAll(".sample").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.id === state.sample)));
    $("postingFile").textContent = SAMPLES[state.sample].file;
    $("postingText").textContent = base.extracted_text.replace(/^#+\s*/gm, "");

    $("roleLine").innerHTML = h.role ? esc(h.role.text) : "";
    needsItems = [];

    $("l-duties").innerHTML = items(h.duties);
    $("dutiesCount").textContent = (h.duties || []).length;
    $("l-tools").innerHTML = items(h.allowed_tools);
    $("n-tools").textContent = (h.allowed_tools || []).length;
    $("l-guard").innerHTML = items(h.hard_guardrails);
    $("n-guard").textContent = (h.hard_guardrails || []).length;
    $("l-esc").innerHTML = items(h.escalation_rules);
    $("n-esc").textContent = (h.escalation_rules || []).length;
    $("l-audit").innerHTML = items(h.audit_trail);
    $("n-audit").textContent = (h.audit_trail || []).length;
    $("l-never").innerHTML = items(h.never_do);
    $("n-never").textContent = (h.never_do || []).length;
    $("l-tone").innerHTML = (h.tone ? item(h.tone, "Tone") : "") + (h.language ? item(h.language, "Language") : "");
    $("n-tone").textContent = (h.tone ? 1 : 0) + (h.language ? 1 : 0);

    const removed = (h.checks && h.checks.removed) || [];
    $("removedSection").hidden = removed.length === 0;
    $("removedCount").textContent = removed.length;
    $("removedList").innerHTML = removed.map((r) => '<li class="item"><div class="rule-row"><span class="rule-text">' + esc(r.text) +
      '</span><span class="field">' + esc(SECTIONS[r.section] || r.section) + "</span></div>" +
      '<div class="why-body"><p>' + esc(r.reason) + "</p></div></li>").join("");

    renderBell();
    renderQuestions(base, clarified);
    await renderExport(dir);
  }

  function renderQuestions(base, clarified) {
    const qs = (base.handbook.clarifications || []).slice(0, 3);
    const s = SAMPLES[state.sample];
    $("answerToggle").hidden = !s.clarified;
    document.querySelectorAll("#answerToggle .seg button").forEach((b) => {
      const on = (b.dataset.view === "clarified") === clarified;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });

    if (s.clarified && clarified) {
      $("qCount").textContent = "1 answered";
      $("questions").innerHTML = '<div class="q answered"><p class="qt">' + esc(SALES_ANSWER.question) +
        '</p><p class="qa">Answer: ' + esc(SALES_ANSWER.answer) + '<span class="dot-inline d-employer" title="' + esc(TIPS.employer) + '" role="img" aria-label="' + esc(TIPS.employer) + '"></span></p></div>';
      return;
    }
    $("qCount").textContent = qs.length;
    if (!qs.length) {
      $("questions").innerHTML = '<p class="qa">No open questions.</p>';
      return;
    }
    $("questions").innerHTML = qs.map((c, i) => '<div class="q"><p class="qt">' + (i + 1) + ". " + esc(c.question) + "</p>" +
      (c.suggested_answer ? '<p class="qa">Suggested answer: ' + esc(c.suggested_answer) + "</p>" : "") + "</div>").join("");
  }

  async function renderExport(dir) {
    const file = FORMATS[state.format];
    state.content = await loadText(dir, file);
    $("preview").textContent = state.content;
    $("exportFile").textContent = file;
    document.querySelectorAll("#formatSeg button").forEach((b) => {
      const on = b.dataset.v === state.format;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    const a = $("dlBtn");
    a.href = "data/" + dir + "/" + file;
    a.setAttribute("download", file);
    $("copyStatus").textContent = "";
  }

  document.querySelectorAll(".sample").forEach((b) => {
    b.addEventListener("click", () => {
      state.sample = b.dataset.id;
      state.view = "base";
      $("ownNotice").hidden = true;
      render().catch(showError);
      history.replaceState(null, "", "#" + state.sample);
    });
  });
  document.querySelectorAll("#answerToggle .seg button").forEach((b) => {
    b.addEventListener("click", () => { state.view = b.dataset.view; render().catch(showError); });
  });
  document.querySelectorAll("#formatSeg button").forEach((b) => {
    b.addEventListener("click", () => { state.format = b.dataset.v; renderExport(activeDir()).catch(showError); });
  });

  // clicking a rule row expands its quote and note
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button.rule-row");
    if (!b) return;
    const body = $(b.getAttribute("aria-controls"));
    const open = b.getAttribute("aria-expanded") === "true";
    b.setAttribute("aria-expanded", String(!open));
    body.hidden = open;
  });

  $("copyBtn").addEventListener("click", async () => {
    const st = $("copyStatus");
    try {
      await navigator.clipboard.writeText(state.content);
      st.textContent = "Copied";
    } catch (e) {
      $("previewBox").open = true;
      const r = document.createRange();
      r.selectNodeContents($("preview"));
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      st.textContent = "Selected. Press Ctrl+C to copy.";
    }
  });

  function ownFile(name) {
    const n = $("ownNotice");
    n.hidden = false;
    n.textContent = (name ? '"' + name + '" was not processed. ' : "") +
      "Live generation is not enabled in this demo.";
  }
  $("browseBtn").addEventListener("click", () => $("fileInput").click());
  $("fileInput").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) ownFile(f.name); e.target.value = ""; });
  const drop = $("drop");
  ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; ownFile(f ? f.name : ""); });
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => e.preventDefault());

  function showError(err) {
    const n = $("ownNotice");
    n.hidden = false;
    n.textContent = "Could not load the sample data. " + err.message;
  }

  const hash = location.hash.replace("#", "");
  if (SAMPLES[hash]) state.sample = hash;
  render().catch(showError);
})();
