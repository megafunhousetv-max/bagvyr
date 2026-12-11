(() => {
  "use strict";

  if (window.RI_DEV_SOLD) return;

  const API = "https://bagvyr-api.megafunhousetv.workers.dev/api/dev-sold";
  const mounted = new WeakMap();
  const address = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  const signature = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
  const digits = /^\d{1,32}$/;

  const compact = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2
  });
  const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });
  const clock = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

  const style = document.createElement("style");

  style.textContent = `
    .ri-dev-sold{margin:0 0 16px}
    .ri-dev-sold .ds-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
    .ri-dev-sold .ds-title{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    .ri-dev-sold .ds-title h3{margin:0;font-size:17px}
    .ri-dev-sold .ds-badge{border:1px solid #24604a;border-radius:6px;padding:4px 7px;font-size:10px;letter-spacing:.08em;color:#6ce8bc}
    .ri-dev-sold .ds-caption,.ri-dev-sold .ds-status{margin:7px 0;color:#a8c9bc;font-size:13px}
    .ri-dev-sold .ds-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
    .ri-dev-sold .ds-actions button{border:1px solid #23664f;border-radius:8px;background:transparent;color:#9beacb;padding:8px 12px;cursor:pointer}
    .ri-dev-sold .ds-actions button:disabled{opacity:.55;cursor:default}
    .ri-dev-sold .ds-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:17px 0}
    .ri-dev-sold .ds-metrics div+div{border-left:1px solid #204235;padding-left:13px}
    .ri-dev-sold .ds-metrics span{display:block;color:#a8c9bc;font-size:12px;margin-bottom:4px}
    .ri-dev-sold .ds-metrics strong{font-size:19px;color:#edfff8}
    .ri-dev-sold .ds-metrics div:first-child strong{font-size:26px}
    .ri-dev-sold .ds-scroll{overflow:auto}
    .ri-dev-sold table{border-collapse:collapse;width:100%;font-size:13px;text-align:left}
    .ri-dev-sold :is(th,td){border-top:1px solid #204235;padding:8px 10px;white-space:nowrap}
    .ri-dev-sold th{color:#a8c9bc}
    .ri-dev-sold a{color:#62e8bc}
    .ri-dev-sold [hidden]{display:none!important}
    @media(max-width:620px){
      .ri-dev-sold .ds-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
      .ri-dev-sold .ds-metrics div+div{padding-left:0;border-left:0}
      .ri-dev-sold .ds-head{flex-wrap:wrap}
    }
  `;

  document.head.append(style);

  const getClient = () => window.BAGVYR_ADMIN_CLIENT || window.RI_ACCOUNT_CLIENT;

  async function loadPage(mint, cursor) {
    const session = (await getClient()?.auth.getSession())?.data?.session;
    if (!session?.access_token) {
      throw new Error("Sign in with a Premium account to load Dev Sold.");
    }

    const url = new URL(API);
    url.searchParams.set("ca", mint);
    if (cursor) url.searchParams.set("cursor", cursor);

    const response = await fetch(url, {
      cache: "no-store",
      headers: { Authorization: "Bearer " + session.access_token },
      signal: AbortSignal.timeout(14500)
    });

    const data = await response.json();

    if (!response.ok || data.success !== true || data.contract !== mint ||
        !Array.isArray(data.items)) {
      throw new Error(data.error || "Dev Sold unavailable.");
    }

    return data;
  }

  function amount(raw, places, format = decimal) {
    return digits.test(raw || "") && Number.isInteger(places) && places >= 0 && places <= 18
      ? format.format(Number(raw) / 10 ** places) : "—";
  }

  function cell(row, value) {
    const td = document.createElement("td");
    td.textContent = value;
    row.append(td);
    return td;
  }

  function mount(anchor, mint) {
    if (!anchor || !address.test(mint || "")) return;

    const existing = mounted.get(anchor);
    if (existing?.mint === mint && existing.root.isConnected) return;
    existing?.root.remove();

    const root = document.createElement("section");
    root.className = "dh ri-dev-sold";
    root.innerHTML = `
      <div class="ds-head">
        <div>
          <div class="ds-title"><h3>Dev Sold</h3><span class="ds-badge">PREMIUM</span></div>
          <p class="ds-caption">Verified creator sells on Pump.fun and PumpSwap.</p>
        </div>
        <div class="ds-actions"><button type="button" data-load>Load Dev Sold</button></div>
      </div>
      <p class="ds-status" data-status role="status"></p>
      <div data-result hidden>
        <div class="ds-metrics">
          <div><span>Tokens sold</span><strong data-total>—</strong></div>
          <div><span>Share of current supply</span><strong data-share>—</strong></div>
          <div><span>Sells</span><strong data-count>—</strong></div>
          <div><span>Last sell</span><strong data-time>—</strong></div>
        </div>
        <div class="ds-scroll" data-table hidden>
          <table>
            <thead><tr><th>Time</th><th>Tokens sold</th><th>Received</th><th>Transaction</th></tr></thead>
            <tbody></tbody>
          </table>
        </div>
        <div class="ds-actions"><button type="button" data-more hidden>Load older transactions</button></div>
      </div>
    `;

    anchor.before(root);
    mounted.set(anchor, { mint, root });

    const q = key => root.querySelector("[data-" + key + "]");
    const records = new Map();
    const usedCursors = new Set();

    let next = null;
    let supply = null;
    let checked = 0;
    let loaded = false;
    let busy = false;

    function display() {
      const rows = [...records.values()].sort((a, b) => (b.block_time ?? 0) - (a.block_time ?? 0));
      const places = rows[0]?.decimals ?? supply?.decimals;
      const total = rows.reduce((sum, row) => sum + BigInt(row.sold_raw), 0n);
      const denominator = supply?.decimals === places && digits.test(supply?.raw || "")
        ? BigInt(supply.raw) : 0n;
      const share = denominator > 0n
        ? Number((total * 10000n + denominator / 2n) / denominator) / 100
        : null;

      q("total").textContent = rows.length ? amount(String(total), places, compact) : "0";
      q("share").textContent = share === null || !Number.isFinite(share) ? "—" : share.toFixed(2) + "%";
      q("count").textContent = String(rows.length);
      q("time").textContent = rows[0]?.block_time ? clock.format(rows[0].block_time * 1000) : "—";
      q("status").textContent = (next ? "Partial history · " : "") +
        checked + " creator-wallet transactions checked" +
        (rows.length ? "." : " · No verified sells found in this sample.");

      const body = root.querySelector("tbody");
      body.replaceChildren();

      for (const sale of rows) {
        const tr = document.createElement("tr");

        cell(tr, sale.block_time ? clock.format(sale.block_time * 1000) : "—");
        cell(tr, amount(sale.sold_raw, sale.decimals, compact));
        cell(tr, sale.proceeds_complete && Array.isArray(sale.received) && sale.received.length
          ? sale.received.map(r => amount(r.raw, r.decimals) + " " + r.unit).join(" + ")
          : "—");

        const link = document.createElement("a");
        link.href = "https://solscan.io/tx/" + encodeURIComponent(sale.signature);
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Solscan ↗";

        cell(tr, "").append(link);
        body.append(tr);
      }

      q("table").hidden = !rows.length;
      q("result").hidden = false;
      q("more").hidden = !next;
    }

    async function read(cursor = null) {
      if (busy) return;

      busy = true;
      q("load").disabled = q("more").disabled = true;
      q("status").textContent = cursor ? "Checking older transactions…" : "Checking creator sells…";

      try {
        const data = await loadPage(mint, cursor);
        if (!root.isConnected) return;

        if (!cursor) {
          records.clear();
          usedCursors.clear();
          checked = 0;
          supply = data.supply;
        } else {
          usedCursors.add(cursor);
        }

        for (const sale of data.items) {
          if (signature.test(sale?.signature || "") && digits.test(sale.sold_raw || "")) {
            records.set(sale.signature, sale);
          }
        }

        next = typeof data.next_cursor === "string" && !usedCursors.has(data.next_cursor)
          ? data.next_cursor : null;

        checked += Number.isSafeInteger(data.checked) ? data.checked : 0;
        loaded = true;
        display();
      } catch (error) {
        q("status").textContent = error.name === "TimeoutError"
          ? "The data source timed out. Try again shortly."
          : error.message;
      } finally {
        busy = false;
        q("load").disabled = q("more").disabled = false;
        q("load").textContent = loaded ? "Refresh" : "Load Dev Sold";
      }
    }

    q("load").addEventListener("click", () => void read());
    q("more").addEventListener("click", () => {
      if (next) void read(next);
    });
  }

  window.RI_DEV_SOLD = { mount };
})();