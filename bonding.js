(() => {
  "use strict";

  if (window.RI_BONDING_LOADED) return;

  window.RI_BONDING_LOADED = true;

  const API =
    "https://bagvyr-api.megafunhousetv.workers.dev/api/launch-status";

  const ADDRESS =
    /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

  const esc = value =>
    String(value ?? "").replace(
      /[&<>"']/g,

      character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      })[character]
    );

  const svg = body =>
    '<svg viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.7" ' +
    'stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true">' +
    body +
    "</svg>";

  const chart = svg(
    '<path d="m3 18 6-6 4 3 8-12M16 3h5v5"/>'
  );

  const check = svg(
    '<circle cx="12" cy="12" r="9"/>' +
    '<path d="m8 12 3 3 5-6"/>'
  );

  const clock = svg(
    '<circle cx="12" cy="12" r="9"/>' +
    '<path d="M12 7v5l3 2"/>'
  );

  let ca = "";
  let launchPlatform = "";
  let revision = 0;

  let timer;
  let expiryTimer;
  let controller;
  let quickRetries = 0;
  const snapshots = new Map();
  const FRESH_MS = 90000, RETAIN_MS = 600000;
  function verifiedMigration(data) {
    return data?.status === "migrated" && (ADDRESS.test(data.migrated_pool || "") ||
      (data.migration_verified === true && data.source === "Solana LaunchLab PoolState" && ADDRESS.test(data.launch_pool || "")));
  }
  function usable(data) {
    if (!data || data.success !== true || data.contract !== ca) return false;
    const age = Date.now() - Date.parse(data.fetched_at || "");
    if (!Number.isFinite(age) || age < -60000) return false;
    if (data.status === "migrated") return verifiedMigration(data);
    if (age > RETAIN_MS) return false;
    return data.status === "migration_pending" ||
      (data.status === "bonding" && typeof data.progress_percent === "number" &&
       Number.isFinite(data.progress_percent) && data.progress_percent >= 0 && data.progress_percent <= 100);
  }
  function savedSnapshot() {
    try {
      const saved = JSON.parse(sessionStorage.getItem("ri-launch-status-v3:" + ca) || sessionStorage.getItem("ri-launch-status-last-v2") || "null");
      return usable(saved) ? saved : null;
    } catch { return null; }
  }
  function remember(data) {
    if (!usable(data)) return false;
    const previous = snapshots.get(ca) || savedSnapshot();
    if (verifiedMigration(previous) && usable(previous) && !verifiedMigration(data)) return false;
    if (usable(previous) && Date.parse(previous.fetched_at) > Date.parse(data.fetched_at)) return false;
    if (snapshots.size >= 100 && !snapshots.has(ca)) snapshots.delete(snapshots.keys().next().value);
    snapshots.set(ca, data);
    // Retain a bounded set of public launch snapshots across reloads.
    try {
      const keys = Array.from({length: sessionStorage.length}, (_,i) => sessionStorage.key(i)).filter(k => k?.startsWith("ri-launch-status-v3:"));
      const key = "ri-launch-status-v3:" + ca;
      if (keys.length >= 30 && !keys.includes(key)) sessionStorage.removeItem(keys[0]);
      sessionStorage.setItem(key, JSON.stringify(data));
    } catch {}
    return true;
  }
  function restore() {
    let data = snapshots.get(ca);
    if (!usable(data)) {
      data = savedSnapshot();
      if (usable(data)) snapshots.set(ca, data);
    }
    if (!usable(data)) return false;
    render(data);
    return true;
  }

  function root() {
    let element =
      document.getElementById(
        "riBondingStatus"
      );

    if (!element) {
      const links =
        document.querySelector(
          "#resultsSection " +
          ".ri-token-header-v2 " +
          ".token-links"
        );

      if (!links) return null;

      element =
        document.createElement("div");

      element.id =
        "riBondingStatus";

      element.className =
        "ri-bonding";

      element.hidden = true;

      element.setAttribute(
        "aria-live",
        "polite"
      );

      links.appendChild(element);
    }

    return element;
  }

  function showPlatform(element) {
    const names = { raydium_launchlab: "Raydium LaunchLab", pump_fun: "Pump.fun", pumpfun: "Pump.fun", meteora: "Meteora" };
    const platform = names[launchPlatform.toLowerCase()] || launchPlatform || "Launch status";
    element.dataset.state = "platform";
    element.setAttribute("aria-busy", "false");
    element.title = "";
    element.innerHTML = `
      <span class="ri-bonding__icon">${clock}</span>
      <div class="ri-bonding__content">
        <strong>${esc(platform)}</strong>
        <small>Launch status unavailable · retrying automatically</small>
      </div>
    `;
    element.hidden = false;
    return true;
  }

  function showLoading() {
    const element = root();

    if (!element) return;

    element.dataset.state = "loading";
    element.title = "";

    element.setAttribute(
      "aria-busy",
      "true"
    );

    element.innerHTML = `
      <span class="ri-bonding__icon">
        <span
          class="ri-bonding__spinner"
          aria-hidden="true"
        ></span>
      </span>

      <div class="ri-bonding__content">
        <strong>
          Checking launch status…
        </strong>

        <small>
          Loading bonding curve information
        </small>
      </div>
    `;

    element.hidden = false;
  }

  function render(data) {
    const element = root();

    if (!element) return;

    element.setAttribute(
      "aria-busy",
      "false"
    );

    clearTimeout(expiryTimer);

    const fetched = Date.parse(
      data.fetched_at || ""
    );

    const age =
      Date.now() - fetched;

    const migrationVerified = verifiedMigration(data);

    if (
      !Number.isFinite(fetched) ||
      age < -60000 ||
      data.contract !== ca ||
      (!migrationVerified && age > RETAIN_MS) ||
      (data.status === "migrated" && !migrationVerified)
    ) {
      if (element.dataset.state !== "migrated" &&
          !showPlatform(element)) element.hidden = true;
      return;
    }

    let body = "";

    if (
      data.status === "bonding" &&
      typeof data.progress_percent ===
        "number" &&
      Number.isFinite(
        data.progress_percent
      ) &&
      data.progress_percent >= 0 &&
      data.progress_percent <= 100
    ) {
      const progress =
        data.progress_percent;

      const funding = data.progress_basis === "quote_fundraising";
      const subtitle = funding
        ? (data.quote_symbol ? data.quote_symbol + " funding target" : "Funding target")
        : data.quote_symbol ? "Paired with " + data.quote_symbol : "Launch progress";
      const base = funding && typeof data.base_sold_percent === "number" &&
        Number.isFinite(data.base_sold_percent) && data.base_sold_percent >= 0 && data.base_sold_percent <= 100
        ? '<small>Curve allocation sold: ' + data.base_sold_percent.toFixed(2) + '%</small>' : "";

      body = `
        <span class="ri-bonding__icon">
          ${chart}
        </span>

        <div class="ri-bonding__content">

          <div class="ri-bonding__row">
            <strong>
              ${funding ? "Bonding curve · funding" : "Bonding curve"}
              <i aria-hidden="true"></i>
            </strong>

            <b>${progress.toFixed(2)}%</b>
          </div>

          <div
            class="ri-bonding__row ri-bonding__details"
          >
            <span>${esc(subtitle)}</span>

            <span>
              ${(100 - progress).toFixed(2)}% remaining
            </span>
          </div>

          <div
            class="ri-bonding__track"
            role="progressbar"
            aria-label="Bonding curve progress"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow="${progress}"
          >
            <span
              style="width:${progress}%"
            ></span>
          </div>
          ${base}
        </div>
      `;

    } else if (
      data.status === "migrated"
    ) {
      const names = {
        pumpswap: "PumpSwap",
        raydium: "Raydium",
        meteora: "Meteora",
        "meteora-damm-v2": "Meteora DAMM v2",
        orca: "Orca"
      };

      body = `
        <span class="ri-bonding__icon">
          ${check}
        </span>

        <div class="ri-bonding__content">

          <strong>Migrated</strong>

          <small>
            Bonding curve completed ·
            ${esc(names[data.dex] || "AMM pool")}
          </small>

        </div>
      `;

    } else if (
      data.status === "migration_pending"
    ) {
      body = `
        <span class="ri-bonding__icon">
          ${clock}
        </span>

        <div class="ri-bonding__content">

          <strong>Migration pending</strong>

          <small>
            Curve completed · awaiting pool confirmation
          </small>

        </div>
      `;
    }

    if (!body) {
      if (element.dataset.state !== "migrated" &&
          !showPlatform(element)) element.hidden = true;
      return;
    }

    element.dataset.state = data.status;
    element.innerHTML = body;
    element.hidden = false;
    if (!migrationVerified && age >= FRESH_MS) {
      const note = document.createElement("small");
      note.textContent = "Last verified " + new Date(fetched).toLocaleTimeString() + " · refreshing";
      element.querySelector(".ri-bonding__content")?.append(note);
    }

    element.title = migrationVerified
      ? "Migration verified " + new Date(fetched).toLocaleString()
      : "Provider snapshot checked " + new Date(fetched).toLocaleTimeString();

    if (!migrationVerified) {
      expiryTimer = setTimeout(
        () => {
          if (age < FRESH_MS && usable(data)) render(data);
          else showPlatform(element);
        },
        Math.max(1, (age < FRESH_MS ? FRESH_MS : RETAIN_MS) - age)
      );
    }
  }


  async function refresh(current) {
    if (
      current !== revision ||
      !ca
    ) {
      return;
    }

    clearTimeout(timer);

    if (document.hidden) {
      timer = setTimeout(
        () => void refresh(current),
        60000
      );

      return;
    }

    controller?.abort();

    const active =
      new AbortController();

    controller = active;

    const element = root();

    if (
      element &&
      (
        element.hidden ||
        element.dataset.state === "loading"
      )
    ) {
      showLoading();
    }

    const timeout = setTimeout(
      () => active.abort(),
      25000
    );

    try {
      const response = await fetch(
        API +
          "?ca=" +
          encodeURIComponent(ca),

        {
          signal: active.signal, cache: "no-store"
        }
      );

      if (!response.ok) {
        throw new Error(
          "Launch status unavailable."
        );
      }

      const data =
        await response.json();

      if (
        current !== revision ||
        controller !== active
      ) {
        return;
      }

      if (
        data?.success !== true ||
        data.contract !== ca
      ) {
        throw new Error(
          "Launch status mismatch."
        );
      }

      if (!remember(data) && !restore()) throw new Error("Launch status incomplete.");
      else if (snapshots.get(ca) === data) render(data);
      if (["bonding", "migrated", "migration_pending"].includes(root()?.dataset.state)) {
        quickRetries = 0;
      }

    } catch {
      // Hide the initial loader if this request fails.
      // Keep an existing valid snapshot until it expires.
      if (
        current === revision &&
        controller === active
      ) {
        const element = root();

        if (restore()) { /* retain verified snapshot */ }
        else if (
          element?.dataset.state ===
          "loading" &&
          !showPlatform(element)
        ) {
          element.setAttribute(
            "aria-busy",
            "false"
          );
          element.hidden = false;

          const heading =
            element.querySelector("strong");

          const description =
            element.querySelector("small");

          if (heading) {
            heading.textContent =
              "Checking launch status…";
          }

          if (description) {
            description.textContent =
              "The data source is taking longer. Retrying shortly.";
          }
        }
      }

    } finally {
      clearTimeout(timeout);

      if (
        current === revision &&
        controller === active
      ) {
        let delay = 60000;

        const element = root();

        const waiting =
          element?.dataset.state ===
          "loading";

        if (
          (waiting || element?.dataset.state === "platform") &&
          quickRetries < 2
        ) {
          quickRetries++;

          delay =
            quickRetries === 1
              ? 5000
              : 15000;

        } else if (waiting) {
          element.dataset.state =
            "unavailable";

          element.setAttribute(
            "aria-busy",
            "false"
          );

          const icon =
            element.querySelector(
              ".ri-bonding__icon"
            );

          const heading =
            element.querySelector(
              "strong"
            );

          const description =
            element.querySelector(
              "small"
            );

          if (icon) {
            icon.innerHTML = clock;
          }

          if (heading) {
            heading.textContent =
              "Launch status temporarily unavailable";
          }

          if (description) {
            description.textContent =
              "We’ll check again automatically.";
          }
        }

        timer = setTimeout(
          () => void refresh(current),
          delay
        );
      }
    }
  }

  function show(value, platform) {
    const contract = String(
      value || ""
    ).trim();

    if (
      !ADDRESS.test(contract)
    ) {
      return;
    }

    ca = contract;
    const platformName = typeof platform === "string" ? platform.trim() : "";
    launchPlatform = platformName && !/^(?:unknown|unavailable|n\/a|null|none|[-—]+)$/i.test(platformName)
      ? platformName
      : "";
    quickRetries = 0;

    const current =
      ++revision;

    controller?.abort();

    clearTimeout(timer);
    clearTimeout(expiryTimer);

    const element = root();

    if (!element) return;

    if (!restore()) showLoading();

    void refresh(current);
  }

  document.addEventListener(
    "ri:token-context",

    event => {
      show(
        event.detail?.ca,
        event.detail?.launchPlatform
      );
    }
  );

  document.addEventListener(
    "visibilitychange",

    () => {
      if (
        !document.hidden &&
        ca
      ) {
        void refresh(revision);
      }
    }
  );

  function init() {
    show(
      document.getElementById(
        "tokenContract"
      )?.textContent
    );
  }

  if (
    document.readyState ===
    "loading"
  ) {
    document.addEventListener(
      "DOMContentLoaded",
      init,
      { once: true }
    );
  } else {
    init();
  }
})();