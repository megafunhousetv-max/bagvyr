(() => {
"use strict";

if (window.RII) return;

const API =
  "https://bagvyr-api.megafunhousetv.workers.dev/api/rii";

const mint = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const admin = !!document.getElementById("riiSection");

const $ = (selector, root = document) =>
  root.querySelector(selector);

const uid = () => crypto.randomUUID();

const icon = `
<svg
  xmlns="http://www.w3.org/2000/svg"
  viewBox="0 0 24 24"
  width="24"
  height="24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.7"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <!-- Anténa -->
  <path d="M12 7V4.5"/>

  <circle
    cx="12"
    cy="3"
    r="1.3"
    fill="currentColor"
    stroke="none"
  />

  <!-- Hlava -->
  <rect
    x="5"
    y="7"
    width="14"
    height="12"
    rx="4"
  />

  <!-- Bočné časti -->
  <rect
    x="2"
    y="10"
    width="3"
    height="6"
    rx="1.4"
  />

  <rect
    x="19"
    y="10"
    width="3"
    height="6"
    rx="1.4"
  />

  <!-- Oči -->
  <circle
    cx="9"
    cy="12"
    r="1.1"
    fill="currentColor"
    stroke="none"
  />

  <circle
    cx="15"
    cy="12"
    r="1.1"
    fill="currentColor"
    stroke="none"
  />

  <!-- Ústa -->
  <path d="M10 16h4"/>
</svg>`;

// Rovnaký robot aj v hornom menu a admin navigácii.
document.querySelectorAll(
  '.header-nav [data-rii-open="full"] svg, ' +
  '[data-admin-section="rii"] svg'
).forEach(oldIcon => {
  const container = document.createElement("div");

  container.innerHTML = icon.trim();

  const robotIcon = container.firstElementChild;
  const originalClass = oldIcon.getAttribute("class");

  if (originalClass) {
    robotIcon.setAttribute("class", originalClass);
  }

  oldIcon.replaceWith(robotIcon);
});

const style = document.createElement("style");

style.textContent = `
.rii-ui,.rii-studio{
  --ri-a:#26ebbb;
  --ri-line:#174338;
  color:#edfff8;
  font:14px/1.5 system-ui,sans-serif;
  box-sizing:border-box
}
.rii-ui *,.rii-studio *{box-sizing:border-box}
.rii-ui [hidden],.rii-studio [hidden],#rii-launch[hidden]{
  display:none!important
}
.rii-ui button,.rii-studio button,.rii-ui textarea,.rii-studio input{
  font:inherit
}
.rii-ui button,.rii-studio button{cursor:pointer}
.rii-ui button:disabled,.rii-studio button:disabled{
  opacity:.5;cursor:default
}
.rii-ui button:focus-visible,
.rii-ui textarea:focus-visible,
.rii-studio input:focus-visible,
.rii-studio button:focus-visible{
  outline:2px solid #26ebbb;outline-offset:3px
}
.rii-mark{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:9px
}
.rii-mark svg,#rii-launch svg,[data-rii-open] svg{
  width:22px;height:22px;
  fill:none;stroke:currentColor;stroke-width:1.6
}
#rii-launch{
  position:fixed;right:28px;bottom:96px;z-index:1100;
  background:#06251c;color:#32f5c6;
  border:1px solid #20d4a3;border-radius:30px;
  padding:13px 20px;
  box-shadow:0 5px 26px #00d49c20;
  cursor:pointer;font:700 14px system-ui
}
.rii-mask{
  position:fixed;
  inset:0;
  z-index:11000;
  background:#0008;
  backdrop-filter:blur(4px);
}
.rii-panel{
  position:absolute;right:18px;top:88px;bottom:20px;
  width:min(470px,calc(100vw - 24px));
  display:flex;flex-direction:column;
  background:#03140f;
  border:1px solid #23604b;border-radius:22px;
  overflow:hidden;box-shadow:0 25px 100px #000b
}
.rii-mask.rii-full .rii-panel{
  width:min(1150px,calc(100vw - 40px));
  right:50%;transform:translateX(50%)
}
.rii-head{
  display:flex;align-items:center;justify-content:space-between;
  padding:19px 22px;border-bottom:1px solid var(--ri-line);
  background:radial-gradient(
    ellipse at top right,#0e4936,transparent 70%
  )
}
.rii-brand{font-size:18px;font-weight:750}
.rii-brand small{
  display:block;color:#87b6a4;
  font-size:11px;font-weight:400;
  margin-left:31px;letter-spacing:.06em
}
.rii-btn{
  padding:9px 13px;
  border:1px solid #24543f;border-radius:10px;
  background:#09251b;color:#c9e5d9
}
.rii-primary{
  border:0!important;
  background:#26ebbb!important;
  color:#00271c!important;
  font-weight:750
}
.rii-body{display:flex;flex:1;min-height:0}
.rii-history{
  width:215px;flex-shrink:0;padding:17px 12px;
  background:#041b13;
  border-right:1px solid var(--ri-line);
  overflow:auto
}
.rii-panel:not(.rii-wide) .rii-history{display:none}
.rii-panel.rii-history-open .rii-history{display:block}
.rii-chat{
  display:flex;flex-direction:column;
  flex:1;min-width:0;min-height:0
}
.rii-history h3{
  font-size:11px;color:#81ab99;
  text-transform:uppercase;letter-spacing:.1em;
  margin:20px 7px 12px
}
.rii-history .rii-new{width:100%}
.rii-history-item{
  display:flex;gap:3px;align-items:center;margin:5px 0
}
.rii-history-item>button:first-child{
  flex:1;min-width:0;text-align:left;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap
}
.rii-history-item .rii-selected{
  border-color:#26ebbb;background:#0c3829;color:#26ebbb
}
.rii-context{
  margin:14px 20px 0;padding:10px 13px;
  background:#0a3022;border:1px solid #235c45;border-radius:11px;
  color:#a9d6c2;overflow-wrap:anywhere;font-size:12px
}
.rii-log{
  flex:1;overflow:auto;padding:22px;scroll-behavior:smooth
}
.rii-empty{
  margin:40px auto;max-width:430px;text-align:center
}
.rii-orb{
  width:60px;height:60px;
  border:1px solid #277756;background:#0b3d2c;
  box-shadow:0 0 50px #08d7a026;border-radius:18px;
  margin:0 auto 18px;display:grid;place-items:center;color:#31efb9
}
.rii-orb svg{width:32px;height:32px}
.rii-empty h2{
  font-size:24px;line-height:1.2;margin:12px 0
}
.rii-empty p{color:#8eb3a1}
.rii-suggestions{display:grid;gap:8px;margin-top:22px}
.rii-suggestions button{text-align:left;background:#09241a}
.rii-message{
  margin:0 0 20px;padding:15px 17px;
  background:#09251b;border:1px solid #153e2e;border-radius:14px;
  overflow-wrap:anywhere;white-space:pre-wrap
}
.rii-message.rii-user{
  background:#103b2b;border-color:#246147;margin-left:35px
}
.rii-message small{
  display:block;color:#7da992;font-size:10px;font-weight:700;
  letter-spacing:.08em;margin-bottom:7px
}
.rii-sources{
  color:#83b6a1;font-size:11px;white-space:normal;
  margin-top:10px;overflow-wrap:anywhere
}
.rii-compose{
  padding:12px 20px 18px;
  border-top:1px solid var(--ri-line);background:#041b13
}
.rii-compose textarea{
  resize:none;width:100%;height:72px;
  background:#061e15;border:1px solid #24543f;border-radius:12px;
  padding:12px;color:#effff7;outline:none
}
.rii-compose-foot{
  display:flex;gap:10px;align-items:center;
  justify-content:space-between;margin-top:9px
}
.rii-quota{font-size:11px;color:#8bb49f}
.rii-note{font-size:11px;color:#7da18f;margin:8px 0 0}
.rii-error{
  color:#ffb7a4;font-size:12px;min-height:18px;margin-bottom:5px
}
.rii-studio{
  padding:25px;border:1px solid #1b5740;border-radius:20px;
  background:radial-gradient(
    ellipse at top right,#0c3c2a,#04180f 65%
  )
}
.rii-studio h2{font-size:28px;margin:10px 0 5px}
.rii-studio p{color:#91b9a5}
.rii-studio .rii-pill{
  font-size:10px;letter-spacing:.14em;color:#2dffc3;
  border:1px solid #237c55;border-radius:20px;
  padding:5px 9px;display:inline-block
}
.rii-rules{
  display:grid;grid-template-columns:repeat(3,1fr);
  gap:14px;margin:25px 0
}
.rii-rule{
  padding:20px;background:#08251a;
  border:1px solid #1b5740;border-radius:15px
}
.rii-rule h3{margin:0 0 15px}
.rii-rule label{display:block;margin:12px 0;color:#a3c9b4}
.rii-rule input[type=number],.rii-history-count{
  display:block;width:100%;background:#03170e;color:#edfff8;
  border:1px solid #236147;border-radius:10px;
  padding:10px;margin-top:7px
}
.rii-rule input[type=checkbox]{
  accent-color:#26ebbb;width:18px;height:18px;
  vertical-align:middle;margin-right:8px
}
.rii-admin-unlimited{
  padding:15px;background:#0b3523;
  border:1px solid #276b49;border-radius:12px;margin:15px 0
}
.rii-studio-actions{
  display:flex;align-items:center;gap:12px;
  flex-wrap:wrap;margin-top:20px
}
.rii-studio-message{color:#b2d6c0;white-space:pre-wrap}
.rii-studio .rii-history-label{
  display:block;max-width:280px;color:#a3c9b4
}
@media(max-width:650px){
  #rii-launch{right:16px;bottom:92px}
  .rii-panel,.rii-mask.rii-full .rii-panel{
    top:10px;bottom:10px;right:10px;
    width:calc(100vw - 20px);
    transform:none;border-radius:17px
  }
  .rii-head{padding:15px}
  .rii-brand{font-size:16px}
  .rii-brand small{font-size:9px}
  .rii-log{padding:15px}
  .rii-panel.rii-wide .rii-history{display:none}
  .rii-panel.rii-history-open .rii-history{
    display:block;width:175px
  }
  .rii-context{margin:12px 15px 0}
  .rii-compose{padding:10px 15px}
  .rii-rules{grid-template-columns:1fr}
  .rii-studio{padding:18px}
  .rii-empty{margin-top:25px}
}
`;

document.head.append(style);

const mask = document.createElement("div");

mask.className = "rii-ui rii-mask";
mask.hidden = true;

mask.innerHTML = `
<section
  class="rii-panel"
  role="dialog"
  aria-modal="true"
  aria-label="RII Live Agent"
>
  <header class="rii-head">
    <div class="rii-brand">
      <span class="rii-mark">${icon} RII Live Agent</span>
      <small>RUGINSPECT INTELLIGENCE</small>
    </div>

    <div>
      <button
        class="rii-btn"
        data-action="history"
        aria-label="Chat history"
      >History</button>

      <button
        class="rii-btn"
        data-action="close"
        aria-label="Close chat"
      >×</button>
    </div>
  </header>

  <div class="rii-body">
    <aside class="rii-history">
      <button
        class="rii-btn rii-primary rii-new"
        data-action="new"
      >+ New chat</button>

      <h3>Recent chats</h3>
      <div class="rii-history-list"></div>
      <p class="rii-note rii-history-note"></p>
    </aside>

    <div class="rii-chat">
      <div class="rii-context"></div>

      <div
        class="rii-log"
        role="log"
        aria-live="polite"
      ></div>

      <form class="rii-compose">
        <div class="rii-error" role="status"></div>

        <textarea
          maxlength="3000"
          aria-label="Your question"
          placeholder="Enter a Solana CA, website URL, X profile or question…"
        ></textarea>

        <div class="rii-compose-foot">
          <span class="rii-quota">Connecting…</span>

          <div>
            <button
              type="button"
              class="rii-btn"
              data-action="new"
            >New</button>

            <button
              class="rii-btn rii-primary"
              type="submit"
            >Send ↗</button>
          </div>
        </div>

        <p class="rii-note">
          Read-only checks · Risk signals, not guarantees.
        </p>
      </form>
    </div>
  </div>
</section>`;

document.body.append(mask);

const panel = $(".rii-panel", mask);
const log = $(".rii-log", mask);
const input = $("textarea", mask);
const form = $("form", mask);
const error = $(".rii-error", mask);

const launcher = document.createElement("button");

launcher.id = "rii-launch";
launcher.hidden = true;
launcher.type = "button";
launcher.className = "rii-mark";
launcher.innerHTML = icon + " RII";

launcher.setAttribute(
  "aria-label",
  "Open RugInspect Intelligence"
);

document.body.append(launcher);

let currentCA = new URL(location.href).searchParams.get("ca") || "";

if (!mint.test(currentCA)) currentCA = "";

let selected = newChat(currentCA);
let status = null;
let items = [];
let busy = false;
let epoch = 0;
let sessionKey = "";
let retry = null;
let restoreFocus;
let overflow = "";

function newChat(ca = "") {
  return {
    id: uid(),
    context: ca,
    title: "New chat",
    messages: []
  };
}

function client() {
  return admin
    ? window.BAGVYR_ADMIN_CLIENT
    : window.RI_ACCOUNT_CLIENT;
}

async function auth() {
  const instance = client();

  return instance
    ? (await instance.auth.getSession()).data?.session
    : null;
}

async function api(path, method = "GET", data) {
  const session = await auth();

  const headers = {
    "Content-Type": "application/json"
  };

  if (session?.access_token) {
    headers.Authorization = "Bearer " + session.access_token;
  }

  const response = await fetch(API + path, {
    method,
    headers,

    body: data === undefined
      ? undefined
      : JSON.stringify(data),

    signal: AbortSignal.timeout(125000)
  });

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error(
      "RII response unavailable. Try again."
    );
  }

  if (!response.ok || result.success === false) {
    throw Object.assign(
      new Error(result.error || "RII unavailable."),
      { status: response.status }
    );
  }

  return result;
}

function localChats() {
  try {
    const value = JSON.parse(
      localStorage.getItem("rii_guest_chats") || "[]"
    );

    return Array.isArray(value)
      ? value.filter(item =>
          item &&
          typeof item.id === "string" &&
          Array.isArray(item.messages)
        ).slice(0, 10)
      : [];
  } catch {
    return [];
  }
}

function putGuest(chat) {
  try {
    localStorage.setItem(
      "rii_guest_chats",
      JSON.stringify([
        chat,
        ...localChats().filter(
          item => item.id !== chat.id
        )
      ].slice(0, status?.history || 3))
    );
  } catch {}
}

function guest() {
  return status?.tier === "guest";
}

const riiSendButton = $(
  "button[type=submit]",
  form
);

riiSendButton.innerHTML = `
  <span>Send</span>

  <svg
    class="rii-send-arrow"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M12 19V5"/>
    <path d="m6 11 6-6 6 6"/>
  </svg>

  <span
    class="rii-send-spinner"
    aria-hidden="true"
  ></span>
`;

riiSendButton.setAttribute(
  "aria-label",
  "Send message"
);

const riiSendStyle = document.createElement("style");

riiSendStyle.textContent = `
.rii-compose button[type="submit"] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  min-width: 104px;
  min-height: 42px;
  padding: 10px 17px;
  border-radius: 12px;
  font-weight: 750;
  transition: background .15s, box-shadow .15s;
}

.rii-send-arrow {
  display: block;
  width: 20px;
  height: 20px;
  flex-shrink: 0;
}

.rii-compose button[type="submit"]:not(:disabled):hover {
  box-shadow: 0 0 18px #26ebbb30;
}

.rii-send-spinner {
  display: none;
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
}

.rii-compose button.rii-sending {
  opacity: .85;
  cursor: wait;
}

.rii-sending .rii-send-arrow {
  display: none;
}

.rii-sending .rii-send-spinner {
  display: block;
  animation: rii-send-spin .75s linear infinite;
}

@keyframes rii-send-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .rii-sending .rii-send-spinner {
    animation: none;
  }
}
`;

document.head.append(riiSendStyle);

function usage() {

  riiSendButton.classList.toggle(
    "rii-sending",
    busy
  );

  riiSendButton.setAttribute(
    "aria-busy",
    String(busy)
  );

  riiSendButton.setAttribute(
    "aria-label",
    busy ? "Waiting for RII response" : "Send message"
  );

  $(".rii-quota", mask).textContent = status
    ? status.unlimited
      ? "Admin · Unlimited questions"
      : `${status.remaining} / ${status.limit} questions left today`
    : "Connecting…";

  $('button[type=submit]', form).disabled =
    busy ||
    !status?.enabled ||
    !status?.configured ||
    (!status.unlimited && status.remaining < 1);

  $(".rii-history-note", mask).textContent = guest()
    ? `Last ${status?.history || 3} chats on this browser.`
    : `Last ${status?.history || 3} chats saved to your account.`;

  launcher.hidden = !status?.enabled || admin;

  document.querySelectorAll("[data-rii-open]").forEach(
    button => button.hidden = !status?.enabled
  );

  if (status && !status.enabled) {
    error.textContent =
      "RII is currently disabled for your account type.";
  } else if (status && !status.configured) {
    error.textContent = "RII is not configured yet.";
  }
}

async function refresh() {
  const version = epoch;

  try {
    const result = await api("/status");

    if (version !== epoch) return;

    status = result;
    usage();

    await history();
  } catch (err) {
    if (version === epoch) {
      error.textContent = err.message;

      $(".rii-quota", mask).textContent =
        "Connection unavailable";
    }
  }
}

async function history() {
  const version = epoch;

  try {
    const result = guest()
      ? localChats()
      : (await api("/history")).data;

    if (version !== epoch) return;

    items = Array.isArray(result) ? result : [];
    renderHistory();
  } catch (err) {
    if (version === epoch) {
      error.textContent = err.message;
    }
  }
}

function renderHistory() {
  const target = $(".rii-history-list", mask);

  target.replaceChildren();

  for (const chat of items) {
    const row = document.createElement("div");

    row.className = "rii-history-item";

    const button = document.createElement("button");

    button.type = "button";

    button.className = "rii-btn" + (
      chat.id === selected.id
        ? " rii-selected"
        : ""
    );

    button.textContent = chat.title || "Chat";
    button.title = chat.context || "General chat";
    button.disabled = busy;

    button.onclick = async () => {
      const version = epoch;

      try {
        const saved = guest()
          ? localChats().find(
              item => item.id === chat.id
            )
          : (
              await api(
                "/history?id=" + encodeURIComponent(chat.id)
              )
            ).data;

        if (version !== epoch || busy) return;

        if (saved) {
          selected = saved;
          retry = null;
          error.textContent = "";

          draw();
          renderHistory();

          panel.classList.remove("rii-history-open");
        }
      } catch (err) {
        error.textContent = err.message;
      }
    };

    const remove = document.createElement("button");

    remove.type = "button";
    remove.className = "rii-btn";
    remove.textContent = "×";
    remove.disabled = busy;

    remove.setAttribute(
      "aria-label",
      "Delete " + (chat.title || "chat")
    );

    remove.onclick = async () => {
      const version = epoch;

      try {
        if (guest()) {
          localStorage.setItem(
            "rii_guest_chats",
            JSON.stringify(
              localChats().filter(
                item => item.id !== chat.id
              )
            )
          );
        } else {
          await api(
            "/history?id=" + encodeURIComponent(chat.id),
            "DELETE"
          );
        }

        if (version !== epoch) return;

        if (selected.id === chat.id) {
          reset();
        }

        await history();
      } catch (err) {
        error.textContent = err.message;
      }
    };

    row.append(button, remove);
    target.append(row);
  }
}

const riiAnswerStyle = document.createElement("style");

riiAnswerStyle.textContent = `
.rii-message {
  white-space: normal;
  line-height: 1.65;
}

.rii-answer p {
  margin: 0 0 12px;
}

.rii-answer p:last-child {
  margin-bottom: 0;
}

.rii-answer h4 {
  margin: 18px 0 8px;
  font-size: 14px;
  font-weight: 750;
  color: #e8bc83;
}

.rii-answer h4:first-child {
  margin-top: 0;
}

.rii-answer ul,
.rii-answer ol {
  margin: 8px 0 16px;
  padding-left: 22px;
}

.rii-answer li {
  padding-left: 3px;
  margin: 7px 0;
}

.rii-answer strong {
  font-weight: 750;
  color: #effff7;
}

.rii-user .rii-answer {
  white-space: pre-wrap;
}
`;

riiAnswerStyle.textContent += `
.rii-ui { --ri-line:#4a3c2c; --ri-a:#e7bc81; color:#efe9df; }
.rii-ui .rii-panel {background:#171719;border-color:#554433}
.rii-ui .rii-head {background:linear-gradient(120deg,#29251f,#181719 66%);gap:10px}
.rii-ui .rii-brand small,.rii-ui .rii-context,.rii-ui .rii-note,.rii-ui .rii-quota {color:#b6ab9a}
.rii-ui .rii-context {background:#22201e;border-color:#4b4033;line-height:1.45}
.rii-ui .rii-orb {color:#eac48e;background:#2c231a;border-color:#886747;box-shadow:0 0 34px #e8ad5222}
.rii-ui .rii-empty {margin:30px auto;max-width:510px}
.rii-ui .rii-empty h2 {font-size:clamp(21px,3vw,26px);letter-spacing:-.03em}
.rii-ui .rii-empty p {color:#b6ab9a;margin:8px 0}
.rii-ui .rii-suggestions {margin-top:20px;gap:8px}
.rii-ui .rii-suggestions button,.rii-ui .rii-btn {background:#252323;border-color:#4d4134;color:#e8dfd1}
.rii-ui .rii-suggestions button {padding:12px 14px;transition:border-color .15s,background .15s}
.rii-ui .rii-suggestions button:hover {border-color:#9c794f;background:#33291f}
.rii-ui .rii-btn.rii-primary {background:linear-gradient(125deg,#f3d09c,#d4a466)!important;color:#211912!important}
.rii-ui .rii-history,.rii-ui .rii-compose {background:#1b1b1c}
.rii-ui .rii-message {background:#202022;border-color:#464036;line-height:1.55;padding:14px 16px}
.rii-ui .rii-message.rii-user {background:#30281f;border-color:#655039}
.rii-ui .rii-message small {color:#cdb48f;font-size:10px}
.rii-ui .rii-answer p {margin:0 0 9px}
.rii-ui .rii-answer h4 {margin:12px 0 5px;color:#edc58b}
.rii-ui .rii-answer ul,.rii-ui .rii-answer ol {margin:5px 0 10px;padding-left:18px}
.rii-ui .rii-answer li {margin:4px 0;padding-left:1px}
.rii-ui .rii-answer strong {color:#f5eee4}
.rii-ui .rii-compose textarea {background:#151517;border-color:#5b4b37;color:#f5eee4}
.rii-ui textarea:focus-visible,.rii-ui button:focus-visible,.rii-ui summary:focus-visible,.rii-ui a:focus-visible {outline:2px solid #e6b778;outline-offset:3px}
.rii-ui .rii-evidence {border-top:1px solid #4a4034;margin-top:12px;padding-top:10px;white-space:normal}
.rii-ui .rii-checks {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:7px;margin:0 0 10px}
.rii-ui .rii-check {min-width:0;background:#19191b;border:1px solid #494034;border-radius:10px;padding:8px 10px}
.rii-ui .rii-check-title {display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:11px;color:#e9dfd0;font-weight:650}
.rii-ui .rii-state {font-size:9px;white-space:nowrap;letter-spacing:.03em;text-transform:uppercase;font-weight:800;border-radius:5px;padding:2px 6px;background:#423b31;color:#f0ca93}
.rii-ui .rii-state[data-state=verified] {color:#8ce4b4;background:#203d30}
.rii-ui .rii-state[data-state=unverified],.rii-ui .rii-state[data-state=unavailable] {color:#d5c7b5;background:#393536}
.rii-ui .rii-check-detail {font-size:11px;color:#c3b9ab;line-height:1.45;margin:5px 0 0}
.rii-ui .rii-evidence details {font-size:12px;color:#cdbb9e}
.rii-ui .rii-evidence summary {font-weight:650;color:#d9bd94;cursor:pointer;padding:7px 0}
.rii-ui .rii-source-row {padding:8px 0;border-top:1px solid #3c352e;color:#b9aea0}
.rii-ui .rii-source-row strong {color:#e3d8c6}
.rii-ui .rii-source-row small {display:inline;margin:0;font:inherit;color:#b9aea0;letter-spacing:0}
.rii-ui .rii-source-links {display:flex;flex-wrap:wrap;gap:5px 10px;margin-top:4px}
.rii-ui .rii-source-links a,.rii-ui .rii-answer a,.rii-ui .rii-check a {color:#e9bd82;text-decoration:underline;text-underline-offset:2px}
.rii-ui .rii-pending {display:flex;gap:10px;align-items:center;color:#d9bd94}
.rii-ui .rii-pending:before {content:"";flex:0 0 14px;width:14px;height:14px;border:2px solid #665139;border-top-color:#edc58b;border-radius:50%;animation:rii-spin .9s linear infinite}
@keyframes rii-spin {to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce) {.rii-ui .rii-pending:before {animation:none}}
@media(max-width:650px) {
  .rii-ui .rii-head {padding:12px 12px;gap:8px}
  .rii-ui .rii-brand {font-size:14px}
  .rii-ui .rii-brand small {font-size:9px;margin-left:0}
  .rii-ui .rii-head .rii-btn {padding:8px}
  .rii-ui .rii-panel,.rii-ui.rii-full .rii-panel {top:max(8px,env(safe-area-inset-top));bottom:max(8px,env(safe-area-inset-bottom))}
  .rii-ui .rii-log {padding:12px}
  .rii-ui .rii-message {padding:12px;margin-bottom:12px}
  .rii-ui .rii-message.rii-user {margin-left:20px}
  .rii-ui .rii-body {position:relative}
  .rii-ui .rii-panel.rii-history-open .rii-history {position:absolute;inset:0 auto 0 0;width:min(245px,80%);z-index:2;box-shadow:12px 0 40px #000b}
  .rii-ui .rii-compose {padding:8px 12px 12px}
  .rii-ui .rii-compose textarea {height:68px;font-size:16px}
}
`;
document.head.append(riiAnswerStyle);

function riiSafeUrl(raw) {
  if(typeof raw !== "string" || raw.length > 1500) return null;
  try {
    const url = new URL(raw);
    if(url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") ||
       !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/i.test(url.hostname) ||
       /(?:^|\.)(localhost|local|internal|test|invalid)$/i.test(url.hostname)) return null;
    return url.href;
  } catch { return null; }
}

function riiLink(title, raw) {
  const url = riiSafeUrl(raw);
  if (!url) return null;
  const a = document.createElement("a");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = String(title || new URL(url).hostname).slice(0,120);
  return a;
}

function riiInline(target, text) {
  const pattern = /\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    target.append(document.createTextNode(text.slice(cursor, match.index)));
    if (match[1]) {
      const strong = document.createElement("strong");
      strong.textContent = match[1];
      target.append(strong);
    } else {
      target.append(riiLink(match[2], match[3]) || document.createTextNode(match[2]));
    }
    cursor = match.index + match[0].length;
  }
  target.append(document.createTextNode(text.slice(cursor)));
}

const riiToolNames = {
  analysis:"Token risk scan",market:"Market data",project_verification:"Project verification",
  verify_public_site:"Public website test",x:"X activity",x_profile:"X profile",
  search_public_web:"Public web search",social_trends:"Social trends",rug_memory:"Rug Memory",
  kol_holdings:"KOL holdings",binance_top10:"Top holders",bundlers:"Bundler wallets",
  early_buyers:"Early buyers",volume:"Volume X-Ray",exit:"Exit analysis",lab:"Exit Lab",
  smart_money:"Smart Money",launch:"Launch status",dev_activity:"Developer activity",
  wallet_transactions:"Wallet transactions",features:"Platform features",ruginspect_x:"Official X accounts"
};

function riiWhen(raw) {
  if(raw == null || raw === "") return "";
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(undefined,{dateStyle:"short",timeStyle:"short"});
}

function riiSplitAnswer(text) {
  // Worker citations are Markdown links; keep them accessible, but only in Sources.
  const citations = [];
  const seen = new Set();
  const body = String(text || "").replace(/\r/g,"").replace(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g, (all,title,raw) => {
    const url = riiSafeUrl(raw);
    if(!url) return title;
    if(!seen.has(url)) { seen.add(url); citations.push({title,url}); }
    return "";
  }).split("\n").map(line => line
    .replace(/[ \t]+([.,;:!?])/g,"$1")
    .replace(/(?:[ \t]*[·|•][ \t]*)+$/g,"")
    .replace(/^[ \t]*[·|•][ \t]*/g,"")
    .replace(/[ \t]{2,}/g," ")
    .trimEnd()
  ).filter(line => !/^\s*(?:[-*•]|\d+[.)])?\s*[·|,;:.-]*\s*$/.test(line) || line==="").join("\n").trim();
  return {body,citations};
}

function riiEvidence(sources, citations = []) {
  const valid = Array.isArray(sources) ? sources.filter(s=>s && typeof s==="object").slice(0,24) : [];
  const inline = Array.isArray(citations) ? citations.slice(0,32) : [];
  if(!valid.length && !inline.length) return null;
  const listed = new Set();
  const wrap = document.createElement("div");
  wrap.className = "rii-evidence";
  const checks = document.createElement("div");
  checks.className = "rii-checks";
  const states = {"verified":"Verified","partial":"Partial","unverified":"Unverified","unavailable":"Unavailable"};
  const verifiedCAs = new Set(valid.map(src=>src.ca).filter(ca=>typeof ca==="string" && mint.test(ca)));
  const multi = verifiedCAs.size>1;
  const byCheck = new Map();
  for(const src of valid) {
    for(const check of (Array.isArray(src.checks) ? src.checks.slice(0,4) : [])) {
      if(!check || typeof check.label!=="string" || !states[check.status] || check.label==="Website claims") continue;
      byCheck.set(String(src.ca||src.tool)+"|"+check.label,{src,check});
    }
  }
  for(const {src,check} of byCheck.values()) {
      const card = document.createElement("div");
      card.className = "rii-check";
      const head = document.createElement("div");
      head.className = "rii-check-title";
      const title = document.createElement("span");
      title.textContent = check.label.slice(0,70);
      const badge = document.createElement("span");
      badge.className = "rii-state";
      badge.dataset.state = check.status;
      badge.textContent = states[check.status];
      head.append(title,badge);
      const detail = document.createElement("p");
      detail.className = "rii-check-detail";
      detail.textContent = String(check.detail || "").slice(0,450);
      if(multi && verifiedCAs.has(src.ca)) {
        const caLabel = document.createElement("div");
        caLabel.className = "rii-check-detail";
        caLabel.title = src.ca;
        caLabel.textContent = "CA "+src.ca.slice(0,5)+"…"+src.ca.slice(-5);
        card.append(caLabel);
      }
      card.append(head,detail);
      checks.append(card);
  }
  if(checks.childElementCount) wrap.append(checks);
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  const failed = valid.filter(s=>s.status==="unavailable").length;
  summary.textContent = "Sources";
  summary.setAttribute("aria-label","Sources and checks" + (failed ? " · "+failed+" unavailable" : ""));
  details.append(summary);
  for(const src of valid) {
    const row = document.createElement("div");
    row.className = "rii-source-row";
    const title = document.createElement("strong");
    title.textContent = riiToolNames[src.tool] || String(src.tool||"Data source").replaceAll("_"," ").slice(0,75);
    row.append(title);
    if(multi && verifiedCAs.has(src.ca)) {
      const caLabel = document.createElement("small");
      caLabel.title = src.ca;
      caLabel.textContent = " · CA "+src.ca;
      row.append(caLabel);
    }
    if(src.status==="unavailable") row.append(document.createTextNode(" · Unavailable"));
    const checked = riiWhen(src.retrieved_at);
    const measured = riiWhen(src.data_time);
    const stamp = document.createElement("small");
    stamp.textContent = (checked ? " · Retrieved "+checked : "") + (measured && measured!==checked ? " · Data "+measured : "");
    row.append(stamp);
    for(const check of (Array.isArray(src.checks) ? src.checks.slice(0,4) : [])) {
      if(check?.label!=="Website claims" || typeof check.detail!=="string") continue;
      const excerpt = document.createElement("p");
      excerpt.className = "rii-check-detail";
      excerpt.textContent = "Page excerpts (not independently verified): " + check.detail.slice(0,450);
      row.append(excerpt);
    }
    const links = document.createElement("div");
    links.className = "rii-source-links";
    const items = [...(Array.isArray(src.links)?src.links.slice(0,12):[]),
      ...(Array.isArray(src.checks)?src.checks.slice(0,4).filter(c=>c?.url).map(c=>({title:c.label,url:c.url})):[])];
    for(const item of items) {
      if (!item) continue;
      const link = riiLink(item.title,item.url);
      if(link && !listed.has(link.href)) {listed.add(link.href);links.append(link);}
    }
    if(!links.childElementCount && src.ca && mint.test(src.ca) && src.status!=="unavailable" && src.tool!=="project_verification") {
      const report = riiLink("RugInspect scanner report","https://ruginspect.com/?ca="+encodeURIComponent(src.ca)+"#scanner");
      if(report && !listed.has(report.href)) {listed.add(report.href);links.append(report);}
    }
    if(links.childElementCount) row.append(links);
    details.append(row);
  }
  // Older chats can contain citations even if the historical sources field is absent.
  const extra = document.createElement("div");
  extra.className = "rii-source-links";
  for(const item of inline) {
    const link = item && riiLink(item.title,item.url);
    if(link && !listed.has(link.href)) {listed.add(link.href);extra.append(link);}
  }
  if(extra.childElementCount) {
    const row = document.createElement("div");
    row.className = "rii-source-row";
    const title = document.createElement("strong");
    title.textContent = "Referenced pages";
    row.append(title,extra); details.append(row);
  }
  wrap.append(details);
  return wrap;
}

function riiAnswer(target, text) {
  // Skryje aj poznámky so zdrojmi zo starých chatov.
  const clean = String(text)
    .replace(/\r/g, "")
    .replace(
      /(?:^|\n)\s*\*{0,2}(?:sources?|references?|data sources?)\s*:[\s\S]*$/i,
      ""
    )
    .trim();

  let paragraph = [];
  let list = null;

  const flush = () => {
    if (!paragraph.length) return;

    const element = document.createElement("p");

    riiInline(element, paragraph.join(" "));

    target.append(element);

    paragraph = [];
  };

  for (const raw of clean.split("\n")) {
    const line = raw.trim();

    if (!line) {
      flush();
      list = null;
      continue;
    }

    const bullet = /^[-*•]\s+(.+)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(line);

    if (bullet || numbered) {
      flush();

      const tag = bullet ? "UL" : "OL";

      if (!list || list.tagName !== tag) {
        list = document.createElement(
          tag.toLowerCase()
        );

        target.append(list);
      }

      const item = document.createElement("li");

      riiInline(item, (bullet || numbered)[1]);

      list.append(item);

      continue;
    }

    list = null;

    const heading =
      /^#{1,4}\s+(.+)$/.exec(line) ||
      /^\*\*([^*]+)\*\*:?$/.exec(line);

    if (heading) {
      flush();

      const element = document.createElement("h4");

      riiInline(element, heading[1]);

      target.append(element);

      continue;
    }

    paragraph.push(line);
  }

  flush();
}

function bubble(role, text, sources) {
  if(role==="user")text=String(text).split("\n\n[RI LIVE MARKET FACTS]")[0];
  const message = document.createElement("div");

  message.className = "rii-message" + (
    role === "user" ? " rii-user" : ""
  );

  const label = document.createElement("small");

  label.textContent = role === "user" ? "YOU" : "RII LIVE AGENT";

  const content = document.createElement("div");

  content.className = "rii-answer";

  if (role === "user") {
    content.textContent = String(text);
    message.append(label, content);
  } else {
    const {body,citations} = riiSplitAnswer(text);
    riiAnswer(content,body);
    message.append(label,content);
    const evidence = riiEvidence(sources,citations);
    if(evidence) message.append(evidence);
  }

  log.append(message);

  log.scrollTop = log.scrollHeight;
}

function draw() {
  $(".rii-context", mask).textContent =
    selected.context
      ? "Token · " + selected.context
      : "No token selected · CA, website or X profile";

  log.replaceChildren();

  if (!selected.messages.length) {
    const welcome = document.createElement("div");

    welcome.className = "rii-empty";

    welcome.innerHTML = `
      <div class="rii-orb rii-mark">${icon}</div>
      <h2>Check the facts.</h2>
      <p>Ask RII to verify a token, project or X profile.</p>
      <div class="rii-suggestions"></div>
    `;

const suggestions = selected.context
  ? [
      "Give me the key risks and current market data.",
      "Verify the project website and public functions.",
      "Check top holders, bundlers and linked wallets.",
      "Check X activity and whether the CA matches."
    ]
  : [
      "Analyze a Solana token",
      "Verify a project website (Premium)",
      "Check a public X profile",
      "What are the latest Solana memecoin trends?"
    ];

    for (const text of suggestions) {
      const button = document.createElement("button");

      button.type = "button";
      button.className = "rii-btn";
      button.textContent = text;

      button.onclick = () => {
        input.value = text === "Analyze a Solana token" ? "Analyze this CA: " :
          text === "Verify a project website (Premium)" ? "Test this public website: https://" :
          text === "Check a public X profile" ? "Check this X profile: @" : text;
        input.focus();
        input.setSelectionRange(input.value.length,input.value.length);
      };

      $(".rii-suggestions", welcome).append(button);
    }

    log.append(welcome);
  } else {
    for (const message of selected.messages) {
      bubble(
        message.role,
        message.content,
        message.sources
      );
    }
  }
}

function reset() {
  selected = newChat(currentCA);
  retry = null;
  input.value = "";
  error.textContent = "";

  draw();
  renderHistory();
}

function close() {
  mask.hidden = true;
  document.body.style.overflow = overflow;
  restoreFocus?.focus();
}

async function open(mode = "drawer") {
  if (mask.hidden) {
    restoreFocus = document.activeElement;
    overflow = document.body.style.overflow;
  }

  mask.hidden = false;

  mask.classList.toggle(
    "rii-full",
    mode === "full"
  );

  panel.classList.toggle(
    "rii-wide",
    mode === "full"
  );

  document.body.style.overflow = "hidden";

  draw();
  input.focus();

  await refresh();
}

launcher.onclick = () => open();

document.addEventListener("click", event => {
  const button = event.target.closest?.(
    "[data-rii-open]"
  );

  if (button) {
    event.preventDefault();

    open(button.dataset.riiOpen || "full");
  }
});

mask.addEventListener("click", event => {
  if (event.target === mask) {
    close();
  }

  const action = event.target.closest?.(
    "[data-action]"
  )?.dataset.action;

  if (action === "close") close();

  if (action === "history") {
    panel.classList.toggle("rii-history-open");
  }

  if (action === "new" && !busy) {
    reset();
  }
});

mask.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    event.preventDefault();
    close();
  }

  if (event.key === "Tab") {
    const nodes = [
      ...panel.querySelectorAll("button,textarea,input")
    ].filter(
      item =>
        !item.disabled &&
        item.getClientRects().length
    );

    const first = nodes[0];
    const last = nodes.at(-1);

    if (
      event.shiftKey &&
      document.activeElement === first
    ) {
      event.preventDefault();
      last?.focus();
    } else if (
      !event.shiftKey &&
      document.activeElement === last
    ) {
      event.preventDefault();
      first?.focus();
    }
  }
});

input.addEventListener("keydown", event => {
  if (
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.isComposing
  ) {
    event.preventDefault();
    form.requestSubmit();
  }
});

const marketContextMarker="\n\n[RI LIVE MARKET FACTS]";
function isMarketQuestion(q){
 return /\b(solana|memecoins?|meme coins?|crypto)\b/i.test(q)&&/\b(trend\w*|hot|latest|popular|market activity|moving)\b/i.test(q)&&!/https?:|@[a-z0-9_]+|[1-9A-HJ-NP-Za-km-z]{32,44}/i.test(q)&&!/\b(only on X|only on Twitter|on X only)\b/i.test(q);
}
async function liveMarketContext(q){
 if(q.length>450||!isMarketQuestion(q)||guest()||!client())return null;
 try{const r=await client().functions.invoke("ri-rii-market-brief",{body:{}});const d=r.data;
 if(r.error||!Array.isArray(d?.rows)||!d.rows.length||!Number.isFinite(Date.parse(d.checked_at))||Date.now()-Date.parse(d.checked_at)>120000)return null;
 const all=d.rows.filter(x=>mint.test(x.ca)&&Number.isFinite(x.mc)&&Number.isFinite(x.volume_1h)&&Number.isFinite(x.liquidity)&&Number.isFinite(x.buys_1h)&&Number.isFinite(x.sells_1h));
 if(!all.length)return null;
 const facts=all.slice(0,4).map(x=>String(x.symbol||"").replace(/[^a-zA-Z0-9._-]/g,"").slice(0,18)+" "+x.ca+" MC $"+Math.round(x.mc)+", 1h volume $"+Math.round(x.volume_1h)+", liquidity $"+Math.round(x.liquidity)+", 1h swaps "+(x.buys_1h+x.sells_1h)).join("; ");
 return {text:marketContextMarker+" "+d.checked_at+"; "+facts+". Ranked by 1h swaps within "+Number(d.quoted)+" quoted pools' tokens, not X or meme confirmation. Use as market observations only; if X unavailable say so. Source: https://dexscreener.com/solana",sources:[{tool:"Live sampled Solana market",status:"partial",retrieved_at:d.checked_at,links:all.map(x=>({title:"DEX "+x.symbol,url:"https://dexscreener.com/solana/"+(mint.test(x.pair||"")?x.pair:x.ca)}))}]};
 }catch{return null}
}
form.addEventListener("submit", async event => {
  event.preventDefault();

  const text = input.value.trim();

  if (
    busy ||
    !text ||
    !status?.enabled ||
    !status?.configured ||
    (!status.unlimited && status.remaining < 1)
  ) {
    return;
  }

  const version = epoch;
  const chat = selected;

  const key =
    chat.id + "|" + chat.context + "|" + text;

  const body = retry?.key === key
    ? retry.body
    : {
        id: uid(),
        chat: chat.id,
        text,
        ca: chat.context,

        history: guest()
          ? chat.messages.slice(-6).map(message => ({
              role: message.role,
              content: message.content.slice(0, 1500)
            }))
          : undefined
      };

  if(retry?.key!==key)retry = { key, body };
  busy = true;
  error.textContent = "";

  usage();
  renderHistory();

  if (!chat.messages.length) {
    log.replaceChildren();
  }

  bubble("user", text);
  input.value = "";
input.focus();

  const pending = document.createElement("div");

  pending.className = "rii-message rii-pending";
  pending.setAttribute("role","status");
  pending.textContent = "Checking data and available evidence…";

  log.append(pending);
  log.scrollTop = log.scrollHeight;

  try {
    const market = Object.hasOwn(retry,"market")?retry.market:await liveMarketContext(text);
    if(version!==epoch)return;
    retry.market=market;
    const requestBody=market&&body.text.length+market.text.length<=1450?{...body,text:body.text+market.text}:body;
    const result = await api("/chat","POST",requestBody);
    if(requestBody!==body)result.sources=[...(Array.isArray(result.sources)?result.sources:[]),...market.sources];

    if (version !== epoch) return;

    chat.messages.push(
      {
        role: "user",
        content: text
      },
      {
        role: "assistant",
        content: result.text,
        sources: result.sources
      }
    );

    chat.title = chat.messages[0].content.slice(0, 70);
    chat.updated_at = new Date().toISOString();

    status = {
      ...status,
      ...result.status
    };

    if (guest()) {
      putGuest(chat);
    }

    retry = null;

if (selected.id === chat.id) {
  draw();
}

    await history();
  } catch (err) {
    if (version !== epoch) return;

    if (err.status && err.status < 500) {
      retry = null;
    }

if (selected.id === chat.id) {
  draw();
  error.textContent = err.message;

  if (!input.value.trim()) {
    input.value = text;
  }
}
  } finally {
    if (version === epoch) {
      busy = false;
      usage();
      renderHistory();
    }
  }
});

function context(event) {
  const ca = event.detail?.ca || "";

  if (!mint.test(ca) || ca === currentCA) return;

  currentCA = ca;
  reset();
}

document.addEventListener(
  "ri:analysis-start",
  context
);

document.addEventListener(
  "ri:token-context",
  context
);

async function accountChanged() {
  const id = (await auth())?.user?.id || "guest";

  if (id === sessionKey) return;

  sessionKey = id;
  epoch++;
  busy = false;
  status = null;
  items = [];

  reset();
  usage();

  await refresh();

  if (admin) {
    await loadStudio();
  }
}

document.addEventListener(
  "ri:account-change",
  accountChanged
);

window.addEventListener(
  "ri:account-change",
  accountChanged
);

document.addEventListener(
  "ri:premium-change",
  refresh
);

window.addEventListener(
  "ri:premium-change",
  refresh
);

window.addEventListener(
  "bagvyr-admin-ready",
  () => {
    bindAuth();
    accountChanged();
  }
);

let bound;

function bindAuth() {
  const instance = client();

  if (instance && instance !== bound) {
    bound = instance;

    instance.auth.onAuthStateChange(
      () => setTimeout(accountChanged, 0)
    );
  }
}

function studio() {
  const root = document.getElementById(
    "riiSection"
  );

  if (!root) return;

  root.innerHTML = `
    <div class="rii-studio">
      <span class="rii-pill">RII STUDIO</span>

      <h2>RugInspect Intelligence</h2>

      <p>
        Control who can ask RII and how many
        questions they get each day.
      </p>

      <form id="rii-settings">
        <div class="rii-rules"></div>

        <div class="rii-admin-unlimited">
          Admin access
          <strong>∞ Unlimited</strong>
          · Always available
        </div>

        <label class="rii-history-label">
          Saved conversations per user

          <input
            class="rii-history-count"
            name="history"
            type="number"
            min="1"
            max="10"
            value="3"
            required
          >
        </label>

        <div class="rii-studio-actions">
          <button
            type="submit"
            class="rii-btn rii-primary"
          >Save settings</button>

          <button
            type="button"
            class="rii-btn"
            data-rii-open="full"
          >Open RII preview ↗</button>

          <button
            type="button"
            class="rii-btn"
            id="rii-reload"
          >Reload</button>
        </div>

        <p
          class="rii-studio-message"
          role="status"
        ></p>
      </form>

      <p class="rii-note">
        Daily limits reset at midnight in Europe/Bratislava.
        Lowering history permanently removes older saved chats.
        Guest history stays on the browser.
        Text only; image generation is unavailable.
      </p>
    </div>
  `;

  const rules = $(".rii-rules", root);

  for (const [key, title, limit] of [
    ["guest", "Guests", 1],
    ["user", "Signed-in users", 3],
    ["premium", "Premium", 40]
  ]) {
    const card = document.createElement("div");

    card.className = "rii-rule";

    card.innerHTML = `
      <h3>${title}</h3>

      <label>
        <input
          name="${key}-enabled"
          type="checkbox"
          checked
        >
        RII enabled
      </label>

      <label>
        Questions per day

        <input
          name="${key}-limit"
          type="number"
          min="0"
          max="10000"
          value="${limit}"
          required
        >
      </label>
    `;

    rules.append(card);
  }

  const settings = $("#rii-settings", root);
  const message = $(".rii-studio-message", root);

  settings.addEventListener("submit", async event => {
    event.preventDefault();

    if (!settings.reportValidity()) return;

    const data = {
      history: Number(
        settings.elements.history.value
      )
    };

    for (const key of ["guest", "user", "premium"]) {
      data[key] = {
        enabled:
          settings.elements[key + "-enabled"].checked,

        limit: Number(
          settings.elements[key + "-limit"].value
        )
      };
    }

    const button = $(
      "button[type=submit]",
      settings
    );

    button.disabled = true;

    try {
      await api("/admin", "POST", data);

      message.textContent = "Settings saved.";

      await refresh();
    } catch (err) {
      message.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  });

  $("#rii-reload", root).onclick = loadStudio;

  settings.querySelectorAll(
    "input,button[type=submit]"
  ).forEach(item => item.disabled = true);
}

function renderRiiUsage(root, usage) {
  let section = $(".rii-usage", root);

  if (!section) {
    section = document.createElement("section");
    section.className = "rii-usage";
    section.setAttribute("aria-label", "RII usage");
    section.style.cssText =
      "margin-top:24px;padding-top:18px;border-top:1px solid var(--ri-line)";

    section.innerHTML = `
      <h3 style="margin:0 0 12px">RII usage</h3>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:14px;align-items:start">
        <div class="rii-rule">
          <span>Total RII users</span>
          <strong data-rii-total style="display:block;font-size:28px;color:var(--ri-a)">—</strong>
        </div>

        <details class="rii-rule">
          <summary style="cursor:pointer">
            Today
            <strong data-rii-today style="display:block;font-size:28px;color:var(--ri-a)">—</strong>
            <small>Last 20 days</small>
          </summary>

          <table style="width:100%;margin-top:12px">
            <thead>
              <tr>
                <th scope="col" style="text-align:left">Date</th>
                <th scope="col" style="text-align:right">Users</th>
              </tr>
            </thead>
            <tbody data-rii-days></tbody>
          </table>
        </details>
      </div>

      <p class="rii-note" data-rii-usage-status role="status"></p>
    `;

    $(".rii-studio", root).append(section);
  }

  const total = $("[data-rii-total]", section);
  const today = $("[data-rii-today]", section);
  const rows = $("[data-rii-days]", section);
  const message = $("[data-rii-usage-status]", section);

  if (!Number.isSafeInteger(usage?.total_users) || usage.daily?.length !== 20) {
    total.textContent = "—";
    today.textContent = "—";
    rows.replaceChildren();
    message.textContent = "Usage statistics unavailable. Use Reload to try again.";
    return;
  }

  const number = new Intl.NumberFormat("en");
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  });

  total.textContent = number.format(usage.total_users);
  today.textContent = number.format(usage.daily[0].users);

  rows.replaceChildren(...usage.daily.map(day => {
    const row = document.createElement("tr");
    row.insertCell().textContent = date.format(new Date(day.date + "T00:00:00Z"));

    const count = row.insertCell();
    count.textContent = number.format(day.users);
    count.style.textAlign = "right";

    return row;
  }));

  message.textContent = "Europe/Bratislava. Earlier days may be incomplete.";
}

async function loadStudio() {
  const root = document.getElementById("riiSection");
  if (!root) return;

  const version = epoch;

  try {
    const result = await api("/admin");
    if (version !== epoch) return;

    const form = $("#rii-settings", root);
    const settings = result.settings;

    for (const key of ["guest", "user", "premium"]) {
      form.elements[key + "-enabled"].checked = settings[key].enabled;
      form.elements[key + "-limit"].value = settings[key].limit;
    }

    form.elements.history.value = settings.history;
    form.querySelectorAll("input,button[type=submit]")
      .forEach(item => item.disabled = false);

    $(".rii-studio-message", root).textContent = result.configured
      ? "RII backend connected."
      : "Add OPENAI_API_KEY and RII_MODEL in Cloudflare to activate answers.";

    renderRiiUsage(root, result.usage);
  } catch (err) {
    if (version === epoch) {
      $(".rii-studio-message", root).textContent = err.message;
      renderRiiUsage(root, null);
    }
  }
}

if (admin) {
  studio();
}

document.addEventListener("bagvyr:admin-section", event => {
  if (event.detail?.section === "rii") {
    loadStudio();
  }
});

window.addEventListener("focus", () => {
  bindAuth();

  if (!mask.hidden) {
    refresh();
  }
});

setInterval(() => {
  bindAuth();

  if (!mask.hidden) {
    refresh();
  }
}, 60000);

window.RII = {
  open,
  close
};

draw();
bindAuth();
accountChanged();

if (
  !admin &&
  new URL(location.href).searchParams.get("ai") === "1"
) {
  open("full").catch(console.error);
}

})();

