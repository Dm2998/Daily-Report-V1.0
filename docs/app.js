
"use strict";

// ========================================
// 1. MACHINE INVENTORY
// ========================================

const $ = id => document.getElementById(id);

const INVENTORY = [

  ["Emergency 1 — Snack", [2]],

  ["Emergency 1 — Sandwich", [18]],

  ["Emergency 2 — Hot drinks", [1]],

  ["Emergency 2 — Select", [5]],

  ["Select machines",
    [7, 9, 17, 22, 23, 24, 26, 27, 28]],

  ["Coins machines",
    [4, 8, 10, 12, 13, 14, 15]],

  ["No-coins machines",
    [29, 30, 31, 32, 33, 34, 35]],

  ["Floor 1 — Sandwich", [36]]
];

// ========================================
// 2. COMPLETE PRODUCT CATALOGUE
// ========================================

const SYSCO = {

  "Cans": [

    "Coke Original",
    "Coke Diet",
    "Coke Zero",
    "7UP",
    "San Pellegrino Lemon",
    "San Pellegrino Orange",
    "Red Bull"

  ],

  "Bottles": [

    "Coke Original",
    "Coke Diet",
    "7UP",
    "Lucozade",
    "River Rock Water",
    "Vit Hit"

  ],

  "Chocolates": [

    "Boost",
    "Bounty",
    "Twirl",
    "Dairy Milk",
    "Twix",
    "Bueno",
    "Kit Kat",
    "Yorkie",
    "Galaxy (Standard)",
    "Galaxy (Caramel)",
    "Maltesers",
    "Lion",
    "Fruit Pastilles",
    "Trebor",
    "Polo",
    "Fulfil (Peanut)",
    "Fulfil (Caramel)"

  ],

  "Crisps": [

    "Tayto Cheese & Onion",
    "Hunky Dory Cheese & Onion",
    "Hunky Dory Sour Cream & Onion",
    "O'Donnells Cheese & Onion",
    "O'Donnells Sea Salt",
    "O'Donnells Salt & Vinegar",
    "Proper Chips Sour Cream & Chive"

  ]

};

const MACHINES = INVENTORY.flatMap(

  ([group, ids]) => ids.map(id => ({ id, group }))

);

const ids = MACHINES.map(m => m.id);

// ========================================
// 3. DATABASE CONFIGURATION
// ========================================

const KEY = "daily-vending-v1:" +

  location.pathname
    .replace(/index\.html$/, "")
    .replace(/\/$/, "");

const today = () => {

  const d = new Date();

  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");

};

const validDate = d =>
  typeof d === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  !isNaN(Date.parse(d));

const emptyDay = () => ({

  location: "",
  operator: "",
  machines: {}

});

const blank = () => ({

  version: 1,
  rev: 0,
  days: {},
  tasks: [],
  selected: today()

});

const valid = s =>

  s &&
  s.version === 1 &&
  Number.isSafeInteger(s.rev) &&
  s.rev >= 0 &&
  s.days &&
  typeof s.days === "object" &&
  !Array.isArray(s.days) &&
  Array.isArray(s.tasks);

let state = blank();

let db = null;

let queue = Promise.resolve();

let current = "machines";

let machine = 18;

let cat = "Cans";

let pdfBlob = null;

let pdfUrl = null;

let packUrl = null;

// ========================================
// 4. VALIDATE RESTORED DATA
// ========================================

function normalize(raw) {

  let out = blank();

  out.rev = raw.rev;

  out.selected =
    validDate(raw.selected) ? raw.selected : today();

  for (const [date, day] of Object.entries(raw.days)) {

    if (
      !validDate(date) ||
      !day ||
      typeof day !== "object"
    ) continue;

    let d = emptyDay();

    for (const k of ["location", "operator"]) {

      if (typeof day[k] === "string") {

        d[k] = day[k].slice(0, 160);
      }
    }

    for (const id of ids) {

      const r = day.machines?.[id];

      if (!r) continue;

      d.machines[id] = {

        temp:
          typeof r.temp === "string" &&
          r.temp !== "" &&
          Number.isFinite(Number(r.temp))
            ? r.temp.slice(0, 12)
            : "",

        na: r.na === true,

        glass: r.glass === true,

        done: r.done === true,

        notes:
          typeof r.notes === "string"
            ? r.notes.slice(0, 2000)
            : ""

      };
    }

    out.days[date] = d;
  }

  const keys = new Set();

  for (const t of raw.tasks) {

    if (
      !t ||
      typeof t.key !== "string" ||
      keys.has(t.key) ||
      !ids.includes(t.id) ||
      !Object.hasOwn(SYSCO, t.category) ||
      !SYSCO[t.category].includes(t.product) ||
      !validDate(t.created) ||
      !["pending", "refilled", "cancelled"]
        .includes(t.status)
    ) continue;

    keys.add(t.key);

    out.tasks.push({

      key: t.key,
      id: t.id,
      category: t.category,
      product: t.product,

      qty:
        Number.isSafeInteger(t.qty) &&
        t.qty > 0 &&
        t.qty <= 9999
          ? t.qty
          : null,

      status: t.status,
      created: t.created,

      finished:
        validDate(t.finished) ? t.finished : null

    });
  }

  return out;
}

// ========================================
// 5. DAILY INSPECTION RECORDS
// ========================================

function day() {

  return state.days[state.selected] ??= emptyDay();
}

function row(id) {

  return day().machines[id] ??= {

    temp: "",
    na: false,
    glass: false,
    done: false,
    notes: ""

  };
}

// ========================================
// 6. RESTOCK REMINDERS
// ========================================

function findPending(id, c, p) {

  return state.tasks.find(t =>

    t.id === id &&
    t.category === c &&
    t.product === p &&
    t.status === "pending"

  );
}

function active() {

  return state.tasks.filter(t => t.status === "pending");
}

function addTask(id, c, p) {

  // Prevent duplicate pending reminders.

  if (findPending(id, c, p)) return;

  state.tasks.push({

    key:
      globalThis.crypto?.randomUUID?.() ||
      Date.now() + "-" + Math.random(),

    id,
    category: c,
    product: p,

    qty: null,

    status: "pending",

    created: state.selected,

    finished: null

  });
}

function endTask(key, status) {

  let t = state.tasks.find(t =>

    t.key === key &&
    t.status === "pending"

  );

  if (t) {

    t.status = status;
    t.finished = state.selected;
  }
}

// ========================================
// 7. LOCAL STORAGE
// ========================================

function readLocal() {

  try {

    const s = JSON.parse(
      localStorage.getItem(KEY) || "null"
    );

    return valid(s) ? s : null;

  } catch {

    return null;
  }
}

// ========================================
// 8. INDEXEDDB DATABASE
// ========================================

function openDB() {

  return new Promise(resolve => {

    let settled = false;

    const finish = value => {

      if (settled) {

        value?.close();

        return;
      }

      settled = true;

      resolve(value);
    };

    const timer = setTimeout(
      () => finish(null),
      2500
    );

    try {

      const request = indexedDB.open(
        "daily-vending-report",
        1
      );

      request.onupgradeneeded = () => {

        request.result.createObjectStore("records");
      };

      request.onsuccess = () => {

        clearTimeout(timer);

        finish(request.result);
      };

      request.onerror = request.onblocked = () => {

        clearTimeout(timer);

        finish(null);
      };

    } catch {

      clearTimeout(timer);

      finish(null);
    }
  });
}

function readDB() {

  return new Promise(resolve => {

    if (!db) return resolve(null);

    try {

      const request = db

        .transaction("records")

        .objectStore("records")

        .get(KEY);

      request.onsuccess = () => {

        resolve(

          valid(request.result)
            ? request.result
            : null

        );
      };

      request.onerror = () => resolve(null);

    } catch {

      resolve(null);
    }
  });
}

function writeDB(saved) {

  return new Promise(resolve => {

    if (!db) return resolve(false);

    try {

      const tx = db.transaction(
        "records",
        "readwrite"
      );

      const store = tx.objectStore("records");

      const request = store.get(KEY);

      let accepted = false;

      request.onsuccess = () => {

        if (
          !valid(request.result) ||
          request.result.rev <= saved.rev
        ) {

          store.put(saved, KEY);

          accepted = true;
        }
      };

      tx.oncomplete = () => resolve(accepted);

      tx.onabort =
      tx.onerror = () => resolve(false);

    } catch {

      resolve(false);
    }
  });
}

// ========================================
// 9. AUTOMATIC SAVE
// ========================================

function save() {

  state.rev = Math.max(Date.now(), state.rev + 1);

  const snapshot = JSON.parse(JSON.stringify(state));

  let local = false;

  try {

    const prior = readLocal();

    if (!prior || prior.rev <= snapshot.rev) {

      localStorage.setItem(
        KEY,
        JSON.stringify(snapshot)
      );

      local = true;
    }

  } catch {}

  $("saved").textContent =
    local ? "Saved on this device" : "Saving…";

  queue = queue.catch(() => {}).then(async () => {

    let indexed = await writeDB(snapshot);

    if (state.rev === snapshot.rev) {

      $("saved").textContent =

        local && indexed
          ? "Saved · 2 local copies"

          : local
            ? "Saved · localStorage"

            : indexed
              ? "Saved · IndexedDB"

              : "Not saved — back up";
    }
  });

  return queue;
}

function invalidate() {

  if (pdfUrl) URL.revokeObjectURL(pdfUrl);

  pdfUrl = null;
  pdfBlob = null;

  if (packUrl) URL.revokeObjectURL(packUrl);

  packUrl = null;

  $("pdfActions").hidden = true;
  $("packLinks").hidden = true;
}

function changed() {

  invalidate();
  stats();
  save();
}

// ========================================
// 10. DASHBOARD CALCULATIONS
// ========================================

function stats() {

  const d = day();

  const records = Object.values(d.machines);

  const pending = active();

  $("inspected").textContent =
    records.filter(r => r.done).length + " / 28";

  $("cleaned").textContent =
    records.filter(r => r.glass).length + " / 28";

  $("pending").textContent = pending.length;

  $("footCount").textContent = pending.length;

  $("issues").textContent =
    records.filter(r => r.notes.trim()).length;
}

// ========================================
// 11. HTML ELEMENT HELPERS
// ========================================

function el(tag, cls, text) {

  let element = document.createElement(tag);

  if (cls) element.className = cls;

  if (text !== undefined) {

    element.textContent = text;
  }

  return element;
}

function button(text, cls, fn) {

  let b = el("button", cls, text);

  b.onclick = fn;

  return b;
}

function textField(label, value, fn, opts = {}) {

  let l = el("label", "field", label);

  let input = el(
    opts.multiline ? "textarea" : "input"
  );

  if (!opts.multiline) {

    input.type = opts.type || "text";

    if (opts.step) input.step = opts.step;
  }

  input.value = value || "";

  input.placeholder = opts.placeholder || "";

  input.maxLength = opts.multiline ? 2000 : 12;

  input.disabled = !!opts.disabled;

  input.oninput = () => fn(input.value);

  l.append(input);

  return l;
}

function check(label, value, fn) {

  let l = el("label", "check");

  let input = el("input");

  input.type = "checkbox";

  input.checked = !!value;

  input.onchange = () => fn(input.checked);

  l.append(input, el("span", "", label));

  return l;
}

// ========================================
// 12. NAVIGATION
// ========================================

function syncMeta() {

  $("date").value = state.selected;
  $("location").value = day().location;
  $("operator").value = day().operator;

  stats();
}

function view(v) {

  current = v;

  for (const name of [
    "machines",
    "inspection",
    "restock",
    "report",
    "history"
  ]) {

    $(name + "View").hidden = name !== v;
  }

  document.querySelectorAll("[data-view]")
    .forEach(b => {

      b.classList.toggle(

        "active",

        b.dataset.view ===
          (v === "inspection" ? "machines" : v)

      );
    });

  if (v === "machines") renderMachines();

  if (v === "inspection") renderInspection();

  if (v === "restock") renderRestock();

  if (v === "report") renderReport();

  if (v === "history") renderHistory();

  window.scrollTo(0, 0);
}

// ========================================
// 13. DISPLAY ALL 28 MACHINES
// ========================================

function renderMachines() {

  const root = $("machineList");

  const q = $("filter").value.trim().toLowerCase();

  root.replaceChildren();

  for (const [group, list] of INVENTORY) {

    const visible = list.filter(id =>

      !q ||
      String(id).includes(q) ||
      group.toLowerCase().includes(q)

    );

    if (!visible.length) continue;

    root.append(el("h3", "category", group));

    let grid = el("div", "machine-list");

    for (const id of visible) {

      let r = day().machines[id] || {};

      let pending = active()
        .filter(t => t.id === id).length;

      let m = el("div", "machine");

      let info = el("div");

      info.append(

        el("div", "id", "ID " + id),

        el(
          "small",
          "",

          (r.done ? "Inspected" : "Pending") +

          " · " +

          (
            r.na
              ? "Temperature N/A"
              : r.temp
                ? r.temp + " °C"
                : "No reading"
          ) +

          (pending ? " · " + pending + " to refill" : "")

        )
      );

      m.append(

        info,

        button(

          r.done ? "Review" : "Inspect",

          r.done ? "secondary" : "primary",

          () => {

            machine = id;
            cat = "Cans";

            view("inspection");
          }
        )
      );

      grid.append(m);
    }

    root.append(grid);
  }

  if (!root.children.length) {

    root.append(
      el("div", "empty", "No matching machines.")
    );
  }
}

// ========================================
// 14. MACHINE INSPECTION
// ========================================

function renderInspection() {

  const root = $("inspection");

  const r = row(machine);

  const group = MACHINES
    .find(x => x.id === machine).group;

  root.replaceChildren();

  const heading = el("div", "section-head");

  const title = el("div");

  title.append(

    el("h2", "", "Machine ID " + machine),

    el("span", "muted", group)

  );

  heading.append(

    title,

    el(

      "span",

      "status-pill " + (r.done ? "good" : "warn"),

      r.done ? "Inspected" : "Pending"

    )
  );

  root.append(heading);

  const grid = el("div", "inspection-grid");

  const temperature = textField(

    "Temperature (°C)",

    r.temp,

    value => {

      r.temp = value;

      changed();
    },

    {
      type: "number",
      step: "0.1",
      placeholder: "Enter reading",
      disabled: r.na
    }

  );

  const column = el("div");

  column.append(

    temperature,

    check("Not applicable", r.na, value => {

      r.na = value;

      if (value) r.temp = "";

      changed();
      renderInspection();
    })

  );

  grid.append(

    column,

    check("Glass cleaned", r.glass, value => {

      r.glass = value;

      changed();
    })

  );

  root.append(

    grid,

    el("hr", "divider"),

    textField(

      "Issues / maintenance notes",

      r.notes,

      value => {

        r.notes = value;

        changed();
      },

      {
        multiline: true,
        placeholder: "Describe faults or observations…"
      }

    ),

    check("Inspection completed", r.done, value => {

      r.done = value;

      changed();
      renderInspection();
    })

  );

  renderProducts();
}

// ========================================
// 15. PRODUCT CHECKLIST
// ========================================

function renderProducts() {

  $("machinePending").textContent =

    active().filter(t => t.id === machine).length +

    " pending";

  let tabs = $("productTabs");

  tabs.replaceChildren();

  for (const c of Object.keys(SYSCO)) {

    tabs.append(

      button(

        c,

        c === cat ? "active" : "",

        () => {

          cat = c;

          renderProducts();
        }
      )
    );
  }

  let root = $("productList");

  root.replaceChildren();

  for (const product of SYSCO[cat]) {

    let task = findPending(machine, cat, product);

    let line = el("div", "product");

    line.append(

      check(

        product,

        !!task,

        value => {

          if (value) {

            addTask(machine, cat, product);

          } else if (

            task &&
            confirm("Remove this pending restock reminder?")

          ) {

            endTask(task.key, "cancelled");
          }

          changed();

          renderProducts();
        }
      )
    );

    if (task) {

      let qty = el("input", "qty");

      qty.type = "number";
      qty.min = "1";
      qty.max = "9999";
      qty.step = "1";

      qty.placeholder = "Qty";

      qty.value = task.qty ?? "";

      qty.setAttribute(
        "aria-label",
        product + " quantity"
      );

      qty.oninput = () => {

        let number = Number(qty.value);

        task.qty =

          Number.isInteger(number) &&
          number >= 1 &&
          number <= 9999

            ? number

            : null;

        changed();
      };

      line.append(qty);
    }

    root.append(line);
  }
}

// ========================================
// 16. PACKING LIST CALCULATIONS
// ========================================

function packingData(tasks = active()) {

  const map = new Map();

  for (const task of tasks) {

    let key = task.category + " | " + task.product;

    let item = map.get(key) || {

      category: task.category,

      product: task.product,

      qty: 0,

      unknown: 0,

      ids: new Set()

    };

    if (task.qty) {

      item.qty += task.qty;

    } else {

      item.unknown++;
    }

    item.ids.add(task.id);

    map.set(key, item);
  }

  return [...map.values()].sort((a, b) =>

    Object.keys(SYSCO).indexOf(a.category) -

    Object.keys(SYSCO).indexOf(b.category) ||

    a.product.localeCompare(b.product)

  );
}

function packingLines() {

  const products = packingData();

  return [

    "SYSCO PACKING LIST",

    "As of " + state.selected,

    "Pending product reminders: " + active().length,

    "",

    ...products.map(item =>

      item.category +

      " | " +

      item.product +

      " | " +

      (
        item.qty
          ? item.qty + " units"
          : "No quantity entered"
      ) +

      (
        item.unknown
          ? " | " + item.unknown + " machine(s) qty unknown"
          : ""
      ) +

      " | ID " + [...item.ids].join(", ")

    ),

    ...(!products.length ? ["No pending restocks."] : [])

  ];
}

// ========================================
// 17. DISPLAY RESTOCK QUEUE
// ========================================

function renderRestock() {

  let pending = active();

  let root = $("queue");

  root.replaceChildren();

  $("queueCount").textContent =
    pending.length + " pending";

  for (const task of pending) {

    const card = el("div", "task pending");

    const info = el("div");

    info.append(

      el("strong", "", task.product),

      el(

        "div",

        "context",

        "ID " + task.id +

        " · " + task.category +

        " · " +

        (task.qty ? task.qty + " units" : "Qty unknown")

      ),

      el("div", "context", "Added " + task.created)

    );

    card.append(

      info,

      button("Mark refilled", "green", () => {

        endTask(task.key, "refilled");

        changed();

        renderRestock();
      })

    );

    root.append(card);
  }

  if (!pending.length) {

    root.append(
      el("div", "empty", "No pending restocks.")
    );
  }

  const packing = $("packing");

  packing.replaceChildren();

  for (const item of packingData()) {

    let r = el("div", "packing-row");

    r.append(

      el("div", "", item.category + " · " + item.product),

      el(

        "strong",

        "",

        (item.qty ? item.qty + " units" : "—") +

        (item.unknown ? " + " + item.unknown + " unknown" : "")

      )
    );

    packing.append(r);
  }

  if (!pending.length) {

    packing.append(
      el("div", "empty", "Nothing to pack.")
    );
  }

  const completed = $("completed");

  completed.replaceChildren();

  for (const task of state.tasks.filter(x =>

    x.status === "refilled" &&
    x.finished === state.selected

  )) {

    const r = el("div", "packing-row");

    r.append(

      el("span", "", "ID " + task.id + " · " + task.product),

      el("span", "status-pill good", "Refilled")

    );

    completed.append(r);
  }

  if (!completed.children.length) {

    completed.append(

      el("div", "empty", "No refills recorded for this date.")

    );
  }
}

// ========================================
// 18. GENERATE DAILY REPORT
// ========================================

function reportLines() {

  const d = day();

  const lines = [

    "DAILY VENDING REPORT",

    "Date: " + state.selected,

    "Location: " + (d.location || "Not entered"),

    "Operator: " + (d.operator || "Not entered"),

    "Inspected: " +

    Object.values(d.machines)
      .filter(r => r.done).length + "/28",

    "Glass cleaned: " +

    Object.values(d.machines)
      .filter(r => r.glass).length + "/28",

    ""

  ];

  for (const [group, list] of INVENTORY) {

    lines.push(group.toUpperCase());

    for (const id of list) {

      let r = d.machines[id] || {};

      lines.push(

        "ID " + id +

        " | " +

        (r.done ? "Inspected" : "Pending") +

        " | Temperature: " +

        (
          r.na
            ? "N/A"
            : r.temp
              ? r.temp + " °C"
              : "Not recorded"
        ) +

        " | Glass: " +

        (r.glass ? "Cleaned" : "Not marked")

      );

      if (r.notes) {

        lines.push("  Notes: " + r.notes);
      }
    }

    lines.push("");
  }

  lines.push("RESTOCK ACTIVITY ON " + state.selected);

  const activity = state.tasks.filter(t =>

    t.created === state.selected ||

    t.finished === state.selected

  );

  for (const task of activity) {

    const action = [

      ...(task.created === state.selected
        ? ["Added"] : []),

      ...(task.finished === state.selected
        ? [task.status] : [])

    ].join(" / ");

    lines.push(

      "ID " + task.id +

      " | " + task.category +

      " | " + task.product +

      " | " + (task.qty ?? "Qty unknown") +

      " | " + action

    );
  }

  if (!activity.length) {

    lines.push("None recorded.");
  }

  lines.push(

    "",

    "CURRENT OUTSTANDING RESTOCK QUEUE (all dates)",

    ...packingLines().slice(4)

  );

  return lines;
}

function renderReport() {

  $("reportText").textContent = reportLines().join("\n");
}

// ========================================
// 19. INSPECTION HISTORY
// ========================================

function renderHistory() {

  const root = $("history");

  root.replaceChildren();

  for (const date of Object.keys(state.days).sort().reverse()) {

    let d = state.days[date];

    let record = el("div", "task");

    let info = el("div");

    info.append(

      el("strong", "", date),

      el(

        "div",

        "context",

        Object.values(d.machines)
          .filter(x => x.done).length +

        "/28 inspected" +

        (d.location ? " · " + d.location : "")

      )
    );

    record.append(

      info,

      button(

        date === state.selected ? "Current" : "Open",

        date === state.selected ? "secondary" : "primary",

        () => {

          selectDate(date);

          view("machines");
        }
      )
    );

    root.append(record);
  }
}

function selectDate(date) {

  if (!validDate(date)) return;

  state.selected = date;

  day();

  syncMeta();

  changed();

  if (current === "inspection") renderInspection();

  else if (current === "machines") renderMachines();

  else if (current === "restock") renderRestock();

  else if (current === "report") renderReport();

  else renderHistory();
}

// ========================================
// 20. COPY REPORT TO CLIPBOARD
// ========================================

async function copy(text, id) {

  try {

    await navigator.clipboard.writeText(text);

    $(id).textContent = "Copied.";

    return;

  } catch {}

  let textarea = el("textarea");

  textarea.value = text;

  document.body.append(textarea);

  textarea.select();

  try {

    const ok = document.execCommand("copy");

    $(id).textContent = ok

      ? "Copied."

      : "Copy unavailable. Select the report manually.";

  } catch {

    $(id).textContent =
      "Copy unavailable. Select the report manually.";
  }

  textarea.remove();
}

// ========================================
// 21. PDF GENERATOR
// NO EXTERNAL LIBRARIES
// ========================================

function makePDF(lines) {

  const clean = text => String(text)

    .replace(/€/g, "EUR ")

    .replace(/°C/g, "deg C")

    .replace(/[—–]/g, "-")

    .replace(/[^\x20-\x7e\n]/g, character => {

      const normalized = character

        .normalize("NFD")

        .replace(/[\u0300-\u036f]/g, "");

      return /^[\x20-\x7e]$/.test(normalized)

        ? normalized

        : "?";
    });

  const wrap = text => {

    const result = [];

    for (const line of clean(text).split("\n")) {

      let remaining = line;

      while (remaining.length > 88) {

        let position = remaining.lastIndexOf(" ", 88);

        if (position < 1) position = 88;

        result.push(remaining.slice(0, position));

        remaining = remaining.slice(position).trimStart();
      }

      result.push(remaining);
    }

    return result;
  };

  const all = lines.flatMap(wrap);

  const pages = [];

  for (let i = 0; i < all.length; i += 48) {

    pages.push(all.slice(i, i + 48));
  }

  const objects = [

    "",

    "<< /Type /Catalog /Pages 2 0 R >>",

    "",

    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>"

  ];

  const kids = [];

  const escape = text =>
    text.replace(/([\\()])/g, "\\$1");

  for (let i = 0; i < pages.length; i++) {

    const page = objects.length;

    const content = page + 1;

    kids.push(page + " 0 R");

    const commands =

      "BT /F1 9.5 Tf 14 TL 44 788 Td " +

      pages[i].map((line, index) =>

        (index ? "T* " : "") +

        "(" + escape(line) + ") Tj"

      ).join("\n") +

      "\nET\n" +

      "BT /F1 9 Tf 44 25 Td " +

      "(Page " + (i + 1) + " of " +

      pages.length + ") Tj ET\n";

    objects.push(

      "<< /Type /Page /Parent 2 0 R " +

      "/MediaBox [0 0 595 842] " +

      "/Resources << /Font << /F1 3 0 R >> >> " +

      "/Contents " + content + " 0 R >>",

      "<< /Length " + commands.length + " >>\n" +

      "stream\n" + commands + "endstream"

    );
  }

  objects[2] =

    "<< /Type /Pages /Count " + pages.length +

    " /Kids [" + kids.join(" ") + "] >>";

  let pdf = "%PDF-1.4\n";

  const offsets = [0];

  for (let i = 1; i < objects.length; i++) {

    offsets[i] = pdf.length;

    pdf += i + " 0 obj\n" +

      objects[i] +

      "\nendobj\n";
  }

  const position = pdf.length;

  pdf +=

    "xref\n0 " + objects.length +

    "\n0000000000 65535 f \n" +

    offsets.slice(1).map(offset =>

      String(offset).padStart(10, "0") +

      " 00000 n \n"

    ).join("") +

    "trailer\n<< /Size " + objects.length +

    " /Root 1 0 R >>\nstartxref\n" +

    position + "\n%%EOF\n";

  return new Blob(

    [pdf],

    { type: "application/pdf" }

  );
}

// ========================================
// 22. DOWNLOAD DAILY PDF
// ========================================

function pdfFilename(prefix) {

  return prefix + "_" + state.selected + ".pdf";
}

function prepare() {

  if (pdfUrl) URL.revokeObjectURL(pdfUrl);

  pdfBlob = makePDF(reportLines());

  pdfUrl = URL.createObjectURL(pdfBlob);

  $("download").href = pdfUrl;

  $("download").download =
    pdfFilename("Daily_Vending_Report");

  $("openPdf").href = pdfUrl;

  $("pdfActions").hidden = false;

  $("reportMessage").textContent =
    "PDF ready. Download, open or share.";
}

// ========================================
// 23. DOWNLOAD PACKING PDF
// ========================================

function preparePacking() {

  if (packUrl) URL.revokeObjectURL(packUrl);

  packUrl = URL.createObjectURL(

    makePDF(packingLines())

  );

  $("packDownload").href = packUrl;

  $("packDownload").download =
    pdfFilename("Sysco_Packing_List");

  $("packOpen").href = packUrl;

  $("packLinks").hidden = false;
}

// ========================================
// 24. DATABASE BACKUP
// ========================================

function backup() {

  let a = el("a");

  const blob = new Blob(

    [JSON.stringify({

      format: "daily-vending-backup",

      data: state

    }, null, 2)],

    { type: "application/json" }

  );

  const url = URL.createObjectURL(blob);

  a.href = url;

  a.download =
    "Daily_Vending_Backup_" + today() + ".json";

  document.body.append(a);

  a.click();

  a.remove();

  setTimeout(
    () => URL.revokeObjectURL(url),
    60000
  );
}

// ========================================
// 25. APPLICATION BUTTONS
// ========================================

function bind() {

  document.querySelectorAll("[data-view]")
    .forEach(b => {

      b.onclick = () => view(b.dataset.view);
    });

  $("back").onclick = () => view("machines");

  $("filter").oninput = renderMachines;

  $("date").onchange = () =>

    selectDate($("date").value);

  for (const key of ["location", "operator"]) {

    $(key).oninput = () => {

      day()[key] = $(key).value;

      changed();

      if (current === "report") renderReport();
    };
  }

  $("finishInspection").onclick = () => {

    save();

    view("machines");
  };

  $("footMachines").onclick = () => view("machines");

  $("footRestock").onclick = () => view("restock");

  $("footReport").onclick = () => view("report");

  $("preparePDF").onclick = prepare;

  $("packPDF").onclick = preparePacking;

  $("copyReport").onclick = () =>

    copy(
      reportLines().join("\n"),
      "reportMessage"
    );

  $("copyPacking").onclick = () =>

    copy(
      packingLines().join("\n"),
      "packMsg"
    );

  $("print").onclick = () => {

    renderReport();

    window.print();
  };

  // MOBILE PDF SHARING

  $("sharePdf").onclick = async () => {

    if (!pdfBlob) return;

    try {

      const file = new File(

        [pdfBlob],

        pdfFilename("Daily_Vending_Report"),

        { type: "application/pdf" }

      );

      if (

        navigator.share &&

        (
          !navigator.canShare ||
          navigator.canShare({ files: [file] })
        )

      ) {

        await navigator.share({

          files: [file],

          title: "Daily Vending Report"

        });

        return;
      }

    } catch (error) {

      if (error.name === "AbortError") return;
    }

    $("reportMessage").textContent =
      "Sharing unavailable. Use Download or Open PDF.";
  };

  // BACKUP

  $("backup").onclick = backup;

  // RESTORE DATABASE

  $("restore").onchange = async event => {

    try {

      const file = event.target.files[0];

      if (!file) return;

      const data = JSON.parse(await file.text());

      if (

        data.format !== "daily-vending-backup" ||

        !valid(data.data)

      ) {

        throw Error("Invalid backup file");
      }

      if (!confirm(

        "Replace all locally saved inspection and restock records with this backup?"

      )) return;

      const revision = state.rev;

      state = normalize(data.data);

      state.rev = Math.max(state.rev, revision);

      syncMeta();

      changed();

      renderHistory();

      $("storageMessage").textContent = "Backup restored.";

    } catch (error) {

      $("storageMessage").textContent =
        "Restore failed: " + error.message;

    } finally {

      event.target.value = "";
    }
  };

  // REQUEST PERSISTENT STORAGE

  $("protect").onclick = async () => {

    try {

      const granted = await navigator.storage.persist();

      $("storageMessage").textContent = granted

        ? "Persistent storage granted. Keep a backup."

        : "Persistence was not granted. Keep a backup.";

    } catch {

      $("storageMessage").textContent =
        "Not supported. Keep a backup.";
    }
  };

  // OPEN CURRENT DAY

  $("newDay").onclick = () => {

    selectDate(today());

    view("machines");
  };

  // RESET SELECTED DAY

  $("resetDay").onclick = () => {

    if (confirm(

      "Clear inspection results for " +

      state.selected +

      "? Restock reminders and other days will be kept."

    )) {

      state.days[state.selected] = emptyDay();

      syncMeta();

      changed();

      renderHistory();

      $("storageMessage").textContent =
        "Selected day reset. Restock tasks kept.";
    }
  };
}

// ========================================
// 26. START THE APPLICATION
// ========================================

async function init() {

  const local = readLocal();

  db = await openDB();

  const indexed = await readDB();

  const best = [local, indexed]

    .filter(Boolean)

    .sort((a, b) => b.rev - a.rev)[0];

  if (best) {

    state = normalize(best);
  }

  state.selected = today();

  day();

  syncMeta();

  bind();

  view("machines");

  save();
}

if (!globalThis.DAILY_TEST) init();
