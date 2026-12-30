(() => {
  "use strict";

  const root = document.getElementById("trendingRoot");
  if (!root) return;

  const API =
    "https://bagvyr-api.megafunhousetv.workers.dev/api/trending";

  let activeBoard = "trending";
  let data = null;
  let loading = false;

  let inspectedItems = [];
  let inspectedPage = 1;
  let inspectedLoaded = false;
  let inspectedLoading = false;
  let inspectedError = false;
  let inspectedSignature = "";

  const inspectedPageSize = 10;

  const INSPECTED_API = new URL(
    "/api/inspected",
    API
  ).href;

const riBoardLive = new Map();
const riBoardLiveJobs = new Map();

function riPaintBoardMarket() {
  for (const cell of document.querySelectorAll("[data-ri-ad-market-contract]")) {
    const field = riBoardLive.get(cell.dataset.riAdMarketContract)?.marketCapUsd;
    if (field) cell.textContent = money(field.value);
  }

  const rows = root.querySelectorAll(
    "tr[data-ri-market-contract]"
  );

  for (const row of rows) {
    const contract =
      row.dataset.riMarketContract;

const snapshot =
  riBoardLive.get(contract) || {};

  riUpdateInspectedAge(row, snapshot);

    const start = Number(row.dataset.riMarketStart);
    const inspected = row.hasAttribute("data-ri-market-cap-at-check");
    const keys = ["marketCapUsd", "liquidityUsd", "volume24hUsd"];

    keys.forEach((key, index) => {
      const cell = inspected
        ? row.querySelector(`[data-ri-market-field="${key}"]`)
        : row.children[start + index];

      if (!cell) return;

      const field = snapshot[key];
      if (field) {
        cell.textContent = field.unit === "SOL"
          ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(field.value) + " SOL on curve"
          : money(field.value);
      }

      const stale =
        !field ||
        Date.now() - field.time > 60000 ||
        snapshot.failed;

      cell.classList.toggle("ri-market-stale", Boolean(stale));

      cell.title = field
        ? (stale ? "Last known value · " : "Updated · ") +
          new Date(field.time).toLocaleTimeString()
        : "Current value unavailable; showing saved data.";
    });

    const mc = numeric(
      snapshot.marketCapUsd?.value ?? row.dataset.riSavedMarketCap
    );

    if (inspected) {
      const marketNote = row.querySelector(
        '[data-ri-market-field="marketCapUsd"]'
      )?.title;

      riPaintInspectedChange(row, mc, marketNote);
    }

const finished =
  mc !== null &&
  mc < 5000;

    row.classList.toggle(
      "ri-token-finished",
      finished
    );

    let badge = row.querySelector(
      ".ri-finished-badge"
    );

    if (finished && !badge) {
      badge = element(
        "span",
        "ri-finished-badge",
        "Finished · MC below $5K"
      );

      row.querySelector(
        ".ri-trend-token-details"
      )?.append(badge);
    }

    if (!finished) {
      badge?.remove();
    }

    if (badge) {
      badge.title =
        "Based on the last available market cap.";
    }
  }
}

async function riRefreshBoardMarket() {
  if (document.hidden) return;

  const rows = location.hash === "#trending"
    ? root.querySelectorAll("tr[data-ri-market-contract]")
    : [];

  const adValues = document.querySelectorAll(
    ".active-page [data-ri-ad-market-contract]"
  );

  const contracts = [...new Set([
    ...Array.from(rows, row => row.dataset.riMarketContract),
    ...Array.from(adValues, cell => cell.dataset.riAdMarketContract)
  ])].filter(validContract);

  await Promise.allSettled(
    contracts.map(async contract => {
      const previous =
        riBoardLive.get(contract);

      if (
        riBoardLiveJobs.has(contract) ||
        (
          previous &&
          Date.now() - previous.attempt < 25000
        )
      ) {
        return;
      }

      if (
        riBoardLive.size >= 300 &&
        !previous
      ) {
        riBoardLive.delete(
          riBoardLive.keys().next().value
        );
      }

      const snapshot = previous || {};

      snapshot.attempt = Date.now();

      riBoardLive.set(
        contract,
        snapshot
      );

      const job = (async () => {
        try {
          const url = new URL(
            contract === window.RI_RUGI?.mint
              ? "/api/market"
              : "/api/board-market",
            API
          );

          url.searchParams.set(
            "ca",
            contract
          );

          const response = await fetch(url, {
            cache: "no-store",

            signal:
              AbortSignal.timeout(28000)
          });

          if (!response.ok) {
            throw new Error(
              "Market unavailable"
            );
          }

          const result =
            await response.json();

          const time = Date.parse(
            result.timestamp || ""
          );

          if (
            result.success !== true ||
            result.contractAddress !== contract ||
            !Number.isFinite(time) ||
            Date.now() - time > 60000 ||
            time > Date.now() + 10000
          ) {
            throw new Error(
              "Invalid market response"
            );
          }

          const sourceAge = riInspectedAgeSnapshot(result);
          const knownAge = riPreferInspectedAge(snapshot, sourceAge);
          if (knownAge) {
            snapshot.createdAt = knownAge.createdAt;
            snapshot.ageSource = knownAge.ageSource;
          }

          let received = 0;

          for (const key of [
            "marketCapUsd",
            "liquidityUsd",
            "volume24hUsd"
          ]) {
            const value = result[key];

            if (
              typeof value === "number" &&
              Number.isFinite(value) &&
              value >= 0
            ) {
              snapshot[key] = {
                value,
                time
              };

              received++;
            }
          }

          const reserve = result.liquidityScope === "launchlab_curve"
            ? numeric(result.curveReserveSol)
            : null;

          if (reserve !== null) {
            snapshot.liquidityUsd = { value: reserve, time, unit: "SOL" };
            received++;
          } else if (snapshot.liquidityUsd?.unit === "SOL" && result.liquidityScope !== "launchlab_curve") {
            delete snapshot.liquidityUsd;
          }

          snapshot.failed =
            received === 0;

        } catch {
          snapshot.failed = true;
        }
      })();

      riBoardLiveJobs.set(
        contract,
        job
      );

      try {
        await job;

      } finally {
        riBoardLiveJobs.delete(contract);

        riPaintBoardMarket();
      }
    })
  );
}

  function shuffleInspected(items) {
    const shuffled = [...items];

    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(
        Math.random() * (i + 1)
      );

      [shuffled[i], shuffled[j]] =
        [shuffled[j], shuffled[i]];
    }

    return shuffled;
  }


  async function refreshInspected() {
    if (inspectedLoading) return;

    inspectedLoading = true;

    try {
      const response = await fetch(
        INSPECTED_API,
        {
          cache: "no-store",
          signal: AbortSignal.timeout(15000)
        }
      );

      if (!response.ok) {
        throw new Error("Inspected HTTP error.");
      }

      const result = await response.json();

      if (
        result.success !== true ||
        !Array.isArray(result.items)
      ) {
        throw new Error("Invalid inspected response.");
      }

      const seen = new Set();

      const items = result.items.filter(item => {
        if (
          !validContract(item.contract) ||
          typeof item.score !== "number" ||
          !Number.isFinite(item.score) ||
          item.score < 70 ||
          item.score > 100 ||
          seen.has(item.contract)
        ) {
          return false;
        }

        seen.add(item.contract);
        return true;
      }).slice(0, 30);

      const signature = JSON.stringify(
        items.map(item => [
          item.contract,
          item.inspected_at
        ])
      );

      if (signature !== inspectedSignature) {
        inspectedSignature = signature;
        inspectedItems = shuffleInspected(items);
      } else {
        const updated = new Map(
          items.map(item => [
            item.contract,
            item
          ])
        );

        inspectedItems = inspectedItems.map(
          item => updated.get(item.contract) || item
        );
      }

      inspectedLoaded = true;
      inspectedError = false;
    } catch {
      inspectedError = true;
    } finally {
      inspectedLoading = false;

      if (activeBoard === "inspected") {
        render();
      }
    }
  }

function riAgeText(timestamp) {
  const minutes = Math.max(
    0,
    Math.floor(
      (Date.now() - timestamp) / 60000
    )
  );

  if (minutes < 1) return "<1m";
  if (minutes < 60) return minutes + "m";

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return (
      hours + "h " +
      minutes % 60 + "m"
    );
  }

  return (
    Math.floor(hours / 24) + "d " +
    hours % 24 + "h"
  );
}

const riAgePriority = {
  first_indexed_pool: 1,
  mint_creation: 2,
  pump_creation: 3
};

function riInspectedAgeSnapshot(item) {
  const createdAt = Date.parse(item?.token_created_at || "");
  return { createdAt, ageSource: item?.age_source };
}

function riPreferInspectedAge(first, next) {
  const now = Date.now();
  const valid = value => Boolean(Object.hasOwn(riAgePriority, value?.ageSource) &&
    Number.isFinite(value.createdAt) && value.createdAt > 0 && value.createdAt <= now);

  if (!valid(first)) return valid(next) ? next : null;
  if (!valid(next)) return first;

  const firstRank = riAgePriority[first.ageSource];
  const nextRank = riAgePriority[next.ageSource];

  if (nextRank === firstRank && next.ageSource === "first_indexed_pool") {
    return next.createdAt < first.createdAt ? next : first;
  }

  return nextRank >= firstRank ? next : first;
}

function inspectedAgeCell(item) {
  const cell = element("td", "ri-inspected-age");
  const clock = element("span", "ri-age-clock", "◷");
  clock.setAttribute("aria-hidden", "true");
  cell.append(clock, element("span", "ri-age-value", "—"));

  const age = riInspectedAgeSnapshot(item);
  if (riPreferInspectedAge(null, age)) {
    cell.dataset.riAgeTime = String(age.createdAt);
    cell.dataset.riAgeSource = age.ageSource;
  }

  riPaintInspectedAge(cell, riBoardLive.get(item.contract));
  return cell;
}

function riPaintInspectedAge(cell, snapshot) {
  const value = cell.querySelector(".ri-age-value");
  if (!value) return;

  const saved = {
    createdAt: Number(cell.dataset.riAgeTime),
    ageSource: cell.dataset.riAgeSource
  };
  const age = riPreferInspectedAge(saved, snapshot);

  if (!age) {
    value.textContent = "—";
    cell.title = "Token creation time unavailable.";
    return;
  }

  const estimated = age.ageSource === "first_indexed_pool";
  value.textContent = (estimated ? "≈ " : "") + riAgeText(age.createdAt);
  const label = estimated
    ? "Earliest known pool; the token may be older. "
    : age.ageSource === "pump_creation"
      ? "Token creation time from Pump.fun. "
      : "Solana mint initialization time. ";
  cell.title = label + new Date(age.createdAt).toLocaleString();
}

function riUpdateInspectedAge(row, snapshot) {
  const cell = row.querySelector(".ri-inspected-age");
  if (cell) riPaintInspectedAge(cell, snapshot);
}

function riLaunchIcon(kind) {
  const icon = element(
    "span",
    "ri-launch-icon"
  );

  icon.setAttribute(
    "aria-hidden",
    "true"
  );

  icon.innerHTML = kind === "migrated"
    ? `
      <svg viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9"/>
        <path d="m8 12 3 3 5-6"/>
      </svg>
    `
    : `
      <svg viewBox="0 0 24 24">
        <path d="M13 3c1 5-4 6-3 10-2-1-3-3-3-4-3 4-3 10 2 12 6 2 11-2 10-7 0-3-2-6-4-7 1 3 0 4-1 5 0-3 0-6-1-9Z"/>
      </svg>
    `;

  return icon;
}

function inspectedLaunchCell(item) {
  const cell = element(
    "td",
    "ri-inspected-launch"
  );

  const data = item.launch;

  cell.textContent = "—";

  if (
    !data ||
    data.contract !== item.contract
  ) {
    cell.title =
      "Launch status unavailable.";

    return cell;
  }

  const migrated =
    data.status === "migrated";

  const pending =
    data.status === "migration_pending";

  const progress =
    data.progress_percent;

  const bonding =
    data.status === "bonding" &&
    typeof progress === "number" &&
    Number.isFinite(progress) &&
    progress >= 0 &&
    progress <= 100;

  if (
    !migrated &&
    !pending &&
    !bonding
  ) {
    return cell;
  }

  cell.textContent = "";

  cell.dataset.status = migrated
    ? "migrated"
    : pending
      ? "pending"
      : "bonding";

  const card = element(
    "div",
    "ri-launch-card"
  );

  const top = element(
    "div",
    "ri-launch-top"
  );

  const label = element(
    "span",
    "ri-launch-label"
  );

  label.append(
    riLaunchIcon(
      migrated ? "migrated" : "bonding"
    ),

    element(
      "span",
      "",
      migrated
        ? "Migrated"
        : pending
          ? "Migrating"
          : "Bonding"
    )
  );

  top.append(label);

  const checkedAt = Date.parse(
    data.fetched_at || ""
  );

  const stale =
    !Number.isFinite(checkedAt) ||
    Date.now() - checkedAt > 120000;

  cell.title = Number.isFinite(checkedAt)
    ? (
        "Last verified: " +
        new Date(checkedAt).toLocaleString()
      )
    : "Verification time unavailable.";

  if (!migrated && stale) {
    cell.title +=
      " · Showing last verified status.";
  }

  card.append(top);

  if (bonding) {
    top.append(
      element(
        "strong",
        "ri-launch-percent",
        progress.toFixed(2) + "%"
      )
    );

    const bar = element(
      "div",
      "ri-launch-progress"
    );

    bar.setAttribute(
      "role",
      "progressbar"
    );

    bar.setAttribute(
      "aria-label",
      "Last verified bonding progress"
    );

    bar.setAttribute(
      "aria-valuemin",
      "0"
    );

    bar.setAttribute(
      "aria-valuemax",
      "100"
    );

    bar.setAttribute(
      "aria-valuenow",
      String(progress)
    );

    const fill = element("span");

    fill.style.width =
      progress + "%";

    bar.append(fill);
    card.append(bar);
  }

  cell.append(card);

  return cell;
}

  const inspectedChangeFormat = new Intl.NumberFormat("en-US", {
    style: "percent",
    signDisplay: "exceptZero",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  });

  function riPaintInspectedChange(row, currentMarketCap, marketNote) {
    const cell = row.querySelector(".ri-inspected-change");
    if (!cell) return;

    const baseline = numeric(row.dataset.riMarketCapAtCheck);
    const change = baseline > 0 && currentMarketCap !== null
      ? (currentMarketCap - baseline) / baseline
      : NaN;

    if (!Number.isFinite(change)) {
      cell.textContent = "—";
      delete cell.dataset.direction;
      cell.title = "Market cap at check or current market cap unavailable.";
      return;
    }

    cell.textContent = inspectedChangeFormat.format(change);
    cell.dataset.direction = change > 0 ? "up" : change < 0 ? "down" : "flat";
    cell.title = `Market cap at check: ${money(baseline)}` +
      (marketNote ? ` · ${marketNote}` : "");
  }

  function renderInspected() {
    if (!inspectedItems.length) {
      root.append(
        element(
          "div",
          "ri-trend-empty",
          inspectedError
            ? "Unable to load tokens. Retrying automatically."
            : inspectedLoaded
              ? "No inspected tokens match this list yet."
              : "Loading tokens…"
        )
      );

      return;
    }

    const pageCount = Math.ceil(
      inspectedItems.length / inspectedPageSize
    );

    inspectedPage = Math.min(
      Math.max(1, inspectedPage),
      pageCount
    );

    const offset =
      (inspectedPage - 1) * inspectedPageSize;

    const items = inspectedItems.slice(
      offset,
      offset + inspectedPageSize
    );

    const scroll = element("div", "ri-trend-scroll ri-inspected-scroll");
    const table = element("table", "ri-trend-table ri-inspected-table");
    table.setAttribute("role", "table");
    table.setAttribute("aria-label", "Inspected tokens");

    const labels = [
      "#",
      "Token",
      "Score",
      "Market Cap",
      "Since checked",
      "Liquidity",
      "24h Volume",
      "Age",
      "Launch status",
      "Actions"
    ];

    const head = element("thead");
    head.setAttribute("role", "rowgroup");

    const heading = element("tr");
    heading.setAttribute("role", "row");

    for (const label of labels) {
      const cell = element("th", "", label);
      cell.scope = "col";
      cell.setAttribute("role", "columnheader");
      heading.append(cell);
    }

    head.append(heading);
    table.append(head);

    const body = element("tbody");
    body.setAttribute("role", "rowgroup");

    items.forEach((item, index) => {
      const row = element("tr");
      row.setAttribute("role", "row");
      row.dataset.riMarketContract = item.contract;
      row.dataset.riMarketCapAtCheck = item.market_cap_at_check_usd ?? "";
      row.dataset.riSavedMarketCap = item.market_cap_usd ?? "";

      const rank = element("td", "", String(offset + index + 1));
      const tokenCell = riTrendingTokenCell(item);
      tokenCell.querySelector(".ri-trend-score")?.remove();

      const score = element("td");
      score.append(trendingScoreBadge(item));

      const marketCap = element("td", "", money(item.market_cap_usd));
      marketCap.dataset.riMarketField = "marketCapUsd";

      const change = element("td", "ri-inspected-change", "—");

      const liquidity = element("td", "", item.contract === window.RI_RUGI?.mint
        ? "—"
        : money(item.liquidity_usd));
      liquidity.dataset.riMarketField = "liquidityUsd";

      const volume = element("td", "", money(item.volume_24h_usd));
      volume.dataset.riMarketField = "volume24hUsd";

      const analyzeLink = scannerLink(item, "ri-trend-row-analyze");
      analyzeLink.textContent = "Analyze";

      const tradeButton = element(
        "button",
        "rt-button rt-primary rt-trend-trade",
        "Buy / Sell"
      );

      tradeButton.type = "button";
      tradeButton.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();

        window.RI_TRADING?.open(
          item.contract,
          item.symbol || item.name || "TOKEN"
        );
      });

      const actionGroup = element("div", "ri-inspected-action-group");
      actionGroup.append(analyzeLink, tradeButton);

      const actions = element("td", "ri-inspected-actions");
      actions.append(actionGroup);

      const cells = [
        rank,
        tokenCell,
        score,
        marketCap,
        change,
        liquidity,
        volume,
        inspectedAgeCell(item),
        inspectedLaunchCell(item),
        actions
      ];

      cells.forEach((cell, column) => {
        cell.setAttribute("role", "cell");
        cell.dataset.label = labels[column];
        row.append(cell);
      });

      body.append(row);
    });

    table.append(body);
    scroll.append(table);
    root.append(scroll);

    if (pageCount <= 1) return;

    const pagination = element("nav");

    pagination.setAttribute(
      "aria-label",
      "Inspected token pages"
    );

    pagination.style.cssText =
      "display:flex;justify-content:center;" +
      "align-items:center;gap:10px;" +
      "flex-wrap:wrap;margin-top:24px";

    function pageButton(label, target, disabled) {
      const selected =
        typeof label === "number" &&
        target === inspectedPage;

      const button = element(
        "button",
        selected
          ? "rt-button rt-primary"
          : "rt-button",
        String(label)
      );

      button.type = "button";
      button.disabled = disabled;

      if (selected) {
        button.setAttribute(
          "aria-current",
          "page"
        );
      }

      button.addEventListener("click", () => {
        inspectedPage = target;
        render();
      });

      return button;
    }

    pagination.append(
      pageButton(
        "Previous",
        inspectedPage - 1,
        inspectedPage === 1
      )
    );

    for (let page = 1; page <= pageCount; page++) {
      pagination.append(
        pageButton(page, page, false)
      );
    }

    pagination.append(
      pageButton(
        "Next",
        inspectedPage + 1,
        inspectedPage === pageCount
      )
    );

    root.append(pagination);
  }

  const style = document.createElement("style");

  style.textContent = `
    #trendingRoot {
      color: inherit;
      padding-bottom: 32px;
    }

    #trendingRoot button,
    #trendingRoot a {
      font: inherit;
    }

    .ri-trend-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin: 24px 0 16px;
    }

    .ri-trend-tab {
      padding: 11px 20px;
      border: 1px solid rgba(255,255,255,.16);
      border-radius: 12px;
      background: rgba(255,255,255,.04);
      color: inherit;
      cursor: pointer;
    }

    .ri-trend-tab[aria-selected="true"] {
      background: rgba(60,230,145,.12);
      border-color: #3ce691;
      color: #3ce691;
    }

    .ri-trend-status {
      margin: 12px 0;
      font-size: 13px;
      opacity: .7;
    }

    .ri-trend-scroll {
      overflow-x: auto;
      border: 1px solid rgba(255,255,255,.12);
      border-radius: 16px;
      background: rgba(8,18,14,.65);
    }

    .ri-trend-table {
      width: 100%;
      min-width: 760px;
      border-collapse: collapse;
    }

    .ri-trend-table th,
    .ri-trend-table td {
      padding: 15px 14px;
      text-align: right;
      border-bottom: 1px solid rgba(255,255,255,.08);
      white-space: nowrap;
    }

    .ri-trend-table th {
      font-size: 12px;
      opacity: .65;
    }

    .ri-trend-table th:nth-child(2),
    .ri-trend-table td:nth-child(2) {
      text-align: left;
    }

    .ri-trend-table tr:last-child td {
      border-bottom: 0;
    }

    .ri-trend-token {
      display: flex;
      align-items: center;
      gap: 10px;
      color: inherit;
      text-decoration: none;
    }

    .ri-trend-token:hover {
      color: #3ce691;
    }

    .ri-trend-icon {
      width: 38px;
      height: 38px;
      flex-shrink: 0;
      border-radius: 50%;
      object-fit: cover;
      background: rgba(60,230,145,.1);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .ri-trend-name {
      display: block;
      max-width: 220px;
      overflow: hidden;
      text-overflow: ellipsis;
      font-weight: 600;
    }

    .ri-trend-symbol {
      display: block;
      font-size: 12px;
      opacity: .6;
      margin-top: 3px;
    }

    .ri-trend-badge {
      display: inline-block;
      margin-left: 7px;
      font-size: 10px;
      color: #ffd783;
    }

    .ri-trend-ads {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 14px;
      margin-bottom: 24px;
    }

    .ri-trend-ad {
      display: block;
      padding: 18px;
      border: 1px solid rgba(255,205,105,.55);
      border-radius: 16px;
      background: rgba(255,205,105,.05);
      color: inherit;
      text-decoration: none;
    }

    .ri-trend-ad-label {
      display: block;
      color: #ffd783;
      font-size: 10px;
      letter-spacing: 1.5px;
      margin-bottom: 12px;
    }

    .ri-trend-empty {
      padding: 36px 20px;
      border: 1px solid rgba(255,255,255,.12);
      border-radius: 16px;
      text-align: center;
      opacity: .75;
    }

    @media (max-width: 700px) {
      .ri-trend-ads {
        grid-template-columns: 1fr;
      }
    }
  `;

  document.head.appendChild(style);
const designStyle = document.createElement("style");

designStyle.textContent = `
  #trending {
    min-height: 100vh;
    background-color: #020806;
    background-image:
      linear-gradient(
        rgba(2, 8, 6, 0.12),
        rgba(2, 8, 6, 0.4)
      ),
      url("./trending-bg.png");
    background-size: cover;
    background-position: center;
    background-repeat: no-repeat;
    background-attachment: fixed;
  }

  #trending .page-container {
    max-width: 1280px;
    margin-inline: auto;
    padding: 28px 24px 64px;
  }

  #trending .page-section-heading {
    text-align: center;
    margin-bottom: 30px;
  }

  #trending .page-section-heading h2 {
    color: #f3fff9;
    font-size: clamp(30px, 4vw, 48px);
    line-height: 1.15;
    letter-spacing: -1.5px;
    margin: 14px 0;
  }

  #trending .page-section-heading p {
    color: #a6bdb3;
  }

  #trending .eyebrow {
    color: #25ffc0;
    letter-spacing: 3px;
  }

  #trendingRoot .ri-trend-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    padding: 0;
    margin-bottom: 12px;
    background: transparent;
    border: none;
    box-shadow: none;
  }

  #trendingRoot .ri-trend-tab {
    display: block;
    width: 210px;
    height: 70px;
    min-height: 0;
    padding: 0;
    border: none;
    border-radius: 16px;
    background: transparent center / contain no-repeat;
    font-size: 0;
    color: transparent;
    box-shadow: none;
    opacity: 0.65;
    cursor: pointer;
    transition:
      opacity 180ms ease,
      filter 180ms ease,
      transform 180ms ease;
  }

  #trendingRoot .ri-trend-tab::before {
    content: none;
    display: none;
  }

  #trendingRoot .ri-trend-tab:first-child {
    background-image: url("./trending-button.png");
  }

  #trendingRoot .ri-trend-tab:nth-child(2) {
    background-image: url("./new-coins-button.png");
  }

  #trendingRoot .ri-trend-tab[aria-selected="true"] {
    opacity: 1;
    filter: drop-shadow(
      0 0 7px rgba(37, 255, 192, 0.25)
    );
  }

  #trendingRoot .ri-trend-tab:hover {
    opacity: 1;
    transform: translateY(-2px);
  }

  #trendingRoot .ri-trend-tab:focus-visible {
    outline: 2px solid #35ffc0;
    outline-offset: 4px;
  }

#trendingRoot .ri-trend-status {
  display: none;
}

  #trendingRoot .ri-trend-scroll {
    background: rgba(3, 13, 10, 0.92);
    border: 1px solid rgba(159, 209, 187, 0.25);
    border-radius: 18px;
    box-shadow: 0 18px 55px rgba(0, 0, 0, 0.35);
  }

  #trendingRoot .ri-trend-table {
    background: transparent;
  }

  #trendingRoot .ri-trend-table th {
    background: rgba(8, 23, 17, 0.95);
    color: #adc4b8;
    padding-block: 18px;
  }

  #trendingRoot .ri-trend-table td {
    padding-block: 18px;
    border-bottom-color: rgba(159, 209, 187, 0.1);
  }

  #trendingRoot .ri-trend-table tbody tr:hover {
    background: rgba(37, 255, 192, 0.045);
  }

  #trendingRoot .ri-trend-ads {
    gap: 18px;
    margin-bottom: 24px;
  }

  #trendingRoot .ri-trend-ad {
    background: rgba(3, 16, 11, 0.92);
    border: 1px solid rgba(37, 255, 192, 0.6);
    border-radius: 14px;
    padding: 20px;
    min-height: 120px;
    box-sizing: border-box;
  }

  #trendingRoot .ri-trend-ad-label {
    color: #25ffc0;
    font-size: 10px;
    letter-spacing: 2px;
  }

  @media (max-width: 640px) {
    #trending {
      background-attachment: scroll;
      background-size: auto 100vh;
      background-position: center top;
    }

    #trending .page-container {
      padding: 28px 14px 48px;
    }

    #trendingRoot .ri-trend-tabs {
      flex-wrap: nowrap;
      gap: 8px;
    }

    #trendingRoot .ri-trend-tab {
      flex: 1;
      min-width: 0;
      width: auto;
      height: auto;
      aspect-ratio: 3 / 1;
    }
  }
`;

document.head.appendChild(designStyle);

const inspectedStyle = document.createElement("style");

inspectedStyle.textContent = `
  #trendingRoot .ri-inspected-scroll {
    --inspected-width: min(1440px, calc(100vw - 48px));

    container-type: inline-size;
    box-sizing: border-box;
    width: var(--inspected-width);
    max-width: none;
    margin-inline: calc((100% - var(--inspected-width)) / 2);
    overflow: visible;
  }

  #trendingRoot .ri-inspected-table {
    width: 100%;
    min-width: 0;
    table-layout: fixed;
  }

  #trendingRoot .ri-inspected-table :is(th, td) {
    box-sizing: border-box;
    padding: 14px 9px;
    vertical-align: middle;
  }

  #trendingRoot .ri-inspected-table th {
    white-space: normal;
    overflow-wrap: anywhere;
  }

  #trendingRoot .ri-inspected-table th:nth-child(1) { width: 4%; }
  #trendingRoot .ri-inspected-table th:nth-child(2) { width: 21%; }
  #trendingRoot .ri-inspected-table th:nth-child(3) { width: 6%; }
  #trendingRoot .ri-inspected-table th:nth-child(4) { width: 8%; }
  #trendingRoot .ri-inspected-table th:nth-child(5) { width: 8%; }
  #trendingRoot .ri-inspected-table th:nth-child(6) { width: 8%; }
  #trendingRoot .ri-inspected-table th:nth-child(7) { width: 8%; }
  #trendingRoot .ri-inspected-table th:nth-child(8) { width: 8%; }
  #trendingRoot .ri-inspected-table th:nth-child(9) { width: 13%; }
  #trendingRoot .ri-inspected-table th:nth-child(10) { width: 16%; }

  #trendingRoot .ri-inspected-table th:first-child {
    border-top-left-radius: 17px;
  }

  #trendingRoot .ri-inspected-table th:last-child {
    border-top-right-radius: 17px;
  }

  #trendingRoot .ri-inspected-table :is(
    .ri-trend-token,
    .ri-trend-token-details,
    .ri-trend-name-row,
    .ri-trend-name,
    .ri-inspected-launch,
    .ri-launch-card
  ) {
    min-width: 0;
  }

  #trendingRoot .ri-inspected-table .ri-trend-token-details {
    flex: 1;
  }

  #trendingRoot .ri-inspected-table .ri-trend-name-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  #trendingRoot .ri-inspected-table .ri-trend-name-row > button {
    flex: 0 0 auto;
    margin: 0;
  }

  #trendingRoot .ri-inspected-table .ri-trend-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  #trendingRoot .ri-inspected-table .ri-finished-badge {
    box-sizing: border-box;
    max-width: 100%;
    white-space: normal;
  }

  #trendingRoot .ri-inspected-table :is(th, td):nth-child(8) {
    padding-right: 14px;
  }

  #trendingRoot .ri-inspected-table :is(th, td):nth-child(9) {
    text-align: left;
  }

  #trendingRoot .ri-inspected-table .ri-launch-card {
    box-sizing: border-box;
    width: 100%;
    max-width: 100%;
    margin: 0;
  }

  #trendingRoot .ri-inspected-table .ri-launch-top {
    flex-wrap: wrap;
    gap: 4px 8px;
  }

  #trendingRoot .ri-inspected-table .ri-inspected-change {
    color: #a6bdb3;
    font-variant-numeric: tabular-nums;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  #trendingRoot .ri-inspected-table .ri-inspected-change[data-direction="up"] {
    color: #48efb5;
  }

  #trendingRoot .ri-inspected-table .ri-inspected-change[data-direction="down"] {
    color: #ff9a89;
  }

  #trendingRoot .ri-inspected-table .ri-inspected-actions {
    padding-inline: 10px 16px;
  }

  #trendingRoot .ri-inspected-table .ri-inspected-action-group {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  #trendingRoot .ri-inspected-table .ri-inspected-action-group > :is(a, button) {
    display: grid;
    place-items: center;
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    min-height: 38px;
    margin: 0;
    padding: 6px 4px;
    font-size: 12px;
    line-height: 1.15;
    text-align: center;
    white-space: normal;
  }

  @media (max-width: 700px) {
    #trendingRoot .ri-inspected-scroll {
      width: 100%;
      margin-inline: 0;
    }
  }

  @container (max-width: 1080px) {
    #trendingRoot .ri-inspected-table,
    #trendingRoot .ri-inspected-table tbody {
      display: block;
    }

    #trendingRoot .ri-inspected-table thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    #trendingRoot .ri-inspected-table tbody tr {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px 12px;
      padding: 15px 13px;
      border-bottom: 1px solid rgba(159, 209, 187, 0.18);
    }

    #trendingRoot .ri-inspected-table tbody tr:first-child {
      border-radius: 17px 17px 0 0;
    }

    #trendingRoot .ri-inspected-table tbody tr:last-child {
      border-bottom: 0;
      border-radius: 0 0 17px 17px;
    }

    #trendingRoot .ri-inspected-table tbody td {
      min-width: 0;
      padding: 0;
      border: 0;
      text-align: left;
      white-space: normal;
      overflow-wrap: anywhere;
    }

    #trendingRoot .ri-inspected-table tbody td:first-child {
      grid-column: 3;
      grid-row: 1;
      justify-self: end;
      align-self: start;
      padding: 4px 0;
    }

    #trendingRoot .ri-inspected-table tbody td:nth-child(2) {
      grid-column: 1 / -1;
      grid-row: 1;
      padding-inline-end: 30px;
    }

    #trendingRoot .ri-inspected-table tbody td:nth-child(n+3):nth-child(-n+9)::before {
      display: block;
      margin-bottom: 4px;
      color: #a6bdb3;
      font-size: 11px;
      font-weight: 400;
      content: attr(data-label);
    }

    #trendingRoot .ri-inspected-table tbody .ri-inspected-launch,
    #trendingRoot .ri-inspected-table tbody .ri-inspected-actions {
      grid-column: 1 / -1;
      padding: 0;
    }

    #trendingRoot .ri-inspected-table .ri-launch-card {
      max-width: 220px;
    }

    #trendingRoot .ri-inspected-table .ri-inspected-action-group > :is(a, button) {
      min-height: 44px;
    }
  }

  @media (max-width: 700px) {
    #trendingRoot .ri-trend-scroll.ri-inspected-scroll {
      display: block;
      width: 100%;
      min-width: 0;
      max-width: 100%;
      margin-inline: 0;
      overflow: visible;
      border: 0;
      background: transparent;
      box-shadow: none;
    }

    #trendingRoot .ri-inspected-scroll .ri-inspected-table,
    #trendingRoot .ri-inspected-scroll .ri-inspected-table > tbody {
      display: block;
      box-sizing: border-box;
      width: 100% !important;
      min-width: 0 !important;
      max-width: 100%;
      margin: 0;
    }

    #trendingRoot .ri-inspected-scroll .ri-inspected-table > thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    #trendingRoot .ri-inspected-scroll .ri-inspected-table > tbody > tr {
      position: relative;
      display: grid !important;
      grid-template: auto / repeat(2, minmax(0, 1fr)) !important;
      gap: 10px 12px;
      box-sizing: border-box;
      width: 100% !important;
      min-width: 0 !important;
      max-width: 100%;
      margin: 0 0 12px;
      padding: 12px;
      border: 1px solid rgba(159, 209, 187, 0.22);
      border-radius: 16px;
      background: #081c15;
    }

    #trendingRoot .ri-inspected-scroll .ri-inspected-table > tbody > tr > td {
      position: static;
      display: block !important;
      grid-area: auto !important;
      justify-self: stretch;
      align-self: stretch;
      box-sizing: border-box;
      width: auto !important;
      min-width: 0 !important;
      max-width: 100%;
      margin: 0;
      padding: 6px 0 0 !important;
      border: 0;
      border-top: 1px solid rgba(159, 209, 187, 0.12);
      text-align: left !important;
      white-space: normal;
      overflow-wrap: anywhere;
      line-height: 1.35;
    }

    #trendingRoot .ri-inspected-scroll .ri-inspected-table > tbody > tr > td:first-child {
      position: absolute;
      inset: 12px auto auto 12px;
      width: 24px !important;
      padding: 0 !important;
      border: 0;
      color: #a6bdb3;
      font-size: 11px;
      line-height: 40px;
      text-align: center !important;
    }

    #trendingRoot .ri-inspected-scroll .ri-inspected-table > tbody > tr > td:nth-child(2),
    #trendingRoot .ri-inspected-scroll .ri-inspected-table > tbody > tr > .ri-inspected-launch,
    #trendingRoot .ri-inspected-scroll .ri-inspected-table > tbody > tr > .ri-inspected-actions {
      grid-column: 1 / -1 !important;
    }

    #trendingRoot .ri-inspected-scroll .ri-inspected-table > tbody > tr > td:nth-child(2) {
      padding: 0 0 0 30px !important;
      border: 0;
    }

    #trendingRoot .ri-inspected-scroll .ri-inspected-table > tbody > tr > td::before {
      content: none;
    }

    #trendingRoot .ri-inspected-scroll .ri-inspected-table > tbody > tr > td:nth-child(n+3):nth-child(-n+9)::before {
      display: block;
      margin-bottom: 4px;
      color: #a6bdb3;
      font-size: 11px;
      font-weight: 400;
      content: attr(data-label);
    }

    #trendingRoot .ri-inspected-scroll .ri-trend-token,
    #trendingRoot .ri-inspected-scroll .ri-trend-name-row {
      width: 100%;
      min-width: 0;
    }

    #trendingRoot .ri-inspected-scroll .ri-trend-name-row > .ri-trend-name {
      flex: 1;
    }

    #trendingRoot .ri-inspected-scroll .ri-trend-symbol {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    #trendingRoot .ri-inspected-scroll .ri-launch-card {
      max-width: none;
    }

    #trendingRoot .ri-inspected-scroll .ri-inspected-action-group {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }

    #trendingRoot .ri-inspected-scroll .ri-inspected-action-group > :is(a, button) {
      display: grid !important;
      width: 100% !important;
      min-width: 0;
      min-height: 44px;
    }
  }
`;

document.head.appendChild(inspectedStyle);

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function validContract(value) {
    return (
      typeof value === "string" &&
      /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)
    );
  }

  function numeric(value) {
    if (
      value === null ||
      value === undefined ||
      typeof value === "boolean" ||
      String(value).trim() === ""
    ) return null;

    const number = Number(value);
    return Number.isFinite(number) && number >= 0
      ? number
      : null;
  }

  function money(value) {
    const number = numeric(value);

    if (number === null) return "—";
    if (number === 0) return "$0";
    if (number < 0.01) return "<$0.01";

    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      notation: "compact",
      maximumFractionDigits: 2
    }).format(number);
  }

  function holders(value) {
    const number = numeric(value);
    return number === null
      ? "—"
      : new Intl.NumberFormat("en-US").format(number);
  }

  function age(value) {
    const timestamp = Date.parse(value);
    if (!Number.isFinite(timestamp)) return "—";

    const minutes = Math.max(
      0,
      Math.floor((Date.now() - timestamp) / 60000)
    );

    if (minutes < 60) return `${minutes}m`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;

    return `${Math.floor(minutes / 1440)}d`;
  }

const trendingImageCache = new Map();

const trendingImageQueue = [];
let trendingImageActive = 0;

function normalizeTrendingImage(value) {
  if (
    typeof value !== "string" ||
    !value.trim()
  ) {
    return null;
  }

  let source = value.trim();

  if (source.startsWith("ipfs://")) {
    let path = source.slice(7);

    if (path.startsWith("ipfs/")) {
      path = path.slice(5);
    }

    source = "https://ipfs.io/ipfs/" + path;

  } else if (source.startsWith("ar://")) {
    source =
      "https://arweave.net/" +
      source.slice(5);
  }

  if (source.startsWith("//")) {
    source = "https:" + source;
  }

  try {
    const url = new URL(source);

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password
    )
      ? url.href
      : null;

  } catch {
    return null;
  }
}

function runTrendingImageQueue() {
  while (
    trendingImageActive < 3 &&
    trendingImageQueue.length
  ) {
    const job = trendingImageQueue.shift();

    trendingImageActive++;

    Promise.resolve()
      .then(job.task)
      .then(job.resolve, job.reject)
      .finally(() => {
        trendingImageActive--;
        runTrendingImageQueue();
      });
  }
}

function queueTrendingImageRequest(task) {
  return new Promise((resolve, reject) => {
    trendingImageQueue.push({
      task,
      resolve,
      reject
    });

    runTrendingImageQueue();
  });
}

async function getTrendingScanImages(
  contract,
  fallback = ""
) {
  if (!validContract(contract)) {
    return [];
  }

  const key =
    contract + ":" + fallback;

  const cached =
    trendingImageCache.get(key);

  if (
    cached &&
    cached.expires > Date.now()
  ) {
    return cached.job;
  }

  const entry = {
    expires: Date.now() + 30000,
    job: null
  };

  entry.job = queueTrendingImageRequest(
    async () => {
      try {
        const url = new URL(
          "/api/token-images",
          API
        );

        url.searchParams.set(
          "ca",
          contract
        );

        if (fallback) {
          url.searchParams.set(
            "fallback",
            fallback
          );
        }

        const response = await fetch(url, {
          signal:
            AbortSignal.timeout(25000)
        });

        if (!response.ok) {
          return [];
        }

        const result =
          await response.json();

        if (
          result.success !== true ||
          result.contract !== contract ||
          !Array.isArray(result.images)
        ) {
          return [];
        }

        const images = [
          ...new Set(
            result.images.flatMap(
              trendingImageVariants
            )
          )
        ];

        if (images.length) {
          entry.expires =
            Date.now() + 3600000;
        }

        return images;

      } catch {
        return [];
      }
    }
  );

  if (trendingImageCache.size >= 300) {
    trendingImageCache.delete(
      trendingImageCache.keys().next().value
    );
  }

  trendingImageCache.set(
    key,
    entry
  );

  return entry.job;
}

function trendingImageVariants(value) {
  const original = normalizeTrendingImage(value);

  if (!original) return [];

  try {
    const parsed = new URL(original);
    const hostname = parsed.hostname.toLowerCase();

    // Irys: skús rovnaký súbor cez Arweave.
if (hostname === "gateway.irys.xyz") {
  const transactionId = parsed.pathname.slice(1);

  if (/^[A-Za-z0-9_-]{43}$/.test(transactionId)) {
    const proxy = new URL(API, window.location.href);

    proxy.pathname = "/api/irys-image";
    proxy.search = "";
    proxy.hash = "";
    proxy.searchParams.set("id", transactionId);

    return [
      proxy.toString(),
      "https://arweave.net/" + transactionId,
      original
    ];
  }

  return [original];
}

    // Zachované náhradné načítanie pre IPFS.
    const marker = "/ipfs/";
    const position = parsed.pathname.indexOf(marker);

    if (position === -1) return [original];

    const ipfsPath = parsed.pathname.slice(
      position + marker.length
    );

    if (!ipfsPath) return [original];

    return [
      ...new Set([
        original,
        "https://gateway.pinata.cloud/ipfs/" +
          ipfsPath + parsed.search,
        "https://dweb.link/ipfs/" +
          ipfsPath + parsed.search,
        "https://ipfs.io/ipfs/" +
          ipfsPath + parsed.search
      ])
    ];
  } catch {
    return [original];
  }
}

const trendingDexImageCache = new Map();

async function getTrendingDexImages(contract) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(contract || "")) {
    return [];
  }

  if (trendingDexImageCache.has(contract)) {
    return trendingDexImageCache.get(contract);
  }

  const request = queueTrendingImageRequest(async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(
        "https://api.dexscreener.com/token-pairs/v1/solana/" +
          encodeURIComponent(contract),
        { signal: controller.signal }
      );

      if (!response.ok) {
        throw new Error("Dex images HTTP " + response.status);
      }

      const pairs = await response.json();

      if (!Array.isArray(pairs)) return [];

      return [
        ...new Set(
          pairs
            .filter(pair =>
              pair?.chainId === "solana" &&
              pair?.baseToken?.address === contract
            )
            .sort((a, b) =>
              Number(b?.liquidity?.usd || 0) -
              Number(a?.liquidity?.usd || 0)
            )
            .flatMap(pair => [
              pair?.info?.imageUrl,
              pair?.baseToken?.imageUrl
            ])
            .map(normalizeTrendingImage)
            .filter(Boolean)
        )
      ];
    } finally {
      clearTimeout(timeout);
    }
  });

  trendingDexImageCache.set(contract, request);

  try {
    const images = await request;

    if (!images.length) {
      trendingDexImageCache.delete(contract);
    }

    return images;
  } catch {
    trendingDexImageCache.delete(contract);
    return [];
  }
}

const riGoodTrendingImages = new Map();

function tokenIcon(item) {
  const container = element(
    "span",
    "ri-trend-icon"
  );

  container.textContent = String(
    item.symbol ||
    item.name ||
    "?"
  )
    .slice(0, 1)
    .toUpperCase();

  const rugi = window.RI_RUGI;
  if (item.contract === rugi?.mint) {
    const img = new Image();
    img.alt = "";
    img.decoding = "async";
    img.style.cssText = "display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit;";
    img.onload = () => container.replaceChildren(img);
    img.src = rugi.image;
    return container;
  }

  void (async () => {
    // Počkáme na vloženie riadka do stránky.
    await Promise.resolve();

    const cached =
      riGoodTrendingImages.get(
        item.contract
      );

    const initial = [
      cached &&
      cached.expires > Date.now()
        ? cached.url
        : null,

      item.image_url
    ].flatMap(trendingImageVariants);

    const sources = [
      () => initial,

      () => getTrendingDexImages(
        item.contract
      ),

      () => getTrendingScanImages(
        item.contract
      ),

      () => getTrendingScanImages(
        item.contract,
        "binance"
      ),

      () => getTrendingScanImages(
        item.contract,
        "jupiter"
      )
    ];

    const tried = new Set();

    for (const source of sources) {
      if (!container.isConnected) {
        return;
      }

      for (const url of await source()) {
        if (!container.isConnected) {
          return;
        }

        if (tried.has(url)) {
          continue;
        }

        tried.add(url);

        const image = await new Promise(
          resolve => {
            const img = new Image();

            img.alt = "";
            img.decoding = "async";

            img.referrerPolicy =
              "no-referrer";

            img.style.cssText =
              "display:block;" +
              "width:100%;" +
              "height:100%;" +
              "object-fit:cover;" +
              "border-radius:inherit;";

            let done = false;

            const finish = ok => {
              if (done) return;

              done = true;

              clearTimeout(timer);

              img.onload = null;
              img.onerror = null;

              if (!ok) {
                img.removeAttribute("src");
              }

              resolve(ok ? img : null);
            };

            const timer = setTimeout(
              () => finish(false),
              6000
            );

            img.onload = () => {
              finish(
                img.naturalWidth > 0
              );
            };

            img.onerror = () => {
              finish(false);
            };

            img.src = url;
          }
        );

        if (!container.isConnected) {
          return;
        }

        if (!image) {
          continue;
        }

        container.replaceChildren(image);

        if (
          riGoodTrendingImages.size >= 300
        ) {
          riGoodTrendingImages.delete(
            riGoodTrendingImages
              .keys()
              .next()
              .value
          );
        }

        riGoodTrendingImages.set(
          item.contract,
          {
            url,

            expires:
              Date.now() + 900000
          }
        );

        return;
      }
    }
  })().catch(() => {});

  return container;
}

const trendingScoreCache = new Map();
const trendingScoreQueue = [];

let trendingScoreActive = 0;


function queueTrendingScore(run) {
  return new Promise((resolve, reject) => {
    trendingScoreQueue.push({
      run,
      resolve,
      reject
    });

    runTrendingScoreQueue();
  });
}


function runTrendingScoreQueue() {
  while (
    trendingScoreActive < 2 &&
    trendingScoreQueue.length > 0
  ) {
    const job = trendingScoreQueue.shift();

    trendingScoreActive++;

    Promise.resolve()
      .then(job.run)
      .then(job.resolve, job.reject)
      .finally(() => {
        trendingScoreActive--;
        runTrendingScoreQueue();
      });
  }
}


function riValidDisplayScore(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  );
}


function riPaintScore(badge, score) {
  const rugi = window.RI_RUGI;
  if (badge.dataset.contract === rugi?.mint) score = rugi.score;
  if (!riValidDisplayScore(score)) return;

  const color =
    score >= 80 ? "green" :
    score >= 60 ? "yellow" :
    score >= 40 ? "orange" :
    "red";

  badge.className =
    "ri-trend-score ri-trend-score--" +
    color;

  badge.textContent =
    Math.round(score) + "/100";

  badge.setAttribute(
    "aria-label",
    `Score ${Math.round(score)} out of 100`
  );
}


function riPaintAllScores(contract, score) {
  document
    .querySelectorAll(
      ".ri-trend-score[data-contract]"
    )
    .forEach(badge => {
      if (badge.dataset.contract === contract) {
        riPaintScore(badge, score);
      }
    });
}


function getTrendingScore(contract) {
  let entry = trendingScoreCache.get(contract);

  if (!entry) {
    entry = {
      score: null,
      measuredAt: null,
      nextCheck: 0,
      promise: null
    };

    trendingScoreCache.set(contract, entry);
  }

  if (entry.promise) {
    return entry.promise;
  }

  if (entry.nextCheck > Date.now()) {
    return Promise.resolve(entry.score);
  }

  entry.promise = queueTrendingScore(async () => {
    const controller = new AbortController();

    const timeout = setTimeout(
      () => controller.abort(),
      35000
    );

    try {
      const response = await fetch(
        "https://bagvyr-api.megafunhousetv.workers.dev" +
        "/api/trending-score?ca=" +
        encodeURIComponent(contract),
        {
          cache: "no-store",
          signal: controller.signal
        }
      );

      if (!response.ok) {
        throw new Error("Score request failed.");
      }

      const result = await response.json();

      if (
        result?.success !== true ||
        result.contract !== contract
      ) {
        throw new Error(
          "Invalid score response."
        );
      }

      const measured = Date.parse(
        result.measured_at || ""
      );

      const previous = Date.parse(
        entry.measuredAt || ""
      );

      if (
        riValidDisplayScore(result.score) &&
        Number.isFinite(measured)
      ) {
        if (
          !Number.isFinite(previous) ||
          measured >= previous
        ) {
          entry.score = Math.round(result.score);
          entry.measuredAt = result.measured_at;
        }

        entry.nextCheck = result.stale
          ? Date.now() + 15000
          : Date.now() + Math.max(
              1000,
              Math.min(
                180000,
                measured + 180000 - Date.now()
              )
            );
      } else {
        entry.nextCheck = Date.now() + 15000;
      }

      riPaintAllScores(
        contract,
        entry.score
      );

      return entry.score;
    } catch {
      entry.nextCheck = Date.now() + 30000;

      return entry.score;
    } finally {
      clearTimeout(timeout);
      entry.promise = null;
    }
  });

  return entry.promise;
}


function trendingScoreBadge(item) {
  const badge = element(
    "span",
    "ri-trend-score ri-trend-score--unknown",
    "—/100"
  );

  badge.dataset.contract =
    item.contract;

  badge.setAttribute(
    "aria-label",
    "Score unavailable"
  );

  // Skóre už prišlo spolu so zoznamom.
  riPaintScore(
    badge,
    item.score
  );

  const measured = Date.parse(
    item.score_measured_at || ""
  );

  if (
    Number.isFinite(measured)
  ) {
    badge.title =
      "Last score check: " +
      new Date(
        measured
      ).toLocaleString();
  }

  return badge;
}

function riTrendingCopyButton(item) {
  const button = element(
    "button",
    "ri-trend-copy"
  );

  button.type = "button";
  button.title =
    "Copy contract address";

  button.setAttribute(
    "aria-label",
    "Copy contract address for " +
    (
      item.name ||
      item.symbol ||
      item.contract
    )
  );

  button.innerHTML = `
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <rect
        x="8"
        y="8"
        width="12"
        height="12"
        rx="2"
      />
      <path d="M16 8V4H4v12h4"/>
    </svg>

    <span>CA</span>
  `;

  button.addEventListener(
    "click",
    async event => {
      event.preventDefault();
      event.stopPropagation();

      if (
        !validContract(item.contract)
      ) {
        return;
      }

      button.disabled = true;

      let copied = false;

      try {
        if (
          navigator.clipboard?.writeText
        ) {
          await navigator.clipboard
            .writeText(item.contract);

          copied = true;
        }
      } catch {}

      if (!copied) {
        const input =
          document.createElement(
            "textarea"
          );

        input.value =
          item.contract;

        input.readOnly = true;

        input.style.cssText =
          "position:fixed;" +
          "left:-9999px;" +
          "top:0;";

        document.body.append(input);

        try {
          input.select();

          copied =
            document.execCommand(
              "copy"
            );
        } catch {
        } finally {
          input.remove();
        }

        button.focus({
          preventScroll: true
        });
      }

      button.querySelector(
        "span"
      ).textContent =
        copied
          ? "Copied"
          : "Failed";

      button.title =
        copied
          ? "Contract address copied"
          : "Could not copy. Try again.";

      setTimeout(() => {
        button.querySelector(
          "span"
        ).textContent = "CA";

        button.title =
          "Copy contract address";

        button.disabled = false;
      }, 1500);
    }
  );

  return button;
}


function riTrendingTokenCell(item) {
  const cell = element("td");

  const content = element(
    "span",
    "ri-trend-token"
  );

  const avatar = scannerLink(
    item,
    "ri-trend-avatar-link"
  );

  avatar.append(
    tokenIcon(item)
  );

  const details = element(
    "span",
    "ri-trend-token-details"
  );

  const nameRow = element(
    "span",
    "ri-trend-name-row"
  );

  const name = scannerLink(
    item,
    "ri-trend-name"
  );

  name.textContent =
    item.name ||
    item.symbol ||
    "Unknown token";

  nameRow.append(
    name,
    riTrendingCopyButton(item)
  );

  details.append(
    nameRow,

    element(
      "span",
      "ri-trend-symbol",

      item.symbol ||
      `${item.contract.slice(0, 6)}…`
    )
  );

  if (item.featured) {
    details.append(
      element(
        "span",
        "ri-trend-badge",
        "FEATURED"
      )
    );
  }

  content.append(
    avatar,
    details,
    trendingScoreBadge(item)
  );

  cell.append(content);

  return cell;
}


function riTrendingAthCell(item) {
  const cell = element(
    "td",
    "ri-trend-ath"
  );

  const value =
    numeric(
      item.ath_drop_percent
    );

  const measured =
    Date.parse(
      item.ath_measured_at || ""
    );

  const now = Date.now();

  if (
    value === null ||
    value > 100 ||
    !Number.isFinite(measured) ||
    measured > now
  ) {
    cell.textContent = "—";

    cell.classList.add(
      "ri-trend-ath--unknown"
    );

    cell.title =
      "ATH drop unavailable or " +
      "awaiting a fresh analysis.";

    return cell;
  }

  cell.textContent =
    value === 0
      ? "0%"
      : value < 0.01
        ? "<0.01%"
        : "−" +
          new Intl.NumberFormat(
            "en-US",
            {
              maximumFractionDigits: 2
            }
          ).format(value) +
          "%";

  if (value > 0) {
    cell.classList.add(
      "ri-trend-ath--drop"
    );
  }

  cell.title =
    "Market cap decline from ATH. " +
    "Last checked: " +
    new Date(
      measured
    ).toLocaleString();

  return cell;
}

function tokenContent(item) {
  const content = element("span", "ri-trend-token");

  content.append(tokenIcon(item));

  const details = element(
    "span",
    "ri-trend-token-details"
  );

  details.append(
    element(
      "span",
      "ri-trend-name",
      item.name || item.symbol || "Unknown token"
    ),

    element(
      "span",
      "ri-trend-symbol",
      item.symbol || `${item.contract.slice(0, 6)}…`
    )
  );

  if (item.featured) {
    details.append(
      element("span", "ri-trend-badge", "FEATURED")
    );
  }

  content.append(
    details,
    trendingScoreBadge(item)
  );

  return content;
}

  function scannerLink(item, className) {
    const link = element("a", className);
    link.href = "#scanner";

    link.addEventListener("click", () => {
      const input = document.getElementById("contractInput");
      if (input) input.value = item.contract;

      // Spustí existujúci scanner po prepnutí stránky.
      setTimeout(() => {
        if (typeof analyzeToken === "function") {
          analyzeToken(item.contract);
        }
      }, 0);
    });

    return link;
  }

  function notExpired(item) {
    if (!item.expires_at) return true;

    const expiry = Date.parse(item.expires_at);
    return Number.isFinite(expiry) && expiry > Date.now();
  }

let homeAdsSignature = "";

function riAdMarketValue(item, tag, className) {
  const isRugi = item.contract === window.RI_RUGI?.mint;
  const value = isRugi
    ? riBoardLive.get(item.contract)?.marketCapUsd?.value
    : item.market_cap_usd;

  const cell = element(tag, className, money(value));
  if (isRugi) cell.dataset.riAdMarketContract = item.contract;
  return cell;
}

function renderHomeAdvertisements(items) {
  const home = document.getElementById("home");
  const hero = home?.querySelector(".hero-content");

  if (!home || !hero) return;

  const ads = items.filter(item =>
    [1, 2, 3].includes(Number(item.slot))
  );

  let stage = home.querySelector(".ri-home-ad-stage");

  if (!ads.length) {
    if (stage) stage.replaceWith(hero);

    home.classList.remove("ri-home-has-ads");
    homeAdsSignature = "";
    return;
  }

  const signature = JSON.stringify({
    ads,
    scoreRefresh: Math.floor(Date.now() / 180000)
  });

  if (signature === homeAdsSignature && stage) return;

  homeAdsSignature = signature;

  if (!stage) {
    stage = element("div", "ri-home-ad-stage");
    hero.before(stage);
    stage.append(hero);
  }

  home.classList.add("ri-home-has-ads");

  stage.querySelectorAll(".ri-home-ad").forEach(ad => {
    ad.remove();
  });

  for (const item of ads) {
    const slot = Number(item.slot);
    const name = item.name || item.symbol || "Token";

    const ad = element(
      "aside",
      `ri-home-ad ri-home-ad--${slot}`
    );

    ad.setAttribute(
      "aria-label",
      `Advertisement: ${name}`
    );

    const label = element(
      "span",
      "ri-home-ad-label",
      "ADVERTISEMENT"
    );

    const identity = scannerLink(
      item,
      "ri-home-ad-identity"
    );

    identity.setAttribute(
      "aria-label",
      `Analyze ${name}`
    );

    const icon = tokenIcon(item);

    const names = element(
      "span",
      "ri-home-ad-names"
    );

    names.append(
      element("strong", "ri-home-ad-name", name),
      element(
        "span",
        "ri-home-ad-symbol",
        item.symbol || ""
      )
    );

    identity.append(icon, names);

    const stats = element(
      "div",
      "ri-home-ad-stats"
    );

    const score = element(
      "div",
      "ri-home-ad-stat ri-home-ad-stat--score"
    );

    score.append(
      element("span", "ri-home-ad-caption", "Score"),
      trendingScoreBadge(item)
    );

    const marketCap = element(
      "div",
      "ri-home-ad-stat ri-home-ad-stat--market"
    );

    marketCap.append(
      element("span", "ri-home-ad-caption", "Market cap"),
      riAdMarketValue(item, "strong", "ri-home-ad-value")
    );

    stats.append(score, marketCap);

    const action = scannerLink(
      item,
      "ri-home-ad-action"
    );

    action.textContent = "Analyze token";

    action.setAttribute(
      "aria-label",
      `Analyze ${name}`
    );

    ad.append(label, identity, stats, action);
    stage.append(ad);
  }
}

function riTrendingAllowed(item) {
  return (
    typeof item.score === "number" &&
    Number.isFinite(item.score) &&
    item.score >= 80 &&
    item.score <= 100
  );
}

  function render() {
    if (activeBoard === "kol" && !window.RI_KOL?.allowed()) activeBoard="trending";
    if (activeBoard === "kol" && root.querySelector("#riKolIntelligence")) return;
    if (activeBoard === "discovery" && !window.RI_DISCOVERY?.allowed()) activeBoard = "trending";
    if (activeBoard === "discovery" && root.querySelector("#riSmartDiscovery")) {
      renderHomeAdvertisements((Array.isArray(data?.ads) ? data.ads : []).filter(item => validContract(item.contract) && notExpired(item)).slice(0, 3));
      return;
    }
    queueMicrotask(() => {
  riPaintBoardMarket();

  void riRefreshBoardMarket();
});
        root.dataset.riActiveBoard = activeBoard;
    root.replaceChildren();

    const ads = (Array.isArray(data?.ads) ? data.ads : [])
      .filter(item =>
        validContract(item.contract) && notExpired(item)
      )
      .slice(0, 3);
     
      renderHomeAdvertisements(ads);

    if (ads.length) {
      const adGrid = element("div", "ri-trend-ads");

      for (const item of ads) {
        const ad = scannerLink(item, "ri-trend-ad");

        const footer = element("span", "ri-trend-ad-footer");
        const metric = element("span", "ri-trend-ad-metric");

        metric.append(
          element(
            "span",
            "ri-trend-ad-metric-label",
            "Market cap"
          ),
          riAdMarketValue(item, "span", "ri-trend-ad-metric-value")
        );

        footer.append(
          metric,
          element("span", "ri-trend-analyze", "Analyze")
        );

        ad.append(
          element(
            "span",
            "ri-trend-ad-label",
            "Advertisement"
          ),
          tokenContent({ ...item, featured: false }),
          footer
        );

        adGrid.append(ad);
      }

      root.append(adGrid);
    }

    const tabs = element("div", "ri-trend-tabs");

for (const [board, label] of [
  ["trending", "Trending"],
  ["inspected", "Inspected"],
  ...(window.RI_DISCOVERY?.allowed() ? [["discovery", "Smart Discovery"]] : []),
  ...(window.RI_KOL?.allowed() ? [["kol", "KOL Intelligence"]] : [])
]) {
      const button = element("button", "ri-trend-tab", label);
      button.type = "button";
            button.dataset.riBoard = board;
      button.setAttribute(
        "aria-selected",
        String(activeBoard === board)
      );

      button.addEventListener("click", () => {
        activeBoard = board;
        render();
      });

      tabs.append(button);
    }

    root.append(tabs);

    if (activeBoard === "kol") { window.RI_KOL.mount(root); return; }
    if (activeBoard === "discovery") {
      window.RI_DISCOVERY.mount(root);
      return;
    }

    if (activeBoard === "inspected") {
      renderInspected();
      return;
    }

    const board = data?.boards?.[activeBoard];

    const items = (
      Array.isArray(board?.items) ? board.items : []
    ).filter(item => {
      if (!validContract(item.contract) || !notExpired(item)) {
        return false;
      }

      if (
        activeBoard === "trending" &&
        !riTrendingAllowed(item)
      ) {
        return false;
      }

      if (activeBoard === "new_coins") {
        const marketCap = numeric(item.market_cap_usd);
        const liquidity = numeric(item.liquidity_usd);

        return (
          marketCap !== null &&
          marketCap > 0 &&
          liquidity !== null &&
          liquidity > 0
        );
      }

      return true;
    }).slice(0, 15);

    const updated = Date.parse(board?.updated_at);

    root.append(
      element(
        "div",
        "ri-trend-status",
        Number.isFinite(updated)
          ? `Updated ${new Date(updated).toLocaleTimeString(
              [],
              { hour: "2-digit", minute: "2-digit" }
            )} · Lists refresh every 12 minutes`
          : "Lists refresh every 12 minutes"
      )
    );

    if (!items.length) {
      root.append(
        element(
          "div",
          "ri-trend-empty",
          data
            ? "No tokens currently match this list."
            : "Loading tokens…"
        )
      );
      return;
    }

    const scroll = element("div", "ri-trend-scroll");
    const table = element("table", "ri-trend-table");
    const head = element("thead");
    const heading = element("tr");

    for (const label of [
      "#",
      "Token",
      "Market Cap",
      "Liquidity",
      "24h Volume",
      "Holders",
      "Age",
      "ATH DROP",
      ""
    ]) {
      const cell = element("th", "", label);
      cell.scope = "col";
      heading.append(cell);
    }

    head.append(heading);
    table.append(head);

    const body = element("tbody");

items.forEach((item, index) => {
const row = element("tr");

row.dataset.riMarketContract = item.contract;
row.dataset.riMarketStart = "2";

row.dataset.riSavedMarketCap =
  item.market_cap_usd == null
    ? ""
    : String(item.market_cap_usd);

  row.classList.toggle(
    "ri-trend-featured",
    item.featured === true
  );
      row.append(element("td", "", String(index + 1)));

      row.append(
        riTrendingTokenCell(item)
      );

      for (const value of [
        money(item.market_cap_usd),
        item.contract === window.RI_RUGI?.mint
          ? "—"
          : money(item.liquidity_usd),
        money(item.volume_24h_usd),
        holders(item.holder_count),
        age(item.token_created_at)
      ]) {
        row.append(element("td", "", value));
      }

      const actionCell = element("td");
            row.append(
        riTrendingAthCell(item)
      );
      const analyzeLink = scannerLink(item, "ri-trend-row-analyze");

      analyzeLink.textContent = "Analyze";
      analyzeLink.setAttribute(
        "aria-label",
        `Analyze ${item.name || item.symbol || item.contract}`
      );

      const tradeButton = element(
        "button",
        "rt-button rt-primary rt-trend-trade",
        "Buy / Sell"
      );

      tradeButton.type = "button";

      tradeButton.setAttribute(
        "aria-label",
        `Buy or sell ${item.name || item.symbol || "token"}`
      );

      tradeButton.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();

        if (window.RI_TRADING) {
          window.RI_TRADING.open(
            item.contract,
            item.symbol || item.name || "TOKEN"
          );
        }
      });

      actionCell.append(
        analyzeLink,
        tradeButton
      );
      row.append(actionCell);

      body.append(row);
    });

    table.append(body);
    scroll.append(table);
    root.append(scroll);
  }

  async function refresh() {
    if (loading) return;
    loading = true;

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      15000
    );

    try {
      const response = await fetch(API, {
        cache: "no-store",
        signal: controller.signal
      });

      if (!response.ok) throw new Error("Trending HTTP error");

      const result = await response.json();
      if (result.success !== true || !result.boards) {
        throw new Error("Invalid trending response");
      }

      data = result;
      render();
    } catch {
      const status = root.querySelector(".ri-trend-status");
      if (status) {
        status.textContent = data
          ? "Refresh failed. Showing the last loaded results."
          : "Unable to load tokens. Retrying automatically.";
      }

      if (!data) {
        const empty = root.querySelector(".ri-trend-empty");
        if (empty) empty.textContent = "Tokens are unavailable.";
      }
    } finally {
      clearTimeout(timeout);
      loading = false;
    }
  }

  setInterval(() => {
    if (document.hidden || activeBoard !== "inspected" || location.hash !== "#trending") return;

    for (const row of root.querySelectorAll(".ri-inspected-table tr[data-ri-market-contract]")) {
      riUpdateInspectedAge(row, riBoardLive.get(row.dataset.riMarketContract));
    }
  }, 15000);

  setInterval(() => {
    void riRefreshBoardMarket();
  }, 30000);

document.addEventListener(
  "visibilitychange",
  () => {
    if (!document.hidden) {
      void riRefreshBoardMarket();
    }
  }
);

window.addEventListener("hashchange", () => {
  queueMicrotask(() => void riRefreshBoardMarket());
});

  document.addEventListener("ri:kol-access", () => { if (activeBoard === "kol") root.querySelector("#riKolIntelligence")?.remove(); render(); });
  document.addEventListener("ri:discovery-access", () => {
    if (activeBoard === "discovery") root.querySelector("#riSmartDiscovery")?.remove();
    render();
  });

  render();
  refresh();
  refreshInspected();

  setInterval(() => {
    if (
      !document.hidden &&
      location.hash === "#trending"
    ) {
      refreshInspected();
    }
  }, 30000);

  window.addEventListener("hashchange", () => {
    if (location.hash === "#trending") {
      refreshInspected();
    }
  });

  document.addEventListener(
    "visibilitychange",
    () => {
      if (
        !document.hidden &&
        location.hash === "#trending"
      ) {
        refreshInspected();
      }
    }
  );


  setInterval(() => {
    if (!document.hidden) refresh();
  }, 720000);

  // Odstráni expirované reklamy a Featured coiny.
  setInterval(() => {
    if (!document.hidden && data) render();
  }, 15000);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
})();