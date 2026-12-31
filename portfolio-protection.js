/* Read-only portfolio reviews using the existing public scanner.
   No trading, signing, wallet-history jobs or background polling. */
const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SOL = "So11111111111111111111111111111111111111112";
const TTL = 5 * 60 * 1000;
const COOLDOWN = 60 * 1000;
const LIMIT = 3;

export function eligibleHoldings(tokens) {
  const seen = new Set();
  return (Array.isArray(tokens) ? tokens : []).flatMap(token => {
    if (!token || typeof token.mint !== "string" || !MINT.test(token.mint) ||
        token.mint === SOL || seen.has(token.mint) ||
        !/^\d+$/.test(String(token.raw)) || !/[1-9]/.test(String(token.raw)) ||
        !Number.isInteger(token.decimals) || token.decimals < 0 || token.decimals > 255) return [];
    seen.add(token.mint);
    const price = typeof token.price === "number" ? token.price : typeof token.price === "string" && token.price.trim() ? Number(token.price) : null;
    const value = typeof price === "number" && Number.isFinite(price) && price >= 0
      ? Number(token.raw) / 10 ** token.decimals * price : -1;
    return [{ mint: token.mint, value: Number.isFinite(value) ? value : -1 }];
  }).sort((a, b) => b.value - a.value);
}

export function scannerResult(data, mint, now = Date.now()) {
  if (data?.success !== true || data.contractAddress !== mint) return null;
  const raw = typeof data.score === "number" ? data.score :
    data.score?.score ?? data.score?.value ?? data.scoreValue;
  const score = typeof raw === "number" && Number.isFinite(raw) && raw >= 0 && raw <= 100
    ? raw : null;
  const missing = data.score?.missing;
  const partial = data.dataCompleteness?.canScore === false ||
    (Array.isArray(missing) && missing.length > 0);
  const label = score === null || data.dataCompleteness?.canScore === false ? "Score unavailable" :
    score >= 80 ? "Lower detected risk" : score >= 60 ? "Moderate detected risk" :
    score >= 40 ? "Elevated detected risk" : "Higher detected risk";
  const flags = [];
  if (data.authorities?.mintAuthorityDisabled === false) flags.push("Mint authority enabled");
  if (data.authorities?.freezeAuthorityDisabled === false) flags.push("Freeze authority enabled");
  const percent = value => {
    if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
    const n = Number(value); return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
  };
  const top10 = percent(data.holders?.adjusted?.top10Concentration ?? data.holders?.top10Concentration);
  if (top10 !== null && top10 >= 35) flags.push("Top 10 hold " + top10.toFixed(1) + "%");
  const dev = percent(data.creator?.supplyOwned);
  if (dev !== null && dev >= 10) flags.push("Creator holds " + dev.toFixed(1) + "%");
  const drop = percent(data.market?.dropFromPeakPercent);
  if (drop !== null && drop >= 60 && data.market?.athEstimated !== true) flags.push("MC " + drop.toFixed(1) + "% below peak");
  return {
    score: data.dataCompleteness?.canScore === false ? null : score, label,
    partial, coverageReported: Array.isArray(missing) || data.dataCompleteness?.canScore === true,
    flags, checkedAt: now
  };
}

export function createPortfolioReview({ access, scan, current, onChange, now = Date.now }) {
  let context = null;
  let active = false;
  let nextAllowed = 0;
  let notice = "";
  let results = new Map();
  function reset(key) {
    if (context === key) return;
    context = key;
    nextAllowed = 0;
    notice = "";
    results = new Map();
  }
  function fresh(mint) {
    const row = results.get(mint);
    return row && now() - row.checkedAt < TTL ? row : null;
  }
  function snapshot(key, tokens) {
    reset(key);
    const all = eligibleHoldings(tokens);
    const rows = new Map(all.map(({ mint }) => [mint, fresh(mint)]));
    const valid = [...rows.values()].filter(Boolean);
    return {
      rows, total: all.length, reviewed: valid.length,
      attention: valid.filter(row => row.score !== null && row.score < 80 || row.flags?.length).length,
      incomplete: valid.filter(row => row.score === null || row.partial || !row.coverageReported).length,
      busy: active, remaining: all.length - valid.length,
      cooldown: Math.max(0, nextAllowed - now()), notice
    };
  }
  async function run(key, tokens) {
    reset(key);
    if (!key || active || now() < nextAllowed) return;
    const target = eligibleHoldings(tokens).filter(row => !fresh(row.mint)).slice(0, LIMIT);
    if (!target.length) return;
    active = true;
    notice = "Checking Premium access…";
    onChange();
    const stillCurrent = () => context === key && current() === key;
    try {
      if (!(await access()) || !stillCurrent()) {
        if (stillCurrent()) {
          results.clear();
          notice = "Premium required. Open the Premium page to unlock portfolio reviews.";
        }
        return;
      }
      nextAllowed = now() + COOLDOWN;
      notice = "Reviewing up to three holdings…";
      onChange();
      let done = 0;
      for (const { mint } of target) {
        if (!stillCurrent()) break;
        try {
          const data = await scan(mint);
          if (!stillCurrent()) break;
          const row = scannerResult(data, mint, now());
          results.set(mint, row || { score: null, label: "Analysis unavailable", partial: true,
            coverageReported: false, flags: [], checkedAt: now() });
        } catch {
          if (!stillCurrent()) break;
          results.set(mint, { score: null, label: "Analysis unavailable", partial: true,
            coverageReported: false, flags: [], checkedAt: now() });
          // Do not continue a batch when the service is failing or rate-limited.
          break;
        }
        done++;
        notice = "Reviewed " + done + " of " + target.length + " selected holdings.";
        onChange();
        if (!results.get(mint)?.coverageReported && results.get(mint)?.score === null) break;
      }
      if (stillCurrent()) {
        // Cool down after completion as well; no automatic retries.
        nextAllowed = now() + COOLDOWN;
        notice = "Review paused. See each checked token below; unavailable data is not zero.";
      }
    } catch {
      if (stillCurrent()) {
        notice = "Premium access could not be verified. Please try again later.";
        results.clear();
      }
    } finally {
      active = false;
      onChange();
    }
  }
  return { snapshot, run };
}
