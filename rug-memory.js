(() => {
  "use strict";
  if (window.RI_RUG_MEMORY) return;

  const API = "https://bagvyr-api.megafunhousetv.workers.dev";
  const valid = value => typeof value === "string" &&
    /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);

  const signature = value => typeof value === "string" &&
    /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(value);

  const short = value => valid(value)
    ? value.slice(0, 5) + "…" + value.slice(-4) : "Unknown";

  const num = value => Number.isSafeInteger(value) && value >= 0
    ? value.toLocaleString("en-US") : "—";

  const words = value =>
    String(value || "Unknown").replace(/_/g, " ");

  const date = value => {
    const d = new Date(value || "");
    return Number.isFinite(d.getTime())
      ? d.toLocaleDateString("en-GB") : "Time unavailable";
  };

  let root, mint = "", active = false;
  let report = null, request = null, focus = "", loadedAt = 0;

const aiCache = new Map();

let aiView = null;
let aiTimer = null;
let aiEpoch = 0;

const css = document.createElement("style");

  css.textContent = `
    .rm-root {
      display:grid;
      gap:12px;
      min-width:0;
      color:#e5f1eb;
      font-size:13px;
    }

    .rm-root * {box-sizing:border-box}

    .rm-root .rm-head {
      display:flex;
      align-items:center;
      justify-content:space-between;
      gap:10px;
      flex-wrap:wrap;
    }

    .rm-root .rm-head h3 {
      font-size:20px;
      margin:0;
      font-weight:700;
      letter-spacing:-.3px;
    }

.rm-root .rm-detail-stack {
  display:grid;
  gap:12px;
  min-width:0;
}

.rm-root .rm-ai-card {
  border-color:#35745b;
  background:linear-gradient(145deg,#10291f,#091b15);
}

.rm-root .rm-ai-text {
  white-space:pre-wrap;
  overflow-wrap:anywhere;
  line-height:1.65;
  margin:10px 0;
  color:#dcece4;
}

.rm-root .rm-ai-summary {
  font-size:13px;
  line-height:1.55;
  color:#dcece4;
  overflow-wrap:anywhere;
}
.rm-root .rm-ai-heading {
  margin:12px 0 6px;
  padding-top:10px;
  border-top:1px solid #244e3e;
  color:#80e7bf;
  font-size:13px;
  font-weight:700;
}
.rm-root .rm-ai-summary ul {margin:6px 0 10px;padding-left:18px;}
.rm-root .rm-ai-summary li {margin:5px 0;}
.rm-root .rm-ai-summary p {margin:7px 0;}

.rm-root .rm-group-holding {
  color:#80e7bf;
  font-weight:600;
  overflow-wrap:anywhere;
}

.rm-root .rm-group-member {
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  justify-content:space-between;
  gap:8px;
  padding:7px 0;
  border-bottom:1px solid #21483a;
}

.rm-root .rm-muted {
      color:var(--rsa-muted,#a9bfb5);
      font-size:12px;
      line-height:1.55;
    }

    .rm-root .rm-actions {
      display:flex;
      align-items:center;
      gap:8px;
      flex-wrap:wrap;
    }

    .rm-root .rm-button {
      background:#0d2b21;
      border:1px solid #2d5949;
      border-radius:8px;
      color:#d9f6e8;
      padding:8px 12px;
      font:inherit;
      cursor:pointer;
      min-height:36px;
    }

    .rm-root .rm-button:hover {
      border-color:#35efb6;
    }

    .rm-root .rm-button:disabled {
      opacity:.5;
      cursor:default;
    }

    .rm-root .rm-card {
      background:var(--rsa-surface,#071b14);
      border:1px solid var(--rsa-line,#21483a);
      border-radius:11px;
      padding:14px;
      min-width:0;
    }

    .rm-root .rm-card h4 {
      margin:0 0 8px;
      font-size:14px;
    }

    .rm-root .rm-metrics {
      display:grid;
      grid-template-columns:repeat(4,minmax(0,1fr));
      gap:8px;
    }

    .rm-root .rm-metric {
      padding:12px;
      border:1px solid #21483a;
      background:#0a2018;
      border-radius:9px;
      min-width:0;
    }

    .rm-root .rm-metric strong {
      display:block;
      font-size:23px;
      margin-top:3px;
      line-height:1.2;
      font-variant-numeric:tabular-nums;
    }

    .rm-root .rm-layout {
      display:grid;
      grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);
      gap:12px;
      align-items:start;
    }

    .rm-root .rm-graph {
      position:relative;
      height:330px;
      overflow:hidden;
      border:1px solid #24463b;
      border-radius:10px;
      background:radial-gradient(
        ellipse at center,
        #15392d 0%,
        #091d17 67%
      );
    }

    .rm-root .rm-graph canvas {
      position:absolute;
      inset:0;
      width:100%;
      height:100%;
      pointer-events:none;
    }

    .rm-root .rm-node {
      position:absolute;
      transform:translate(-50%,-50%);
      width:29%;
      min-width:0;
      max-width:145px;
      background:#102b22;
      border:1px solid #437a65;
      border-radius:9px;
      color:#e4f6ed;
      text-align:center;
      padding:8px 3px;
      cursor:pointer;
      font:inherit;
      z-index:1;
      line-height:1.3;
    }

    .rm-root .rm-node strong,
    .rm-root .rm-node small {
      display:block;
      overflow:hidden;
      text-overflow:ellipsis;
      white-space:nowrap;
      font-size:11px;
    }

    .rm-root .rm-node small {
      color:#b0c9bd;
      font-size:10px;
      margin-top:4px;
    }

    .rm-root .rm-holding {
      color:#80e7bf;
      font-weight:700;
      font-variant-numeric:tabular-nums;
      white-space:nowrap;
    }

    .rm-root .rm-node small.rm-holding {
      color:#80e7bf;
      font-weight:700;
      margin-top:3px;
    }

    .rm-root .rm-holding-detail {
      border:1px solid #24463b;
      border-radius:8px;
      padding:10px;
      margin:10px 0;
      background:#102b22;
    }

    .rm-root .rm-node.rm-center {
      width:32%;
      border:2px solid #35efb6;
      background:#163e30;
      box-shadow:0 0 17px #35efb626;
    }

    .rm-root .rm-legend {
      display:flex;
      flex-wrap:wrap;
      gap:8px 14px;
      padding-top:10px;
    }

    .rm-root .rm-legend span {
      font-size:11px;
      color:#abc5b8;
    }

    .rm-root .rm-legend i {
      display:inline-block;
      width:10px;
      height:3px;
      margin-right:5px;
      vertical-align:middle;
      border-radius:2px;
    }

    .rm-root .rm-table {
      overflow-x:auto;
      border:1px solid #21483a;
      border-radius:8px;
    }

    .rm-root .rm-table table {
      border-collapse:collapse;
      width:100%;
          min-width:680px;
      font-size:12px;
    }

    .rm-root .rm-table th,
    .rm-root .rm-table td {
      text-align:left;
      padding:9px 10px;
      border-bottom:1px solid #21483a;
    }

    .rm-root .rm-table thead {
      background:#102b21;
      color:#b5cfc2;
    }

    .rm-root .rm-table tbody tr:last-child td {
      border-bottom:0;
    }

    .rm-root .rm-wallet-button {
      border:0;
      background:transparent;
      color:#e3f5eb;
      text-align:left;
      cursor:pointer;
      padding:0;
      min-height:30px;
      font:inherit;
    }

    .rm-root .rm-wallet-button small {
      display:block;
      color:#9eb9ab;
    }

    .rm-root .rm-selected {
      background:#123527;
    }

    .rm-root .rm-proof {
      padding:10px 0;
      border-top:1px solid #21483a;
      overflow-wrap:anywhere;
      line-height:1.45;
    }

    .rm-root .rm-proof summary {
      cursor:pointer;
      font-weight:600;
      line-height:1.4;
    }

    .rm-root .rm-proof p {
      margin:6px 0;
      color:#c4d6ce;
    }

    .rm-root .rm-proof a {
      color:#35efb6;
    }

    .rm-root .rm-warn {
      color:#f2ce86;
    }

    .rm-root .rm-status {
      padding:18px;
      border:1px solid #21483a;
      border-radius:10px;
      background:#0b2119;
      line-height:1.6;
    }

    .rm-root button:focus-visible,
    .rm-root a:focus-visible {
      outline:2px solid #35efb6;
      outline-offset:3px;
    }

    @media(max-width:850px) {
      .rm-root .rm-layout {
        grid-template-columns:minmax(0,1fr);
      }
    }

    @media(max-width:540px) {
      .rm-root .rm-metrics {
        grid-template-columns:repeat(2,minmax(0,1fr));
      }

      .rm-root .rm-card {padding:10px}
      .rm-root .rm-graph {height:300px}
      .rm-root .rm-node strong {font-size:10px}
    }
  `;

  document.head.append(css);


  function el(tag, cls, content) {
    const node = document.createElement(tag);

    if (cls) node.className = cls;

    if (content !== undefined && content !== null) {
      node.textContent = content;
    }

    return node;
  }


  function link(path, value, label) {

    const a = el("a", "", label);

    a.href =
      "https://solscan.io/" + path + "/" +
      encodeURIComponent(value);

    a.target = "_blank";
    a.rel = "noopener noreferrer";

    return a;
  }


  const allowed = () =>
    window.RI_PREMIUM?.isAvailable?.("rug_memory") === true;

  const list = value =>
    Array.isArray(value) ? value : [];

  const wallets = () =>
    list(report?.wallets).filter(w => valid(w.address));


  function holdingLabel(raw, supply) {

    const format = (value, places) => {

      const digits =
        String(value).padStart(places + 1, "0");

      return digits.slice(0, -places) +
        "." +
        digits.slice(-places);

    };

    const cents = raw * 10000n / supply;

    if (cents > 0n) {
      return "≥ " + format(cents, 2) + "%";
    }

    const small = raw * 10000000000n / supply;

    return small > 0n
      ? "≥ " + format(small, 8).replace(/0+$/, "") + "%"
      : "> 0%";

  }


  function holdingInfo(w) {

    const h = w?.holding_snapshot;

    if (

      h?.source !== "solana_rpc_finalized" ||

      h.coverage !== "verified_token_accounts_only" ||

      typeof h.amount_raw !== "string" ||

      typeof h.supply_raw !== "string" ||

      !/^\d{1,20}$/.test(h.amount_raw) ||

      !/^\d{1,20}$/.test(h.supply_raw) ||

      !Number.isSafeInteger(h.slot) ||

      h.slot < 0

    ) return null;

    const raw = BigInt(h.amount_raw);

    const supply = BigInt(h.supply_raw);

    const checked = new Date(h.checked_at || "");

    const accounts = list(h.token_accounts);

    if (

      raw <= 0n ||

      supply < raw ||

      !Number.isFinite(checked.getTime()) ||

      !accounts.length ||

      accounts.length > 2 ||

      accounts.some(a => !valid(a)) ||

      new Set(accounts).size !== accounts.length

    ) return null;

    return {

      raw,

      supply,

      slot: h.slot,

      accounts,

      label: holdingLabel(raw, supply),

      checkedAt: checked.toLocaleString("en-GB")

    };

  }


  function displayedHolding(addresses) {

    const unique =
      [...new Set(addresses)].filter(valid);

    const known = unique

      .map(address => holdingInfo(
        wallets().find(w => w.address === address)
      ))

      .filter(Boolean);

    if (!known.length) {
      return "Verified supply holding unavailable.";
    }

    const latest = known.reduce(
      (a, b) => b.slot > a.slot ? b : a
    );

    const usedAccounts = new Set();

    let amount = 0n;
    let covered = 0;

    for (const h of known) {

      if (

        h.slot !== latest.slot ||

        h.supply !== latest.supply ||

        h.accounts.some(a => usedAccounts.has(a))

      ) continue;

      h.accounts.forEach(
        a => usedAccounts.add(a)
      );

      amount += h.raw;

      covered++;

    }

    if (amount > latest.supply) {
      return "Combined supply holding unavailable.";
    }

    return "Displayed wallets: " +

      holdingLabel(amount, latest.supply) +

      " of supply · " + covered + "/" +

      unique.length + " wallets at the same slot.";

  }

  const links = () =>
    list(report?.links).filter(l =>
      valid(l.wallet_a) &&
      valid(l.wallet_b) &&
      l.wallet_a !== l.wallet_b
    );

  const related = address =>
    links().filter(l =>
      l.wallet_a === address ||
      l.wallet_b === address
    );

  const other = (l, address) =>
    l.wallet_a === address ? l.wallet_b : l.wallet_a;


  function role(address) {

    const w = wallets().find(w => w.address === address);
    const roles = list(w?.roles);

    if (
      roles.includes("launch_user") ||
      address === report?.token?.creator_wallet
    ) return "Creator";

    if (roles.includes("early_buyer_observed")) {
      return "Early buyer";
    }

    if (roles.includes("holder_observed")) {
      return "Holder";
    }

    if (w?.verified_buys_current_token > 0) {
      return "Buyer";
    }

    return w ? "Observed wallet" : "Linked wallet";
  }


  function type(l) {

    const k = l.link_type || "";

    if (k === "direct_transfer") {
      return ["Direct transfer", "#35efb6"];
    }

    if (k.includes("funder")) {
      return ["Shared funder", "#e7b65b"];
    }

    if (k.includes("repeated") || k.includes("co_buy")) {
      return ["Repeated co-buy", "#8dbcf5"];
    }

    return [words(k), "#959fbe"];
  }


  function header(busy = false) {

    const h = el("div", "rm-head");
    const title = el("div");

    title.append(
      el("h3", "", "Rug Memory"),
      el("div", "rm-muted", "Wallet history & on-chain connections")
    );

    const button = el(
      "button",
      "rm-button",
      busy ? "Loading…" : "Refresh"
    );

    button.type = "button";
    button.disabled = busy || !allowed();
    button.onclick = () => void load();

    h.append(title, button);

    return h;
  }


  function status(message, locked = false, busy = false) {

    if (!root || !active) return;

    const p = el("div", "rm-status", message);
    p.setAttribute("role", "status");

    if (locked) {

      const a = el("a", "rm-button", "Explore Premium");
      a.href = "#premium";

      const actions = el("div", "rm-actions");
      actions.style.marginTop = "10px";
      actions.append(a);

      p.append(actions);
    }

    root.replaceChildren(header(busy), p);
  }


  function choose(address) {

    if (!valid(address)) return;

    focus = address;
    render();
  }


  function graph() {

    const card = el("section", "rm-card");

    card.append(el("h4", "", "Wallet network"));

    if (!valid(focus)) {

      card.append(
        el("p", "rm-muted", "No wallets available in this report yet.")
      );

      return card;
    }

    const seen = new Map();

    for (const l of related(focus)) {

      const address = other(l, focus);

      if (!seen.has(address)) {
        seen.set(address, l);
      }
    }

    const neighbors = [...seen.entries()].slice(0, 6);
    const stage = el("div", "rm-graph");
    const canvas = el("canvas");

    canvas.width = 900;
    canvas.height = 400;
    canvas.setAttribute("aria-hidden", "true");

    stage.append(canvas);

    const ctx = canvas.getContext("2d");


    function node(address, x, y, center = false) {

      const b = el(
        "button",
        "rm-node" + (center ? " rm-center" : "")
      );

      b.type = "button";
      b.style.left = x + "%";
      b.style.top = y + "%";
      const h = holdingInfo(
        wallets().find(w => w.address === address)
      );

      b.title = address + (
        h ? " · " + h.label + " · " + h.checkedAt : ""
      );

      b.setAttribute(
        "aria-label",
        role(address) + " " + address +
        (
          h
            ? " · minimum supply holding " + h.label
            : ""
        )
      );

      b.setAttribute("aria-pressed", String(center));

      b.append(

        el("strong", "", role(address)),

        el("small", "", short(address)),

        el(
          "small",
          h ? "rm-holding" : "",
          h?.label || "Holding n/a"
        )

      );

      b.onclick = () => choose(address);

      stage.append(b);
    }


    const legend = new Map();
    const left = Math.ceil(neighbors.length / 2);

    for (let i = 0; i < neighbors.length; i++) {

      const [address, edge] = neighbors[i];
      const isLeft = i < left;

      const count = isLeft
        ? left
        : neighbors.length - left;

      const index = isLeft ? i : i - left;

      const x = isLeft ? 17 : 83;

      const y = count === 1
        ? 50
        : 17 + 66 * index / (count - 1);

      const [label, color] = type(edge);

      legend.set(label, color);

      if (ctx) {

        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.2;

        ctx.setLineDash(
          edge.link_type === "direct_transfer"
            ? []
            : [7, 5]
        );

        ctx.moveTo(450, 200);
        ctx.lineTo(x * 9, y * 4);
        ctx.stroke();
      }

      node(address, x, y);
    }

    node(focus, 50, 50, true);

    card.append(stage);

    const aggregate = el(

      "div",

      "rm-muted",

      displayedHolding([

        focus,

        ...neighbors.map(([address]) => address)

      ])

    );

    aggregate.style.marginTop = "8px";

    card.append(aggregate);

    const key = el("div", "rm-legend");

    for (const [label, color] of legend) {

      const item = el("span");
      const mark = el("i");

      mark.style.backgroundColor = color;

      item.append(
        mark,
        document.createTextNode(label)
      );

      key.append(item);
    }

    card.append(
      key,
      el(
        "div",
        "rm-muted",
        neighbors.length
          ? `${neighbors.length} of ${seen.size} connected addresses shown. Select a wallet to inspect its evidence.`
          : "No recorded connections for this wallet."
      )
    );

    return card;
  }


  function history() {

    const card = el("section", "rm-card");

    card.append(el("h4", "", "Selected wallet"));

    if (!valid(focus)) return card;

    const w = wallets().find(w => w.address === focus);

    card.append(
      el("strong", "", role(focus)),
      el("div", "rm-muted", focus),
      link("account", focus, "View on Solscan ↗")
    );

    const h = holdingInfo(w);

    const holding = el(
      "div",
      "rm-holding-detail"
    );

    holding.append(

      el(
        "div",
        "rm-muted",
        "Verified supply holding"
      ),

      el(
        "strong",
        h ? "rm-holding" : "",
        h?.label || "Unavailable"
      ),

      el(

        "div",

        "rm-muted",

        h
          ? "At snapshot " + h.checkedAt +
            " · Verified accounts only; actual holding may be higher."
          : "No verified holding snapshot recorded."

      )

    );

    card.append(holding);

    if (!w) {

      card.append(
        el(
          "p",
          "rm-muted",
          "Connected address; detailed wallet history is not available in this token report."
        )
      );

    } else {

      card.append(
        el(
          "p",
          "",
"Verified bought tokens: " +
verifiedCount(w, w.verified_bought_tokens)
        ),

        el(
          "p",
          "",
"Other bought tokens with recorded risk signals: " +
verifiedCount(w, w.other_bought_tokens_with_risk_signals)
        )
      );

      for (const t of list(w.other_tokens).filter(t => valid(t.mint))) {

        const row = el("div", "rm-proof");

        row.append(
          link("token", t.mint, t.symbol || t.name || short(t.mint)),

          el(
            "div",
            "rm-muted",
            "Verified buys: " + num(t.buys) +
            " · Market signals: " + num(t.observed_risk_events)
          )
        );

        if (signature(t.sample_buy_signature)) {

          row.append(
            link("tx", t.sample_buy_signature, "Buy evidence ↗")
          );
        }

        card.append(row);
      }
    }


    card.append(el("h4", "", "Connection evidence"));

    const edges = related(focus);

    for (const edge of edges.slice(0, 12)) {

      const item = el("details", "rm-proof");

      item.append(
        el(
          "summary",
          "",
          type(edge)[0] + " · " + short(other(edge, focus))
        )
      );

      item.append(
        link("account", other(edge, focus), "Counterparty ↗")
      );

      for (const proof of list(edge.evidence)) {

        const info = proof.evidence || {};
        const p = el("p");

        let text =
          words(proof.source) + " · " +
          date(proof.observed_at);

        if (
          info.type === "direct_sol_transfer" &&
          info.verified === true &&
          info.amount != null
        ) {

          text += " · " + String(info.amount) + " SOL";

          if (info.sender === focus) text += " sent";
          else if (info.recipient === focus) text += " received";
        }

        p.append(document.createTextNode(text + " "));

        if (signature(proof.signature)) {

          p.append(
            link("tx", proof.signature, "Transaction ↗")
          );
        }

        if (valid(proof.mint)) {

          p.append(
            document.createTextNode(" "),
            link("token", proof.mint, "Token ↗")
          );
        }

        item.append(p);
      }

      item.append(
        el(
          "div",
          "rm-muted",
          "Stored evidence: " + num(edge.evidence_count)
        )
      );

      card.append(item);
    }

    if (!edges.length) {

      card.append(
        el("p", "rm-muted", "No connection evidence recorded.")
      );
    }

    if (edges.length > 12) {

      card.append(
        el("p", "rm-muted", "12 of " + edges.length + " links shown.")
      );
    }

    return card;
  }


function scanStatusCell(w) {
  const cell = el("td");
  const status = w.job_status;
  const incremental = w.scan_mode === "incremental";
  const finished = w.backfill_finished === true;
  const capped = w.backfill_capped === true;
  const exhausted = w.history_exhausted === true;

  let label = "Unknown";
  let color = "#a9bfb5";

  if (status === "complete") {
    if (finished && capped) {
      label = "Sample complete";
      color = "#80e7bf";
    } else if (finished && exhausted) {
      label = "History scanned";
      color = "#80e7bf";
    } else {
      label = "Coverage unknown";
    }
  } else if (status === "running") {
    label = incremental ? "Updating" : "Scanning";
    color = "#80c9f3";
  } else if (status === "queued") {
    label = w.last_error
      ? "Retry queued"
      : incremental ? "Update queued" : "Queued";
    color = "#e7b65b";
  } else if (status === "failed") {
    label = incremental ? "Update retry" : "Scan failed";
    color = "#f3a5a5";
  } else if (status === "not_queued") {
    label = list(w.roles).some(r =>
      [
        "launch_user",
        "holder_observed",
        "early_buyer_observed"
      ].includes(r)
    ) ? "Awaiting capacity" : "Not scheduled";
  }

  const badge = el("span", "", label);

  badge.style.color = color;
  badge.style.fontWeight = "600";

  badge.title = [
    finished && capped
      ? "Bounded history processed; older transactions may be missing."
      : finished && exhausted
        ? "Available provider history processed; not lifetime coverage."
        : "Historical scan is not confirmed complete.",
    w.last_error
      ? "Last error: " + String(w.last_error)
      : ""
  ].filter(Boolean).join(" ");

  cell.append(badge);

  return cell;
}

function verifiedCount(w, value) {
  return value === 0 && w.backfill_finished !== true
    ? "—"
    : num(value);
}

function walletTable() {

    const card = el("section", "rm-card");

    card.append(el("h4", "", "Observed wallets"));

    const wrap = el("div", "rm-table");
    const table = el("table");
    const row = el("tr");

    for (const title of [
      "Wallet / role",
      "Min. supply %",
      "Buys / sells",
      "Bought tokens",
      "Other tokens with risk signals",
      "Scan status"
    ]) {

      const th = el("th", "", title);
      th.scope = "col";
      row.append(th);
    }

    const thead = el("thead");
    thead.append(row);

    const tbody = el("tbody");

    for (const w of wallets()) {

      const tr = el(
        "tr",
        w.address === focus ? "rm-selected" : ""
      );

      const b = el("button", "rm-wallet-button");

      b.type = "button";
      b.title = w.address;

      b.append(
        el("strong", "", role(w.address)),
        el("small", "", short(w.address))
      );

      b.onclick = () => choose(w.address);

      const first = el("td");

      first.append(b);
      tr.append(first);

      const h = holdingInfo(w);

      const supplyCell = el(

        "td",

        h ? "rm-holding" : "rm-muted",

        h?.label || "—"

      );

      supplyCell.title = h

        ? "Verified accounts at " + h.checkedAt

        : "Holding not verified";

      tr.append(supplyCell);

      tr.append(
        el(
          "td",
          "",
verifiedCount(w, w.verified_buys_current_token) +
" / " +
verifiedCount(w, w.verified_sells_current_token)
),

el("td", "", verifiedCount(w, w.verified_bought_tokens)),
el(
  "td",
  w.other_bought_tokens_with_risk_signals > 0
    ? "rm-warn" : "",
  verifiedCount(w, w.other_bought_tokens_with_risk_signals)
),

scanStatusCell(w)
      );

      tbody.append(tr);
    }

    table.append(thead, tbody);

    wrap.append(table);
    card.append(wrap);

    card.append(
      el(
        "div",
        "rm-muted",
        "Supply percentages are minimum observed holdings at the saved snapshot. — means unavailable. — means no verified count yet for an unfinished scan. Counts reflect Rug Memory data, not lifetime wallet activity."
      )
    );

    return card;
  }


  function risks() {

    const card = el("section", "rm-card");

    card.append(el("h4", "", "Recorded market risk signals"));

    const events = list(report.risk_events);

    if (!events.length) {

      card.append(
        el(
          "p",
          "rm-muted",
          "No threshold-triggered events recorded in the available market data. This does not establish safety."
        )
      );
    }

    for (const e of events) {

      const row = el("div", "rm-proof");
      const drop = Number(e.evidence?.drop_pct);

      row.append(
        el("strong", "rm-warn", words(e.event_type)),

        el(
          "div",
          "rm-muted",
          date(e.occurred_at) +
          (
            e.evidence?.drop_pct != null &&
            Number.isFinite(drop)
              ? " · " + drop.toFixed(2) + "% decline"
              : ""
          )
        )
      );

      card.append(row);
    }

    return card;
  }


function groupPct(value) {

  if (value === null || value === undefined) {
    return "Holding unavailable";
  }

  const m =
    /^(\d{1,3})(?:\.(\d{1,8}))?$/.exec(String(value));

  if (!m || Number(value) > 100) {
    return "Holding unavailable";
  }

  const fraction = m[2] || "";

  const digits = Number(m[1]) === 0 &&
    Number("0." + (fraction.slice(0, 2) || "0")) === 0

    ? fraction.replace(/0+$/, "")

    : fraction.slice(0, 2);

  return "≥ " + m[1] +
    (digits ? "." + digits : "") + "%";

}


function groupPanel() {

  const card = el("section", "rm-card");

  card.append(
    el("h4", "", "Wallet groups & bundle evidence")
  );

  const g = report?.group_report;

  if (g?.success !== true) {

    card.append(
      el("div", "rm-muted", "Group data unavailable.")
    );

    return card;

  }

  const metrics = el("div", "rm-metrics");

  for (const [label, value] of [

    ["Funding groups", num(g.funding_group_count)],

    ["Same-slot groups", num(g.same_slot_group_count)],

    ["Listed group wallets", num(g.unique_group_wallets)],

    [
      "Confirmed bundles",
      g.confirmed_bundle_count == null
        ? "Unknown"
        : num(g.confirmed_bundle_count)
    ]

  ]) {

    const row = el("div", "rm-metric");

    row.append(

      el("div", "rm-muted", label),

      el("strong", "", value)

    );

    metrics.append(row);

  }

  card.append(metrics);


  const coverage = g.group_coverage;

  if (coverage?.scope === "selected_observed_wallets_saved_verified_evidence") {
    const n = value => Number.isSafeInteger(value) && value >= 0
      ? num(value) : "—";

    card.append(
      el("p", "rm-muted",
        "Reviewed " + n(coverage.reviewed_wallets) + " of " +
        n(coverage.total_observed_wallets) + " observed wallets · " +
        n(coverage.listed_groups) + " of " +
        n(coverage.total_groups_in_sample) + " detected groups displayed · " +
        n(coverage.unique_group_wallets_in_sample) + " unique wallets in detected groups."
      ),
      el("p", "rm-muted",
        "Based on saved verified evidence; not a full-chain scan."
      )
    );
  }

  const total = g.unique_group_holding;

  card.append(

    el(
      "p",
      "rm-group-holding",
      "Minimum holding of listed group wallets: " +
      groupPct(total?.minimum_supply_pct)
    ),

    el(
      "div",
      "rm-muted",
      num(total?.covered_wallets) + " / " +
      num(total?.wallet_count) +
      " listed wallets included at the same slot. Groups may overlap; this total counts each wallet once."
    )

  );


  for (const group of list(g.groups)) {

    const title = group.bundle_confirmed === true
      ? "Bundle"
      : "Group";

    const typeName = group.group_type === "shared_funder"

      ? "Shared funding"

      : group.group_type === "same_slot_buy"

        ? "Same-slot purchases"

        : words(group.group_type);


    const item = el("details", "rm-proof");

    item.open = list(group.wallets).includes(focus);


    item.append(

      el(
        "summary",
        "",
        title + " " + num(group.group_number) +
        " · " + typeName +
        " · " + num(group.wallet_count) + " wallets"
      )

    );


    item.append(

      el(
        "p",
        "rm-group-holding",
        groupPct(group.holding?.minimum_supply_pct)
      ),

      el(
        "div",
        "rm-muted",
        num(group.holding?.covered_wallets) + " / " +
        num(group.wallet_count) + " wallets included" +

        (
          group.holding?.checked_at
            ? " · " + date(group.holding.checked_at)
            : ""
        )
      )

    );


    if (

      group.group_type === "shared_funder" &&

      valid(group.group_key)

    ) {

      item.append(

        el("p", "rm-muted", "Shared funding address"),

        link(
          "account",
          group.group_key,
          short(group.group_key) + " ↗"
        )

      );

    }


    if (group.group_type === "same_slot_buy") {

      item.append(

        el(
          "p",
          "rm-muted",
          "Verified purchase slot: " +
          String(group.group_key)
        )

      );

    }


    for (const member of list(group.holding?.members)) {

      if (!valid(member.wallet)) continue;

      const row = el("div", "rm-group-member");

      const button = el(
        "button",
        "rm-wallet-button",
        short(member.wallet)
      );

      button.type = "button";

      button.title = member.wallet;

      button.onclick = () => choose(member.wallet);


      const holding = el(
        "div",
        "rm-group-holding",
        groupPct(member.minimum_supply_pct)
      );


      if (

        member.minimum_supply_pct != null &&

        !member.included_in_total

      ) {

        holding.append(

          el("small", "rm-muted", " · not included")

        );

      }


      row.append(button, holding);

      item.append(row);

    }


    const proofs = new Set();

    for (const e of list(group.evidence)) {

      for (const sig of [
        e.signature,
        e.signature_1,
        e.signature_2
      ]) {

        if (signature(sig)) proofs.add(sig);

      }

    }


    if (proofs.size) {

      const proofRow = el("p", "rm-muted");

      proofRow.append(
        document.createTextNode("Transaction evidence: ")
      );

      [...proofs].slice(0, 8).forEach((sig, i) => {

        proofRow.append(

          link("tx", sig, "Tx " + (i + 1) + " ↗"),

          document.createTextNode("  ")

        );

      });

      item.append(proofRow);

    }


    card.append(item);

  }


  if (!list(g.groups).length) {

    card.append(

      el(
        "p",
        "rm-muted",
        "No matching groups found in the sampled data."
      )

    );

  }


  card.append(

    el(
      "p",
      "rm-muted",
      "Shared funding and same-slot purchases are signals, not proof of bundling or common ownership."
    )

  );

  return card;

}


function renderAiSummary(value) {
  const box = el("div", "rm-ai-summary");
  const headings = new Set([
    "Wallet activity", "Connections", "Bundle analysis", "RII assessment"
  ]);
  let bullets = null;

  for (const raw of String(value).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { bullets = null; continue; }

    const heading = line.replace(/^#{1,4}\s+/, "")
      .replace(/\*\*/g, "").replace(/:$/, "").trim();

    if (headings.has(heading)) {
      bullets = null;
      box.append(el("h5", "rm-ai-heading", heading));
    } else if (/^[-•]\s+/.test(line)) {
      if (!bullets) {
        bullets = el("ul", "");
        box.append(bullets);
      }
      bullets.append(el("li", "", line.replace(/^[-•]\s+/, "").replace(/\*\*/g, "")));
    } else {
      bullets = null;
      box.append(el("p", "", line));
    }
  }

  return box;
}

function paintAiInsight() {

  if (!aiView) return;

  const { key, box } = aiView;

  const state = aiCache.get(key);

  const data = state?.data;

  box.replaceChildren();


  if (

    typeof data?.analysis === "string" &&

    data.analysis.trim()

  ) {

    box.append(
      renderAiSummary(data.analysis)
    );

    const when = data.generated_at

      ? new Date(data.generated_at).toLocaleString("en-GB")

      : "Time unavailable";


    box.append(

      el(
        "div",
        "rm-muted",
        (
          data.stale || state.loading
            ? "Previous assessment · "
            : "Generated · "
        ) + when
      )

    );

  }


  if (state?.loading || !state) {

    box.append(

      el(
        "p",
        "rm-muted",
        "Reviewing verified wallet evidence…"
      )

    );

    return;

  }


  const messages = {

    pending:
      "Assessment is being generated…",

    capacity:
      "AI capacity busy. Checking again shortly.",

    cooldown:
      "New assessment will be available after the refresh interval.",

    hourly_budget:
      "Hourly AI capacity reached.",

    daily_budget:
      "Daily AI capacity reached.",

    insufficient_evidence:
      "Waiting for more verified wallet evidence.",

    unavailable:
      "AI assessment unavailable.",

    denied:
      "AI assessment is not available for your account.",

    failed:
      "AI assessment could not be generated."

  };


  if (messages[data?.status]) {

    box.append(
      el("p", "rm-muted", messages[data.status])
    );

  }


  if (

    ["pending", "capacity", "failed", "unavailable"]
      .includes(data?.status)

  ) {

    const retry = el(
      "button",
      "rm-button",
      "Check again"
    );

    retry.type = "button";

    retry.onclick = () => {

      const view = aiView;

      if (view?.key === key) {
        void loadAiInsight(view);
      }

    };

    box.append(retry);

  }

}


function scheduleAiInsight(delay = 600) {

  clearTimeout(aiTimer);

  const view = aiView;

  if (!view) return;

  aiTimer = setTimeout(() => {

    if (

      active &&

      allowed() &&

      aiView === view &&

      view.box.isConnected

    ) {

      void loadAiInsight(view);

    }

  }, delay);

}


async function loadAiInsight(view) {

  if (

    !active ||

    !allowed() ||

    aiView !== view ||

    !valid(view.mint) ||

    !valid(view.wallet)

  ) return;


  const old = aiCache.get(view.key);

  if (old?.loading) return;

  const epoch = aiEpoch;

  const attempts = old?.reportAt === loadedAt

    ? (old.attempts || 0) + 1

    : 1;

  const reportAt = loadedAt;


  aiCache.set(view.key, {

    loading: true,

    data: old?.data,

    reportAt,

    attempts

  });

  paintAiInsight();


  let data;

  try {

    const headers = new Headers(

      await window.RI_PREMIUM.getHeaders()

    );

    if (epoch !== aiEpoch || !allowed()) return;

    headers.set("Content-Type", "application/json");


    const response = await fetch(

      API + "/api/rug-memory/insight",

      {

        method: "POST",

        headers,

        cache: "no-store",

        body: JSON.stringify({

          ca: view.mint,

          wallet: view.wallet

        })

      }

    );


    const received = await response.json();


    if (response.status === 403) {

      data = { status: "denied" };

    } else if (

      received?.mint === view.mint &&

      received?.wallet === view.wallet

    ) {

      data = received;

    } else {

      data = { status: "unavailable" };

    }

  } catch {

    data = { status: "unavailable" };

  }


  if (epoch !== aiEpoch) return;


  const retryable =

    ["pending", "capacity"].includes(data.status);


  aiCache.set(view.key, {

    loading: false,

    data,

    reportAt,

    attempts,

    expires: Date.now() +
      (retryable ? 15000 : 120000)

  });


  if (aiCache.size > 80) {

    aiCache.delete(aiCache.keys().next().value);

  }


  if (aiView?.key === view.key && active) {

    paintAiInsight();

    if (retryable && attempts < 4) {

      scheduleAiInsight(15000);

    }

  }

}


function walletIntelligence() {

  const card = el(
    "section",
    "rm-card rm-ai-card"
  );

  card.append(

    el("h4", "", "RII Wallet Intelligence"),

    el(
      "div",
      "rm-muted",
      role(focus) + " · " + short(focus)
    )

  );


  if (!valid(focus)) {

    card.append(

      el("p", "rm-muted", "Select a wallet.")

    );

    aiView = null;

    return card;

  }


  const box = el("div");

  box.setAttribute("aria-live", "polite");


  const key = mint + ":" + focus;


  aiView = {

    key,

    mint,

    wallet: focus,

    box

  };


  card.append(box);

  paintAiInsight();


  const state = aiCache.get(key);


  if (

    !state?.loading &&

    (

      !state ||

      state.reportAt !== loadedAt ||

      (state.expires || 0) <= Date.now()

    )

  ) {

    scheduleAiInsight();

  } else if (

    ["pending", "capacity"].includes(state?.data?.status) &&

    state.attempts < 4

  ) {

    scheduleAiInsight(

      Math.max(600, state.expires - Date.now())

    );

  }


  card.append(

    el(
      "div",
      "rm-muted",
      "AI interpretation of recorded evidence. Not proof of ownership or wrongdoing."
    )

  );

  return card;

}


function render() {

    if (!root || !active || !report) return;

    if (!report.found) {

      status(
        "Rug Memory has not indexed this token yet. Check again as our database grows."
      );

      return;
    }

    const w = wallets();
    const edges = links();

    if (!valid(focus)) {

      focus =
        w.find(x =>
          x.address === report.token?.creator_wallet &&
          related(x.address).length
        )?.address ||

        w.find(x => related(x.address).length)?.address ||
        w[0]?.address ||
        edges[0]?.wallet_a ||
        "";
    }

    const c = report.coverage || {};
    const metrics = el("div", "rm-metrics");

    for (const [label, value] of [
      ["Observed wallets", c.observed_wallets],
      ["Verified buyers listed", c.verified_buyers],
      ["Recorded links", c.known_links],
      ["Market risk events", c.market_risk_events]
    ]) {

      const m = el("div", "rm-metric");

      m.append(
        el("div", "rm-muted", label),
        el("strong", "", num(value))
      );

      metrics.append(m);
    }

const coverage = el(
  "div",
  "rm-muted",
  `${num(c.listed_wallets)} wallets listed · ${num(c.completed_backfill_wallets)} available histories scanned · ${num(c.bounded_backfill_wallets)} bounded scans completed · ${num(c.market_sources)} market sources. Sampled coverage; links do not establish common ownership or wrongdoing.`
);

    const layout = el("div", "rm-layout");

const detailStack = el("div", "rm-detail-stack");

detailStack.append(
  history(),
  walletIntelligence()
);

layout.append(
  graph(),
  detailStack
);

const mapHost = el("div", "rm-map-host");
try {
  if (allowed()) {
    window.RI_WALLET_MAP?.mount(mapHost, {
      mode: "memory",
      focus,
      nodes: w.map(wallet => {
        const h = holdingInfo(wallet);
        return {
          address: wallet.address,
          role: role(wallet.address),
          percentage: h ? Number(h.raw * 10000000000n / h.supply) / 100000000 : null,
          holding: h ? h.label : "Holding unavailable",
          checkedAt: h?.checkedAt || ""
        };
      }),
      edges: edges.map(l => ({a: l.wallet_a, b: l.wallet_b, type: l.link_type})),
      groups: report.group_report?.success === true ? list(report.group_report.groups) : [],
      onInspect: address => {
        choose(address);
        root?.querySelector(".rm-layout")?.scrollIntoView({block: "start"});
      }
    });
  }
} catch (error) {
  console.warn("Wallet map unavailable", error);
  mapHost.replaceChildren();
}

root.replaceChildren(
  header(),
  metrics,
  coverage,
  mapHost,
  layout,
  groupPanel(),
  walletTable(),
  risks()
);
  }


function clear() {

  clearTimeout(aiTimer);

  aiTimer = null;

  aiEpoch++;

  aiCache.clear();

  aiView = null;

  request?.abort();

    request = null;
    report = null;
    focus = "";
    loadedAt = 0;

    root?.replaceChildren();
  }


  function sync() {

    if (!active || !root || !valid(mint)) return;

    if (!allowed()) {

      clear();

      status(
        "Rug Memory is not available for your account.",
        true
      );

      return;
    }

    if (!request && !report) void load();
  }


  async function load() {

    if (!active || !root || !valid(mint) || !allowed()) {
      return;
    }

    request?.abort();

    const controller = new AbortController();
    request = controller;

    const target = mint;

    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 18000);

    status("Loading saved wallet history…", false, true);

    try {

      const headers = await window.RI_PREMIUM.getHeaders();

      if (
        request !== controller ||
        mint !== target ||
        !active
      ) return;

      const result = await fetch(
        API + "/api/rug-memory?ca=" +
        encodeURIComponent(target),
        {
          headers,
          cache: "no-store",
          signal: controller.signal
        }
      );

      const data = await result.json();

      if (
        request !== controller ||
        mint !== target ||
        !active
      ) return;

      if (!allowed() || result.status === 403) {

        report = null;
        focus = "";

        status(
          "Rug Memory is not available for your account.",
          true
        );

        return;
      }

      if (
        !result.ok ||
        data?.success !== true ||
        data.mint !== target
      ) {

        const code =
          typeof data?.error === "string" &&
          /^[A-Z0-9_]{1,80}$/.test(data.error)
            ? data.error
            : "REPORT_UNAVAILABLE";

        throw new Error(code);
      }

      report = data;
      loadedAt = Date.now();

      render();

    } catch (error) {

      if (
        request === controller &&
        active &&
        mint === target
      ) {

        report = null;

        status(
          timedOut
            ? "Request timed out. Try Refresh."
            : "Rug Memory unavailable (" +
              (
                /^[A-Z0-9_]{1,80}$/.test(error?.message || "")
                  ? error.message
                  : "REQUEST_FAILED"
              ) +
              "). Try Refresh."
        );
      }

    } finally {

      clearTimeout(timer);

      if (request === controller) {
        request = null;
      }
    }
  }


  window.RI_RUG_MEMORY = {

    mount(host, address, visible) {

      if (!host) return;

      const changed =
        root !== host || mint !== address;

      const opened = !active && visible;

      if (changed) {

        clear();

        root = host;
        root.classList.add("rm-root");

        mint = address || "";
      }

      active = visible === true;

if (!active) {

  clearTimeout(aiTimer);

  aiTimer = null;

  request?.abort();

  request = null;

  return;
}

if (changed || opened) {

  if (report && Date.now() - loadedAt > 60000) {

    void load();

  } else {

    sync();

    if (report && allowed()) render();

  }

}
    }
  };


  document.addEventListener("ri:premium-change", () => {

    if (!allowed()) clear();

    sync();
  });


  document.addEventListener("ri:account-change", () => {

    clear();
    sync();
  });

})();