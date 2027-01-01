(() => {
  "use strict";

  if (window.RI_DEV_SOLD) return;

  const API = "https://bagvyr-api.megafunhousetv.workers.dev/api/dev-sold";
  const MAX_TRANSACTIONS = 1000;
  const MAX_RETRIES = 3;
  const PAGE_SIZE = 100;
  const mounted = new WeakMap();
  const address = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  const signature = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
  const digits = /^\d{1,32}$/;
  const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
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

  async function loadPage(mint, cursor, limit, signal) {
    const session = (await getClient()?.auth.getSession())?.data?.session;

    const url = new URL(API);
    url.searchParams.set("ca", mint);
    url.searchParams.set("limit", String(limit));
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await fetch(url, {
      cache: "no-store",
      headers: session?.access_token ? { Authorization: "Bearer " + session.access_token } : {},
      signal: AbortSignal.any([signal, AbortSignal.timeout(26000)])
    });
    if (response.status === 401 || response.status === 403) {
      throw Object.assign(new Error("Dev Sold is available with Premium."), { locked: true });
    }
    const data = await response.json().catch(() => null);
    if (!response.ok || data?.success !== true || data.contract !== mint ||
        !Array.isArray(data.items)) {
      const code = /^[A-Z_0-9]{1,40}$/.test(data?.code || "") ? data.code : "";
      const message = data?.error || "Dev Sold unavailable. Try again shortly.";
      const permanent = [400, 404, 405].includes(response.status) ||
        /^(?:ALCHEMY_NOT_CONFIGURED|ALCHEMY_HTTP_40[13]|ALCHEMY_REDIRECT_\d+|INVALID_CURSOR)$/.test(code);
      throw Object.assign(new Error(code ? message + " (" + code + ")" : message), { permanent });
    }
    if (data.history_scope !== "wallet_all_transactions" ||
        !Number.isSafeInteger(data.checked) || data.checked < 0 ||
        data.checked > limit || data.items.length > data.checked ||
        (data.checked === 0 && data.next_cursor != null)) {
      throw Object.assign(new Error("The scan could not verify its transaction coverage."), { permanent: true });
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
    existing?.dispose();

    const root = document.createElement("section");
    root.className = "dh ri-dev-sold";
    root.innerHTML = `
      <div class="ds-head">
        <div>
          <div class="ds-title"><h3>Dev Sold</h3><span class="ds-badge">PREMIUM</span></div>
          <p class="ds-caption">Verified Pump.fun, PumpSwap and Raydium LaunchLab sells. Other observed swaps are labeled separately. Available history may be incomplete.</p>
        </div>
        <div class="ds-actions"><button type="button" data-retry hidden>Retry scan</button></div>
      </div>
      <p class="ds-status" data-status role="status">Checking Premium access…</p>
      <div data-result hidden>
        <div class="ds-metrics">
          <div><span>Detected token outflow</span><strong data-total>—</strong></div>
          <div><span>Share of current supply</span><strong data-share>—</strong></div>
<div><span>Detected transactions</span><strong data-count>—</strong></div>
          <div><span>Last detected</span><strong data-time>—</strong></div>
        </div>
        <div class="ds-scroll" data-table hidden>
          <table>
            <thead><tr><th>Time</th><th>Token outflow</th><th>Received</th><th>Evidence</th><th>Transaction</th></tr></thead>
            <tbody></tbody>
          </table>
        </div>
      </div>
    `;
    anchor.before(root);
    let controller = new AbortController();
    let subscription;
    const dispose = () => {
      controller.abort();
      subscription?.unsubscribe();
      document.removeEventListener("ri:premium-change", refreshAccess);
      root.remove();
    };
    mounted.set(anchor, { mint, root, dispose });

    const q = key => root.querySelector("[data-" + key + "]");
    const records = new Map();
    const usedCursors = new Set();
    let next = null, supply = null, checked = 0, busy = false;
    let userId, walletSource;

    function display(updateRows) {
      const rows = [...records.values()].sort((a, b) => (b.block_time ?? 0) - (a.block_time ?? 0));
      const places = rows[0]?.decimals ?? supply?.decimals;
      const total = rows.reduce((sum, row) => sum + BigInt(row.sold_raw), 0n);
      const denominator = supply?.decimals === places && digits.test(supply?.raw || "")
        ? BigInt(supply.raw) : 0n;
      const share = denominator > 0n
        ? Number((total * 10000n + denominator / 2n) / denominator) / 100
        : null;

      q("total").textContent = amount(String(total), places, compact);
      q("share").textContent = share === null || !Number.isFinite(share) ? "Unavailable" : share.toFixed(2) + "%";
      q("count").textContent = decimal.format(rows.length);
      q("time").textContent = rows[0]?.block_time ? clock.format(rows[0].block_time * 1000) : "Unavailable";

      const progress = decimal.format(checked) + " wallet " + (checked === 1 ? "transaction" : "transactions") + " checked";
      const verifiedCount = rows.filter(row => row.evidence === "decoded_sell").length;
      const likelyCount = rows.filter(row => row.evidence === "observed_swap").length;
      const result = rows.length
        ? decimal.format(verifiedCount) + (verifiedCount === 1 ? " verified sell" : " verified sells") +
          (likelyCount ? " · " + decimal.format(likelyCount) + (likelyCount === 1 ? " likely swap" : " likely swaps") : "")
        : "No supported sales found in the transactions checked";
      const source = walletSource === "direct_mint_authority" ? " · Initial mint authority was the fee payer" :
        walletSource === "verified_launchlab_creation" ? " · Creator recorded in LaunchLab creation" :
        walletSource === "configured_launchlab_creator" ? " · Configured official LaunchLab creator" : "";
      if (next && checked < MAX_TRANSACTIONS) {
        q("status").textContent = "Scanning wallet history… " + progress + " · " +
          (rows.length ? result + " so far" : "No sales found yet");
      } else {
        const coverage = next ? "Scan limit reached" : "Available history scanned";
        q("status").textContent = rows.length
          ? coverage + " · " + progress + " · " + result + source
          : checked > 0 ? "No dev sells found in scanned history." : "No wallet history could be verified.";
      }
      root.querySelector(".ds-caption").hidden = !rows.length && !(next && checked < MAX_TRANSACTIONS);
      root.querySelector(".ds-metrics").hidden = !rows.length;

      if (updateRows) {
        const body = root.querySelector("tbody");
        body.replaceChildren();

        for (const sale of rows) {
          const tr = document.createElement("tr");
          cell(tr, sale.block_time ? clock.format(sale.block_time * 1000) : "Unavailable");
          cell(tr, amount(sale.sold_raw, sale.decimals, compact));
          cell(tr, sale.proceeds_complete && Array.isArray(sale.received) && sale.received.length
            ? sale.received.map(r => amount(r.raw, r.decimals) + " " + r.unit).join(" + ") : "Unavailable");
          cell(tr, sale.evidence === "decoded_sell" ? (sale.platform === "Raydium LaunchLab" ? "Verified sell · Raydium LaunchLab" : "Verified sell") : sale.evidence === "observed_swap" ? "Likely swap" : "Unclassified");
          const link = document.createElement("a");
          link.href = "https://solscan.io/tx/" + encodeURIComponent(sale.signature);
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = "Solscan ↗";
          cell(tr, "").append(link);
          body.append(tr);
        }
      }

      q("table").hidden = !rows.length;
      q("result").hidden = false;
    }

    async function read(cursor = null) {
      if (busy) return;
      const { signal } = controller;
      busy = true;
      root.querySelector(".ds-caption").hidden = false;
      q("retry").hidden = true;
      q("status").textContent = cursor ? "Resuming history scan…" : "Scanning creator wallet history…";
      let pageCursor = cursor;

      if (!cursor) {
        records.clear();
        usedCursors.clear();
        checked = 0;
      }

      try {
        do {
          let data;
          for (let attempt = 0; ; attempt++) {
            if (signal.aborted || !root.isConnected) return;
            try {
              const limit = Math.min(PAGE_SIZE, MAX_TRANSACTIONS - checked);
              data = await loadPage(mint, pageCursor, limit, signal);
              break;
            } catch (error) {
              if (signal.aborted || !root.isConnected) return;
              if (error.locked || error.permanent) throw error;
              if (attempt >= MAX_RETRIES) {
                throw Object.assign(new Error("Data source unavailable after automatic retries. You can retry manually."), { retryable: true });
              }
              const retrySeconds = Math.min(60, 2 ** Math.min(attempt + 1, 6));
              q("status").textContent = "Data source temporarily unavailable · Retrying in " +
                retrySeconds + "s · " + decimal.format(checked) + " transactions checked so far.";
              await new Promise(resolve => setTimeout(resolve, retrySeconds * 1000));
            }
          }
          if (signal.aborted || !root.isConnected) return;

          const olderCursor = data.next_cursor ?? null;
          if (olderCursor !== null && (
            typeof olderCursor !== "string" || !olderCursor ||
            olderCursor === pageCursor || usedCursors.has(olderCursor)
          )) {
            throw new Error("The data source returned an invalid history page.");
          }

          if (!pageCursor) {
            supply = data.supply;
            walletSource = data.wallet_source;
          } else {
            usedCursors.add(pageCursor);
          }

          let updateRows = false;
          for (const sale of data.items) {
            if (signature.test(sale?.signature || "") && digits.test(sale.sold_raw || "") &&
                !records.has(sale.signature)) {
              records.set(sale.signature, sale);
              updateRows = true;
            }
          }
          checked += data.checked;
          next = pageCursor = olderCursor;
          display(updateRows);
        } while (pageCursor && checked < MAX_TRANSACTIONS);
      } catch (error) {
        if (signal.aborted || !root.isConnected) return;
        if (error.locked) {
          q("result").hidden = true;
          q("status").textContent = error.message;
        } else {
          q("status").textContent = checked
            ? "History incomplete · " + decimal.format(checked) + " transactions checked. " + error.message
            : error.message;
          q("retry").hidden = !error.retryable;
        }
      } finally {
        if (!signal.aborted && root.isConnected) busy = false;
      }
    }

    q("retry").addEventListener("click", () => {
      if (!busy && userId && root.isConnected) void read(checked > 0 ? next : null);
    });

    function updateAccess(session) {
      if (!root.isConnected) { subscription?.unsubscribe(); document.removeEventListener("ri:premium-change", refreshAccess); return; }
      const access = window.RI_PREMIUM?.getAccessState?.();
      const entitled = access?.admin === true || access?.premium === true;
      const identity = entitled ? session?.user?.id ?? "guest:premium-event" : null;
      if (identity === userId) return;
      userId = identity;
      controller.abort();
      controller = new AbortController();
      busy = false; checked = 0; next = null; supply = null; walletSource = null;
      records.clear(); usedCursors.clear();
      q("retry").hidden = true; q("result").hidden = true;
      root.querySelector("tbody").replaceChildren();
      if (identity) void read();
      else q("status").textContent = "Dev Sold is available with Premium.";
    }

    async function refreshAccess() {
      if (!root.isConnected) { subscription?.unsubscribe(); document.removeEventListener("ri:premium-change", refreshAccess); return; }
      try {
        const session = (await getClient()?.auth.getSession())?.data?.session;
        updateAccess(session);
      } catch {
        updateAccess(null);
      }
    }

    function start() {
      if (!root.isConnected) return;
      document.addEventListener("ri:premium-change", refreshAccess);
      const auth = getClient()?.auth;
      if (auth) subscription = auth.onAuthStateChange((event, session) => {
        if (event !== "TOKEN_REFRESHED") setTimeout(() => updateAccess(session), 0);
      }).data.subscription;
      void refreshAccess();
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", start, { once: true });
    } else {
      start();
    }
  }

  window.RI_DEV_SOLD = { mount };
})();