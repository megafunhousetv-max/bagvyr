import {
  getWallets
} from "https://esm.sh/@wallet-standard/app@1.1.0";
import { createPortfolioReview, eligibleHoldings } from "./portfolio-protection.js?v=2";

(() => {
  "use strict";

  const API =
    "https://bagvyr-api.megafunhousetv.workers.dev/api/trading";

  const SOL =
    "So11111111111111111111111111111111111111112";

  const CHAIN = "solana:mainnet";
  const registry = getWallets();

  const state = {
    user: null,
    linked: null,
    wallet: null,
    account: null,
    holdings: null,
    holdingsError: null,
    epoch: 0,
    busy: false,
    loading: false,
    active: null,
    scanner: null,
pending: null,
holdingsPage: 0
  };

  let metaClient = null;
  let unlisten = null;
  let sessionSerial = 0;

  // Separate read-only review state. Never changes the scanner or trade state.
  function reviewKey() {
    return state.user && state.linked?.address
      ? state.user + ":" + state.linked.address + ":" + state.epoch : null;
  }
  const portfolioReview = createPortfolioReview({
    current: () => !document.hidden && location.hash === "#account" ? reviewKey() : null,
    access: async () => {
      const accountClient = client();
      if (!accountClient) return false;
      const { data, error } = await accountClient.rpc("ri_premium_access");
      if (error) throw error;
      return data?.premium_active === true || data?.is_admin === true ||
        window.RI_ACCOUNT?.isAdmin?.() === true;
    },
    scan: async mint => {
      // Same public endpoint used by the scanner; never sends the wallet address.
      const response = await fetch(API.replace(/\/api\/trading$/, "/api/analyze") +
        "?ca=" + encodeURIComponent(mint), {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(30000)
        });
      if (!response.ok) throw new Error("Scanner unavailable");
      return response.json();
    },
    onChange: () => renderAccount()
  });

  // Premium alert subscription is independent of manual scanner reviews and trading.
  let pp = { key: null, data: null, busy: false, error: false, fetched: 0 };
  function ppContext() {
    const key = reviewKey();
    if (pp.key !== key) pp = { key, data: null, busy: false, error: false, fetched: 0 };
    return pp;
  }
  async function ppRequest(enabled = null, contracts = null) {
    const request = ppContext();
    if (!request.key || request.busy || !client()) return;
    request.busy = true;
    request.error = false;
    request.fetched = Date.now();
    if (enabled !== null) renderAccount();
    try {
      const { data, error } = await client().rpc("ri_pp_settings", { p_enabled: enabled, p_contracts: contracts });
      if (error || data?.success !== true || !Array.isArray(data.checks)) throw new Error("Protection settings unavailable");
      if (pp === request && reviewKey() === request.key) request.data = data;
    } catch {
      if (pp === request && reviewKey() === request.key) request.error = true;
    } finally {
      request.busy = false;
      if (pp === request && reviewKey() === request.key && location.hash === "#account") renderAccount();
    }
  }
  function ppTag(label, color) {
    const tag = make("span", "", label);
    Object.assign(tag.style, {display:"inline-block",fontSize:"11px",fontWeight:"800",letterSpacing:".03em",padding:"4px 9px",
      border:"1px solid "+color+"66",borderRadius:"7px",color,background:color+"14",whiteSpace:"nowrap"});
    return tag;
  }
  function ppEventText(event) {
    if (!event) return "";
    const parts = [];
    if (Number.isFinite(event.mc_change)) parts.push("MC "+(event.mc_change>=0?"+":"−")+Math.abs(event.mc_change)+"%");
    else if (Number.isFinite(event.mc_drop)) parts.push("MC −"+event.mc_drop+"%");
    if (event.risk_from==="lower" && ["elevated","higher"].includes(event.risk_to))
      parts.push("Lower risk → "+(event.risk_to==="higher"?"Higher":"Elevated")+" risk");
    return parts.join(" · ");
  }
  function renderPortfolioProtection(root, review, tokens, incompleteBalance) {
    const request = ppContext();
    const settings = request.data;
    const selected = eligibleHoldings(tokens).slice(0,5).map(x=>x.mint);
    const enabled = settings?.enabled === true;
    const saved = settings?.saved_enabled === true;
    const checked = settings?.checks || [];
    const recent = checked.filter(x=>x.last_alert_at && Date.now()-Date.parse(x.last_alert_at)<86400000);
    const changed = selected.length !== checked.length || selected.some(mint=>!checked.some(x=>x.contract===mint));
    if (request.key && !request.busy && !document.hidden && location.hash === "#account" &&
        Date.now() - request.fetched > 45000) void ppRequest();
    const card = make("section","rt-card");
    card.setAttribute("aria-label","Portfolio Alerts");
    Object.assign(card.style,{margin:"14px 0",padding:"18px",borderColor:enabled?"#9f8050":"",background:"linear-gradient(120deg,rgba(203,159,94,.065),transparent 75%)"});
    const head=make("div","rt-heading");
    Object.assign(head.style,{marginBottom:"12px",gap:"10px",flexWrap:"wrap",alignItems:"center"});
    const title=make("div");
    const titleLine=make("div");
    Object.assign(titleLine.style,{display:"flex",alignItems:"center",gap:"8px",flexWrap:"wrap"});
    titleLine.append(make("h3","","Portfolio Alerts"),ppTag("PREMIUM","#e8bd80"));
    title.append(titleLine);
    const description=make("p","rt-small",settings?.premium===false?"Unlock automatic portfolio alerts with Premium.":
      settings && !settings.telegram_linked?"Link your Premium Telegram bot to receive alerts.":
      enabled?checked.length+" token"+(checked.length===1?"":"s")+" monitored · Telegram alerts":"Get Telegram alerts for major market moves and risk changes.");
    description.style.margin="5px 0 0";
    title.append(description);
    head.append(title,ppTag(request.error?"UNAVAILABLE":!settings?"LOADING":enabled?"ALERTS ON":saved?"PAUSED":"ALERTS OFF",
      enabled?"#71e0aa":saved?"#f1ba79":"#b9b1a6"));
    card.append(head);
    if (request.error) {
      card.append(button("Retry settings",()=>ppRequest(),"rt-button"));
    } else if (settings?.premium===false && !saved) {
      const link=make("a","rt-button rt-primary","View Premium");
      link.href="#premium"; card.append(link);
    } else if (settings && !settings.telegram_linked && !saved) {
      const link=make("a","rt-button rt-primary","Connect Telegram");
      link.href="https://t.me/RugInspectPremium_bot"; link.target="_blank"; link.rel="noopener noreferrer";card.append(link);
    } else if (settings) {
      const controls=make("div");
      Object.assign(controls.style,{display:"flex",gap:"8px",flexWrap:"wrap",alignItems:"center"});
      const toggle=button(request.busy?"Updating…":enabled||saved?"Turn off alerts":"Enable Portfolio Alerts",()=>ppRequest(!(enabled||saved),enabled||saved?null:selected),"rt-button "+(enabled||saved?"":"rt-primary"));
      toggle.disabled=request.busy||(!(enabled||saved)&&(!selected.length||incompleteBalance||!settings.wallet_verified));
      controls.append(toggle);
      const telegram=make("a","rt-button","Manage in Telegram");
      telegram.href="https://t.me/RugInspectPremium_bot";telegram.target="_blank";telegram.rel="noopener noreferrer";
      controls.append(telegram);
      if (enabled && changed && !incompleteBalance && selected.length) {
        const refresh=button("Sync holdings",()=>ppRequest(true,selected),"rt-button");
        refresh.disabled=request.busy;controls.append(refresh);
      }
      card.append(controls);
      const note=make("p","rt-small", "MC ±25% · Lower risk → elevated / higher risk");
      note.style.margin="10px 0 2px"; card.append(note);
      const limit=make("p","rt-small",enabled?
       "Up to 5 holdings · sync after changing holdings.":
       "Monitor up to 5 holdings. Manage alerts here or in the Premium bot.");
      limit.style.margin="4px 0 0";card.append(limit);
    }
    const checks=make("div");
    Object.assign(checks.style,{display:"flex",gap:"8px",flexWrap:"wrap",alignItems:"center",borderTop:"1px solid rgba(218,180,123,.19)",paddingTop:"12px",marginTop:"14px"});
    if (review.reviewed) {
      checks.append(ppTag(review.reviewed+"/"+review.total+" checked","#d4c4ae"));
      if(review.attention) checks.append(ppTag(review.attention+" need review","#ff9c94"));
      if(review.incomplete) checks.append(ppTag(review.incomplete+" limited","#edbd80"));
    } else if(settings?.premium !== false) checks.append(make("span","rt-small",review.busy?"Checking token risks…":"Check token risks now"));
    if (recent.length && enabled) checks.append(ppTag(recent.length+" alert"+(recent.length===1?"":"s")+" · 24h","#ff9c94"));
    if (settings?.premium!==false && review.total) {
      const action=button(review.busy?"Checking…":review.remaining?(review.cooldown?"Check shortly":"Check risks"):"Checked",
        ()=>portfolioReview.run(reviewKey(),tokens),"rt-button");
      action.disabled=review.busy||review.cooldown>0||!review.remaining;
      action.style.marginLeft="auto";
      action.title="Checks up to three holdings per batch; scanner results expire after five minutes.";
      checks.append(action);
    }
    card.append(checks);
    if (incompleteBalance) card.append(make("p","rt-small","Some wallet balances are unavailable."));
    if (review.notice.startsWith("Premium access could not")) card.append(make("p","rt-small","Risk check unavailable. Try again."));
    root.append(card);
  }

  const $ = id => document.getElementById(id);


  function make(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    if (text !== undefined) {
      element.textContent = text;
    }

    return element;
  }


  function short(address) {
    return address
      ? address.slice(0, 5) + "…" + address.slice(-5)
      : "";
  }


  function dollars(value) {
    if (!Number.isFinite(value)) return "—";

    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 2
    }).format(value);
  }


  function nice(value) {
    if (!Number.isFinite(value)) return "—";

    return new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 6
    }).format(value);
  }


  function base64(bytes) {
    let text = "";

    for (const value of bytes) {
      text += String.fromCharCode(value);
    }

    return btoa(text);
  }


  function fromBase64(text) {
    return Uint8Array.from(
      atob(text),
      character => character.charCodeAt(0)
    );
  }


  function decimal(raw, decimals) {
    const text = String(raw).padStart(
      decimals + 1,
      "0"
    );

    return decimals
      ? text.slice(0, -decimals) +
        "." +
        text.slice(-decimals)
      : text;
  }


  function rawInput(text, decimals) {
    const [whole, fraction = ""] = text.split(".");

    if (
      !/^\d+(\.\d+)?$/.test(text) ||
      fraction.length > decimals
    ) {
      throw new Error(
        "Enter a valid amount with at most " +
        decimals +
        " decimals."
      );
    }

    return (
      BigInt(whole) * 10n ** BigInt(decimals) +
      BigInt(fraction.padEnd(decimals, "0") || "0")
    );
  }


  function button(
    text,
    action,
    className = "rt-button"
  ) {
    const element = make(
      "button",
      className,
      text
    );

    element.type = "button";

    element.addEventListener("click", () => {
      void guard(action);
    });

    return element;
  }


  function notice(message) {
    const element = $("rtNotice");

    if (element) {
      element.textContent = message;
    }
  }


  async function guard(action) {
    try {
      await action();
    } catch (error) {
      const message =
        typeof error?.message === "string"
          ? error.message
          : "Request failed. Please try again.";

      notice(message);

      if (state.active) {
        state.active.status.textContent = message;
      }
    }
  }


  function client() {
    return window.RI_ACCOUNT_CLIENT;
  }


  async function session() {
    const accountClient = client();

    if (!accountClient) {
      throw new Error(
        "Account is still loading. Please reload the page."
      );
    }

    const { data, error } =
      await accountClient.auth.getSession();

    if (error || !data.session) {
      throw new Error(
        "Sign in to your RugInspect account first."
      );
    }

    return data.session;
  }


  async function api(path, body) {
    const auth = await session();

    const response = await fetch(API + path, {
      method:
        body === undefined
          ? "GET"
          : "POST",

      headers: {
        Authorization:
          "Bearer " + auth.access_token,

        ...(body === undefined
          ? {}
          : {
              "Content-Type": "application/json"
            })
      },

      ...(body === undefined
        ? {}
        : {
            body: JSON.stringify(body)
          }),

      signal: AbortSignal.timeout(
        path === "/execute"
          ? 70000
          : 45000
      )
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const error = new Error(
        data.error ||
        "Trading request failed (HTTP " +
          response.status +
          ")."
      );

      error.status = response.status;
      throw error;
    }

    return data;
  }


  function assertContext(epoch, address) {
    if (
      state.epoch !== epoch ||
      state.linked?.address !== address ||
      state.account?.address !== address
    ) {
      throw new Error(
        "Account or wallet changed. Please start again."
      );
    }
  }


  function invalidate() {
    if (!state.active) return;

    state.active.order = null;
    state.active.review.hidden = true;
    state.active.output.textContent = "—";

    updateTrade(state.active);
  }


  function setBusy(value) {
    state.busy = value;

    if (state.active) {
      updateTrade(state.active);
    }
  }


  function supportsTrading(wallet) {
    return (
      wallet.features?.["standard:connect"] &&
      wallet.features?.["solana:signMessage"] &&
      wallet.features?.["solana:signTransaction"]
    );
  }


function walletIcon(name) {
  const paths = {
    Phantom: `
      <path
        fill="#AB9FF2"
        d="M7 23c-2-9 4-17 13-17s15 6 14 14c-1 6-5 11-9 11-2 0-3-1-3-3-2 3-5 4-7 3-2-1-2-3-1-5-3 3-6 2-7-3Z"
      />
      <ellipse
        cx="22" cy="16"
        rx="1.7" ry="2.5"
        fill="#302750"
      />
      <ellipse
        cx="28" cy="16"
        rx="1.7" ry="2.5"
        fill="#302750"
      />
    `,

    Solflare: `
      <path
        fill="#FF8B1F"
        d="m20 2 3 12 11-7-7 11 11 3-12 3 7 11-11-7-3 11-3-12-11 7 7-11-11-3 12-3L6 6l11 7Z"
      />
      <circle
        cx="20" cy="20"
        r="6"
        fill="#FFC34D"
      />
    `,

    Backpack: `
      <path
        d="M13 14v-3a7 7 0 0 1 14 0v3"
        fill="none"
        stroke="#F64C55"
        stroke-width="3"
      />
      <rect
        x="8" y="12"
        width="24" height="25"
        rx="7"
        fill="#F64C55"
      />
      <rect
        x="12" y="23"
        width="16" height="9"
        rx="3"
        fill="#B62936"
      />
      <path
        d="M17 18h6"
        stroke="#FFD5D8"
        stroke-width="2"
        stroke-linecap="round"
      />
    `,

    MetaMask: `
      <path
        fill="#E27625"
        d="m4 4 13 8h6l13-8-4 23-12 10L8 27Z"
      />
      <path
        fill="#F6851B"
        d="m4 4 14 15-10 8Zm32 0L22 19l10 8Z"
      />
      <path
        fill="#CD6116"
        d="m8 27 10-8 2 10-8 4Zm24 0-10-8-2 10 8 4Z"
      />
      <path
        fill="#FFD6A4"
        d="m12 26 6 2 2 5-7-1Zm16 0-6 2-2 5 7-1Z"
      />
      <path
        fill="#3D2A20"
        d="m13 20 5 2-4 2Zm14 0-5 2 4 2Zm-10 10h6l-3 4Z"
      />
    `
  };

  const icon = make("span", "rt-wallet-logo");

  icon.setAttribute("aria-hidden", "true");

  icon.innerHTML = `
    <svg
      viewBox="0 0 40 40"
      xmlns="http://www.w3.org/2000/svg"
    >
      ${paths[name] || ""}
    </svg>
  `;

  return icon;
}


function walletMark() {
  const mark = make("span", "rt-wallet-mark");

  mark.setAttribute("aria-hidden", "true");

  mark.innerHTML = `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path
        d="M20 8V6a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8H6a1 1 0 0 1 0-2"
      />
      <path d="M21 12h-5v4h5"/>
      <path d="M17 14h.01"/>
    </svg>
  `;

  return mark;
}


function renderWalletWelcome(root) {
  root.replaceChildren();

  const heading = make(
    "div",
    "rt-wallet-card-heading"
  );

  const titles = make(
    "div",
    "rt-wallet-card-titles"
  );

  const titleRow = make(
    "div",
    "rt-wallet-title-row"
  );

  titleRow.append(
    make("h2", "", "Your wallet"),

    make(
      "span",
      "rt-wallet-offline",
      "Not connected"
    )
  );

  titles.append(
    titleRow,

    make(
      "p",
      "rt-wallet-description",
      "Connect your Solana wallet to view holdings and trade."
    )
  );

  heading.append(
    walletMark(),
    titles
  );

  const logos = make(
    "div",
    "rt-wallet-brands"
  );

  for (const name of [
    "Phantom",
    "Solflare",
    "Backpack",
    "MetaMask"
  ]) {
    const brand = make(
      "div",
      "rt-wallet-brand"
    );

    brand.append(
      walletIcon(name),
      make("span", "", name)
    );

    logos.append(brand);
  }

  root.append(
    heading,
    logos,

    button(
      "Connect wallet",
      connect,
      "rt-button rt-primary rt-wallet-connect"
    ),

    make(
      "p",
      "rt-wallet-caption",
      "Verify ownership with a message signature."
    ),

    make(
      "div",
      "rt-wallet-card-footer",
      "Your funds stay in your wallet."
    )
  );
}


async function pickWallet() {
  const dialog = make(
    "dialog",
    "rt-dialog rt-wallet-dialog"
  );

  dialog.setAttribute(
    "aria-labelledby",
    "rtWalletDialogTitle"
  );

  dialog.setAttribute(
    "aria-describedby",
    "rtWalletDialogDescription"
  );

  const content = make(
    "div",
    "rt-wallet-dialog-body"
  );

  const heading = make(
    "div",
    "rt-wallet-modal-heading"
  );

  const titles = make(
    "div",
    "rt-wallet-modal-titles"
  );

  const title = make(
    "h2",
    "",
    "Connect wallet"
  );

  title.id = "rtWalletDialogTitle";

  const description = make(
    "p",
    "",
    "Choose a Solana wallet"
  );

  description.id =
    "rtWalletDialogDescription";

  titles.append(
    title,
    description
  );

  let resolveSelection;

  const selection = new Promise(resolve => {
    resolveSelection = resolve;
  });

  let closed = false;

  function finish(wallet) {
    if (closed) return;

    closed = true;

    dialog.close();
    dialog.remove();

    resolveSelection(wallet);
  }

  const close = button(
    "×",
    () => finish(null),
    "rt-wallet-close"
  );

  close.setAttribute(
    "aria-label",
    "Close wallet selection"
  );

  heading.append(
    walletMark(),
    titles,
    close
  );

  const list = make(
    "div",
    "rt-wallet-options"
  );

  const status = make(
    "div",
    "rt-wallet-picker-status"
  );

  status.setAttribute("role", "status");

  const choices = [];

  for (const name of [
    "Phantom",
    "Solflare",
    "Backpack",
    "MetaMask"
  ]) {
    const choice = button(
      "",

      async () => {
        for (const item of choices) {
          item.disabled = true;
        }

        status.replaceChildren();

        try {
          const found = registry
            .get()
            .filter(supportsTrading)
            .find(wallet => {
              return wallet.name
                .toLowerCase()
                .includes(name.toLowerCase());
            });

          if (found) {
            finish(found);
            return;
          }

          if (name === "MetaMask") {
            status.textContent =
              "Opening MetaMask…";

            if (!metaClient) {
              const {
                createSolanaClient
              } = await import(
                "https://esm.sh/@metamask/connect-solana@2.1.1?bundle"
              );

              metaClient =
                await createSolanaClient({
                  dapp: {
                    name: "RugInspect",
                    url: location.origin,

                    iconUrl:
                      location.origin +
                      "/lupa.png"
                  }
                });
            }

            finish(metaClient.getWallet());
            return;
          }

          const links = {
            Phantom:
              "https://phantom.com/download",

            Solflare:
              "https://solflare.com/download",

            Backpack:
              "https://backpack.app/download"
          };

          status.append(
            make(
              "p",
              "",
              "Open RugInspect in your wallet’s mobile browser, or install the browser extension."
            )
          );

          const link = make(
            "a",
            "rt-link",
            "Get " + name + " ↗"
          );

          link.href = links[name];
          link.target = "_blank";
          link.rel = "noopener noreferrer";

          status.append(link);
        } catch (error) {
          status.textContent =
            error?.message ||
            "Could not open this wallet. Please try again.";
        } finally {
          if (!closed) {
            for (const item of choices) {
              item.disabled = false;
            }
          }
        }
      },

      "rt-wallet-option"
    );

    choice.dataset.wallet = name;

    const arrow = make(
      "span",
      "rt-wallet-chevron",
      "›"
    );

    arrow.setAttribute(
      "aria-hidden",
      "true"
    );

    choice.append(
      walletIcon(name),

      make(
        "span",
        "rt-wallet-option-name",
        name
      ),

      arrow
    );

    choices.push(choice);
    list.append(choice);
  }

  const footer = make(
    "div",
    "rt-wallet-modal-footer"
  );

  const footerText = make("div");

  footerText.append(
    make(
      "p",
      "",
      "One signature to verify your address."
    ),

    make(
      "p",
      "",
      "Trades require a separate confirmation."
    )
  );

  footer.append(
    walletMark(),
    footerText
  );

  content.append(
    heading,
    list,
    status,
    footer
  );

  dialog.append(content);

  dialog.addEventListener(
    "cancel",
    event => {
      event.preventDefault();
      finish(null);
    }
  );

  document.body.append(dialog);
  dialog.showModal();

  return selection;
}


  async function pickAccount(accounts) {
    if (accounts.length <= 1) {
      return accounts[0] || null;
    }

    return new Promise(resolve => {
      const dialog = make("dialog", "rt-dialog");
      const content = make("div", "rt-dialog-body");

      content.append(
        make("h2", "", "Choose Solana account")
      );

      function finish(account) {
        dialog.close();
        dialog.remove();
        resolve(account);
      }

      for (const account of accounts) {
        content.append(
          button(
            short(account.address),
            () => finish(account)
          )
        );
      }

      content.append(
        button("Cancel", () => finish(null))
      );

      dialog.addEventListener("cancel", event => {
        event.preventDefault();
        finish(null);
      });

      dialog.append(content);
      document.body.append(dialog);
      dialog.showModal();
    });
  }


  function disconnectLocal() {
    unlisten?.();
    unlisten = null;

    const wallet = state.wallet;

    state.wallet = null;
    state.account = null;

    try {
      Promise.resolve(
        wallet
          ?.features
          ?.["standard:disconnect"]
          ?.disconnect()
      ).catch(() => {});
    } catch {}
  }


  async function connect() {
    if (state.busy) return;

    if (!state.user) {
      location.hash = "account";

      throw new Error(
        "Sign in before connecting your wallet."
      );
    }

    setBusy(true);

    const epoch = state.epoch;

    try {
      const candidate = await pickWallet();

      if (!candidate) return;

      const { accounts } =
        await candidate.features[
          "standard:connect"
        ].connect();

      const compatible = accounts.filter(account => {
        return (
          account.chains.includes(CHAIN) &&
          account.features.includes(
            "solana:signMessage"
          ) &&
          account.features.includes(
            "solana:signTransaction"
          )
        );
      });

      if (!compatible.length) {
        throw new Error(
          "Select a Solana mainnet account that supports message and transaction signing."
        );
      }

      const account = await pickAccount(compatible);

      if (!account) return;

      if (epoch !== state.epoch) {
        throw new Error(
          "Your account changed. Connect again."
        );
      }

      if (
        state.linked?.address !== account.address
      ) {
        const challenge = await api(
          "/challenge",
          {
            address: account.address,
            walletName: candidate.name
          }
        );

        const message = new TextEncoder().encode(challenge.message);

        const [{ signature, signedMessage }] =
          await candidate.features["solana:signMessage"].signMessage({
            account,
            message
          });

        if (
          signedMessage &&
          (
            signedMessage.length !== message.length ||
            signedMessage.some((byte, index) => byte !== message[index])
          )
        ) {
          throw new Error(
            candidate.name + " signed different verification data. " +
            "Select your Solana account and try again."
          );
        }

        if (epoch !== state.epoch) {
          throw new Error(
            "Your account changed. Connect again."
          );
        }

        const proof = await api("/verify", {
          id: challenge.id,
          signature: base64(signature)
        });

        if (epoch !== state.epoch) {
          throw new Error("Your account changed.");
        }

        state.linked = proof.wallet;
        state.holdings = null;
        state.holdingsError = null;

        document.dispatchEvent(new Event("ri:wallet-verified"));

        clearPending();

        clearPending();
      }

      if (
        state.wallet &&
        state.wallet !== candidate
      ) {
        disconnectLocal();
      } else {
        unlisten?.();
        unlisten = null;
      }

      state.wallet = candidate;
      state.account = account;

      invalidate();

      unlisten =
        candidate.features[
          "standard:events"
        ]?.on("change", ({ accounts }) => {
          if (
            accounts &&
            !accounts.some(item => {
              return (
                item.address ===
                state.account?.address
              );
            })
          ) {
            state.epoch++;
            state.account = null;

            invalidate();
            renderAccount();

            notice(
              "Wallet account changed. Reconnect to verify the selected address."
            );
          }
        });

      notice(
        "Wallet connected. Every trade still requires your confirmation."
      );

      renderAccount();
    } finally {
      setBusy(false);
    }

    if (state.account) {
      await loadHoldings();
    }
  }


  function pendingKey() {
    return "ri-trade-pending:" + state.user;
  }


  function loadPending() {
    try {
      state.pending = JSON.parse(
        localStorage.getItem(pendingKey()) || "null"
      );
    } catch {
      state.pending = null;
    }
  }


  function savePending(id, address) {
    state.pending = { id, address };

    try {
      localStorage.setItem(
        pendingKey(),
        JSON.stringify(state.pending)
      );
    } catch {}
  }


  function clearPending() {
    state.pending = null;

    if (state.user) {
      try {
        localStorage.removeItem(pendingKey());
      } catch {}
    }
  }


  async function checkPending() {
    if (!state.pending) return;

    const result = await api("/status", {
      id: state.pending.id
    });

    if (
      ["success", "failed"].includes(result.state)
    ) {
      clearPending();

      notice(
        result.state === "success"
          ? "Previous trade confirmed."
          : "Previous trade failed."
      );

      await loadHoldings();
      return;
    }

    notice(
      "Previous trade: " +
      result.state +
      ". Check your wallet before starting another trade."
    );

    renderAccount();
  }


function renderAccount() {
  const walletRoot = $("rtWalletRoot");
  const holdingsRoot = $("rtHoldingsRoot");

  if (!walletRoot || !holdingsRoot) return;

  const telegramCard = document.querySelector(".ra-telegram");

if (
  telegramCard &&
  telegramCard.parentElement === holdingsRoot.parentElement
) {
  holdingsRoot.before(telegramCard);
}

  walletRoot.replaceChildren();
  holdingsRoot.replaceChildren();
  holdingsRoot.hidden = !state.user;

  if ($("rtWalletSummary")) {
    $("rtWalletSummary").textContent = state.linked
      ? short(state.linked.address) + " · Verified"
      : "Not connected";
  }

  if (!state.linked) {
    renderWalletWelcome(walletRoot);
    holdingsRoot.hidden = true;
    return;
  }

  const h = state.holdings;

  const connected =
    state.account?.address === state.linked.address;

  const solBalance = h?.solRaw != null
    ? nice(Number(decimal(h.solRaw, 9))) + " SOL"
    : "—";

  const updated = h
    ? new Date(h.measuredAt).toLocaleTimeString()
    : "";

  function glyph(kind) {
    const element = make("span", "rt-account-icon");

    element.setAttribute("aria-hidden", "true");

    const paths = {
      copy: `
        <rect
          x="8" y="8"
          width="12" height="12"
          rx="2"
        />
        <path d="M16 8V4H4v12h4"/>
      `,

      refresh: `
        <path d="
          M20 7v5h-5
          M4 17v-5h5
          M6 7a7 7 0 0 1 12-1l2 3
          M4 15l2 3a7 7 0 0 0 12-1
        "/>
      `,

      sol: `
        <path
          stroke="#69f2cd"
          stroke-width="4"
          d="M7 6h12M5 12h12M7 18h12"
        />
      `
    };

    element.innerHTML = `
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        ${paths[kind]}
      </svg>
    `;

    return element;
  }

  function copyAddress() {
    const element = button(
      "",
      async () => {
        await navigator.clipboard.writeText(
          state.linked.address
        );

        notice("Wallet address copied.");
      },
      "rt-button rt-address-copy"
    );

    element.append(glyph("copy"));

    element.title = "Copy wallet address";

    element.setAttribute(
      "aria-label",
      "Copy wallet address"
    );

    return element;
  }

  // YOUR WALLET

  walletRoot.append(
    make("h2", "rt-connected-title", "Your wallet")
  );

  const panel = make("div", "rt-connected-panel");

  const profile = make(
    "div",
    "rt-connected-profile"
  );

  const brand = make(
    "div",
    "rt-connected-brand"
  );

  const walletName =
    state.linked.wallet_name || "Solana wallet";

  const knownWallet = [
    "MetaMask",
    "Phantom",
    "Solflare",
    "Backpack"
  ].includes(walletName);

  brand.append(
    knownWallet
      ? walletIcon(walletName)
      : walletMark()
  );

  const details = make(
    "div",
    "rt-connected-details"
  );

  const nameLine = make(
    "div",
    "rt-connected-name"
  );

  nameLine.append(
    make("strong", "", walletName),

    make(
      "span",
      connected
        ? "rt-connection-state is-connected"
        : "rt-connection-state",
      connected
        ? "Connected"
        : "Reconnect to trade"
    )
  );

  const addressLine = make(
    "div",
    "rt-connected-address"
  );

  const address = make(
    "strong",
    "",
    short(state.linked.address)
  );

  address.title = state.linked.address;

  addressLine.append(
    address,
    copyAddress()
  );

  details.append(nameLine, addressLine);

  profile.append(
    brand,
    details,
    make(
      "span",
      "rt-verified-pill",
      "✓ Verified"
    )
  );

  const balance = make(
    "div",
    "rt-connected-balance"
  );

  const balanceText = make("div");

  balanceText.append(
    make(
      "span",
      "rt-account-label",
      "SOL balance"
    ),

    make(
      "strong",
      "rt-account-number",
      solBalance
    )
  );

  balance.append(
    glyph("sol"),
    balanceText
  );

  panel.append(profile, balance);

  const walletFooter = make(
    "div",
    "rt-connected-footer"
  );

  walletFooter.append(
    button(
      state.account
        ? "Change wallet"
        : "Connect wallet",
      connect
    ),

    make(
      "p",
      "rt-small",
      "Each trade requires your wallet signature."
    )
  );

  walletRoot.append(panel, walletFooter);

  // MY HOLDINGS

  const heading = make(
    "div",
    "rt-portfolio-heading"
  );

  const title = make(
    "div",
    "rt-portfolio-title"
  );

  const titleText = make("div");

  titleText.append(
    make("h2", "", "My holdings"),

    make(
      "p",
      "rt-muted",
      "Tokens in your verified Solana wallet."
    )
  );

  title.append(
    walletMark(),
    titleText
  );

  const refreshArea = make(
    "div",
    "rt-portfolio-refresh"
  );

  const refresh = button(
    state.loading ? "Loading…" : "Refresh",
    loadHoldings
  );

  refresh.prepend(glyph("refresh"));
  refresh.disabled = state.loading;

  refreshArea.append(refresh);

  if (updated) {
    refreshArea.append(
      make(
        "span",
        "rt-small",
        "Updated " + updated
      )
    );
  }

  heading.append(title, refreshArea);

  holdingsRoot.append(heading);

  if (state.holdingsError) {
    const message = make("p", "rt-warning", state.holdingsError);
    message.setAttribute("role", "status");
    holdingsRoot.append(message);
  }

  // Existing pending trade controls.

  if (state.pending) {
    const warning = make(
      "div",
      "rt-warning"
    );

    warning.append(
      make(
        "p",
        "",
        "A previous trade needs a status check."
      ),

      button("Check status", checkPending),

      button("I checked my wallet", () => {
        clearPending();
        renderAccount();
        invalidate();
      })
    );

    holdingsRoot.append(warning);
  }

  if (!h) {
    if (state.holdingsError && !state.loading) return;

    holdingsRoot.append(
      make(
        "p",
        "rt-muted",
        state.loading
          ? "Loading balances…"
          : "Press Refresh to load your balances."
      )
    );

    return;
  }

  const tokenBalancesIncomplete = h.tokenBalancesComplete === false;
  const balanceWarnings = [];

  if (h.solRaw == null) balanceWarnings.push("SOL balance unavailable.");
  if (tokenBalancesIncomplete) balanceWarnings.push("Some token balances are unavailable.");

  if (balanceWarnings.length) {
    const message = make("p", "rt-warning", balanceWarnings.join(" ") + " Select Refresh to retry.");
    message.setAttribute("role", "status");
    holdingsRoot.append(message);
  }

  let total = 0;
  let unknown = 0;

  for (const token of h.tokens) {
    if (token.price === null) {
      unknown++;
    } else {
      total +=
        Number(decimal(token.raw, token.decimals)) *
        token.price;
    }
  }

  const overview = make(
    "div",
    "rt-portfolio-overview"
  );

  for (const [label, value] of [
    ["Estimated token value", tokenBalancesIncomplete ? "—" : dollars(total)],
    ["SOL balance", solBalance]
  ]) {
    const metric = make(
      "div",
      "rt-portfolio-metric"
    );

    metric.append(
      make(
        "span",
        "rt-account-label",
        label
      ),

      make(
        "strong",
        "rt-account-number",
        value
      )
    );

    overview.append(metric);
  }

  const walletMetric = make(
    "div",
    "rt-portfolio-metric rt-portfolio-wallet"
  );

  const walletAddress = make(
    "div",
    "rt-connected-address"
  );

  walletAddress.append(
    make(
      "strong",
      "",
      short(state.linked.address)
    ),

    copyAddress(),

    make(
      "span",
      "rt-verified-pill",
      "✓ Verified"
    )
  );

  walletMetric.append(
    make(
      "span",
      "rt-account-label",
      "Wallet address"
    ),

    walletAddress
  );

  overview.append(walletMetric);
  holdingsRoot.append(overview);

  if (unknown) {
    holdingsRoot.append(
      make(
        "p",
        "rt-small",
        unknown +
        " token(s) have no available price and are excluded from the total."
      )
    );
  }

  const review = portfolioReview.snapshot(reviewKey(), h.tokens);
  renderPortfolioProtection(holdingsRoot, review, h.tokens, tokenBalancesIncomplete);

  const wrap = make(
    "div",
    "rt-table-wrap rt-portfolio-table-wrap"
  );

  const table = make(
    "table",
    "rt-table rt-portfolio-table"
  );

  const head = make("thead");
  const labels = make("tr");

  for (const text of [
    "Asset",
    "Balance",
    "Price",
    "Value",
    "Trade"
  ]) {
    const th = make("th", "", text);
    th.scope = "col";
    labels.append(th);
  }

  head.append(labels);
  table.append(head);

  const body = make("tbody");

function holdingValue(token) {
  if (
    token.price === null ||
    token.price === undefined ||
    String(token.price).trim() === ""
  ) {
    return -1;
  }

  const price = Number(token.price);

  const quantity = Number(
    decimal(token.raw, token.decimals)
  );

  const value = quantity * price;

  return (
    Number.isFinite(price) &&
    price >= 0 &&
    Number.isFinite(quantity) &&
    quantity >= 0 &&
    Number.isFinite(value)
  )
    ? value
    : -1;
}

const rows = [...h.tokens];

if (h.solRaw != null) {
  rows.push({
    mint: SOL,
    symbol: "SOL",
    name: "Solana",
    raw: h.solRaw,
    decimals: 9,
    price: h.solPrice
  });
}

rows.sort((a, b) => holdingValue(b) - holdingValue(a));

const pageSize = 5;

const pageCount = Math.max(
  1,
  Math.ceil(rows.length / pageSize)
);

state.holdingsPage = Math.min(
  Math.max(0, state.holdingsPage || 0),
  pageCount - 1
);

const pageRows = rows.slice(
  state.holdingsPage * pageSize,
  (state.holdingsPage + 1) * pageSize
);

for (const token of pageRows) {
    const row = make(
      "tr",
      token.mint === SOL
        ? "rt-native-row"
        : "rt-holding-row"
    );

    const assetCell = make("td");

    const asset = make(
      "div",
      "rt-portfolio-asset"
    );

    const tokenIcon = make(
      "span",
      "rt-portfolio-token-icon"
    );

    const fallback = () => {
      tokenIcon.replaceChildren(
        token.mint === SOL
          ? glyph("sol")
          : make(
              "span",
              "",
              (token.symbol || "?").slice(0, 2)
            )
      );
    };

    fallback();

    if (
      token.icon &&
      /^https:\/\//.test(token.icon)
    ) {
      const image = make("img");

      image.src = token.icon;
      image.alt = "";
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";

      image.addEventListener(
        "error",
        fallback,
        { once: true }
      );

      tokenIcon.replaceChildren(image);
    }

    const tokenText = make(
      "div",
      "rt-portfolio-token-text"
    );

    tokenText.append(
      make("strong", "", token.symbol),
      make("small", "rt-muted", token.name)
    );

    if (token.mint !== SOL) {
      const finding=review.rows.get(token.mint);
      const settings=ppContext().data;
      if (finding && settings?.premium !== false) {
        const high=finding.flags.length>0 || (finding.score!==null && finding.score<80);
        const limited=finding.partial || !finding.coverageReported || finding.score===null;
        const detail=[finding.score!==null?" "+Math.round(finding.score)+"/100":"",...finding.flags.slice(0,2)].filter(Boolean).join(" · ");
        const line=make("div");
        Object.assign(line.style,{display:"flex",gap:"5px",flexWrap:"wrap",alignItems:"center",marginTop:"3px"});
        line.append(ppTag(high?"REVIEW":limited?"LIMITED DATA":"LOWER DETECTED RISK",high?"#ff9c94":limited?"#edbd80":"#75d9a8"));
        if(limited&&high) line.append(ppTag("LIMITED","#edbd80"));
        if(detail) line.append(make("small","rt-muted",detail));
        line.title="Checked "+new Date(finding.checkedAt).toLocaleTimeString()+" · Not a safety guarantee";
        tokenText.append(line);
      } else if(settings?.premium !== false) {
        tokenText.append(make("small","rt-muted","Risk not checked"));
      }
      const monitor=settings?.enabled ? settings.checks.find(x=>x.contract===token.mint):null;
      if(monitor) {
        const waiting=!monitor.checked_at||monitor.status==="waiting"||monitor.status==="paused";
        const recent=monitor.checked_at && Date.now()-Date.parse(monitor.checked_at)<10*60*1000;
        const last=monitor.last_alert_at && Date.now()-Date.parse(monitor.last_alert_at)<86400000;
        const msg=last?ppEventText(monitor.last_event)+(monitor.delivery==="sent"?" · Alert sent":monitor.delivery==="failed"?" · Delivery failed":" · Alert detected"):
          waiting?"Alert check pending":monitor.status==="not_held"?"Holding not confirmed":!recent?"Monitoring delayed":monitor.status==="limited"?"Alert coverage limited":"Alert monitoring active";
        const small=make("small","rt-muted",msg);
        small.style.whiteSpace="normal"; small.style.color=last?"#ff9c94":waiting||!recent||(monitor.status==="limited"||monitor.status==="not_held")?"#edbd80":"#75d9a8";
        tokenText.append(small);
      }
    }

    asset.append(tokenIcon, tokenText);
    assetCell.append(asset);

    const exactBalance = decimal(
      token.raw,
      token.decimals
    );

    const quantity = Number(exactBalance);

    const balanceCell = make(
      "td",
      "rt-portfolio-numeric",
      nice(quantity)
    );

    balanceCell.title = exactBalance;

    row.append(
      assetCell,
      balanceCell,

      make(
        "td",
        "rt-portfolio-numeric",
        token.price === null
          ? "—"
          : new Intl.NumberFormat("en-US", {
              style: "currency",
              currency: "USD",
              maximumSignificantDigits: 5
            }).format(token.price)
      ),

      make(
        "td",
        "rt-portfolio-numeric rt-portfolio-value",
        token.price === null
          ? "—"
          : dollars(quantity * token.price)
      )
    );

    const actions = make(
      "td",
      "rt-portfolio-actions"
    );

    if (token.mint !== SOL) {
      const group = make(
        "div",
        "rt-portfolio-action-group"
      );

      group.append(
        button(
          "Buy more",
          () => openTrade(
            token.mint,
            token.symbol,
            "buy"
          ),
          "rt-button rt-primary"
        ),

        button(
          "Sell",
          () => openTrade(
            token.mint,
            token.symbol,
            "sell"
          ),
          "rt-button rt-sell"
        ),

        button(
          "Analyze",
          () => analyze(token.mint),
          "rt-button rt-portfolio-analyze"
        )
      );

      actions.append(group);
    } else {
      actions.append(
        make(
          "span",
          "rt-muted",
          "Network balance"
        )
      );
    }

    row.append(actions);
    body.append(row);
  }

table.append(body);
wrap.append(table);

holdingsRoot.append(wrap);

if (pageCount > 1) {
  const pager = make(
    "nav",
    "rt-holdings-pagination"
  );

  pager.setAttribute(
    "aria-label",
    "Holdings pages"
  );

  const previous = button(
    "← Previous",
    () => {
      state.holdingsPage = Math.max(
        0,
        state.holdingsPage - 1
      );

      renderAccount();
    }
  );

  previous.disabled = state.holdingsPage === 0;

  const next = button(
    "Next →",
    () => {
      state.holdingsPage = Math.min(
        pageCount - 1,
        state.holdingsPage + 1
      );

      renderAccount();
    }
  );

  next.disabled =
    state.holdingsPage === pageCount - 1;

  pager.append(
    previous,

    make(
      "span",
      "rt-small",
      "Page " +
        (state.holdingsPage + 1) +
        " of " +
        pageCount
    ),

    next
  );

  holdingsRoot.append(pager);
}

holdingsRoot.append(
  make(
    "p",
    "rt-small rt-portfolio-footnote",
    "Values are estimates. Trading depends on available routes."
  )
);
}


  async function loadHoldings() {
    if (state.loading || !state.linked) return;

    const epoch = state.epoch;
    const address = state.linked.address;
    const isCurrent = () =>
      epoch === state.epoch && address === state.linked?.address;

    state.loading = true;
    state.holdingsError = null;
    renderAccount();

    try {
      let data;

      try {
        data = await api("/holdings?fresh=1");
      } catch (error) {
        if (error.status !== 429 || !isCurrent()) throw error;

        await new Promise(resolve => setTimeout(resolve, 5500));
        if (!isCurrent()) return;

        data = await api("/holdings");
      }

      if (!isCurrent()) return;

      state.holdings = data;
      if (!data.pricesAvailable) {
        notice("Balances loaded; token prices are temporarily unavailable.");
      }
    } catch (error) {
      if (!isCurrent()) return;

      const reason = error.name === "TimeoutError"
        ? "The request timed out."
        : error.message || "The balance service is unavailable.";
      state.holdingsError = "Could not load wallet balances. " + reason;
    } finally {
      state.loading = false;
      renderAccount();
    }
  }


  function analyze(mint) {
    location.hash = "scanner";

    const input = $("contractInput");

    if (input) {
      input.value = mint;
    }

    if (typeof analyzeToken === "function") {
      void analyzeToken(mint);
    }
  }


  function updateTrade(view) {
    view.buy.classList.toggle(
      "rt-selected",
      view.side === "buy"
    );

    view.sell.classList.toggle(
      "rt-selected",
      view.side === "sell"
    );

    view.label.textContent =
      view.side === "buy"
        ? "You pay · SOL"
        : "You sell · " + view.symbol;

    view.receive.textContent =
      view.side === "buy"
        ? "You receive · " + view.symbol
        : "You receive · SOL";

    const connected =
      !!state.linked &&
      state.account?.address ===
        state.linked.address;

    view.primary.textContent =
      state.busy
        ? "Please wait…"
        : !state.user
          ? "Sign in"
          : !connected
            ? "Connect wallet"
            : view.order
              ? "Confirm in wallet"
              : "Get quote";

    view.primary.disabled =
      state.busy || !!state.pending;

    for (const element of [
      view.buy,
      view.sell,
      view.amount,
      view.slip,
      ...view.presets.children
    ]) {
      element.disabled = state.busy;
    }

    view.title.textContent =
      "Trade " + view.symbol;
  }


  function tradeView(
    mint,
    symbol,
    side = "buy"
  ) {
    const view = {
      mint,
      symbol,
      side,
      order: null
    };

    view.root = make(
      "section",
      "rt-card rt-trade"
    );

    const heading = make("div", "rt-heading");

    view.title = make(
      "h3",
      "",
      "Trade " + symbol
    );

    heading.append(
      view.title,

      make(
        "span",
        "rt-small",
        "Powered by Jupiter"
      )
    );

    view.root.append(heading);

    const grid = make("div", "rt-trade-grid");
    const tabs = make("div", "rt-tabs");

    view.buy = button(
      "Buy",
      () => switchSide("buy")
    );

    view.sell = button(
      "Sell",
      () => switchSide("sell")
    );

    tabs.append(view.buy, view.sell);

    const pay = make("label", "rt-field");

    view.label = make("span", "rt-small");
    view.amount = make("input");

    view.amount.type = "text";
    view.amount.inputMode = "decimal";
    view.amount.placeholder = "Enter amount";
    view.amount.autocomplete = "off";

    view.amount.setAttribute(
      "aria-label",
      "Trade amount"
    );

    pay.append(view.label, view.amount);

    view.presets = make("div", "rt-presets");

    const payWrap = make("div");

    payWrap.append(pay, view.presets);

    const output = make("div", "rt-field");

    view.receive = make("span", "rt-small");
    view.output = make("strong", "", "—");

    output.append(
      view.receive,
      view.output
    );

    view.primary = button(
      "Connect wallet",
      () => tradeAction(view),
      "rt-button rt-primary"
    );

    grid.append(
      tabs,
      payWrap,
      make("span", "rt-arrow", "→"),
      output,
      view.primary
    );

    view.root.append(grid);

    const settings = make("div", "rt-settings");

    const slippageLabel = make(
      "label",
      "rt-small",
      "Slippage "
    );

    view.slip = make("select");

    for (const [label, value] of [
      ["0.5%", 50],
      ["1%", 100],
      ["3%", 300],
      ["5%", 500],
      ["10%", 1000],
      ["15%", 1500]
    ]) {
      const option = make("option", "", label);
      option.value = value;
      view.slip.append(option);
    }

    view.slip.value = "100";

    slippageLabel.append(view.slip);

    settings.append(
      slippageLabel,

      make(
        "span",
        "rt-small",
        "Each trade requires confirmation in your wallet."
      )
    );

    view.root.append(settings);

    view.review = make("div", "rt-review");
    view.review.hidden = true;

    view.status = make("p", "rt-status");
    view.status.setAttribute("role", "status");

    view.root.append(
      view.review,
      view.status
    );

    function invalidateView() {
      view.order = null;
      view.review.hidden = true;
      view.output.textContent = "—";
      view.status.textContent = "";

      updateTrade(view);
    }

    function switchSide(next) {
      if (state.busy) return;

      view.side = next;
      view.amount.value = "";

      invalidateView();
      renderPresets();
    }

    function renderPresets() {
      view.presets.replaceChildren();

      const values =
        view.side === "buy"
          ? [0.1, 0.5, 1]
          : [25, 50, 100];

      for (const value of values) {
        view.presets.append(
          button(
            view.side === "buy"
              ? value + " SOL"
              : value + "%",

            () => {
              if (view.side === "buy") {
                view.amount.value = String(value);
              } else {
                const token =
                  state.holdings?.tokens.find(item => {
                    return item.mint === view.mint;
                  });

                if (!token) {
                  throw new Error(
                    "Load your holdings in My account first."
                  );
                }

                const amount =
                  BigInt(token.spendableRaw) *
                  BigInt(value) /
                  100n;

                view.amount.value = decimal(
                  amount,
                  token.decimals
                );
              }

              invalidateView();
            }
          )
        );
      }
    }

    view.amount.addEventListener(
      "input",
      invalidateView
    );

    view.slip.addEventListener(
      "change",
      invalidateView
    );

    renderPresets();
    updateTrade(view);

    return view;
  }


  function closeTrade() {
    const dialog = $("rtTradeDialog");

    if (dialog && state.busy) return;

    if (dialog) {
      dialog.close();
      dialog.remove();
    }

    state.active = state.scanner;
  }


function openTrade(
  mint,
  symbol,
  side = "buy"
) {
  if (state.busy) return;

  if (!state.user) {
    notice("Please sign in to buy or sell tokens.");
    location.hash = "account";
    return;
  }

    if (
      !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)
    ) {
      throw new Error("Invalid token address.");
    }

    closeTrade();

    const dialog = make("dialog", "rt-dialog");
    dialog.id = "rtTradeDialog";

    const content = make("div", "rt-dialog-body");

    content.append(
      button("Close", closeTrade)
    );

    const view = tradeView(
      mint,
      symbol || "TOKEN",
      side
    );

    state.active = view;

    content.append(view.root);
    dialog.append(content);

    dialog.addEventListener("cancel", event => {
      if (state.busy) {
        event.preventDefault();
      } else {
        state.active = state.scanner;

        setTimeout(() => {
          dialog.remove();
        }, 0);
      }
    });

    document.body.append(dialog);
    dialog.showModal();
  }


  async function tradeAction(view) {
    if (state.busy || state.pending) return;

    if (!state.user) {
      location.hash = "account";
      closeTrade();
      notice("Sign in to trade.");
      return;
    }

    state.active = view;

    if (
      !state.account ||
      state.account.address !==
        state.linked?.address
    ) {
      await connect();
      return;
    }

    setBusy(true);

    const epoch = state.epoch;
    const address = state.linked.address;

    try {
      if (!view.order) {
        const amount = view.amount.value
          .trim()
          .replace(",", ".");

        if (
          !/^\d+(\.\d+)?$/.test(amount) ||
          Number(amount) <= 0
        ) {
          throw new Error(
            "Enter the amount you want to trade."
          );
        }

        view.amount.value = amount;
        view.status.textContent =
          "Getting a live quote…";

        const quote = await api("/order", {
          mint: view.mint,
          side: view.side,
          amount,

          slippageBps: Number(
            view.slip.value
          )
        });

        assertContext(epoch, address);

        const typedAmount = rawInput(
          amount,
          quote.inputDecimals
        );

        if (
          quote.address !== address ||
          quote.mint !== view.mint ||
          quote.side !== view.side ||
          typedAmount.toString() !==
            quote.inputRaw
        ) {
          throw new Error(
            "Quote does not match this trade."
          );
        }

        view.order = quote;

        view.output.textContent = nice(
          Number(
            decimal(
              quote.outputRaw,
              quote.outputDecimals
            )
          )
        );

        view.review.replaceChildren();

        const outputSymbol =
          view.side === "buy"
            ? view.symbol
            : "SOL";

        view.review.append(
          make(
            "p",
            "",

            "Minimum received: " +
            decimal(
              quote.minimumRaw,
              quote.outputDecimals
            ) +
            " " +
            outputSymbol
          ),

          make(
            "p",
            "",

            "Swap fee: " +
            (quote.feeBps / 100).toFixed(2) +
            "% (included in quote)"
          )
        );

        for (const [label, value] of [
          [
            "Network signature fee",
            quote.signatureFeeLamports
          ],
          [
            "Priority fee",
            quote.priorityFeeLamports
          ],
          [
            "Token account rent",
            quote.rentFeeLamports
          ]
        ]) {
          view.review.append(
            make(
              "p",
              "rt-small",

              label +
              ": " +
              (
                value === null
                  ? "See wallet confirmation"
                  : decimal(String(value), 9) +
                    " SOL"
              )
            )
          );
        }

        view.review.append(
          make(
            "p",
            "rt-small",
            "Quote expires shortly. Review the token, amount and fees in your wallet."
          )
        );

        view.review.hidden = false;

        view.status.textContent =
          "Review the quote, then press Confirm in wallet.";

        return;
      }

      const quote = view.order;

      if (
        Date.now() >
        Date.parse(quote.expiresAt) - 3000
      ) {
        view.order = null;
        view.review.hidden = true;

        throw new Error(
          "Quote expired. Press Get quote again."
        );
      }

      assertContext(epoch, address);

      view.status.textContent =
        "Confirm the transaction in your wallet…";

      const [{ signedTransaction }] =
        await state.wallet.features[
          "solana:signTransaction"
        ].signTransaction({
          account: state.account,
          chain: CHAIN,
          transaction: fromBase64(
            quote.transaction
          )
        });

      assertContext(epoch, address);

      if (
        Date.now() > Date.parse(quote.expiresAt)
      ) {
        view.order = null;

        throw new Error(
          "Quote expired while signing. Get a new quote."
        );
      }

      savePending(quote.id, address);

      view.order = null;
      view.status.textContent =
        "Submitting your signed trade…";

      const result = await api("/execute", {
        id: quote.id,

        signedTransaction: base64(
          signedTransaction
        )
      });

      if (
        epoch !== state.epoch ||
        state.user === null
      ) {
        return;
      }

      view.review.replaceChildren();
      view.review.hidden = false;

      const signature =
        result.result?.signature;

      if (
        signature &&
        /^[1-9A-HJ-NP-Za-km-z]{64,100}$/.test(signature)
      ) {
        const link = make(
          "a",
          "rt-link",
          "View transaction on Solscan"
        );

        link.href =
          "https://solscan.io/tx/" + signature;

        link.target = "_blank";
        link.rel = "noopener noreferrer";

        view.review.append(link);
      }

      if (result.state === "success") {
        clearPending();

        view.status.textContent =
          "Trade confirmed.";

        await loadHoldings();
      } else if (result.state === "failed") {
        clearPending();

        view.status.textContent =
          "Trade failed. Check your wallet for any network fees.";
      } else {
        view.status.textContent =
          "Submission status is uncertain. Check your wallet before another trade.";

        renderAccount();
      }
    } catch (error) {
      if (state.pending) {
        view.status.textContent =
          "Check the previous trade in My account before trying again.";

        renderAccount();
      }

      throw error;
    } finally {
      setBusy(false);
    }
  }


  function mountScanner(contract) {
    const anchor = $("riTokenContext");

    if (!anchor) return;

    const symbol = (
      $("tokenSymbol")?.textContent || "TOKEN"
    ).replace(/^\$/, "");

    if (state.scanner?.mint === contract) {
      state.scanner.symbol = symbol;
      updateTrade(state.scanner);
      return;
    }

    const view = tradeView(
      contract,
      symbol
    );

    state.scanner?.root.remove();

    anchor.before(view.root);

    state.scanner = view;

    if (!$("rtTradeDialog")) {
      state.active = view;
    }
  }


  async function sync() {
    const serial = ++sessionSerial;
    const accountClient = client();

    if (!accountClient) return;

    const { data } =
      await accountClient.auth.getSession();

    if (serial !== sessionSerial) return;

    const user =
      data.session?.user.id || null;

    if (user === state.user) return;

    state.epoch++;

    disconnectLocal();

    state.user = user;
    state.linked = null;
    portfolioReview.snapshot(null, []);
    state.holdings = null;
    state.holdingsError = null;
    state.pending = null;

    invalidate();
    renderAccount();

    if (!user) return;

    loadPending();

    const epoch = state.epoch;

    try {
      const result = await api("/wallet");

      if (epoch !== state.epoch) return;

      state.linked = result.wallet;

      renderAccount();

      if (
        state.linked &&
        location.hash === "#account"
      ) {
        await loadHoldings();
      }
    } catch (error) {
      notice(error.message);
    }
  }


  function init() {
    if (window.RI_TRADING) return;

    window.RI_TRADING = {
      open: openTrade,
      connect
    };

setInterval(() => {
  if (
    document.hidden ||
    location.hash !== "#account" ||
    !state.user ||
    !state.linked ||
    state.loading ||
    state.busy
  ) {
    return;
  }

  void guard(loadHoldings);
}, 10000);

    const toast = make("div", "rt-notice");

    toast.id = "rtNotice";
    toast.setAttribute("role", "status");

    document.body.append(toast);

    renderAccount();

    document.addEventListener(
      "ri:token-context",
      event => {
        if (event.detail?.ca) {
          mountScanner(event.detail.ca);
        }
      }
    );

    document.addEventListener(
      "ri:account-change",
      () => {
        void guard(sync);
      }
    );

    window.addEventListener(
      "hashchange",
      () => {
        if (location.hash === "#account") {
          void guard(async () => {
            await sync();
            await loadHoldings();
          });
        }
      }
    );

    let authAttached = false;

    const timer = setInterval(() => {
      if (client() && !authAttached) {
        authAttached = true;

        clearInterval(timer);

        client().auth.onAuthStateChange(() => {
          setTimeout(() => {
            void guard(sync);
          }, 0);
        });

        void guard(sync);
      }
    }, 300);

    document.addEventListener(
      "visibilitychange",
      () => {
        if (
          !document.hidden &&
          location.hash === "#account"
        ) {
          void guard(loadHoldings);
        }
      }
    );

    window.addEventListener(
      "storage",
      event => {
        if (event.key === pendingKey()) {
          loadPending();
          invalidate();
          renderAccount();
        }
      }
    );

    const contract =
      $("tokenContract")?.textContent?.trim();

    if (
      contract &&
      /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(contract)
    ) {
      mountScanner(contract);
    }

    setInterval(() => {
      const view = state.active;

      if (
        view?.order &&
        Date.now() >
          Date.parse(view.order.expiresAt)
      ) {
        view.order = null;
        view.review.hidden = true;
        view.output.textContent = "—";

        view.status.textContent =
          "Quote expired. Get a new quote.";

        updateTrade(view);
      }
    }, 1000);
  }


  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      init,
      { once: true }
    );
  } else {
    init();
  }
})();