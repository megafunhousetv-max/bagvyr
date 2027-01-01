(() => {
  const panel = document.querySelector('#youtubeSection');
  if (!panel) return;

  const studio = 'https://studio.youtube.com/channel/UCbiPrp3cBkJHtN0kvMIoKLw';
  const int = new Intl.NumberFormat('en-US');
  const dec = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
  const local = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Bratislava',
    dateStyle: 'medium',
    timeStyle: 'short'
  });

  const escape = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const number = (value, format = int) =>
    value != null && Number.isFinite(Number(value)) ? format.format(Number(value)) : '—';
  const percent = value => value == null ? '—' : number(value, dec) + '%';
  const hours = value => value == null ? '—' : number(value / 60, dec) + ' h';
  const clock = value =>
    value && Number.isFinite(new Date(value).getTime()) ? local.format(new Date(value)) : '—';

  const idPattern = /^[\w-]{11}$/;
  const names = { views: 'Views', engagedViews: 'Engaged views', subscribersGained: 'Subs gained' };
  const refreshAge = 5 * 60 * 1000;
  const snapshotAge = 2 * 60 * 1000;
  let owner, data, page = 1, generation = 0, pending, detailsPending, loadedAt = 0, snapshotAt = 0;

  panel.innerHTML = `
<style>
#dashboard:has(#youtubeSection:not([hidden])) [data-admin-section="youtube"].active{
  color:#f9dbac;border-color:#785c38;background:#302519
}
#dashboard:has(#youtubeSection:not([hidden])) .dashboard-top>div:first-child{display:none}
#dashboard:has(#youtubeSection:not([hidden])) .dashboard-top{justify-content:flex-end;margin-bottom:8px}
#youtubeSection{
  --gold:#e5b872;--ink:#f6eddb;--muted:#b7aa98;--edge:#433523;
  color:var(--ink);background:#12110f;border:1px solid var(--edge);
  border-radius:17px;padding:clamp(12px,2vw,22px)
}
#youtubeSection h1,#youtubeSection h2,#youtubeSection h3,#youtubeSection p{margin:0;color:inherit}
#youtubeSection h1{font-size:clamp(32px,4vw,47px);letter-spacing:-.04em}
#youtubeSection h2{font-size:18px}
#youtubeSection .yt-row{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
#youtubeSection .yt-controls{display:flex;gap:7px;align-items:center;flex-wrap:wrap}
#youtubeSection a{color:var(--gold)}
#youtubeSection button,#youtubeSection select,#youtubeSection input{
  background:#251e16;color:var(--ink);border:1px solid #5b4630;
  border-radius:8px;padding:8px 10px;font:inherit;min-height:36px
}
#youtubeSection button:hover:not(:disabled){background:#382a1b}
#youtubeSection button:disabled{opacity:.5}
#youtubeSection button:focus-visible,#youtubeSection input:focus-visible,
#youtubeSection select:focus-visible,#youtubeSection a:focus-visible{
  outline:2px solid var(--gold);outline-offset:3px
}
#youtubeSection .yt-card{min-width:0;background:#1a1713;border:1px solid var(--edge);border-radius:13px;padding:15px}
#youtubeSection .yt-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px;margin:12px 0}
#youtubeSection .yt-metrics .yt-card{background:linear-gradient(140deg,#2c2319,#181513)}
#youtubeSection .yt-metrics strong{
  display:block;color:var(--ink);font-size:clamp(19px,3vw,32px);
  font-variant-numeric:tabular-nums;margin-top:5px
}
#youtubeSection .yt-grid{display:grid;grid-template-columns:1.55fr minmax(260px,1fr);gap:12px;margin:12px 0}
#youtubeSection .yt-side{display:grid;gap:12px;align-content:start}
#youtubeSection .yt-muted,#youtubeSection small{color:var(--muted);font-size:.84em}
#youtubeSection #ytMessage{min-height:1.4em;margin-top:8px}
#youtubeSection .yt-group-head{margin-top:16px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
#youtubeSection .yt-group-head h2{font-size:15px;color:var(--gold)}
#youtubeSection .yt-chart{width:100%;height:auto;min-height:150px;display:block;margin:10px 0}
#youtubeSection .yt-slot{
  display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:8px;
  align-items:center;padding:8px 0;border-bottom:1px solid var(--edge)
}
#youtubeSection .yt-slot:last-child{border-bottom:0}
#youtubeSection .yt-badge{
  display:inline-block;padding:3px 7px;border-radius:12px;color:#dfc7a6;
  background:#332619;font-size:12px;white-space:nowrap
}
#youtubeSection .yt-badge[data-status="Published"]{color:#a7d7b4;background:#203129}
#youtubeSection .yt-badge[data-status="Upload error"]{color:#ffb6a8;background:#3a2322}
#youtubeSection .yt-badge[data-status="Scheduled"]{color:#f4cd94}
#youtubeSection .yt-scroll{overflow:auto;margin:8px 0}
#youtubeSection table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:13px}
#youtubeSection th,#youtubeSection td{padding:7px 8px;border-bottom:1px solid var(--edge);text-align:left}
#youtubeSection th{color:var(--muted);font-size:12px}
#youtubeSection .yt-count-note{display:block;font-size:11px;margin-top:3px}
#youtubeSection .yt-table-note{margin-top:7px;line-height:1.45}
#youtubeSection .yt-video{display:flex;align-items:center;gap:8px;text-align:left}
#youtubeSection .yt-thumb{width:38px;height:46px;object-fit:cover;border-radius:5px;flex:none;background:#3b2b1d}
#youtubeSection .yt-top .yt-thumb{width:58px;height:78px}
#youtubeSection .yt-plain{padding:3px;background:none;border:0}
#youtubeSection dialog{
  width:min(650px,92vw);max-height:86vh;overflow:auto;background:#201a14;
  color:var(--ink);border:1px solid #775b38;border-radius:14px;padding:18px
}
#youtubeSection dialog::backdrop{background:#000a}
@media(max-width:850px){#youtubeSection .yt-grid{grid-template-columns:1fr}}
@media(max-width:560px){#youtubeSection .yt-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>

<div class="yt-row">
  <div>
    <small>@ruginspect</small>
    <h1>YouTube</h1>
    <p class="yt-muted">Shorts performance and publishing</p>
  </div>
  <div class="yt-controls">
    <select id="ytDays" aria-label="Reporting period">
      <option value="7">7 days</option>
      <option value="28" selected>28 days</option>
      <option value="90">90 days</option>
    </select>
    <button id="ytRefresh" type="button">Refresh</button>
    <a href="${studio}" target="_blank" rel="noopener">YouTube Studio</a>
  </div>
</div>

<p id="ytMessage" role="status" class="yt-muted"></p>
<div class="yt-group-head"><h2>Channel totals · all time</h2><small id="ytSnapshotDate"></small></div>
<div id="ytSnapshot" class="yt-metrics"></div>
<div class="yt-group-head"><h2 id="ytPeriodTitle">Analytics · selected period</h2><small id="ytPeriodDate"></small></div>
<div id="ytMetrics" class="yt-metrics"></div>

<div class="yt-grid">
  <article class="yt-card">
    <div class="yt-row">
<h2 id="ytChartTitle">Shorts performance</h2>
      <select id="ytSeries" aria-label="Chart metric">
        <option value="views">Views</option>
        <option value="engagedViews">Engaged views</option>
        <option value="subscribersGained">Subs gained</option>
      </select>
    </div>
    <div id="ytChart"></div>
    <small id="ytReportDate"></small>
  </article>
  <div class="yt-side">
    <article class="yt-card">
      <div class="yt-row">
        <h2>Publishing queue</h2>
        <button id="ytQueueDetails" type="button">Details</button>
      </div>
      <div id="ytQueue"></div>
    </article>
    <article class="yt-card yt-top">
<h2 id="ytTopTitle">Top Short</h2>
      <div id="ytTop"></div>
    </article>
  </div>
</div>

<article class="yt-card">
  <div class="yt-row">
    <h2>Videos</h2>
    <div class="yt-controls">
      <input id="ytSearch" type="search" aria-label="Search videos" placeholder="Search videos">
      <select id="ytVisibility" aria-label="Publishing status">
        <option value="">All statuses</option>
        <option>Published</option><option>Scheduled</option><option>Private</option>
        <option>Unlisted</option><option>Upload error</option>
      </select>
      <select id="ytOrder" aria-label="Sort videos">
        <option value="recent">Newest first</option>
        <option value="views">Most total views</option>
        <option value="averageViewPercentage">Avg. viewed (period)</option>
      </select>
    </div>
  </div>
  <p class="yt-muted yt-table-note">Total views, likes and comments refresh automatically while this panel is open. Analytics metrics may lag by several days; — means not reported, not zero.</p>
  <div class="yt-scroll">
    <table>
      <thead><tr>
        <th>Video</th><th>Status</th><th>Views · total</th><th>Engaged · period</th>
        <th>Avg. viewed · period</th><th>Likes · total</th><th>Comments · total</th><th>Subs gained · period</th>
      </tr></thead>
      <tbody id="ytVideos"></tbody>
    </table>
  </div>
  <div class="yt-row">
    <small id="ytPage"></small>
    <div class="yt-controls">
      <button id="ytPrev" type="button">Previous</button>
      <button id="ytNext" type="button">Next</button>
    </div>
  </div>
</article>

<dialog id="ytDialog">
  <div class="yt-row"><h2 id="ytDialogTitle"></h2><form method="dialog"><button>Close</button></form></div>
  <div id="ytDialogBody"></div>
</dialog>`;

  const $ = id => panel.querySelector('#' + id);
  const badge = text => `<span class="yt-badge" data-status="${escape(text)}">${escape(text)}</span>`;
  const card = (label, value) => `<div class="yt-card"><small>${label}</small><strong>${value}</strong></div>`;
  const empty = message => `<p class="yt-muted">${escape(message)}</p>`;

  function thumbnail(url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' && /(^|\.)ytimg\.com$/.test(parsed.hostname)) {
        return `<img class="yt-thumb" src="${escape(parsed.href)}" loading="lazy" alt="">`;
      }
    } catch { /* Missing thumbnail */ }
    return '<span class="yt-thumb" aria-hidden="true"></span>';
  }

  function chart(rows, key, retention = false) {
    const points = (rows ?? []).filter(r => typeof r[key] === 'number' && Number.isFinite(r[key]));
    const time = r => retention ? Number(r.elapsedVideoTimeRatio) : Date.parse(r.day);
    const valid = points.filter(r => Number.isFinite(time(r))).sort((a, b) => time(a) - time(b));
    if (!valid.length) return empty('No report data available.');

    const first = retention ? 0 : time(valid[0]);
    const last = retention ? 1 : time(valid.at(-1));
    const max = Math.max(1, ...valid.map(r => r[key]));
    const xy = valid.map(r => [
      44 + (last === first ? 258 : 516 * (time(r) - first) / (last - first)),
      146 - 121 * r[key] / max
    ]);
    const line = xy.map(([x, y]) => `${x},${y}`).join(' ');
    const dots = xy.map(([x, y], i) => {
      const label = retention ? percent(time(valid[i]) * 100) : valid[i].day;
      const value = retention ? percent(valid[i][key] * 100) : number(valid[i][key]);
      return `<circle cx="${x}" cy="${y}" r="${xy.length > 35 ? 1.5 : 3}" fill="#f3ce96">
        <title>${escape(label)} · ${value}</title></circle>`;
    }).join('');

    return `<svg class="yt-chart" viewBox="0 0 576 176" role="img"
      aria-label="${retention ? 'Audience watch ratio' : names[key]}">
      <path d="M44 25H560M44 85H560M44 146H560" stroke="#483927"/>
      <text x="38" y="28" text-anchor="end" fill="#b7aa98" font-size="10">${retention ? percent(max * 100) : number(max)}</text>
      <polyline points="${line}" fill="none" stroke="#e5b872" stroke-width="2.5"/>
      ${dots}
      <text x="44" y="166" fill="#b7aa98" font-size="10">${retention ? '0%' : escape(valid[0].day)}</text>
      <text x="560" y="166" text-anchor="end" fill="#b7aa98" font-size="10">${retention ? '100%' : escape(valid.at(-1).day)}</text>
    </svg>`;
  }

  function totalMetric(total, period) {
    return `${number(total)}<small class="yt-count-note">Period: ${number(period)}</small>`;
  }

  function sortMetric(v, key) {
    const value = key === 'views' ? v.lifetime?.views : v.period?.[key];
    return value != null && Number.isFinite(Number(value)) ? Number(value) : -1;
  }

  function renderRows() {
    const q = $('ytSearch').value.trim().toLowerCase();
    const status = $('ytVisibility').value;
    const order = $('ytOrder').value;
    const list = (data?.videos ?? []).filter(v =>
      (!status || v.status === status) && v.title.toLowerCase().includes(q));

    list.sort((a, b) => order === 'recent'
      ? String(b.scheduledAt ?? b.publishedAt).localeCompare(String(a.scheduledAt ?? a.publishedAt))
      : sortMetric(b, order) - sortMetric(a, order));

    const pages = Math.max(1, Math.ceil(list.length / 10));
    page = Math.min(page, pages);
    const offset = (page - 1) * 10;
    $('ytVideos').innerHTML = list.slice(offset, offset + 10).map(v => {
      const p = v.period ?? {};
      const t = v.lifetime ?? {};
      return `<tr>
        <td><button class="yt-video yt-plain" type="button" data-video="${escape(v.id)}">
          ${thumbnail(v.thumbnail)}
          <span>${escape(v.title)}<br><small>${clock(v.scheduledAt ?? v.publishedAt)}</small></span>
        </button></td>
        <td>${badge(v.status)}</td><td>${totalMetric(t.views, p.views)}</td><td>${number(p.engagedViews)}</td>
        <td>${percent(p.averageViewPercentage)}</td><td>${totalMetric(t.likes, p.likes)}</td>
        <td>${totalMetric(t.comments, p.comments)}</td><td>${number(p.subscribersGained)}</td>
      </tr>`;
    }).join('') || '<tr><td colspan="8">No videos to show.</td></tr>';

    $('ytPage').textContent = list.length
      ? `${offset + 1}–${Math.min(offset + 10, list.length)} of ${list.length} · 10 per page`
      : '0 videos';
    $('ytPrev').disabled = page <= 1;
    $('ytNext').disabled = page >= pages;
  }

  function render() {
    const c = data?.channelStats ?? {};
    const published = (data?.videos ?? []).filter(v => v.status === 'Published');
    const latest = published.reduce((best, v) => !best || String(v.publishedAt) > String(best.publishedAt) ? v : best, null);
    $('ytSnapshot').innerHTML = card('Total channel views', number(c.views)) +
      card('Subscribers', number(c.subscribers)) +
      card('Published videos', number(c.publicVideos)) +
      card('Newest video views', number(latest?.lifetime?.views));
    $('ytSnapshotDate').textContent = snapshotAt ? 'Fetched: ' + clock(snapshotAt) : '';
    $('ytPeriodTitle').textContent = data?.scope === 'channel' ? 'Channel analytics · selected period' : 'Shorts analytics · selected period';
    $('ytPeriodDate').textContent = data?.startDate && data?.latestReportDate
      ? 'Reported ' + data.startDate + ' – ' + data.latestReportDate
      : data ? 'No confirmed reporting date' : '';
    const t = data?.totals ?? {};
    const net = t.subscribersGained == null || t.subscribersLost == null
      ? null : t.subscribersGained - t.subscribersLost;

    $('ytMetrics').innerHTML = card('Views', number(t.views)) +
      card('Engaged views', number(t.engagedViews)) +
      card('Avg. viewed', percent(t.averageViewPercentage)) +
      card('Net subscribers', (net > 0 ? '+' : '') + number(net));

    $('ytChart').innerHTML = chart(data?.daily, $('ytSeries').value);
    $('ytReportDate').textContent = data
      ? `Last reported day: ${data.latestReportDate ?? '—'} · Watch time: ${hours(t.estimatedMinutesWatched)}`
      : '';

    const slots = (data?.slots ?? []).map(s => `<div class="yt-slot">
      <div><strong>${escape(s.title ?? 'Short ' + s.slot)}</strong><br><small>${clock(s.time)}</small></div>
      ${badge(s.status)}
    </div>`).join('');
    $('ytQueue').innerHTML = data
      ? `<small>${escape(data.date)} · Europe/Bratislava</small>${slots}`
      : empty('No publishing data loaded.');

    $('ytChartTitle').textContent =
      data?.scope === 'channel' ? 'Channel performance' : 'Shorts performance';

    const ranked = (data?.videos ?? [])
      .filter(v => v.period?.views > 0)
      .sort((a, b) => b.period.views - a.period.views);

    const topShort = ranked.find(v => v.isShort);
    const fallback = published.filter(v => v.lifetime?.views != null)
      .sort((a,b) => sortMetric(b,'views') - sortMetric(a,'views'));
    const best = topShort ?? ranked[0] ?? fallback.find(v => v.isShort) ?? fallback[0];
    const byPeriod = ranked.includes(best);
    $('ytTopTitle').textContent = (best?.isShort ? 'Top Short' : 'Top video') + (byPeriod ? ' · reported period' : ' · all time');

    $('ytTop').innerHTML = best
      ? `<button class="yt-video yt-plain" type="button" data-video="${escape(best.id)}">
          ${thumbnail(best.thumbnail)}<span><strong>${escape(best.title)}</strong><br>
          <small>${byPeriod ? number(best.period?.views) + ' period views · ' + percent(best.period?.averageViewPercentage) + ' avg. viewed' : number(best.lifetime?.views) + ' total views'}</small></span>
        </button>`
      : empty('No ranked Short in this period.');

    renderRows();
  }

  async function request(extra, signal) {
    const client = window.BAGVYR_ADMIN_CLIENT;
    const config = window.BAGVYR_SUPABASE;
    const { data: auth } = await client.auth.getSession();
    if (!auth.session || auth.session.user.id !== owner) throw new Error('Please sign in again.');

    const response = await fetch(config.url.replace(/\/$/, '') + '/functions/v1/admin-youtube', {
      method: 'POST',
      signal,
      cache: 'no-store',
      headers: {
        Authorization: 'Bearer ' + auth.session.access_token,
        apikey: config.publishableKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ days: Number($('ytDays').value), ...extra })
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      throw new Error(result?.error ?? result?.message ?? 'YouTube data could not be loaded.');
    }
    return result;
  }

  async function load(keepExisting = false, snapshotOnly = false) {
    if (!owner || panel.hidden) return;
    const current = ++generation;
    pending?.abort();
    detailsPending?.abort();
    if ($('ytDialog').open) $('ytDialog').close();

    pending = new AbortController();
    if (keepExisting !== true || !data) {
      data = null;
      loadedAt = 0;
      snapshotAt = 0;
      page = 1;
      render();
    }
    $('ytMessage').textContent = snapshotOnly ? 'Updating current counts…' : 'Loading YouTube…';
    $('ytRefresh').disabled = true;

    try {
      const result = await request(snapshotOnly ? { mode: 'snapshot' } : {}, pending.signal);
      if (current !== generation) return;
      if (snapshotOnly) {
        if (!result.snapshotOnly || !data) throw new Error('Current counts unavailable.');
        const previous = new Map((data.videos ?? []).map(v => [v.id,v]));
        data = { ...data, channelStats: result.channelStats,
          videos: result.videos.map(v => ({
            ...v, period: previous.get(v.id)?.period ?? null,
            isShort: v.isShort || !!previous.get(v.id)?.isShort
          })),
          slots: result.slots, date: result.date, batchCreatedAt: result.batchCreatedAt
        };
      } else {
        data = result;
        loadedAt = Date.now();
      }
      snapshotAt = Date.now();
      render();
      const notice = data.scope === 'channel'
        ? 'Analytics overview: entire channel (Shorts-only report unavailable).'
        : data.analyticsAvailable
          ? 'Analytics reports may arrive with a delay.'
          : 'Some Analytics reports are unavailable.';
      $('ytMessage').textContent = notice + ' Current counts auto-refresh every 2 min; ' +
        'Last fetched: ' + clock(snapshotAt) + '. Analytics fetched: ' + clock(loadedAt) + '.';
    } catch (error) {
      if (current === generation) $('ytMessage').textContent = error.message +
        (data && loadedAt ? ' Showing previous data from ' + clock(snapshotAt || loadedAt) + '.' : '');
    } finally {
      if (current === generation) $('ytRefresh').disabled = false;
    }
  }

  async function openVideo(id) {
    const v = data?.videos.find(item => item.id === id);
    if (!v || !idPattern.test(id)) return;
    detailsPending?.abort();

    const controller = new AbortController();
    detailsPending = controller;
    const el = $('ytDialogBody');
    const p = v.period ?? {};
    const summary = `<p><a href="https://studio.youtube.com/video/${id}/analytics"
      target="_blank" rel="noopener">Open analytics in Studio</a></p>
      <div class="yt-metrics">
        ${card('Watch time', hours(p.estimatedMinutesWatched))}
        ${card('Avg. view', p.averageViewDuration == null ? '—' : number(p.averageViewDuration) + ' s')}
        ${card('Avg. viewed', percent(p.averageViewPercentage))}
        ${card('Lifetime views', number(v.lifetime?.views))}
      </div>`;

    $('ytDialogTitle').textContent = v.title;
    el.innerHTML = summary + empty('Loading reports…');
    if (!$('ytDialog').open) $('ytDialog').showModal();

    try {
      const result = await request({ videoId: id }, controller.signal);
      if (controller.signal.aborted) return;
      const sources = (result.sources ?? []).map(s =>
        `<li>${escape(String(s.insightTrafficSourceType).replaceAll('_', ' '))} · ${number(s.views)} views</li>`
      ).join('');
      el.innerHTML = summary + '<h3>Daily views</h3>' + chart(result.daily, 'views') +
        '<h3>Audience retention</h3>' + chart(result.retention, 'audienceWatchRatio', true) +
        '<h3>Top traffic sources</h3>' + (sources ? '<ul>' + sources + '</ul>' : empty('No sources available.'));
    } catch (error) {
      if (!controller.signal.aborted) el.innerHTML = summary + empty(error.message);
    }
  }

  $('ytRefresh').onclick = () => load(true);
  $('ytDays').onchange = () => load();
  $('ytSeries').onchange = () => { $('ytChart').innerHTML = chart(data?.daily, $('ytSeries').value); };
  $('ytPrev').onclick = () => { page--; renderRows(); };
  $('ytNext').onclick = () => { page++; renderRows(); };
  for (const id of ['ytVisibility', 'ytOrder']) $(id).onchange = () => { page = 1; renderRows(); };
  $('ytSearch').oninput = () => { page = 1; renderRows(); };
  $('ytDialog').addEventListener('close', () => detailsPending?.abort());

  $('ytQueueDetails').onclick = () => {
    detailsPending?.abort();
    $('ytDialogTitle').textContent = 'Publishing status';
    $('ytDialogBody').innerHTML = empty(data?.batchCreatedAt
      ? 'Drive batch created: ' + clock(data.batchCreatedAt)
      : 'No Drive batch confirmed for today.') +
      $('ytQueue').innerHTML +
      empty('For trigger health or execution errors, open Executions in your Google Apps Script project.');
    if (!$('ytDialog').open) $('ytDialog').showModal();
  };

  panel.addEventListener('click', event => {
    const button = event.target.closest('button[data-video]');
    if (button) void openVideo(button.dataset.video);
  });

  function refreshIfStale() {
    if (owner && !panel.hidden && !document.hidden && !$('ytDialog').open && !$('ytRefresh').disabled) {
      if (!data || Date.now() - loadedAt >= refreshAge) void load(!!data);
      else if (Date.now() - snapshotAt >= snapshotAge) void load(true, true);
    }
  }

  document.addEventListener('bagvyr:admin-section', event => {
    if (event.detail.section === 'youtube') refreshIfStale();
  });
  document.addEventListener('visibilitychange', refreshIfStale);
  setInterval(refreshIfStale, 30000);

  function bind() {
    const client = window.BAGVYR_ADMIN_CLIENT;
    if (!client || panel.dataset.ytBound) return;
    panel.dataset.ytBound = '1';
    client.auth.onAuthStateChange((_event, session) => {
      if (owner === session?.user?.id) return;
      owner = session?.user?.id;
      generation++;
      pending?.abort();
      detailsPending?.abort();
      if ($('ytDialog').open) $('ytDialog').close();
      data = null;
      loadedAt = 0;
      snapshotAt = 0;
      page = 1;
      $('ytMessage').textContent = '';
      $('ytRefresh').disabled = false;
      render();
      if (owner && !panel.hidden) setTimeout(load, 0);
    });
  }

  window.addEventListener('bagvyr-admin-ready', bind);
  render();
  bind();
})();
