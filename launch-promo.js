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
  const address = homeCA.querySelector("code");
  const copy = homeCA.querySelector("button");
  const copyStatus = homeCA.querySelector("[role='status']");
  const copyLabel = copy.querySelector("[data-copy-label]");

  let fullCA = "";
  let stateKey = "";
  let loading = false;
  let copyTimer;

  copy.addEventListener("click", async () => {
    const value = fullCA;
    if (!value) return;

    clearTimeout(copyTimer);
    copyStatus.textContent = "";

    try {
      await navigator.clipboard.writeText(value);
      if (fullCA !== value) return;

      copyLabel.textContent = "Copied";
      copyStatus.textContent = "Contract address copied.";
      copyTimer = setTimeout(() => {
        copyLabel.textContent = "Copy CA";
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

      copyStatus.textContent = "Copy the selected address.";
    }
  });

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
    address.textContent = fullCA
      ? fullCA.slice(0, 6) + "…" + fullCA.slice(-6)
      : "";
    address.title = fullCA;
    address.classList.remove("is-expanded");

    copyLabel.textContent = "Copy CA";
    copyStatus.textContent = "";
    clearTimeout(copyTimer);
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