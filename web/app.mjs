import {
  indexRows,
  isCalendarDate,
  linkedNumber,
  linkedAccount,
  bankURL,
  matchReason,
  statusEvidence,
  linkedComparison,
  comparisonLink,
  search,
} from "./model.mjs?v=4";

const $ = (id) => document.getElementById(id);
let all = [],
  hits = [],
  page = 0,
  settings,
  snapshot,
  current = "";
let summary = "";
const num = (n) => n.toLocaleString("en-CA");

function el(tag, text = "", cls = "") {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (cls) item.className = cls;
  return item;
}
function link(text, href) {
  const a = el("a", text);
  a.href = href;
  return a;
}
const meaning = {
  Registered:
    "FINTRAC lists this registration as active in the saved file. Check the official register for changes.",
  Ceased:
    "The business reported that it stopped offering the covered services. Check for other numbers under the same legal name.",
  Expired:
    "This registration expired. Check for a separate registration under the same name.",
  Revoked:
    "FINTRAC revoked this registration. See the official register for the published status.",
};
function context(card, row) {
  const name = row.legal.trim().toUpperCase();
  const related = name
    ? all.filter(
        (r) =>
          r.authority === row.authority &&
          r.number !== row.number &&
          r.legal.trim().toUpperCase() === name,
      )
    : [];
  const paypal = name === "PAYPAL CANADA CO.";
  card.append(
    el("p", meaning[row.status] || "Read the status in the official register."),
  );
  if (paypal) {
    card.append(
      el(
        "p",
        "PayPal Canada Co. is the company named in the Canadian account agreement. This number identifies a registration. It cannot tell you which bank or processor delivered a particular withdrawal.",
      ),
    );
  }
  if (related.length) {
    const box = el("div", "", "related");
    box.append(el("strong", "Other records with this legal name"));
    const list = el("ul");
    for (const r of related.sort((a, b) =>
      b.initial.localeCompare(a.initial),
    )) {
      const li = el("li");
      li.append(
        link(
          r.number + " · " + r.status,
          "#msb=" + encodeURIComponent(r.number),
        ),
      );
      if (r.initial) li.append(" · registered " + r.initial);
      list.append(li);
    }
    box.append(
      list,
      el(
        "small",
        "These are name matches across all statuses. The register does not explain why a number changed or confirm a corporate link.",
      ),
    );
    card.append(box);
  }
  const help = el("p");
  help.append(
    link(
      paypal
        ? "How to trace a PayPal withdrawal"
        : "What does registration tell me about a transfer?",
      "./guide/#withdrawal",
    ),
  );
  card.append(help);
}
const bankMeaning = {
  Registered:
    "The Bank lists this payment service provider as registered under the Retail Payment Activities Act.",
  "In Review":
    "This is an application under review. Registration has yet to be confirmed.",
  Refused:
    "The Bank lists this application as refused. Read the decision and check for any later registration.",
  Revoked:
    "The Bank lists this registration as revoked. Check the official record for the decision and any later registration.",
};
let pair = [], lastSearch = null;

function why(row) {
  if (!lastSearch) return "Example record";
  const { query, mode } = lastSearch;
  return matchReason(row, query, mode) || "Other row under this identifier";
}
function evidence(row, matched = true) {
  const box = el("div", "", "evidence");
  const info = statusEvidence(row, snapshot);
  if (matched) box.append(el("strong", "Why this result"), el("div", why(row)));
  box.append(el("div", info.identifier, "ident"), el("div", info.event));
  if (info.edition) box.append(el("small", info.edition));
  box.append(el("small", row.status + " in the copy checked " + info.checked + " UTC"));
  return box;
}

function paintComparison() {
  $("compare").hidden = !pair.length;
  $("pair").replaceChildren();
  $("copy-result").textContent = "";
  const hash = comparisonLink(pair);
  $("share-row").hidden = !hash;
  $("pair-link").href = location.pathname + hash;
  $("compare-note").textContent = pair.length < 2
    ? "Choose one more ID. You can run another search without losing this selection."
    : "Check dates describe the saved lists. Each regulator defines its own status.";
  for (const item of pair) {
    const column = el("div");
    const rows = all.filter(r => r.number === item.id);
    if (!rows.length) column.append(el("p", item.id + " was linked for " + item.checked + " but is absent from this copy."));
    for (const row of rows) {
      const info = statusEvidence(row, snapshot);
      const card = el("article");
      const bank = row.authority === "bank";
      card.append(
        el("p", bank ? "Bank of Canada · Payments" : "FINTRAC · Money services", "kicker"),
        el("h3", row.legal), el("strong", row.status),
      );
      if (row.operating) card.append(el("div", "Operating as " + row.operating));
      if (item.checked !== info.checked)
        card.append(el("p", "Link dated " + item.checked + ". Showing another edition. Verify the status again.", "note"));
      card.append(evidence(row, false));
      card.append(link(bank ? "Verify at Bank of Canada" : "Look up " + row.number + " at FINTRAC",
        bank ? bankURL(row) : "https://fintrac-canafe.canada.ca/msb-esm/reg-eng"));
      column.append(card);
    }
    const remove = el("button", "Remove this ID", "linkbutton");
    remove.setAttribute("aria-label", "Remove " + item.id);
    remove.onclick = () => {
      changePair(item.id, false);
      (pair.length ? $("compare") : $("query")).focus();
    };
    column.append(remove);
    $("pair").append(column);
  }
  for (const input of $("rows").querySelectorAll("input")) syncChoice(input);
  syncChoice($("pick-id"));
}

function syncChoice(input) {
  input.checked = pair.some(x => x.id === input.value);
  input.disabled = pair.length >= 2 && !input.checked;
}
function changePair(id, add) {
  if (location.hash.startsWith("#compare=")) clearLink();
  pair = pair.filter(item => item.id !== id);
  if (add && pair.length < 2) {
    const row = all.find(r => r.number === id);
    pair.push({ id, checked: statusEvidence(row, snapshot).checked });
  }
  paintComparison();
  if (add && pair.length === 2) $("compare").focus();
}

function payment(r) {
  $("report-title").textContent = "Bank of Canada · Payment services";
  const card = el("article"),
    dl = el("dl");
  card.append(
    el("span", r.status, "badge " + r.status.toLowerCase().replace(" ", "-")),
    el("h3", r.legal),
    evidence(r),
    el("p", bankMeaning[r.status]),
    el(
      "p",
      "This status alone gives no assurance of endorsement, deposit insurance or the safety of a transaction.",
    ),
  );
  for (const [label, value] of [
    ["Other legal name", r.alternate],
    ["Main trade name", r.operating],
    ["Head office country", r.country],
    ["Application date", r.applied],
    ["Registration date", r.initial],
    [
      "Violations indicator in the Bank list",
      r.violations === null
        ? ""
        : r.violations
          ? "Yes — read the official record"
          : "No flag in this copy",
    ],
    ["Bank list checked (UTC)", snapshot.bank.checked_at.slice(0, 10)],
  ]) {
    if (!value) continue;
    const line = el("div");
    line.append(el("dt", label), el("dd", value));
    dl.append(line);
  }
  card.append(
    dl,
    link("Verify this record at the Bank of Canada", bankURL(r)),
    el("p"),
  );
  card.append(link("Link to this payment provider record", "#psp=" + r.number));
  $("details").append(card);
}
function detail(rows) {
  $("details").replaceChildren();
  $("record-hint").hidden = !!rows.length;
  $("report-title").textContent = rows.length
    ? rows[0].number
    : "Record details";
  if (!rows.length) return;
  if (rows[0].authority === "bank") return payment(rows[0]);
  if (rows.length > 1) {
    $("details").append(
      el(
        "p",
        `FINTRAC lists ${rows.length} separate rows under this number. All are shown below, including rows outside your status filter.`,
        "note",
      ),
    );
  }
  for (const r of rows) {
    const card = el("article"),
      dl = el("dl");
    card.append(
      el(
        "small",
        "FINTRAC · Money services · Checked " +
          snapshot.checked_at.slice(0, 10) +
          " UTC",
      ),
      el("br"),
      el("span", r.status, "badge " + r.status.toLowerCase()),
      el("h3", r.legal),
    );
    card.append(evidence(r));
    context(card, r);
    for (const [label, val] of [
      ["Legal name", r.legal],
      ["Operating name", r.operating],
      ["Submitted website", r.website],
      ["Services offered", r.services],
      ["Initial registration", r.initial],
      ["Printed expiry", r.expiry],
      ["Cessation date", r.cessation],
      ["Revocation date", r.revocation],
      ["Foreign MSB indicator", r.foreign],
    ]) {
      const line = el("div");
      line.append(
        el("dt", label),
        el(
          "dd",
          val && /^\d{4}-\d{2}-\d{2}$/.test(val) && !isCalendarDate(val)
            ? val + " (invalid calendar date in source)"
            : val || "Not supplied",
        ),
      );
      dl.append(line);
    }
    card.append(dl);
    if (
      r.status === "Registered" &&
      isCalendarDate(r.expiry) &&
      snapshot.file_modified_at &&
      r.expiry < snapshot.file_modified_at.slice(0, 10)
    ) {
      card.append(
        el(
          "p",
          "This row is marked Registered even though the printed expiry precedes the source file date. FINTRAC says registration can continue while a renewal is processed. The register supplies no individual renewal history.",
          "note",
        ),
      );
    }
    $("details").append(card);
  }
  const share = el("a", "Link to this registration number");
  share.href = "#msb=" + encodeURIComponent(rows[0].number);
  const verify = el("p");
  verify.append(
    link(
      "Verify in the official FINTRAC registry",
      "https://fintrac-canafe.canada.ca/msb-esm/reg-eng",
    ),
  );
  $("details").append(share, verify);
}
// The details panel groups duplicate source rows under a single public ID.
let recordIDs = [], position = -1;
function navigate(offset) {
  const id = recordIDs[position + offset];
  if (!id) return;
  const index = hits.findIndex(r => r.number === id);
  const nextPage = Math.floor(index / settings.pageSize);
  if (page !== nextPage) {
    page = nextPage;
    render();
  }
  select(id, true);
}

function select(n, move = false) {
  current = n;
  position = recordIDs.indexOf(n);
  $("file-nav").hidden = position < 0 || recordIDs.length < 2;
  $("file-count").textContent = position < 0 ? "" : "ID "+num(position+1)+" of "+num(recordIDs.length);
  $("file-prev").disabled = position <= 0;
  $("file-next").disabled = position < 0 || position >= recordIDs.length - 1;
  $("pick-record").hidden = position < 0;
  $("pick-id").value = n;
  syncChoice($("pick-id"));
  detail(all.filter((r) => r.number === n));
  for (const b of $("rows").querySelectorAll("button"))
    b.setAttribute("aria-pressed", String(b.dataset.number === n));
  if (move) {
    history.replaceState(
      null,
      "",
      (linkedAccount("#psp=" + n) ? "#psp=" : "#msb=") + encodeURIComponent(n),
    );
    if (matchMedia("(max-width:720px)").matches) $("report").focus();
  }
}
function render() {
  const start = page * settings.pageSize,
    shown = hits.slice(start, start + settings.pageSize);
  $("summary").textContent =
    summary ||
    (hits.length
      ? `${num(hits.length)} matching ${hits.length === 1 ? "row" : "rows"}. Showing ${num(start + 1)}–${num(start + shown.length)}.`
      : "No matching row. Check the full registration number, try the legal or operating name, or remove the status filter.");
  $("rows").replaceChildren();
  for (const r of shown) {
    const b = el("button", "", "result");
    b.type = "button";
    b.dataset.number = r.number;
    b.setAttribute("aria-pressed", String(r.number === current));
    b.append(
      el("strong", r.legal),
      el(
        "span",
        r.authority === "bank"
          ? "Bank of Canada · " + r.status
          : "FINTRAC · " + r.number + " · " + r.status,
      ),
    );
    b.append(el("small", why(r)));
    if (r.operating && !why(r).startsWith("Operating name")) b.append(el("small", r.operating));
    b.addEventListener("click", () => select(r.number, true));
    const wrapper = el("div", "", "candidate");
    const label = el("label", "", "choose");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = r.number;
    input.setAttribute("aria-label", "Compare " + r.legal + " · " + r.number);
    syncChoice(input);
    input.onchange = () => changePair(input.value, input.checked);
    label.append(input, "Compare");
    wrapper.append(b, label);
    $("rows").append(wrapper);
  }
  $("pages").hidden = hits.length <= settings.pageSize;
  $("prev").disabled = page === 0;
  $("next").disabled = start + shown.length >= hits.length;
  $("page-label").textContent =
    `Page ${page + 1} of ${Math.max(1, Math.ceil(hits.length / settings.pageSize))}`;
}
function results(examples = false) {
  lastSearch = examples ? null : {query: $("query").value, mode: $("mode").value};
  page = 0;
  summary = "";
  if (examples) {
    hits = settings.exampleNumbers.flatMap((n) =>
      all.filter((r) => r.number === n),
    );
    const example = all.find(
      (r) => r.authority === "bank" && r.operating.toLowerCase() === "wise",
    );
    if (example) hits.unshift(example);
    summary = `${hits.length} example rows. Browse the full registry or enter your own search.`;
  } else
    hits = search(
      all,
      $("query").value,
      $("mode").value,
      $("status").value,
      $("authority").value,
    );
  recordIDs = [...new Set(hits.map(row=>row.number))];
  const bank = hits.filter((r) => r.authority === "bank").length;
  $("split").textContent =
    num(hits.length - bank) + " FINTRAC · " + num(bank) + " Bank of Canada";
  select(hits[0]?.number || "");
  render();
}
function lookup(q, authority = "") {
  $("authority").value = authority;
  $("query").value = q;
  $("mode").value = "auto";
  $("status").value = "";
  results();
}
function followHash() {
  if (location.hash.startsWith("#compare=")) {
    const linked = linkedComparison(location.hash);
    if (!linked) {
      $("summary").textContent = "Invalid comparison link. Select two records to create another.";
      return;
    }
    pair = linked;
    paintComparison();
    $("compare").focus();
    return;
  }
  const id = linkedAccount(location.hash);
  if (id) {
    const row = all.find((r) => r.number === id);
    lookup(row?.legal || "", "bank");
    hits = row ? [row] : [];
    recordIDs = row ? [id] : [];
    summary = "";
    page = 0;
    lastSearch = {query:"", mode:"auto"};
    select(id);
    render();
    $("split").textContent = row
      ? "One linked Bank of Canada record"
      : "This linked Bank record is absent from the current snapshot.";
    (row ? $("report") : $("matches")).scrollIntoView({ block: "start" });
    return;
  }
  const n = linkedNumber(location.hash);
  if (n && all.length) {
    lookup(n);
    const target = hits.length ? $("report") : $("matches");
    if (hits.length) target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  }
}
function clearLink() {
  if (/^#(msb|psp|compare)=/.test(location.hash))
    history.replaceState(null, "", location.pathname + location.search);
}
async function boot() {
  const load = async (p) => {
    const r = await fetch(p);
    if (!r.ok) throw Error("Registry download failed");
    return r.json();
  };
  const [data, stat, cfg] = await Promise.all(
    ["./data/registry.json", "./data/status.json", "./settings.json"].map(load),
  );
  all = indexRows(data);
  snapshot = stat;
  settings = cfg;
  for (const [title, meta] of [
    ["FINTRAC", stat],
    ["Bank of Canada", stat.bank],
  ]) {
    if (meta.failed_attempt_at)
      $("lookup").append(
        el(
          "p",
          title +
            " check failed on " +
            meta.failed_attempt_at.slice(0, 10) +
            ". Showing the copy checked " +
            meta.checked_at.slice(0, 10) +
            ".",
        ),
      );
  }
  for (const key of Object.keys({
    ...stat.status_counts,
    ...stat.bank.status_counts,
  }).sort()) {
    const o = el("option", key);
    o.value = key;
    $("status").append(o);
  }
  $("form").addEventListener("submit", (e) => {
    e.preventDefault();
    clearLink();
    results();
  });
  $("authority").addEventListener("change", () => {
    clearLink();
    results();
  });
  $("status").addEventListener("change", () => {
    clearLink();
    results();
  });
  $("mode").addEventListener("change", () => {
    clearLink();
    if ($("query").value.trim()) results();
  });
  for (const b of document.querySelectorAll("[data-q]"))
    b.addEventListener("click", () => {
      clearLink();
      lookup(b.dataset.q, b.dataset.authority);
    });
  $("browse").addEventListener("click", () => {
    clearLink();
    lookup("");
  });
  $("file-prev").onclick = () => navigate(-1);
  $("file-next").onclick = () => navigate(1);
  $("pick-id").onchange = e => changePair(e.target.value, e.target.checked);
  $("edit-search").onclick = () => {
    $("query").focus();
    $("query").select();
    $("lookup").scrollIntoView({block:"start"});
  };
  $("see-matches").onclick = () => {
    const match = $("rows").querySelector("button[aria-pressed=true]");
    (match || $("matches")).focus();
  };
  $("prev").onclick = () => {
    if (page > 0) {
      page--;
      render();
    }
  };
  $("next").onclick = () => {
    if ((page + 1) * settings.pageSize < hits.length) {
      page++;
      render();
    }
  };
  $("copy-pair").onclick = async () => {
    const href = $("pair-link").href;
    try {
      await navigator.clipboard.writeText(href);
      if ($("pair-link").href === href) $("copy-result").textContent = "Comparison link copied.";
    } catch {
      $("copy-result").textContent = "Use the dated link to copy its address.";
    }
  };
  window.addEventListener("hashchange", followHash);
  if (linkedNumber(location.hash) || linkedAccount(location.hash)) followHash();
  else {
    results(true);
    if (location.hash.startsWith("#compare=")) followHash();
  }
}
boot().catch(() => {
  $("summary").textContent =
    "The saved records could not be loaded. Reload the page or open the official registers below.";
});
