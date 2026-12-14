(() => {
  "use strict";

  const panel = document.getElementById("riLaunchAdmin");
  const dashboard = document.getElementById("dashboard");
  const client = window.BAGVYR_ADMIN_CLIENT;

  if (!panel || !dashboard || !client) return;

  const fields = panel.querySelector("fieldset");
  const input = panel.querySelector("input");
  const promo = panel.querySelector("[data-action='promo']");
  const ca = panel.querySelector("[data-action='ca']");
  const remove = panel.querySelector("[data-action='delete']");
  const reload = panel.querySelector("[data-action='reload']");
  const status = panel.querySelector("[role='status']");

  let state = null;
  let revision = 0;
  let busy = false;

  function render() {
    fields.disabled = busy || !state;
    reload.disabled = busy;
    remove.disabled = busy || !state;
    promo.hidden = remove.hidden = state?.promo_deleted === true;

    promo.setAttribute("aria-pressed", String(state?.mode === "promo"));
    ca.setAttribute("aria-pressed", String(state?.mode === "ca"));
  }

  function place(section) {
    if (section === "overview") {
      const returning = document.getElementById("riReturningCard");

      if (returning) {
        returning.after(panel);
      } else {
        document.querySelector("#overviewSection .monthly-visitors")?.before(panel);
      }
    } else {
      document.getElementById("riLaunchMonitoringSlot")?.append(panel);
    }
  }

  async function request(message, rpc, args, success) {
    if (busy || dashboard.hidden) return;

    const run = ++revision;
    busy = true;
    render();
    status.textContent = message;

    try {
      const { data, error } = await client.rpc(rpc, args);

      if (run !== revision || dashboard.hidden) return;
      if (error) throw new Error(error.message);

      if (!data || !["promo", "ca"].includes(data.mode) || typeof data.revision !== "string") {
        throw new Error("Invalid launch settings response.");
      }

      state = data;
      input.value = data.token_ca ?? "";
      status.textContent = data.promo_deleted
        ? "Promo deleted. The CA is shown only on Home."
        : success;
    } catch (error) {
      if (run === revision) {
        status.textContent = error.message || "Could not update launch settings.";
      }
    } finally {
      if (run === revision) {
        busy = false;
        render();
      }
    }
  }

  function load() {
    void request("Loading…", "ri_launch_promo_admin_get", {}, "");
  }

  function save(action) {
    if (!state || busy || dashboard.hidden) return;

    const value = input.value.trim();
    const requiresCA = action === "ca" || action === "delete" ||
      (action === "save" && state.mode === "ca");

    if (requiresCA && !value) {
      status.textContent = "Enter the RugInspect token CA first.";
      input.focus();
      return;
    }

    if (value && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) {
      status.textContent = "Enter a valid Solana token address.";
      input.focus();
      return;
    }

    if (action === "delete" && !window.confirm(
      "Permanently remove the launch promo from Home, Analysis and Trending? The CA will stay on Home."
    )) return;

    const success = {
      promo: "Promo is active on Home, Analysis and Trending.",
      ca: "CA is active on Home. Promo is hidden.",
      save: "Contract address saved."
    };

    void request("Saving…", "ri_launch_promo_admin_save", {
      p_action: action,
      p_token_ca: value || null,
      p_expected_revision: state.revision
    }, success[action]);
  }

  panel.querySelector("form").addEventListener("submit", event => {
    event.preventDefault();
    save("save");
  });

  promo.addEventListener("click", () => save("promo"));
  ca.addEventListener("click", () => save("ca"));
  remove.addEventListener("click", () => save("delete"));
  reload.addEventListener("click", load);

  document.addEventListener("bagvyr:admin-section", event => {
    const section = event.detail?.section;

    if (section !== "overview" && section !== "monitoring") return;

    place(section);
    if (!state) load();
  });

  new MutationObserver(() => {
    if (dashboard.hidden) {
      revision++;
      busy = false;
      state = null;
      input.value = "";
      status.textContent = "";
      render();
    } else if (!document.getElementById("monitoringSection")?.hidden) {
      place("monitoring");
      load();
    } else if (!document.getElementById("overviewSection")?.hidden) {
      place("overview");
      load();
    }
  }).observe(dashboard, { attributes: true, attributeFilter: ["hidden"] });

  place(document.getElementById("monitoringSection")?.hidden === false
    ? "monitoring"
    : "overview");

  render();
  if (!dashboard.hidden) load();
})();