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
    const hadNeeds = current ? allItems(current.h).some((it) => it.basis === "needs_human") : false;
    $("bellPanelTitle").textContent = n === 0 ? (hadNeeds ? "All decisions resolved" : "Nothing to review") : n === 1 ? "1 item to review" : n + " items to review";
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
    const rb = el.querySelector("button.rule-row");
    if (rb) { rb.setAttribute("aria-expanded", "true"); $(rb.getAttribute("aria-controls")).hidden = false; }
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

    current = { dir: dir, h: h };
    renderRules();

    const removed = (h.checks && h.checks.removed) || [];
    $("removedSection").hidden = removed.length === 0;
    $("removedCount").textContent = removed.length;
    $("removedList").innerHTML = removed.map((r) => '<li class="item"><div class="rule-row"><span class="rule-text">' + esc(r.text) +
      '</span><span class="field">' + esc(SECTIONS[r.section] || r.section) + "</span></div>" +
      '<div class="why-body"><p>' + esc(r.reason) + "</p></div></li>").join("");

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
    const original = await loadText(dir, file);
    state.content = current && current.dir === dir ? buildExport(original, loadEdits(dir)) : original;
    $("preview").textContent = state.content;
    $("exportFile").textContent = file;
    document.querySelectorAll("#formatSeg button").forEach((b) => {
      const on = b.dataset.v === state.format;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    const a = $("dlBtn");
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = URL.createObjectURL(new Blob([state.content], { type: "text/markdown;charset=utf-8" }));
    a.href = blobUrl;
    a.setAttribute("download", file);
    $("copyStatus").textContent = "";
  }

  document.querySelectorAll(".sample").forEach((b) => {
    b.addEventListener("click", () => {
      state.sample = b.dataset.id;
      state.view = "base";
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

  // interest capture panel (replaces the old upload notice)
  const CAPTURE_EMAIL = "emartinez+handbook@mail.grokbot.com";
  const CAPTURE_LIMIT = 1500;

  function mailtoFor(name, text) {
    const subject = "Agent Handbook request: " + name;
    let body = "Hi,\n\nPlease send me a draft handbook for this job description.\n\nFile: " + name + "\n\n";
    if (text == null) body += "I will attach the file to this email.";
    else {
      const t = text.replace(/\r\n?/g, "\n").trim();
      body += t.length > CAPTURE_LIMIT ? t.slice(0, CAPTURE_LIMIT) + "\n[...]" : t;
    }
    return "mailto:" + CAPTURE_EMAIL + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
  }

  async function ownFile(file) {
    const panel = $("capturePanel");
    if (!file) return;
    const name = file.name;
    const isText = /\.(txt|md|markdown)$/i.test(name);
    let text = null;
    if (isText) {
      try { text = await file.text(); } catch (e) { text = ""; }
    }
    $("captureFile").textContent = name;
    $("captureAttach").hidden = isText;
    $("emailBtn").href = mailtoFor(name, isText ? text : null);
    $("copyEmailStatus").textContent = "";
    $("ownNotice").hidden = true;
    panel.hidden = false;
  }
  $("captureClose").addEventListener("click", () => {
    $("capturePanel").hidden = true;
    $("browseBtn").focus();
  });
  $("capturePanel").addEventListener("keydown", (e) => {
    if (e.key === "Escape") { $("capturePanel").hidden = true; $("browseBtn").focus(); }
  });
  $("copyEmailBtn").addEventListener("click", async () => {
    const st = $("copyEmailStatus");
    try {
      await navigator.clipboard.writeText(CAPTURE_EMAIL);
      st.textContent = "Copied";
    } catch (e) {
      st.textContent = CAPTURE_EMAIL;
    }
  });
  $("browseBtn").addEventListener("click", () => $("fileInput").click());
  $("fileInput").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) ownFile(f); e.target.value = ""; });
  const drop = $("drop");
  ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; if (f) ownFile(f); });
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => e.preventDefault());

  function showError(err) {
    const n = $("ownNotice");
    n.hidden = false;
    n.textContent = "Could not load the sample data. " + err.message;
  }


  // ---------- in-browser editing ----------
  const STORE_PREFIX = "agent-handbook-edits:";
  const SEC_LIST = { duties: "l-duties", allowed_tools: "l-tools", hard_guardrails: "l-guard", escalation_rules: "l-esc", audit_trail: "l-audit", never_do: "l-never", tone: "l-tone" };
  const SEC_COUNT = { duties: "dutiesCount", allowed_tools: "n-tools", hard_guardrails: "n-guard", escalation_rules: "n-esc", audit_trail: "n-audit", never_do: "n-never", tone: "n-tone" };
  const MD_HEADING = { Duties: "duties", "Allowed tools": "allowed_tools", "Hard guardrails": "hard_guardrails", "Escalation rules": "escalation_rules", "Audit trail": "audit_trail", "Never do": "never_do", Tone: "tone", Language: "language" };
  const LIST_SECTIONS = ["duties", "allowed_tools", "hard_guardrails", "escalation_rules", "audit_trail", "never_do"];
  const memStore = {};
  let current = null; // { dir, h }
  let blobUrl = null;

  function loadEdits(dir) {
    try {
      const raw = localStorage.getItem(STORE_PREFIX + dir);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* fall back to memory */ }
    return memStore[dir] || { items: {}, added: {} };
  }
  function isEmptyEdits(e) {
    if (!e) return true;
    if (Object.keys(e.items || {}).length) return false;
    return !Object.values(e.added || {}).some((a) => a && a.length);
  }
  function saveEdits(dir, e) {
    memStore[dir] = e;
    try {
      if (isEmptyEdits(e)) localStorage.removeItem(STORE_PREFIX + dir);
      else localStorage.setItem(STORE_PREFIX + dir, JSON.stringify(e));
    } catch (err) { /* storage unavailable: keep in memory */ }
  }
  const edits = () => loadEdits(current.dir);

  function baseEntries(h) {
    const out = {};
    for (const s of LIST_SECTIONS) out[s] = (h[s] || []).map((it, i) => ({ key: s + ":" + i, sec: s, orig: it }));
    out.tone = h.tone ? [{ key: "tone", sec: "tone", field: "Tone", orig: h.tone }] : [];
    out.language = h.language ? [{ key: "language", sec: "language", field: "Language", orig: h.language }] : [];
    return out;
  }

  function effective(entry, ed) {
    const o = (ed.items || {})[entry.key] || {};
    const it = entry.orig;
    const resolved = it.basis === "needs_human" && !!o.resolved;
    return {
      key: entry.key, sec: entry.sec, field: entry.field, orig: it, added: false,
      removed: !!o.removed, edited: typeof o.text === "string", resolved: resolved,
      text: typeof o.text === "string" ? o.text : displayText(it),
      basis: resolved ? "edited" : it.basis,
      needs: it.basis === "needs_human" && !resolved,
    };
  }
  function addedRules(sec, ed) {
    return ((ed.added || {})[sec] || []).map((a) => ({ key: "added:" + sec + ":" + a.id, sec: sec, orig: null, added: true, text: a.text, basis: "added", needs: false }));
  }
  function sectionRules(sec, ed) {
    const b = baseEntries(current.h);
    if (sec === "tone") {
      return b.tone.map((e) => effective(e, ed)).filter((r) => !r.removed)
        .concat(b.language.map((e) => effective(e, ed)).filter((r) => !r.removed))
        .concat(addedRules("tone", ed));
    }
    return b[sec].map((e) => effective(e, ed)).filter((r) => !r.removed).concat(addedRules(sec, ed));
  }

  function dot2(basis) {
    if (basis === "edited") return '<span class="dot d-edited" title="Edited by you" role="img" aria-label="Edited by you"></span>';
    if (basis === "added") return '<span class="dot d-added" title="Added by you" role="img" aria-label="Added by you"></span>';
    return dot(basis);
  }

  function ruleHtml(r) {
    const details = [];
    if (!r.added && !r.edited && !r.resolved) {
      const it = r.orig;
      if (it.basis === "posting" && it.quote) details.push("<p>Posting: \u201c" + esc(it.quote.replace(/^#+\s*/, "")) + "\u201d</p>");
      const pn = plainNote(it.note);
      if (pn) details.push("<p>" + esc(pn) + "</p>");
    } else if (r.resolved) details.push("<p>Decision saved by you</p>");
    else if (r.edited) details.push("<p>Edited by you</p>");
    else if (r.added) details.push("<p>Added by you</p>");
    const id = "det" + (++seq);
    const needs = r.needs;
    const nid = needs ? "needsItem" + needsItems.length : "";
    if (needs) needsItems.push({ id: nid, text: r.text });
    const tip = needs ? ' title="Needs your decision"' : "";
    const text = (r.field ? '<span class="field">' + esc(r.field) + ": </span>" : "") + esc(r.text);
    const inner = '<span class="rule-text">' + text + "</span>" + dot2(r.basis);
    const actions = '<div class="rule-actions"><button type="button" class="txt-btn act-edit">Edit</button><button type="button" class="txt-btn act-remove">Remove</button></div>' +
      '<div class="edit-form" hidden><label class="sr-only" for="' + id + 'ta">Rule text</label><textarea id="' + id + 'ta" class="edit-ta" rows="2"></textarea>' +
      '<div class="form-actions"><button type="button" class="btn btn-sm btn-primary act-save">Save</button><button type="button" class="btn btn-sm act-cancel">Cancel</button></div>' +
      (needs ? '<p class="form-hint">Saving marks this decision as resolved.</p>' : "") + "</div>";
    return '<li class="item' + (needs ? " needs" : "") + '" data-key="' + esc(r.key) + '"' + (needs ? ' id="' + nid + '"' : "") + ">" +
      '<button type="button" class="rule-row" aria-expanded="false" aria-controls="' + id + '"' + tip + ">" + inner + "</button>" +
      '<div class="why-body" id="' + id + '" hidden>' + details.join("") + actions + "</div></li>";
  }

  function addHtml(sec) {
    return '<div class="add-wrap" data-sec="' + sec + '"><button type="button" class="txt-btn act-add">Add rule</button>' +
      '<div class="edit-form add-form" hidden><label class="sr-only">New rule text</label><textarea class="edit-ta" rows="2" placeholder="Write the new rule"></textarea>' +
      '<div class="form-actions"><button type="button" class="btn btn-sm btn-primary act-add-save">Add</button><button type="button" class="btn btn-sm act-add-cancel">Cancel</button></div></div></div>';
  }

  function renderRules() {
    const ed = edits();
    needsItems = [];
    seq = 0;
    for (const sec of ["duties", "allowed_tools", "hard_guardrails", "escalation_rules", "audit_trail", "never_do", "tone"]) {
      const rules = sectionRules(sec, ed);
      const ul = $(SEC_LIST[sec]);
      ul.innerHTML = rules.length ? rules.map(ruleHtml).join("") : '<li class="empty">No rules in this section.</li>';
      $(SEC_COUNT[sec]).textContent = rules.length;
      const host = ul.parentElement;
      const aw = host.querySelector(":scope > .add-wrap");
      if (aw) aw.remove();
      host.insertAdjacentHTML("beforeend", addHtml(sec));
    }
    renderBell();
    $("resetBtn").hidden = isEmptyEdits(ed);
  }

  // ---------- dynamic export ----------
  function mdLineFor(r, line) {
    if (!r.edited && !r.resolved) return line;
    const origText = r.orig.text;
    const idx = line.indexOf(origText);
    let suffix = idx >= 0 ? line.slice(idx + origText.length) : "";
    if (r.resolved) {
      suffix = suffix.replace(/^\s*\[NEEDS HUMAN\]/, "").replace(/\s*Note:.*$/, "");
    } else {
      suffix = suffix.replace(/\s*\(posting: ".*"\)\s*$/, "").replace(/\s*Note:.*$/, "");
    }
    suffix = suffix.trimEnd();
    return "- " + r.text + suffix + " [edited by you]";
  }

  function buildExport(original, ed) {
    if (isEmptyEdits(ed)) return original;
    const lines = original.split("\n");
    const base = baseEntries(current.h);
    const queues = {};
    for (const k in base) queues[k] = base[k].slice();
    const out = [];
    let sec = null;
    const flushAdded = () => {
      if (!sec) return;
      const addSec = sec === "language" || sec === "tone" ? "tone" : sec;
      if (sec === "tone") { sec = null; return; } // added tone rules go after Language
      for (const a of ((ed.added || {})[addSec] || [])) out.push("- " + a.text + " [added by you]");
      sec = null;
    };
    for (const line of lines) {
      const m = line.match(/^## (.+)$/);
      if (m) {
        flushAdded();
        sec = MD_HEADING[m[1]] || null;
        out.push(line);
        continue;
      }
      if (sec && line.startsWith("- ")) {
        const q = queues[sec];
        const entry = q && q.length ? q.shift() : null;
        if (!entry) { out.push(line); continue; }
        const r = effective(entry, ed);
        if (!r.removed) out.push(mdLineFor(r, line));
        continue;
      }
      if (sec && line.trim() === "") flushAdded();
      out.push(line);
    }
    flushAdded();
    return out.join("\n");
  }

  // ---------- edit interactions ----------
  function findRule(key) {
    const ed = edits();
    for (const sec of ["duties", "allowed_tools", "hard_guardrails", "escalation_rules", "audit_trail", "never_do", "tone"]) {
      const r = sectionRules(sec, ed).find((x) => x.key === key);
      if (r) return r;
    }
    return null;
  }
  function keyOf(el) { return el.closest("li.item").dataset.key; }

  function rerenderKeeping(openKeys, focusKey) {
    const openSecs = [...document.querySelectorAll("details")].filter((d) => d.open).map((d) => d.id);
    renderRules();
    renderExport(current.dir).catch(showError);
    openSecs.forEach((id) => { const d = $(id); if (d) d.open = true; });
    (openKeys || []).forEach((k) => {
      const li = document.querySelector('li.item[data-key="' + CSS.escape(k) + '"]');
      if (!li) return;
      const row = li.querySelector("button.rule-row");
      row.setAttribute("aria-expanded", "true");
      $(row.getAttribute("aria-controls")).hidden = false;
    });
    if (focusKey) {
      const li = document.querySelector('li.item[data-key="' + CSS.escape(focusKey) + '"]');
      if (li) li.querySelector("button.rule-row").focus({ preventScroll: true });
    }
  }
  function openRuleKeys() {
    return [...document.querySelectorAll("li.item button.rule-row[aria-expanded='true']")].map((b) => b.closest("li.item").dataset.key).filter(Boolean);
  }

  function startEdit(li) {
    const body = li.querySelector(".why-body");
    const form = body.querySelector(".edit-form");
    const r = findRule(li.dataset.key);
    body.querySelector(".rule-actions").hidden = true;
    form.hidden = false;
    const ta = form.querySelector("textarea");
    ta.value = r.text;
    autoSize(ta);
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }
  function autoSize(ta) {
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight + 2, 260) + "px";
  }
  const cleanText = (t) => t.replace(/\s+/g, " ").trim();

  function saveEdit(li) {
    const ta = li.querySelector(".edit-form textarea");
    const text = cleanText(ta.value);
    const key = li.dataset.key;
    if (!text) { ta.focus(); return; }
    const r = findRule(key);
    const ed = edits();
    ed.items = ed.items || {};
    if (r.added) {
      const id = key.split(":")[2];
      const arr = ed.added[r.sec] || [];
      const a = arr.find((x) => String(x.id) === id);
      if (a) a.text = text;
    } else {
      const o = ed.items[key] || {};
      const unchanged = text === displayText(r.orig);
      if (unchanged && !r.needs && !r.resolved) delete o.text;
      else o.text = text;
      if (r.needs) o.resolved = true;
      if (Object.keys(o).length) ed.items[key] = o; else delete ed.items[key];
    }
    saveEdits(current.dir, ed);
    rerenderKeeping([key], key);
  }

  function removeRule(li) {
    const key = li.dataset.key;
    const r = findRule(key);
    const ed = edits();
    if (r.added) {
      const id = key.split(":")[2];
      ed.added[r.sec] = (ed.added[r.sec] || []).filter((x) => String(x.id) !== id);
    } else {
      ed.items = ed.items || {};
      ed.items[key] = Object.assign({}, ed.items[key], { removed: true });
    }
    saveEdits(current.dir, ed);
    const secEl = li.closest("details");
    rerenderKeeping([]);
    const sum = secEl && secEl.querySelector(":scope > summary");
    if (sum) sum.focus({ preventScroll: true });
  }

  function addRule(wrap) {
    const text = cleanText(wrap.querySelector("textarea").value);
    if (!text) { wrap.querySelector("textarea").focus(); return; }
    const sec = wrap.dataset.sec;
    const ed = edits();
    ed.added = ed.added || {};
    ed.added[sec] = ed.added[sec] || [];
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    ed.added[sec].push({ id: id, text: text });
    saveEdits(current.dir, ed);
    const open = openRuleKeys();
    rerenderKeeping(open);
    const li = document.querySelector('li.item[data-key="' + CSS.escape("added:" + sec + ":" + id) + '"]');
    if (li) li.querySelector("button.rule-row").focus({ preventScroll: true });
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.classList.contains("act-edit")) { startEdit(t.closest("li.item")); return; }
    if (t.classList.contains("act-remove")) { removeRule(t.closest("li.item")); return; }
    if (t.classList.contains("act-save")) { saveEdit(t.closest("li.item")); return; }
    if (t.classList.contains("act-cancel")) {
      const li = t.closest("li.item");
      li.querySelector(".edit-form").hidden = true;
      li.querySelector(".rule-actions").hidden = false;
      li.querySelector(".act-edit").focus();
      return;
    }
    if (t.classList.contains("act-add")) {
      const wrap = t.closest(".add-wrap");
      t.hidden = true;
      const form = wrap.querySelector(".add-form");
      form.hidden = false;
      const ta = form.querySelector("textarea");
      ta.value = "";
      autoSize(ta);
      ta.focus();
      return;
    }
    if (t.classList.contains("act-add-save")) { addRule(t.closest(".add-wrap")); return; }
    if (t.classList.contains("act-add-cancel")) {
      const wrap = t.closest(".add-wrap");
      wrap.querySelector(".add-form").hidden = true;
      const b = wrap.querySelector(".act-add");
      b.hidden = false;
      b.focus();
      return;
    }
    if (t.id === "resetBtn") {
      saveEdits(current.dir, { items: {}, added: {} });
      try { localStorage.removeItem(STORE_PREFIX + current.dir); } catch (err) {}
      delete memStore[current.dir];
      rerenderKeeping([]);
      $("moreBox").querySelector("summary").focus({ preventScroll: true });
    }
  });

  document.addEventListener("input", (e) => {
    if (e.target.classList && e.target.classList.contains("edit-ta")) autoSize(e.target);
  });

  document.addEventListener("keydown", (e) => {
    const ta = e.target;
    if (!ta.classList || !ta.classList.contains("edit-ta")) return;
    const form = ta.closest(".edit-form");
    if (e.key === "Escape") {
      e.preventDefault();
      const cancel = form.querySelector(".act-cancel, .act-add-cancel");
      cancel.click();
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      form.querySelector(".act-save, .act-add-save").click();
    }
  });

  const hash = location.hash.replace("#", "");
  if (SAMPLES[hash]) state.sample = hash;
  render().catch(showError);
})();
