"use strict";
// The carrier. It holds the state, asks the Blood code in portal.wasm and shows what that renders.
// Checks, the plan-before-create gate, step states and markup are all in src/*.blood: when a rule
// changes, change it there. Nothing leaves this browser: Azure DevOps here is a stand-in, also in Blood.

const DEMO_KEY = "blood-demo-on";
const RUNS_KEY = "blood-demo-runs";
const FIELDS = { project: ["name", "description", "members"], repo: ["project", "name", "template"] };

const $ = (id) => document.getElementById(id);
const emptyTab = () => ({ run: null, notice: null, busy: false, repos: [], view: null, touched: new Set() });
const state = { account: null, kind: "project", projects: [], project: emptyTab(), repo: emptyTab() };

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---------------------------------------------------------------- Blood

const VIEW = 0, TICKET = 1, PROJECTS = 2, REPOS = 3, START = 4, BUILD = 5, TIMELINE = 6, LOG = 7;
const REFUSED = 0xffffffff;
const compiled = WebAssembly.compileStreaming(fetch("portal.wasm"));
let instance = null;

/** One question to Blood, JSON in and JSON out. */
async function blood(op, question) {
  const module = await compiled;
  if (!instance) {
    const fresh = (await WebAssembly.instantiate(module, {})).exports;
    fresh.__wasm_call_ctors?.();
    instance ??= fresh;
  }
  const b = instance;
  try {
    const input = new TextEncoder().encode(JSON.stringify(question));
    const from = room(b, input.length);
    new Uint8Array(b.memory.buffer, from, input.length).set(input);
    try {
      for (let size = 65536; ; ) {
        const to = room(b, size);
        try {
          const length = b.portal_call(op, from, input.length, to, size) >>> 0;
          if (length === REFUSED) throw new ApiError(404, "ไม่พบ run นี้ในโหมดจำลอง");
          if (length <= size) return JSON.parse(new TextDecoder().decode(new Uint8Array(b.memory.buffer, to, length)));
          size = length;
        } finally {
          b.blood_free(to, size);
        }
      }
    } finally {
      b.blood_free(from, input.length);
    }
  } catch (e) {
    // After a trap the instance is no good: start the next question with a fresh one.
    if (e instanceof WebAssembly.RuntimeError) instance = null;
    throw e;
  }
}

function room(b, size) {
  const at = b.blood_alloc(size, 16) >>> 0;
  if (!at) throw new Error("หน่วยความจำไม่พอ");
  return at;
}

// ---------------------------------------------------------------- the stand-in for Azure DevOps

const runs = JSON.parse(sessionStorage.getItem(RUNS_KEY) ?? "[]");
const sim = (op, about = {}) => blood(op, { runs, now_ms: Date.now(), ...about });
const names = (list) => list.value.map((x) => x.name);
const listProjects = async () => names(await sim(PROJECTS)).sort((a, b) => a.localeCompare(b));
const listRepos = (project) => sim(REPOS, { project }).then(names);

async function start(kind, body) {
  const run = await sim(START, { kind, body });
  runs.push(run);
  sessionStorage.setItem(RUNS_KEY, JSON.stringify(runs));
  return run;
}

// ---------------------------------------------------------------- state to page

const readForm = (kind) => Object.fromEntries(FIELDS[kind].map((f) => [f, $(`${kind}-${f}`).value]));

function tabState(kind) {
  const { run, notice, busy, repos } = state[kind];
  return { kind, demo: true, connected: !!state.account, busy, notice, run, repos, values: readForm(kind), projects: state.projects };
}

let asked = 0;

/** Asks Blood for the view of `kind` and shows it, unless a newer one was asked for meanwhile. */
async function render(kind = state.kind) {
  const mine = ++asked;
  if (kind === state.kind) $("applyBtn").disabled = true;
  let view;
  try {
    view = await blood(VIEW, tabState(kind));
  } catch (e) {
    if (mine === asked) $("why").textContent = `เรียกโค้ด Blood ในหน้านี้ไม่ได้ (${e.message})`;
    return null;
  }
  state[kind].view = view;
  if (mine === asked && kind === state.kind) show(kind, view);
  return view;
}

function show(kind, view) {
  const { account } = state;
  $("connect").hidden = !!account;
  $("disconnect").hidden = !account;
  $("connState").textContent = account ? "โหมดจำลอง" : "ยังไม่ได้เริ่ม";
  $("connState").className = `badge${account ? " wait" : ""}`;
  for (const k of Object.keys(FIELDS)) {
    $(`tab-${k}`).setAttribute("aria-selected", String(k === kind));
    $(`tab-${k}`).tabIndex = k === kind ? 0 : -1;
    document.querySelector(`[data-form=${k}]`).hidden = k !== kind;
  }
  $("form").setAttribute("aria-labelledby", `tab-${kind}`);
  $("fields").disabled = view.active || state[kind].busy;
  $("repo-project").disabled = !account;
  $("planBtn").disabled = !view.can_plan;
  $("applyBtn").disabled = !view.can_apply;
  $("planBtn").classList.toggle("primary", !view.can_apply);
  $("applyBtn").classList.toggle("primary", view.can_apply);
  $("why").textContent = view.why;
  document.querySelector(`[data-form=${kind}] [data-address]`).textContent = view.address;
  $("runState").textContent = view.badge;
  $("runState").className = `badge ${view.tone}`;
  // Only on a change, so polling doesn't scroll the log back to the top. Blood escapes every value in it.
  if ($("run").dataset.html !== view.html) {
    $("run").innerHTML = view.html;
    $("run").dataset.html = view.html;
  }
  showProblems(kind, view.problems.filter((p) => state[kind].touched.has(p.field)));
}

function showProblems(kind, problems, focus = false) {
  for (const f of FIELDS[kind]) {
    const message = problems.find((p) => p.field === f)?.message ?? "";
    $(`${kind}-${f}-err`).textContent = message;
    $(`${kind}-${f}`).setAttribute("aria-invalid", String(!!message));
  }
  if (focus && problems[0]?.field) $(`${kind}-${problems[0].field}`).focus();
}

function setProjects(list) {
  state.projects = list;
  const select = $("repo-project");
  const chosen = select.value;
  select.replaceChildren(new Option("เลือก Project", ""), ...list.map((n) => new Option(n, n)));
  select.value = list.includes(chosen) ? chosen : "";
}

// ---------------------------------------------------------------- sending

async function submit(kind, apply) {
  const s = state[kind];
  const { account } = state;
  if (!account || s.busy) return;
  const order = async () => blood(TICKET, { tab: tabState(kind), apply });
  const refused = (ticket) => {
    if (!ticket.problems.length) return false;
    for (const p of ticket.problems) s.touched.add(p.field);
    showProblems(kind, ticket.problems, true);
    if (!ticket.problems[0].field) $("why").textContent = ticket.problems[0].message;
    return true;
  };
  try {
    const first = await order();
    if (refused(first)) return;
    if (apply && !(await confirmed(first.confirm))) return;
    if (state.account !== account) return;
    // Names taken since the page was opened.
    if (kind === "project") setProjects(await listProjects());
    else s.repos = await listRepos(readForm(kind).project);
    if (state.account !== account) return;
    const ticket = await order();
    if (refused(ticket)) return;

    s.busy = true;
    s.notice = null;
    render(kind);
    let run;
    try {
      run = await start(kind, ticket.body);
    } catch (e) {
      e.posted = true;
      throw e;
    }
    if (state.account !== account) return;
    s.busy = false;
    track(kind, run.id);
  } catch (e) {
    if (state.account !== account) return;
    s.busy = false;
    s.notice = { status: e.status ?? 0, message: e.message, posted: !!e.posted };
    render(kind);
  }
}

function confirmed(html) {
  const dialog = $("confirm");
  $("confirmBody").innerHTML = html;
  return new Promise((resolve) => {
    let yes = false;
    $("confirmYes").onclick = () => ((yes = true), dialog.close());
    $("confirmNo").onclick = () => dialog.close();
    dialog.onclose = () => resolve(yes);
    dialog.showModal();
  });
}

// ---------------------------------------------------------------- following a run

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Follows a run until Blood says it is over. Its id is in the address, so a reload picks it up again. */
async function track(kind, id) {
  const s = state[kind];
  const { account } = state;
  const run = (s.run = { id, missing: false, trouble: "", build: null, timeline: null, plan_log: null, apply_log: null });
  const mine = () => s.run === run && state.account === account;
  syncHash();
  let view = await render(kind);
  while (mine()) {
    try {
      const [build, timeline] = await Promise.all([sim(BUILD, { id }), sim(TIMELINE, { id })]);
      if (!mine()) return;
      Object.assign(run, { build, timeline: { records: timeline?.records ?? [] }, trouble: "" });
      view = await render(kind);
      for (const { mode, id: log } of view?.logs ?? []) {
        run[`${mode}_log`] = (await sim(LOG, { id, log })).value;
        if (!mine()) return;
      }
      if (view?.logs.length) view = await render(kind);
      if (view?.fill) {
        for (const f of FIELDS[kind]) $(`${kind}-${f}`).value = f === "members" ? view.fill[f].split(",").join("\n") : view.fill[f];
        view = await render(kind);
      }
      if (view && !view.active) {
        if (kind === "project" && !run.missing) setProjects(await listProjects());
        return;
      }
    } catch (e) {
      if (!mine()) return;
      if (e.status === 404) {
        run.missing = true;
        render(kind);
        return;
      }
      run.trouble = e.message;
      view = await render(kind);
    }
    await sleep(view?.poll_ms ?? 5000);
  }
}

const syncHash = () => {
  const { run } = state[state.kind];
  history.replaceState(null, "", `#${state.kind}${run ? `/${run.id}` : ""}`);
};

// ---------------------------------------------------------------- entering and leaving

async function connect() {
  $("connectErr").textContent = "";
  $("demoBtn").disabled = true;
  try {
    const projects = await listProjects();
    state.account = {};
    setProjects(projects);
    sessionStorage.setItem(DEMO_KEY, "1");
    const [, kind, id] = /^#(project|repo)\/(\d+)$/.exec(location.hash) ?? [];
    if (kind) track(kind, Number(id));
    else render();
  } catch (e) {
    $("connectErr").textContent = `เปิดโหมดจำลองไม่ได้ (${e.message})`;
  } finally {
    $("demoBtn").disabled = false;
  }
}

function disconnect() {
  state.account = null;
  sessionStorage.removeItem(DEMO_KEY);
  sessionStorage.removeItem(RUNS_KEY);
  runs.length = 0;
  if ($("confirm").open) $("confirm").close();
  state.project = emptyTab();
  state.repo = emptyTab();
  $("form").reset();
  setProjects([]);
  syncHash();
  render();
}

// ---------------------------------------------------------------- start

// The page arrives dark; a person's own choice is remembered in this browser.
const THEME_KEY = "blood-demo-theme";
function setTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  $("theme").setAttribute("aria-pressed", String(dark));
}
setTheme(localStorage.getItem(THEME_KEY) !== "light");
$("theme").addEventListener("click", () => {
  const dark = !document.documentElement.classList.contains("dark");
  setTheme(dark);
  localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
});
$("help").addEventListener("click", () => $("guide").showModal());
$("closeGuide").addEventListener("click", () => $("guide").close());
$("connectForm").addEventListener("submit", (e) => (e.preventDefault(), connect()));
$("disconnect").addEventListener("click", () => disconnect());
$("form").addEventListener("submit", (e) => (e.preventDefault(), submit(state.kind, false)));
$("applyBtn").addEventListener("click", () => submit(state.kind, true));

let typing;
$("form").addEventListener("input", (e) => {
  const { kind } = state;
  const field = e.target.id.slice(kind.length + 1);
  // Let people finish typing an address before showing a member error.
  if (field !== "members") state[kind].touched.add(field);
  // The plan on screen may no longer match: nothing can be created until Blood has compared them.
  $("applyBtn").disabled = true;
  clearTimeout(typing);
  typing = setTimeout(() => render(kind), 120);
});
$("project-members").addEventListener("blur", () => {
  state.project.touched.add("members");
  render("project");
});
$("repo-project").addEventListener("change", async (e) => {
  const { account } = state;
  if (!account || !e.target.value) return;
  const project = e.target.value;
  const repos = await listRepos(project);
  if (state.account !== account || $("repo-project").value !== project) return;
  state.repo.repos = repos;
  render("repo");
});

const tabs = [...document.querySelectorAll("[role=tab]")];
for (const tab of tabs) {
  tab.addEventListener("click", () => {
    state.kind = tab.dataset.kind;
    syncHash();
    render();
  });
  tab.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const next = e.key === "Home" ? tabs[0] : e.key === "End" ? tabs.at(-1) : tabs.find((t) => t !== tab);
    next.focus();
    next.click();
  });
}

state.kind = /^#repo\b/.test(location.hash) ? "repo" : "project";
render();
if (sessionStorage.getItem(DEMO_KEY)) connect();
