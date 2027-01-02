(() => {
  "use strict";

  const tabs = [["overview","Overview"],["wallets","Wallets"],["market","Exit & market"],["token","Token & fees"],["project","Project"]];
  const wallets = [
    ["distribution", "Distribution"],
    ["holders", "Top holders"],
    ["insiders", "Linked wallets"],
    ["rug_memory", "Rug Memory"],
    ["bundlers", "Bundler wallets"],
    ["kol", "KOL Holdings"],
    ["creator", "Creator & history"]
  ];
  const premiumWalletTabs = new Set(["insiders", "bundlers", "kol"]);
  const walletPremium = () => { const access = window.RI_PREMIUM?.getAccessState?.(); return access?.admin === true || access?.premium === true; };
  const tools = [["lab","Exit Lab"],["volume","Volume X-Ray"],["early_buyers","Early Buyers"]];
  const paths = {
    cap: "M4 20V13m5 7V9m5 11V5m5 15V3",
    liquidity: "M12 3c-3 4-6 7-6 11a6 6 0 0 0 12 0c0-4-3-7-6-11z",
    price: "M3 12l9-9h8v8l-9 9L3 12zm13-5h.01",
    drop: "m3 6 6 6 4-4 7 7m-6 0h6V9",
    people: "M7 20v-2a5 5 0 0 1 10 0v2m4 0v-2a5 5 0 0 0-3-4M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
    supply: "m3 8 9-5 9 5-9 5-9-5zm0 4 9 5 9-5M3 16l9 5 9-5",
    crown: "m3 5 5 4 4-6 4 6 5-4-2 12H5L3 5zm3 15h12",
    exit: "M3 12h4l2-6 4 12 2-6h6",
    fee: "M5 19 19 5M7 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm10 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"
  };
  const icon = key => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
  const id = name => document.getElementById(name);
  const text = el => el?.textContent.trim() || "";
  const value = name => {
    const result = text(id(name));
    return result === "---" || !result ? "—" : result;
  };
  const write = (el, next) => {
    if (el && el.textContent !== next) el.textContent = next;
  };
  const hide = (el, next) => {
    if (el && el.hidden !== next) el.hidden = next;
  };
  const put = (node, parent) => {
    if (node && node.parentElement !== parent) parent.append(node);
  };
  const field = (name, extra = "") => `<strong data-from="${name}" ${extra}>—</strong>`;
  const lines = items => `<dl class="rsa-lines">${items.map(([label, name]) =>
    `<div><dt>${label}</dt><dd>${field(name)}</dd></div>`).join("")}</dl>`;
  const metrics = (items, style = "") => `<dl class="rsa-metrics ${style}">${items.map(([label, name, symbol]) =>
    `<div>${icon(symbol)}<div><dt>${label}</dt><dd>${field(name, name === "dropFromPeak" ? "data-drop" : "")}</dd></div></div>`).join("")}</dl>`;
  const bar = (items, key, label) => `<div class="rsa-tabs" role="group" aria-label="${label}">${items.map(([name, title]) =>
    `<button type="button" data-${key}="${name}" aria-pressed="false">${key === "wallet" && premiumWalletTabs.has(name) ? icon("crown") : ""}${title}</button>`).join("")}</div>`;
  const card = (title, body) => `<section class="rsa-card"><h3>${title}</h3>${body}</section>`;
  const head = (title, symbol) => `<h3 class="rsa-heading">${icon(symbol)}${title}</h3>`;
  const meter = `<span class="rsa-meter" aria-hidden="true"><i></i></span>`;
  const market = [
    ["Market cap","marketCap","cap"],["Liquidity","liveLiquidity","liquidity"],
    ["24h volume","liveVolume24h","cap"],["Price","livePrice","price"],["From peak at scan","dropFromPeak","drop"]
  ];
  const supply = [["Creator","Dev holdings"],["Insiders","Insider holdings"],["Bundlers","Bundler holdings"],["KOL","KOL holdings"],["Smart money","Smart money"]];
  let dashboard;

  function create(root, quick, legacy, details) {
    const shell = document.createElement("div");
    shell.id = "riScannerAnalysis";
    shell.innerHTML = `
      <div class="rsa-bar">
        ${bar(tabs,"view","Scanner analysis")}
        <div class="rsa-tools">
          ${tools.map(([key, title]) => `<button type="button" data-tool="${key}" aria-label="${title}, Premium" aria-expanded="false" hidden>${icon("crown")}<span>${title}</span></button>`).join("")}
          <button type="button" data-view="trade" aria-pressed="false" hidden>Trade</button>
        </div>
      </div>
      <section id="rsa-overview">
        ${metrics([...market,["Holders","holderCount","people"]])}
        <section class="rsa-card" id="rsa-airdrop" hidden>
          <div class="rsa-head"><h3>Airdrops · SIR</h3><a data-sir-source target="_blank" rel="noopener noreferrer">SIR archive ↗</a></div>
          <dl class="rsa-metrics">
            <div><div><dt>Recipients · SIR reported</dt><dd><strong data-sir-total>—</strong></dd></div></div>
            <div><div><dt>Still infected · SIR reported</dt><dd><strong data-sir-still>—</strong></dd></div></div>
            <div><div><dt>Verified recipient wallets</dt><dd><strong data-sir-verified>—</strong></dd></div></div>
            <div><div><dt>Distributed supply · verified</dt><dd><strong data-sir-share>—</strong></dd></div></div>
            <div><div><dt>Observed recipient balances · 24h</dt><dd><strong data-sir-held>—</strong></dd></div></div>
          </dl>
          <small data-sir-note style="display:block;margin-top:8px"></small>
        </section>
        <div class="rsa-columns">
          <section class="rsa-card">
            <div class="rsa-head"><h3>Risk Signals</h3><small data-risk-count></small></div>
            <div data-risk-list></div>
            <div class="rsa-concentration">${icon("people")}<div><strong>Top 10 holders</strong><small>Share of token supply</small></div>${meter}${field("highlightTop10")}</div>
          </section>

          <div class="rsa-rugi-column">
            ${card("Token Checks",lines([["Mint authority","mintAuthorityStatus"],["Freeze authority","freezeAuthorityStatus"],["Metadata","metadataStatusDetail"]]))}

            <aside class="rsa-rugi-ad" aria-label="RugInspect official token promotion" hidden>

              <img
                class="rsa-rugi-image"
                data-rugi-ad-image
                alt="RugInspect Token"
                width="64"
                height="64"
              >

              <div class="rsa-rugi-content">

                <div class="rsa-rugi-heading">
                  <strong>RugInspect Token</strong>
                  <span class="rsa-rugi-ticker">$RUGI</span>
                  <small>Official token</small>
                  <small class="rsa-rugi-sponsored">Sponsored</small>
                </div>

                <div class="rsa-rugi-contract">

                  <code
                    data-rugi-ad-ca
                    aria-label="RUGI contract address"
                  ></code>

                  <button
                    type="button"
                    class="rsa-rugi-copy"
                    data-rugi-ad-copy
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.7"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="8" y="8" width="12" height="12" rx="2"/>
                      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>
                    </svg>
                    <span aria-live="polite">Copy CA</span>
                  </button>

                </div>
              </div>

            </aside>
          </div>

        </div>
      </section>
      <section id="rsa-wallets" hidden>
        ${bar(wallets,"wallet","Wallet analysis")}
        <section class="rsa-card rsa-premium-gate" data-wallet-lock hidden>
          <div>${icon("crown")}</div>
          <h3 data-wallet-lock-title>Premium required</h3>
          <p>Unlock detailed wallet analysis with RugInspect Premium.</p>
          <a href="#premium">View Premium →</a>
        </section>
        <div data-wallet-panel="distribution">
          ${metrics([["Holders","holderCount","people"],["Top 10 concentration","highlightTop10","cap"],["Supply","tokenSupply","supply"]],"rsa-three")}
          <div class="rsa-columns">
            ${card("Share of supply",`<dl class="rsa-lines">${supply.map(([label,key]) => `<div><dt>${label}</dt><dd data-share="${key}">—</dd></div>`).join("")}</dl><small>Wallet groups may overlap.</small>`)}
            ${card("Holder composition",'<dl class="rsa-lines"><div><dt>Pro holders</dt><dd data-count="Pro holders">—</dd></div><div><dt>New wallets</dt><dd data-count="New wallets">—</dd></div></dl><small data-wallet-status role="status"></small>')}
          </div>
        </div>
        <div data-wallet-panel="holders" hidden>
          <div class="rsa-card rsa-concentration">${icon("people")}<div><strong>Top 10 concentration</strong><small data-top-source>Share of token supply</small></div>${meter}${field("holderTop10")}</div>
          <section class="rsa-card">${head("Top holders","people")}<div data-holder-table></div></section>
        </div>
        <div data-wallet-panel="insiders" hidden>
          ${head("Linked wallets","people")}
          ${metrics([["Linked wallets","insidersDetected","people"],["Networks","rsaNetworkCount","supply"]],"rsa-two")}
          <div class="rsa-table"><table><thead><tr><th>Network</th><th>Type</th><th>Accounts</th><th>Token holdings</th><th>Share of supply</th></tr></thead><tbody data-networks></tbody></table></div>
          <small>Transfer connections do not confirm insider ownership. Networks may overlap.</small>
        </div>
        <div data-wallet-panel="rug_memory" hidden>
          <div data-rug-memory-root></div>
        </div>

        <div data-wallet-panel="kol" hidden>
          <div class="rsa-kol-head">
            <h3>KOL Holdings</h3>
            <strong data-kol-share hidden></strong>
            <span data-kol-coverage hidden></span>
            <button type="button" class="ri-info-reload" data-kol-refresh>Refresh</button>
          </div>

          <div class="rsa-table rsa-kol-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">KOL / Wallet</th>
                  <th scope="col">X profile</th>
                  <th scope="col">Current holdings</th>
                </tr>
              </thead>
              <tbody data-kol-rows></tbody>
            </table>
          </div>

          <small data-kol-status role="status"></small>
        </div>
      </section>
      <section id="rsa-market" hidden>
        ${head("Market overview","cap")}
        ${metrics([...market.slice(0,4),["Peak market cap","peakMarketCap","cap"],market[4]])}
        ${card("Exit analysis",`<dl class="rsa-lines rsa-exit">
          <div><dt>Market movement<small>Recorded market-cap drawdown</small></dt><dd><span data-state="marketStatus">—</span></dd></div>
          <div><dt>Market collapse</dt><dd><span data-state="exitMarketCollapse">—</span></dd></div>
          <div><dt>Major exit event<small data-exit-note></small></dt><dd><span data-state="exitMajorEvent">—</span></dd></div>
        </dl><p data-market-explanation style="margin:10px 0;line-height:1.5"></p><small>On-chain activity alone does not establish fraudulent intent.</small>`)}
        ${card("AI Market Movement",`<p data-chart-label style="font-weight:600;margin:0 0 6px">Waiting for MC analysis</p><p data-chart-description style="line-height:1.5;margin:0"></p><small data-chart-window></small>`)}
      </section>
      <section id="rsa-token" hidden>
        <div class="rsa-platform">${icon("supply")}<span>Launch platform</span> ${field("launchPlatform")}</div>
        <section class="rsa-card">
          <div class="rsa-head">${head("Token & trading fees","fee")}<small data-from="riFeeUpdated"></small></div>
          <div class="rsa-platform">Selected pool ${field("riFeePlatform")} <span data-fee-link></span></div>
          <div class="rsa-fees">
            <section><h4>Token transfer fee</h4><div class="rsa-rate">${field("riTransferFee")}</div>${lines([["Fee cap","riFeeCap"],["Source","riFeeTransferSource"]])}</section>
            <section><h4>Pool trading fee</h4><div class="rsa-rate"><span data-fee-sides>Buy ${field("riFeeBuy")} <span>Sell ${field("riFeeSell")}</span></span><span data-fee-aggregate hidden>${field("riPoolFee")}</span></div>${lines([["Source","riFeePoolSource"]])}<small data-pool-note></small></section>
            <section><h4 data-creator-fee>Creator fee</h4><div class="rsa-rate">${field("riCreatorFee")}</div>${lines([["Charged on","riFeeBasis"]])}<small data-creator-note></small></section>
          </div>
          <small>Fees apply to different amounts. Transfer fees may apply during swaps. Network, routing and app fees are excluded. Unverified fees are shown as —.</small>
        </section>
      </section>
      <section id="rsa-project" hidden>
        <section class="rsa-card rsa-project">
          <div class="rsa-head">
            <h3><span class="rsa-badge">RII</span> Project verification</h3>
            <small data-context-time></small>
            <small data-project-loading role="status" hidden>
              <span class="ri-context__spinner" aria-hidden="true"
                style="display:inline-block;width:12px;height:12px;vertical-align:middle;margin-right:5px"></span>
              Checking project…
            </small>
          </div>
          <div class="rsa-table"><table><thead><tr><th>Check</th><th>Finding</th><th>Status</th><th>Source</th></tr></thead><tbody data-project></tbody></table></div>
          <div data-risk-summary></div>
        </section>
      </section>
      <section id="rsa-premium" hidden></section><section id="rsa-trade" hidden></section>
    `;

    const find = selector => shell.querySelector(selector);
    const all = selector => [...shell.querySelectorAll(selector)];
    const panel = key => find(`#rsa-${key}`);

    const rugiAd = find(".rsa-rugi-ad");
    const rugi = window.RI_RUGI;

    if (
      rugiAd &&
      typeof rugi?.mint === "string" &&
      /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(rugi.mint) &&
      typeof rugi.image === "string" &&
      rugi.image
    ) {
      const address = find("[data-rugi-ad-ca]");
      const copyButton = find("[data-rugi-ad-copy]");
      const copyLabel = copyButton.querySelector("span");
      let copyTimer;

      find("[data-rugi-ad-image]").src = rugi.image;

      address.textContent = rugi.mint;
      address.title = rugi.mint;

      rugiAd.hidden = false;

      copyButton.addEventListener("click", async () => {
        clearTimeout(copyTimer);

        let copied = false;

        try {
          await navigator.clipboard.writeText(rugi.mint);
          copied = true;
        } catch {
          const selection = window.getSelection();

          if (selection) {
            const range = document.createRange();

            range.selectNodeContents(address);
            selection.removeAllRanges();
            selection.addRange(range);

            try {
              copied = document.execCommand("copy");
            } catch {
              copied = false;
            }

            if (copied) selection.removeAllRanges();
          }
        }

        copyLabel.textContent = copied
          ? "Copied!"
          : "Copy manually";

        copyTimer = setTimeout(() => {
          copyLabel.textContent = "Copy CA";
        }, 2000);
      });
    }

    const controls = all(".rsa-tools [data-tool]");
    const originalTool = key => id("riScannerToolsHost")?.querySelector(`[data-embedded-tool="${key}"]`);
    const context = id("riTokenContext");
    const sources = root.querySelector(".results-container");
    const accordion = name => id(name)?.closest(".ri-analysis-accordion");
    const bundler = accordion("bundlerHoldersSection");
    const creator = accordion("creatorWallet");
    let active = "overview";
    let wallet = "distribution";
    let tool = "";
    let contract;
    let networkSignature, projectSignature;
    let publicProject = null, publicFor = "", publicLoading = false, publicFailedAt = 0;
    let publicRevision = 0;

    quick.querySelector(".token-overview").after(shell);
    const initialTrade = context?.previousElementSibling;
    if (initialTrade?.matches(".rt-trade")) put(initialTrade, panel("trade"));
    put(context, panel("overview"));
    put(id("riskSignalsList"), find("[data-risk-list]"));
    put(id("riFeePoolLink"), find("[data-fee-link]"));
    const holderTable = id("holdersTableBody")?.closest(".modern-holder-table-wrapper");
    put(holderTable, find("[data-holder-table]"));

    // Keep the original details together so app.js can reset them and run its lazy loaders.
    put(details, panel("wallets"));
    for (const [node, name] of [[bundler,"bundlers"],[creator,"creator"]]) {
      if (node) node.dataset.walletNative = name;
    }
    if (bundler) {
      const section = id("bundlerHoldersSection");
      const header = document.createElement("div");
      header.className = "rsa-head";
      header.innerHTML = head("Bundler wallets","supply");
      section.prepend(header);
      put(id("riBundlerReload"), header);
    }
    if (creator) {
      const body = creator.querySelector(".ri-accordion-body");
      const header = document.createElement("div");
      header.innerHTML = head("Creator & history","people");
      body.prepend(header);
      const lock = document.createElement("section");
      lock.className = "rsa-card rsa-premium-gate";
      lock.dataset.creatorLock = "";
      lock.innerHTML = `<div>${icon("crown")}</div><h3>Dev Sold &amp; Developer History · Premium required</h3><p>Unlock detailed developer activity with RugInspect Premium.</p><a href="#premium">View Premium →</a>`;
      body.append(lock);
    }

    // Leave the canonical fields attached for the original renderers and timers.
    legacy.className = "rsa-source";
    const stash = document.createElement("div");
    stash.className = "rsa-source";
    for (const selector of [".result-group-market",".result-summary","#riTokenFees",".all-info-button",".all-info-description"]) {
      put(quick.querySelector(selector), stash);
    }
    sources.append(stash);

    function select(next, selectedTool = "") {
      active = next;
      tool = selectedTool;
      all("#riScannerAnalysis > section").forEach(section => hide(section, section.id !== `rsa-${active}`));
      all("[data-view]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.view === active)));
      controls.forEach(button => button.setAttribute("aria-expanded", String(button.dataset.tool === tool)));
      if (active === "project") void loadPublicProject();
      if (active === "wallets") {
        selectWallet(wallet);
      } else {
        window.RI_RUG_MEMORY?.mount(
          find("[data-rug-memory-root]"),
          contract,
          false
        );
      }
    }

    async function walletAuthHeaders() {
      const client = window.RI_ACCOUNT_CLIENT || window.BAGVYR_ADMIN_CLIENT;
      const session = (await client?.auth.getSession())?.data?.session;
      return session?.access_token ? {Authorization: "Bearer " + session.access_token} : {};
    }

    let kolRequest;
    let kolLoadedFor;

    function kolLink(href, label) {
      const link = document.createElement("a");
      link.href = href;
      link.textContent = label;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      return link;
    }

    function renderKol(data) {
      const share = find("[data-kol-share]");
      const coverage = find("[data-kol-coverage]");
      const list = Array.isArray(data?.wallets) ? data.wallets : null;
      const total = data?.totalWallets;

      const percent = value => {
        if (!Number.isFinite(value)) return "—";
        if (value > 0 && value < 0.01) return "<0.01%";
        return value.toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%";
      };

      hide(share, !Number.isFinite(data?.totalPercent));
      write(share, percent(data?.totalPercent) + " of supply");

      hide(coverage, !list && !Number.isSafeInteger(total));
      write(coverage, list
        ? Number.isSafeInteger(total) && total >= list.length
          ? `${list.length} of ${total} wallets listed`
          : `${list.length} wallets listed`
        : `${total} KOL wallets reported`);

      const compact = new Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits: 2
      });

      rows(find("[data-kol-rows]"), (list || []).map(item => {
        const identity = document.createElement("div");
        identity.className = "rsa-kol-identity";

        const name = document.createElement("strong");
        name.textContent = item.label || "Unknown KOL";

        const wallet = kolLink(
          "https://solscan.io/account/" + encodeURIComponent(item.wallet),
          item.wallet.slice(0, 6) + "…" + item.wallet.slice(-4) + " ↗"
        );
        wallet.title = item.wallet;
        identity.append(name, wallet);

        const social = /^[a-z0-9_]{1,15}$/i.test(item.xHandle || "")
          ? kolLink("https://x.com/" + item.xHandle, "@" + item.xHandle + " ↗")
          : "X unavailable";

        const holdings = document.createElement("div");
        holdings.className = "rsa-kol-holdings";

        const amount = document.createElement("span");
        amount.textContent = item.amount === null ? "—"
          : Number(item.amount) > 0 && Number(item.amount) < 0.01
            ? "<0.01 tokens"
            : compact.format(Number(item.amount)) + " tokens";
        if (item.amount !== null) amount.title = item.amount + " tokens";

        const badge = document.createElement("strong");
        badge.textContent = percent(item.holding);
        holdings.append(amount, badge);

        return [identity, social, holdings];
      }));
    }

    async function loadKol(force = false) {
      const mint = contract;
      if (!walletPremium() || !mint || (!force && (kolRequest || kolLoadedFor === mint))) return;

      kolRequest?.abort();
      const request = new AbortController();
      kolRequest = request;
      kolLoadedFor = undefined;

      const button = find("[data-kol-refresh]");
      const status = find("[data-kol-status]");
      button.disabled = true;
      renderKol(null);
      write(status, "Loading KOL holdings…");

      try {
        const response = await fetch(
          "https://bagvyr-api.megafunhousetv.workers.dev/api/kol-holders?ca=" +
            encodeURIComponent(mint),
          { signal: request.signal, headers: await walletAuthHeaders() }
        );
        if (!response.ok) throw new Error("KOL request failed");

        const data = await response.json();
        if (kolRequest !== request || mint !== contract || !walletPremium()) return;
        if (!data.success || data.contract !== mint) {
          throw new Error("Unexpected KOL response");
        }

        renderKol(data);
        write(status, data.wallets === null ? "Wallet list unavailable. Try Refresh."
          : data.wallets.length ? ""
          : "No KOL wallets found in the available holder ranking.");
        kolLoadedFor = mint;
      } catch {
        if (kolRequest === request && mint === contract) {
          write(status, "KOL holdings are temporarily unavailable. Try Refresh.");
        }
      } finally {
        if (kolRequest === request) {
          kolRequest = undefined;
          button.disabled = false;
        }
      }
    }

    function selectWallet(next) {
      wallet = next;
      const locked = premiumWalletTabs.has(wallet) && !walletPremium();
      if (wallet === "kol" && !locked) void loadKol();
      all("[data-wallet]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.wallet === wallet)));
      all("[data-wallet-panel]").forEach(section => hide(section, locked || section.dataset.walletPanel !== wallet));
      const lock = find("[data-wallet-lock]");
      hide(lock, !locked);
      if (locked) write(find("[data-wallet-lock-title]"), (wallets.find(([key]) => key === wallet)?.[1] || "Wallet analysis") + " · Premium required");

      window.RI_RUG_MEMORY?.mount(
        find("[data-rug-memory-root]"),
        contract,
        active === "wallets" && wallet === "rug_memory"
      );

      const native = !locked && wallet === "bundlers" ? bundler : wallet === "creator" ? creator : null;
      hide(details, !native);
      for (const item of details.querySelectorAll(":scope > details")) {
        hide(item, item !== native);
        if (item.open !== (item === native)) item.open = item === native;
      }
    }

    function rows(tbody, list) {
      tbody.replaceChildren(...list.map(cells => {
        const row = document.createElement("tr");
        cells.forEach((content, index) => {
          const cell = document.createElement(index === 0 ? "th" : "td");
          if (!index) cell.scope = "row";
          cell.append(content);
          row.append(cell);
        });
        return row;
      }));
    }

    function updateWallets() {
      const ring = new Map([...id("tokenInfoGrid")?.querySelectorAll(".ri-overview-metric") || []].map(node =>
        [text(node.querySelector(".ri-overview-label")), node]));
      all('[data-wallet-panel="distribution"] [data-share]').forEach(node => {
        const metric = ring.get(node.dataset.share);
        const share = text(metric?.querySelector(".ri-overview-ring strong"));

        write(node, !share || share === "—" ? "No data found" : share);
      });
            all('[data-wallet-panel="distribution"] [data-count]').forEach(node => {
        const label = text(ring.get(node.dataset.count)?.querySelector("small"));
        const counts = label.match(/^([\d,]+) of ([\d,]+) holders$/);
        write(node, counts ? `${counts[1]} / ${counts[2]}` : "—");
      });
      const infoStatus = value("tokenInfoStatus");
      write(find("[data-wallet-status]"), /Token information loaded|Open this section/.test(infoStatus) || infoStatus === "—" ? "" : infoStatus);

      if (!walletPremium()) {
        if (networkSignature !== "locked") {
          networkSignature = "locked";
          find("[data-networks]").replaceChildren();
          write(find('[data-from="rsaNetworkCount"]'), "—");
        }
        return;
      }
      const network = id("insiderNetworks");
      const records = [...network?.querySelectorAll(".ri-network-v2") || []].map((node, index) => [
        `Network ${String(index + 1).padStart(2, "0")}`,
        text(node.querySelector(".insider-network-type")) || "—",
        text(node.querySelector(".insider-network-accounts strong")) || "—",
        text(node.querySelector(".ri-network-token-amount")).replace(/ tokens$/, "") || "—",
        text(node.querySelector(".ri-network-percentage strong")) || "—"
      ]);
      const empty = text(network?.querySelector(".insider-empty")) || "Network data unavailable.";
      const count = value("insidersDetected");
      write(find('[data-from="rsaNetworkCount"]'), records.length ? String(records.length) : count === "0" ? "0" : "—");
      const signature = JSON.stringify([records, empty]);
      if (networkSignature === signature) return;
      networkSignature = signature;
      const body = find("[data-networks]");
      rows(body, records.length ? records : [[empty]]);
      if (!records.length) {
        const cell = body.firstElementChild.firstElementChild;
        cell.colSpan = 5;
        cell.className = "rsa-empty";
      }
    }

    async function loadPublicProject() {
      const ca = contract;
      if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(ca || "")) return;
      if (publicFor === ca && (publicLoading || publicProject || Date.now() - publicFailedAt < 20000)) return;
      const full = context?.riProjectVerification;
      const checked = Date.parse(full?.checked_at || "");
      if (full?.contract === ca && full.website_status && full.x && Date.now() - checked < 30 * 60000) return;
      const request = ++publicRevision;
      publicFor = ca;
      publicLoading = true;
      publicFailedAt = 0;
      updateProject();
      try {
        const config = window.BAGVYR_SUPABASE;
        if (!config?.url || !config?.publishableKey) throw new Error("Project verification is not configured.");
        const response = await fetch(config.url.replace(/\/+$/, "") + "/functions/v1/token-context", {
          method: "POST",
          headers: {apikey: config.publishableKey, "Content-Type": "application/json"},
          body: JSON.stringify({action: "project_public", ca}),
          signal: AbortSignal.timeout(35000)
        });
        const data = await response.json();
        if (!response.ok || data?.success !== true || data.contract !== ca || !data.project_verification) throw new Error("Project verification unavailable.");
        if (request === publicRevision && contract === ca) publicProject = {...data.project_verification, contract: ca};
      } catch {
        if (request === publicRevision) publicFailedAt = Date.now();
      } finally {
        if (request === publicRevision) {
          publicLoading = false;
          updateProject();
        }
      }
    }

    function updateProject() {
      const risk = id("riRiskSummary");
      put(risk, find("[data-risk-summary]"));
      hide(find("[data-risk-summary]"), !risk || risk.hidden);

      const premium = walletPremium();
      const result = context?.riProjectVerification;
      const full = result?.contract === contract ? result : null;
      const basic = publicProject?.contract === contract ? publicProject : null;
      const verified = basic && (!full || Date.parse(basic.checked_at || "") > Date.parse(full.checked_at || "")) ? basic : full || basic;
      const checked = verified?.checked_at ? new Date(verified.checked_at) : null;
      const loading = !verified && (publicLoading || Boolean(
        premium && context && !context.hidden && context.querySelector(".ri-context__spinner")
      ));

      hide(find("[data-project-loading]"), !loading);
      hide(find("[data-context-time]"), loading);

      write(
        find("[data-context-time]"),
        checked && Number.isFinite(checked.getTime())
          ? "Checked " + checked.toLocaleString("en-GB")
          : ""
      );

      const signature = JSON.stringify([contract, verified, premium, premium ? full : null, loading, publicFailedAt]);
      if (signature === projectSignature) return;
      projectSignature = signature;

      const link = (href, label) => {
        try {
          const url = new URL(href);
          if (url.protocol !== "https:" || url.username || url.password) {
            return "—";
          }

          return kolLink(url.href, label);
        } catch {
          return "—";
        }
      };

      const publicX = verified?.x;
      const x = premium ? full?.x : null;
      const claim = premium ? full?.claim : null;

      const websiteFeatures = Array.isArray(claim?.website_features)
        ? claim.website_features
            .filter(feature => typeof feature === "string" && feature.trim())
            .slice(0, 3)
        : [];

      const xUnavailable = {
        x_http_400: "X rejected the lookup request",
        x_http_401: "X API authentication was rejected",
        x_http_402: "X API credits are unavailable",
        x_http_403: "X API denied access to this lookup",
        x_http_404: "X could not find the linked post or profile",
        x_http_429: "X API rate limit reached",
        worker_http_401: "The verification service rejected the server credentials",
        worker_network: "The verification service could not be reached"
      }[x?.reason] || "The X check could not be completed";

      const claimStatus = {
        trade_links: [
          "Links to the matching token found on " +
            (Array.isArray(claim?.trade_platforms)
              ? claim.trade_platforms.join(" and ")
              : "external trading platforms"),
          "Trading links verified"
        ],
        website_tools: [
          [
            claim?.launchForm
              ? (claim.walletRequired
                ? "Launch form opened · Wallet required to launch"
                : "Launch form opened")
              : "",
            claim?.burnDashboard
              ? (claim.burnEmpty
                ? "Burn dashboard opened · No burns shown"
                : "Burn dashboard opened")
              : ""
          ].filter(Boolean).join(" · "),
          "Public interface observed"
        ],
        observed: [
          [
            claim?.claim ? "Claim: " + claim.claim : "",
            "Tested: " + (claim?.action || "Public feature"),
            "Observed: " + (claim?.evidence || "Visible result")
          ].filter(Boolean).join(" · "),
          "Interaction observed"
        ],
        access_required: [
          "Test requires sign-in or a wallet connection",
          "Access required"
        ],
        placeholder: ["Website only presents a launch placeholder", "No public function shown"],
        report: claim?.scannerResult === true
          ? ["Live public scanner tested with the exact token CA · analysis result returned", "Verified"]
          : ["Opened a public verdict or report preview", "Report preview observed"],
        redirect: ["Site attempted to redirect to " + (claim?.host || "another domain"), "Redirect observed"],
        wallet: ["The claim flow asks for a wallet connection", "Requires wallet"],
        recovery_prompt: ["A visible field asks for a recovery phrase or private key", "Phishing risk"],
        no_response: ["Claim button showed no visible response during the read-only test", "Claim unverified"],
        unverified: [
          claim?.claim ? "Website states: " + claim.claim : "No supported public function was confirmed",
          "Unverified"
        ],
        unavailable: ["The page could not be tested in the browser", "Unavailable"],
        browser_unavailable: ["The browser test service could not complete the check", "Unavailable"],
        no_site: ["No public project website was found", "No website"]
      }[claim?.kind] || ["Waiting for project verification", "Not checked"];

      const review = claim?.review?.version === 1 ? claim.review : null;
      const reviewLabel = review?.status === "security_warning" ? "Phishing risk"
        : claim?.kind === "report" && claim?.scannerResult === true ? "Verified"
        : review?.status === "interaction_observed" ? "Interaction observed"
        : review?.status === "endpoint_responded" ? "Public API responded"
        : review?.status === "repository_found" ? "Repository found"
        : review?.category === "Meme / Community" && review?.status === "unconfirmed" ? "Meme / Community"
        : claimStatus[1];
      const resultDetails = document.createElement("div");
      const addLine = (label, value) => {
        if (typeof value !== "string" || !value.trim()) return;
        const p = document.createElement("div"); p.style.cssText="margin:3px 0;overflow-wrap:anywhere;line-height:1.45;";
        const b = document.createElement("strong"); b.textContent=label+": "; p.append(b,document.createTextNode(value)); resultDetails.append(p);
      };
      if (review?.category && review.category !== "Unclear") addLine("AI project type",review.category);
      addLine("Declared purpose",review?.claimed);
      if (websiteFeatures.length) addLine("On the site",websiteFeatures.join(" · "));
      addLine("Browser test",claimStatus[0]);
      addLine("Evidence from source",review?.evidence_quote);
      for (const test of (Array.isArray(review?.tests)?review.tests:[]).slice(0,2)) {
        addLine(test.type==="repository"?"Repository check":"Public API check",test.evidence);
        const a=link(test.url,test.type==="repository"?"View repository ↗":"View public endpoint ↗");
        if(typeof a!=="string")resultDetails.append(a);
      }
      addLine("Not yet confirmed",review?.unconfirmed);
      if (review?.category==="Meme / Community") addLine("Scope","A meme is not penalized merely for lacking a tool. This is not a token safety verdict.");
      const claimBadge = reviewLabel === "Verified" ? document.createElement("span") : reviewLabel;
      if (typeof claimBadge !== "string") {
        claimBadge.textContent = "✓ Verified";
        claimBadge.style.cssText = "color:#91e9ba;font-weight:650;white-space:nowrap;";
        claimBadge.title = "The stated public functionality produced an observed result; not a token safety guarantee.";
      }

      const match = {
        bio: ["Exact CA found in the X bio", "Match in bio"],
        post: ["Exact CA found in the linked post", "Match in post"],
        recent: ["Exact CA found in a public post", "Match in post"],
        pinned: ["Exact CA found in the pinned X post", "Match in pinned post"],
        pinned_cashtag: ["Exact CA found via the pinned cashtag", "Match via pinned cashtag"],
        cashtag_unverified: ["Cashtag found in the pinned post; exact CA not verified", "Unverified"],
        not_found: ["Exact CA not found in the checked X sources", "Not found"],
        unavailable: ["The X check could not be completed", "Unavailable"],
        no_link: ["No X profile or post was linked", "No link"]
      }[x?.status] || ["Waiting for a fresh Token Context result", "Not checked"];

      rows(find("[data-project]"), [
        [
          "Project website",
          verified?.website_finding || (
            verified?.website_status === "limited"
              ? "Website loaded with limited content"
              : verified?.website_status === "content"
                ? "Public page content was retrieved"
                : verified?.website_status === "no_site"
                  ? "No project website was linked"
                  : loading ? "Checking public website…"
                    : publicFailedAt ? "Public website check temporarily unavailable" : "Website content not verified"
          ),
          {
            content: "Content found",
            limited: "Limited content",
            unavailable: "Unavailable",
            no_site: "No website"
          }[verified?.website_status] || (loading ? "Checking…" : publicFailedAt ? "Unavailable" : "Not checked"),
          link(verified?.website, "View page ↗")
        ],
        [
          "X author / profile",
          publicX?.author ? "Account identified: " + publicX.author
            : (publicX?.listedPost || publicX?.listedProfile || publicX?.profile || publicX?.post) ? "X link listed; author not verified"
            : (publicX?.profile_status === "no_link" || publicX?.status === "no_link") ? "No X profile or post was linked"
            : loading ? "Checking X profile…" : "Author not verified",
          publicX?.author ? "Author found"
            : (publicX?.listedPost || publicX?.listedProfile || publicX?.post || publicX?.profile) ? "Link listed"
            : (publicX?.profile_status === "no_link" || publicX?.status === "no_link") ? "No link"
            : loading ? "Checking…" : (verified || publicFailedAt) ? "Unavailable" : "Not checked",
          link(
            publicX?.post || publicX?.profile || publicX?.listedPost || publicX?.listedProfile,
            "View X source ↗"
          )
        ],
        premium ? [
          "Website functions",
          resultDetails,
          claimBadge,
          link(
            claim?.url || full?.website,
            claim?.kind === "report"
              ? "View report ↗"
              : claim?.url ? "View tested page ↗" : "View page ↗"
          )
        ] : ["Website functions", "—", "Premium", "—"],
        premium ? ["Token address on X", ...match, link(x?.evidence, "View evidence ↗")]
          : ["Token address on X", "—", "Premium", "—"]
      ]);
    }

    function update() {
      put(id("riScannerToolsHost"), panel("premium"));
      for (const button of controls) {
        const original = originalTool(button.dataset.tool);
        hide(button, !original || original.hidden || id("riScannerToolsHost").hidden);
        if (button.hidden && tool === button.dataset.tool) select("overview");
      }
      const trade = context?.previousElementSibling;
      if (trade?.matches(".rt-trade")) put(trade, panel("trade"));
      hide(find('[data-view="trade"]'), !panel("trade").querySelector(".rt-trade"));

      for (const out of all('[data-from]:not([data-from="rsaNetworkCount"])')) {
        const current = value(out.dataset.from);
        const drop = out.hasAttribute("data-drop") && /^\d[\d,.]*%$/.test(current) && parseFloat(current) > 0;
        write(out, drop ? `−${current}` : current);
        if (out.hasAttribute("data-drop")) out.dataset.tone = drop ? "danger" : "neutral";
      }
      for (const track of all(".rsa-meter")) {
        const share = Number(text(track.nextElementSibling).replace(/[% ,]/g,""));
        const width = `${Number.isFinite(share) ? Math.max(0, Math.min(100, share)) : 0}%`;
        if (track.firstElementChild.style.width !== width) track.firstElementChild.style.width = width;
      }

      const list = id("riskSignalsList");
      const count = list?.querySelectorAll(".ri-risk-card:not(.ri-risk-empty)").length ?? 0;
      write(find("[data-risk-count]"), list?.childElementCount ? `${count} detected` : "—");
      const label = id("highlightTop10")?.closest(".ri-highlight-card")?.querySelector(".ri-highlight-note");
      write(find("[data-top-source]"), text(label) || "Share of token supply");

      const pending = root.hasAttribute("data-ri-exit-pending");
      for (const status of all("[data-state]")) {
        const raw = value(status.dataset.state);
        const shown = pending && status.dataset.state === "exitMajorEvent" ? "Checking…" : raw;
        write(status, shown === "—" ? "Unavailable" : shown.toLowerCase().replace(/^./, c => c.toUpperCase()));
        status.dataset.tone = /^(DETECTED|MAJOR COLLAPSE DETECTED)$/i.test(shown) ? "danger"
          : /^(NOT DETECTED|NORMAL MARKET MOVEMENT)$/i.test(shown) ? "ok"
          : /PULLBACK|DECLINE/i.test(shown) ? "warn" : "neutral";
      }
      write(find("[data-exit-note]"), !pending && value("exitMajorEvent") === "NOT VERIFIED" ? "Creator wallet activity has not been verified." : "");
      const drop = value("dropFromPeak");
      const dropNumber = /^~?\s*(\d+(?:\.\d+)?)%$/.exec(drop);
      write(find("[data-market-explanation]"), dropNumber
        ? Number(dropNumber[1]) > 0
          ? "At the scan, market cap was " + drop + " below its recorded peak. This does not establish a liquidity withdrawal or creator sell."
          : "No decline from the recorded market-cap peak was measured at the scan."
        : "A reliable peak comparison is not available for this scan.");
      const chart = context?.riChartAnalysis;
      const matchingChart = chart?.contract === contract && chart.metric === "market_cap_usd" && typeof chart.summary === "string" && chart.summary.trim() ? chart : null;
      const chartLabel = matchingChart?.label || "Waiting for MC analysis";
      const chartLabelOut = find("[data-chart-label]");
      write(chartLabelOut, chartLabel);
      if (chartLabelOut) chartLabelOut.dataset.tone = /sharp/i.test(chartLabel) ? "danger" : /fall|down/i.test(chartLabel) ? "warn" : /rising/i.test(chartLabel) ? "ok" : "neutral";
      write(find("[data-chart-description]"), matchingChart ? matchingChart.summary : "MC history appears when available.");
      const from = new Date(matchingChart?.from || "");
      const through = new Date(matchingChart?.through || "");
      write(find("[data-chart-window]"), matchingChart && Number.isFinite(from.getTime()) && Number.isFinite(through.getTime())
        ? "MC data window: " + from.toLocaleString("en-GB") + " – " + through.toLocaleString("en-GB")
        : "");

      const aggregate = value("riFeeBuy") === "—" && value("riFeeSell") === "—" && value("riPoolFee") !== "—";
      hide(find("[data-fee-sides]"), aggregate);
      hide(find("[data-fee-aggregate]"), !aggregate);
      write(find("[data-pool-note]"), text(id("riPoolFee")?.closest("article")?.querySelector("small")));
      const creatorFee = id("riCreatorFee")?.closest("article");
      write(find("[data-creator-fee]"), text(creatorFee?.querySelector("span")) || "Creator fee");
      const feeNote = text(creatorFee?.querySelector("small"));
      write(find("[data-creator-note]"), feeNote === "Selected pool" ? "" : feeNote);

      // A token on another verified launch platform must not link to Pump.fun.
      const pumpLink = id("pumpFunLink");
      const launch = value("launchPlatform");
      if (pumpLink && /(?:meteora|raydium|launchlab|moonshot|bonk|believe|jupiter)/i.test(launch)) {
        hide(pumpLink, true);
        pumpLink.style.setProperty("display", "none", "important");
      } else if (pumpLink) {
        hide(pumpLink, false);
        pumpLink.style.removeProperty("display");
      }
      if (creator) {
        const allowed = walletPremium();
        hide(creator.querySelector("[data-creator-lock]"), allowed);
        hide(id("riDeveloperHistory"), !allowed);
        hide(creator.querySelector(".ri-dev-sold"), !allowed);
      }
      updateWallets();
      updateProject();
    }

    shell.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button) return;

      if (button.hasAttribute("data-kol-refresh")) {
        void loadKol(true);
        return;
      }

      if (button.dataset.view) select(button.dataset.view);
      if (button.dataset.wallet) selectWallet(button.dataset.wallet);
      const key = button.dataset.tool;
      if (key && controls.includes(button) && !button.hidden) {
        const original = originalTool(key);
        if (!original || original.hidden) return;
        select("premium", key);
        if (window.RI_PREMIUM?.getSelectedTool() !== key) original.click();
      }
    });

    document.addEventListener("ri:premium-change", () => {
      if (!walletPremium()) {
        kolRequest?.abort();
        kolRequest = undefined;
        kolLoadedFor = undefined;
        renderKol(null);
      }
      if (active === "wallets") selectWallet(wallet);
      update();
    });

    new MutationObserver(update).observe(root, {
      subtree:true, childList:true, characterData:true, attributes:true,
      attributeFilter:["hidden","data-ri-exit-pending"]
    });

    return next => {
      if (contract !== next) {
        kolRequest?.abort();
        kolRequest = undefined;
        kolLoadedFor = undefined;
        publicRevision++;
        publicProject = null;
        publicFor = "";
        publicLoading = false;
        publicFailedAt = 0;
        contract = next;
        wallet = "distribution";
        select("overview");
      } else if (active === "wallets") {
        selectWallet(wallet);
      }
      update();
    };
  }

  window.RI_SCANNER_ANALYSIS = {
    mount(contract) {
      if (!dashboard) {
        const root = id("resultsSection");
        const quick = root?.querySelector(".quick-result-card");
        const legacy = root?.querySelector(".ri-analysis-layout");
        const details = id("allInfoSection");
        if (!quick || !legacy || !details) return;
        dashboard = create(root, quick, legacy, details);
      }
      dashboard(contract);
    }
  };
})();