export function folded(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function hostname(value) {
  const text = String(value).trim();
  if (!text || /\s|@|\\/.test(text)) return "";
  try {
    const u = new URL(text.includes("://") ? text : "https://" + text);
    if (
      !["http:", "https:"].includes(u.protocol) ||
      !u.hostname.includes(".") ||
      u.username ||
      u.password
    )
      return "";
    return u.hostname
      .toLowerCase()
      .replace(/^www\./, "")
      .replace(/\.$/, "");
  } catch {
    return "";
  }
}

export function indexRows(data) {
  const fintrac = data.rows.map((values) => {
    const r = Object.fromEntries(data.fields.map((key, n) => [key, values[n]]));
    r.authority = "fintrac";
    r.names = [folded(r.legal), folded(r.operating)];
    r.hosts = [
      ...new Set(
        r.website
          .split(/[\s,;|]+/)
          .map(hostname)
          .filter(Boolean),
      ),
    ];
    return r;
  });
  return fintrac.concat(
    (data.bank || []).map((r) => ({
      ...r,
      authority: "bank",
      hosts: [],
      names: [r.legal, r.alternate, r.operating].filter(Boolean).map(folded),
    })),
  );
}

export function bankURL(r) {
  const path =
    r.status === "Registered"
      ? "psp-registry/psp-registry-details"
      : r.status === "In Review"
        ? "list-of-applicants/psp-applicant-details"
        : "refused-or-revoked-registrations/information-individual-or-entity-with-refused-or-revoked-registration";
  return (
    "https://www.bankofcanada.ca/regulatory-oversight/retail-payments/" +
    path +
    "/?account_id=" +
    encodeURIComponent(r.number)
  );
}

export function linkedAccount(hash) {
  const id = new URLSearchParams(hash.replace(/^#/, "")).get("psp") || "";
  return /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
    ? id.toLowerCase()
    : "";
}

export function search(
  rows,
  query,
  mode = "auto",
  status = "",
  authority = "",
) {
  const q = folded(query);
  const number = q.toUpperCase();
  const domain = hostname(q);
  let field = mode;
  if (mode === "auto") {
    field = /^[a-z]\d{8,10}$/.test(q) ? "number" : domain ? "website" : "name";
  }
  const scored = [];
  for (const r of rows) {
    if (authority && authority !== r.authority) continue;
    if (status && r.status !== status) continue;
    let score = 0;
    if (q) {
      if (field === "number") {
        if (r.authority === "bank" || r.number !== number) continue;
      } else if (field === "website") {
        if (
          mode === "auto" &&
          r.authority === "bank" &&
          r.names.some((n) => n.includes(q))
        )
          score = 2;
        else if (!domain || !r.hosts.includes(domain)) continue;
      } else if (r.names.includes(q)) {
        score = 0;
      } else if (r.names.some((n) => n.startsWith(q))) {
        score = 1;
      } else if (r.names.some((n) => n.includes(q))) {
        score = 2;
      } else continue;
    }
    scored.push({ r, score });
  }
  return scored
    .sort(
      (a, b) =>
        a.score - b.score ||
        a.r.legal.localeCompare(b.r.legal, "en") ||
        Number(b.r.status === "Registered") -
          Number(a.r.status === "Registered") ||
        (b.r.initial || "").localeCompare(a.r.initial || "") ||
        a.r.number.localeCompare(b.r.number),
    )
    .map((x) => x.r);
}

export function linkedNumber(hash) {
  const n = new URLSearchParams(hash.replace(/^#/, "")).get("msb") || "";
  return /^[A-Z]\d{8,10}$/.test(n.toUpperCase()) ? n.toUpperCase() : "";
}

export function isCalendarDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const value = new Date(text + "T00:00:00Z");
  return !Number.isNaN(+value) && value.toISOString().slice(0, 10) === text;
}

// Explain only fields actually searched. A Bank name may contain a domain
// string even though the Bank file has no authoritative website field.
export function matchReason(row, query, mode = "auto") {
  const q = folded(query);
  if (!q) return "Browse selection";
  const host = hostname(q);
  if (mode === "number" || (mode === "auto" && /^[a-z]\d{8,10}$/.test(q)))
    return row.number === q.toUpperCase() ? "Exact MSB number" : "";
  if (mode === "website" || (mode === "auto" && host && row.authority !== "bank"))
    return host && row.hosts.includes(host) ? "Submitted hostname · " + host : "";
  const labels = [["legal", "Legal name"], ["alternate", "Other legal name"], ["operating", "Operating name"]];
  for (const [explain, matches] of [
    ["exact", name => name === q],
    ["starts with search", name => name.startsWith(q)],
    ["contains search", name => name.includes(q)],
  ]) {
    const field = labels.find(([k]) => row[k] && matches(folded(row[k])));
    if (field) return field[1] + " · " + explain + " · " + row[field[0]];
  }
  return "";
}

export function statusEvidence(row, snapshot) {
  const bank = row.authority === "bank";
  const dates = {
    Registered: ["Initial registration", row.initial],
    Ceased: ["Cessation", row.cessation],
    Expired: ["Printed expiry", row.expiry],
    Revoked: ["Revocation", row.revocation],
    "In Review": ["Application", row.applied],
  };
  const [label, value] = dates[row.status] || [];
  const source = bank ? snapshot.bank : snapshot;
  return {
    identifier: (bank ? "Bank of Canada record ID · " : "FINTRAC MSB number · ") + row.number,
    checked: source.checked_at.slice(0,10),
    event: value ? label + " · " + value + (isCalendarDate(value) ? "" : " (invalid source date)")
      : "No event date supplied for this status",
    edition: bank || !source.file_modified_at ? "" : "FINTRAC file modified " + source.file_modified_at.slice(0,10),
  };
}

// Each position refers to a whole source ID, including repeated FINTRAC rows.
// Only known ID formats and real check dates can be decoded or shared.
export function linkedComparison(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const ids = (params.get("compare") || "").split(",");
  const dates = (params.get("checked") || "").split(",");
  if (ids.length !== 2 || dates.length !== 2 || !dates.every(isCalendarDate)) return null;
  const pair = ids.map((id, i) => {
    const safe = encodeURIComponent(id);
    return { id: linkedNumber("#msb="+safe) || linkedAccount("#psp="+safe), checked: dates[i] };
  });
  return pair.every(x=>x.id) && pair[0].id !== pair[1].id ? pair : null;
}
export function comparisonLink(pair) {
  const hash = "#compare="+pair.map(x=>x.id).join(",")+"&checked="+pair.map(x=>x.checked).join(",");
  return linkedComparison(hash) ? hash : "";
}
