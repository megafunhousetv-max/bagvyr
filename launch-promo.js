(() => {
  "use strict";

  const home = document.querySelector("[data-ri-launch='home']");
  const analysis = document.querySelector("[data-ri-launch='analysis']");
  const trending = document.querySelector("[data-ri-launch='trending']");
  const config = window.BAGVYR_SUPABASE;

  if (!home || !analysis || !trending || !config?.url || !config?.publishableKey) return;

  // Scanner Analysis inserts its tabs after the token header on the first scan.
  const scanner = analysis.parentElement;

  function placeAnalysis() {
    const tabs = scanner.querySelector("#riScannerAnalysis");
    if (!tabs || tabs.parentElement !== scanner) return false;

    if (analysis.nextElementSibling !== tabs) tabs.before(analysis);
    return true;
  }

  if (!placeAnalysis()) {
    const observer = new MutationObserver(() => {
      if (placeAnalysis()) observer.disconnect();
    });
    observer.observe(scanner, { childList: true });
  }

  const homePromo = home.querySelector("[data-launch-promo]");
  const homeCA = home.querySelector("[data-launch-ca]");

  const premiumContract = document.querySelector("#riPremiumInfo [data-rpi-contract]");
  const premiumSoon = premiumContract?.querySelector("[data-rpi-coming-soon]");
  const premiumLive = premiumContract?.querySelector("[data-rpi-contract-live]");

  let fullCA = "";
  let stateKey = "";
  let loading = false;

  function bindCopy(container, shorten = false) {
    if (!container) return null;

    const address = container.querySelector("code");
    const button = container.querySelector("button");
    const status = container.querySelector("[role='status']");
    const label = button?.matches("[data-copy-label]")
      ? button
      : button?.querySelector("[data-copy-label]");

    if (!address || !button || !status || !label) return null;

    let copyTimer;

    button.addEventListener("click", async () => {
      const value = fullCA;
      if (!value) return;

      clearTimeout(copyTimer);
      status.textContent = "";

      try {
        await navigator.clipboard.writeText(value);
        if (fullCA !== value) return;

        label.textContent = "Copied";
        status.textContent = "Contract address copied.";
        copyTimer = setTimeout(() => {
          label.textContent = "Copy CA";
        }, 1800);
      } catch {
        if (fullCA !== value) return;

        address.textContent = value;
        address.classList.add("is-expanded");

        const selection = window.getSelection();

        if (selection) {
          const range = document.createRange();
          range.selectNodeContents(address);
          selection.removeAllRanges();
          selection.addRange(range);
        }

        status.textContent = "Copy the selected address.";
      }
    });

    return function renderAddress(value) {
      clearTimeout(copyTimer);
      address.textContent = shorten && value
        ? value.slice(0, 6) + "…" + value.slice(-6)
        : value;
      address.title = value;
      address.classList.remove("is-expanded");
      label.textContent = "Copy CA";
      status.textContent = "";
    };
  }

  const renderHomeAddress = bindCopy(homeCA, true);
  const renderPremiumAddress = bindCopy(premiumLive);

  function render(mode, ca) {
    const nextKey = mode + ":" + ca;
    if (nextKey === stateKey) return;

    stateKey = nextKey;

    const showPromo = mode === "promo";
    const showCA = mode === "ca";

    home.hidden = !showCA && !showPromo;
    homePromo.hidden = !showPromo;
    homeCA.hidden = !showCA;
    analysis.hidden = !showPromo;
    trending.hidden = !showPromo;

    fullCA = showCA ? ca : "";
    renderHomeAddress?.(fullCA);

    if (premiumSoon && premiumLive && renderPremiumAddress) {
      premiumSoon.hidden = showCA;
      premiumLive.hidden = !showCA;
      renderPremiumAddress(fullCA);
    }
  }

  async function refresh() {
    if (loading || document.hidden) return;
    loading = true;

    try {
      const key = config.publishableKey;
      const headers = { apikey: key, "Content-Type": "application/json" };

      if (key.startsWith("eyJ")) {
        headers.Authorization = "Bearer " + key;
      }

      const url = config.url.replace(/\/$/, "") + "/rest/v1/rpc/ri_launch_promo_public";

      const response = await fetch(url, {
        method: "POST",
        headers,
        body: "{}",
        cache: "no-store",
        signal: AbortSignal.timeout(6000)
      });

      if (!response.ok) return;

      const data = await response.json();

      if (data?.mode === "promo") {
        render("promo", "");
      }

      if (data?.mode === "ca" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(data.token_ca ?? "")) {
        render("ca", data.token_ca);
      }
    } catch {
      // Preserve the last confirmed settings after a transient network failure.
    } finally {
      loading = false;
    }
  }

  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("hashchange", refresh);
  window.addEventListener("pageshow", refresh);
  setInterval(refresh, 15000);
  void refresh();
})();