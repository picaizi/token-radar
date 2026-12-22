// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board, a filterable table, a per-protocol detail drawer with the model's own inputs, the
// live-token comparables behind each multiple, and the protocol's farm plan. A model sandbox re-ranks
// the board live from the same formula. No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', watchlist: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null };
  var sandbox = { scale: 1, growth: DATA.model.growth_weight, maturity: DATA.model.maturity_range, active: false };
  var WATCH = {};
  DATA.rows.forEach(function (r) { WATCH[r.slug] = true; });
  var watchSet = {};
  (DATA.watchlist || []).forEach(function (s) { watchSet[s] = true; });

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return (n === null || n === undefined || !isFinite(n)) ? 'n/a' : n.toFixed(2) + 'x'; }

  // The model in one function: the page recomputes a row from the snapshot figures and the sandbox
  // weights, so the page's code and the board's data are visibly the same arithmetic.
  function impliedOf(row, model) {
    var m = DATA.model;
    var mult = (row.multiple || 0) * (model && model.scale !== undefined ? model.scale : 1);
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * (model && model.growth !== undefined ? model.growth : m.growth_weight);
    var age = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var range = model && model.maturity !== undefined ? model.maturity : m.maturity_range;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * range;
    return Math.max(1, Math.round(row.tvl_usd * mult * growthMult * maturity));
  }
  function sandboxModel() {
    if (!sandbox.active) return null;
    return { scale: sandbox.scale, growth: sandbox.growth, maturity: sandbox.maturity };
  }
  function shownValue(row) {
    var m = sandboxModel();
    return m ? impliedOf(row, m) : row.implied_value_usd;
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The farm plan is the same derivation main.ts writes to board.json: category, chains, TVL and age
  // decide the action, the capital, the hold and every cost and time. No name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('basis trad') >= 0) return 'Open a $' + capital + ' basis position on ' + name + ' on ' + chain + ' and hold it through one funding cycle.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0 || c.indexOf('synthetic') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('risk cur') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('launchpad') >= 0) return 'Join a $' + capital + ' allocation in ' + name + "'s next launch on " + chain + ' and complete its checklist.';
    if (c.indexOf('index') >= 0) return 'Buy $' + capital + ' of the ' + name + ' index on ' + chain + ' and hold the shares.';
    if (c.indexOf('locker') >= 0) return 'Lock $' + capital + ' of assets in ' + name + ' on ' + chain + ' for the shortest term it offers.';
    if (c.indexOf('governance') >= 0) return 'Deposit $' + capital + " into " + name + "'s governance vault on " + chain + ' and cast one vote.';
    if (c.indexOf('payment') >= 0) return 'Route $' + capital + ' of payments through ' + name + ' on ' + chain + ' and keep the receipts.';
    if (c.indexOf('privacy') >= 0) return 'Deposit $' + capital + " through " + name + "'s private pool on " + chain + ' and keep the note.';
    if (c.indexOf('ai agent') >= 0 || c.indexOf('decentralized ai') >= 0) return 'Fund $' + capital + ' and run one agent task on ' + name + '.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    if (c.indexOf('chain') >= 0) return 'Bridge $' + capital + ' to ' + chain + " and use " + name + "'s app there once a week.";
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('wl') === '1') state.watchlist = true;
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.watchlist) params.set('wl', '1');
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).some(function (c) { return c === state.chain; })) return false;
      if (state.watchlist && !watchSet[r.slug]) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    var withValue = list.map(function (r) { return { r: r, v: shownValue(r) }; });
    withValue.sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.r.name.toLowerCase(); bv = b.r.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.r.tvl_usd; bv = b.r.tvl_usd; }
      else if (key === 'growth') { av = a.r.change_7d === null ? -Infinity : a.r.change_7d; bv = b.r.change_7d === null ? -Infinity : b.r.change_7d; }
      else if (key === 'age') { av = a.r.age_days === null ? Infinity : a.r.age_days; bv = b.r.age_days === null ? Infinity : b.r.age_days; }
      else { av = a.v; bv = b.v; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.r.slug < b.r.slug ? -1 : a.r.slug > b.r.slug ? 1 : 0;
    });
    return withValue.map(function (x) { return x.r; });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', null, 'Snapshot ', el('b', { text: DATA.as_of })),
        el('span', null, 'Source ', el('b', { text: 'DefiLlama protocol index' })),
        el('span', null, 'Model ', el('b', { text: DATA.model_version }))
      )
    );
  }

  function lede() {
    var totalTvl = DATA.rows.reduce(function (n, r) { return n + r.tvl_usd; }, 0);
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' pre-token protocols below that floor. Implied value is a model, not a promise.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token TVL on the board' }), el('b', { text: fmtUsd(totalTvl) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))
      )
    );
  }

  function podium() {
    var top = sortedRows(DATA.rows).slice(0, 3);
    var labels = ['Rank 1', 'Rank 2', 'Rank 3'];
    return el('section', { class: 'podium', 'aria-label': 'Top three protocols' },
      top.map(function (r, i) {
        return el('button', { type: 'button', class: 'podium-card', onclick: function () { openDetail(r.slug); } },
          el('span', { class: 'rank', text: labels[i] }),
          el('b', { text: r.name }),
          el('span', { class: 'big', text: fmtUsd(shownValue(r)) }),
          el('span', { class: 'sub', text: fmtUsd(r.tvl_usd) + ' TVL · ' + fmtPct(r.change_7d) + ' in 7d · ' + (r.category || 'Other') })
        );
      })
    );
  }

  var ui = {};

  function countText() {
    return state.tab === 'pre-token'
      ? filteredRows().length + ' rows shown' + (sandbox.active ? ' · sandbox values' : '')
      : DATA.live.length + ' live-token protocols';
  }
  function updateCount() {
    if (ui.count) ui.count.textContent = countText();
  }
  function updateControls() {
    if (ui.search && ui.search.value !== state.q) ui.search.value = state.q;
    if (ui.category && ui.category.value !== state.category) ui.category.value = state.category;
    if (ui.chain && ui.chain.value !== state.chain) ui.chain.value = state.chain;
    if (ui.wl && ui.wl.checked !== state.watchlist) ui.wl.checked = state.watchlist;
    if (ui.pre) ui.pre.setAttribute('aria-pressed', state.tab === 'pre-token' ? 'true' : 'false');
    if (ui.live) ui.live.setAttribute('aria-pressed', state.tab === 'live' ? 'true' : 'false');
    updateCount();
  }
  function updatePodium() {
    if (!ui.podiumSlot) return;
    ui.podiumSlot.hidden = state.tab !== 'pre-token';
    if (state.tab !== 'pre-token') return;
    ui.podiumSlot.textContent = '';
    ui.podiumSlot.appendChild(podium());
  }
  function updateTable(focusSortLabel) {
    if (!ui.tableSlot) return;
    ui.tableSlot.textContent = '';
    ui.tableSlot.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (focusSortLabel) {
      var btns = ui.tableSlot.querySelectorAll('th button[data-sort-label]');
      for (var i = 0; i < btns.length; i++) {
        if (btns[i].getAttribute('data-sort-label') === focusSortLabel) {
          btns[i].focus();
          break;
        }
      }
    }
  }
  function updateResults(focusSortLabel) {
    updateCount();
    updateTable(focusSortLabel);
  }
  function syncTab() {
    updateControls();
    updatePodium();
    if (ui.modelSlot) ui.modelSlot.hidden = state.tab !== 'pre-token';
    updateTable();
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (all, r) { return all.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); updateResults(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); updateResults(); });
    var chainSelect = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSelect.addEventListener('change', function () { state.chain = chainSelect.value; writeHash(); updateResults(); });
    var wlInput = el('input', { type: 'checkbox', id: 'wl', checked: state.watchlist ? 'checked' : null });
    wlInput.addEventListener('change', function (e) { state.watchlist = e.target.checked; writeHash(); updateResults(); });
    var wl = el('label', { class: 'check' }, wlInput, 'Watchlist only');
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { if (state.tab === 'pre-token') return; state.tab = 'pre-token'; syncTab(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { if (state.tab === 'live') return; state.tab = 'live'; syncTab(); } });
    var count = el('span', { class: 'count', text: countText() });
    ui.search = search;
    ui.category = select;
    ui.chain = chainSelect;
    ui.wl = wlInput;
    ui.pre = pre;
    ui.live = live;
    ui.count = count;
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSelect),
      wl,
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      count
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', {
        type: 'button',
        'data-sort-label': label,
        onclick: function () {
          if (state.sort === key) state.dir = -state.dir;
          else { state.sort = key; state.dir = -1; }
          updateTable(label);
        }
      },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.watchlist = false; writeHash(); updateControls(); updateResults(); } })
      ));
    }
    var max = Math.max.apply(null, list.map(function (r) { return shownValue(r); })) || 1;
    var tbody = el('tbody');
    list.forEach(function (r, i) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var rankShown = sandbox.active ? i + 1 : r.rank;
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        class: !sandbox.active && r.rank <= 3 ? 'top3' : null,
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(rankShown) }),
        el('td', null, el('div', { class: 'name' },
          el('span', null, el('b', { text: r.name }), watchSet[r.slug] ? el('span', { class: 'badge-watch', text: 'watchlist' }) : null),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((shownValue(r) / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(shownValue(r)) })
        )),
        el('td', null, el('span', { class: 'status', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: fmtMult(r.multiple) }),
        el('td', null, el('span', { class: 'status live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. Their market-cap / TVL is what calibrates the pre-token multiples.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Mcap / TVL' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    var calib = (DATA.calibration && DATA.calibration.by_category ? DATA.calibration.by_category : [])
      .filter(function (c) { return c.live_count > 0; })
      .sort(function (a, b) { return b.multiple - a.multiple; })
      .slice(0, 10);
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked. The category multiple is the median market-cap / TVL of that category\u2019s live-token protocols at or above the $' + Math.round(DATA.floor_usd / 1e6) + 'M watchlist floor in this snapshot, shrunk toward the global median (' + fmtMult(DATA.calibration ? DATA.calibration.global_multiple : null) + ' across ' + (DATA.calibration ? DATA.calibration.global_live_count : 0) + ' live protocols) with a prior weight of ' + m.prior_weight + ' protocols.' }),
      el('div', { class: 'formula' },
        'implied = round( tvl_usd x category_multiple x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') )'
      ),
      calib.length ? el('table', { class: 'calib' },
        el('caption', { class: 'sub', text: 'Strongest category multiples, calibrated from the snapshot\u2019s live protocols.' }),
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Live names' }), el('th', { scope: 'col', text: 'Median mcap / TVL' }), el('th', { scope: 'col', text: 'Multiple used' }))),
        el('tbody', null, calib.map(function (c) {
          return el('tr', null,
            el('td', { text: c.category }),
            el('td', { class: 'num', text: String(c.live_count) }),
            el('td', { class: 'num', text: fmtMult(c.median_multiple) }),
            el('td', { class: 'num', text: fmtMult(c.multiple) })
          );
        }))
      ) : null,
      (function () {
        var scaleIn = el('input', { type: 'range', min: '0.5', max: '2', step: '0.1', value: String(sandbox.scale), 'aria-label': 'Multiple scale' });
        var scaleOut = el('output', { text: sandbox.scale.toFixed(1) + 'x' });
        var growthIn = el('input', { type: 'range', min: '0', max: '1', step: '0.1', value: String(sandbox.growth), 'aria-label': 'Growth weight' });
        var growthOut = el('output', { text: sandbox.growth.toFixed(1) });
        var matIn = el('input', { type: 'range', min: '0', max: '0.6', step: '0.1', value: String(sandbox.maturity), 'aria-label': 'Maturity range' });
        var matOut = el('output', { text: sandbox.maturity.toFixed(1) });
        var note = el('span', { class: 'sub', text: sandbox.active ? 'Sandbox values shown: the board\u2019s ranks are unchanged in board.json.' : 'Move a slider to try other weights.' });
        scaleIn.addEventListener('input', function (e) { sandbox.scale = parseFloat(e.target.value); sandbox.active = true; updateSandbox(); });
        growthIn.addEventListener('input', function (e) { sandbox.growth = parseFloat(e.target.value); sandbox.active = true; updateSandbox(); });
        matIn.addEventListener('input', function (e) { sandbox.maturity = parseFloat(e.target.value); sandbox.active = true; updateSandbox(); });
        ui.sandbox = { scaleIn: scaleIn, scaleOut: scaleOut, growthIn: growthIn, growthOut: growthOut, matIn: matIn, matOut: matOut, note: note };
        return el('div', { class: 'sandbox' },
          el('h3', { text: 'Model sandbox: change the weights, watch the board re-rank' }),
          el('label', null, 'Multiple scale', scaleIn, scaleOut),
          el('label', null, 'Growth weight', growthIn, growthOut),
          el('label', null, 'Maturity range', matIn, matOut),
          el('div', { class: 'row' },
            el('button', { class: 'button', type: 'button', text: 'Reset to the board model', onclick: function () { sandbox.scale = 1; sandbox.growth = DATA.model.growth_weight; sandbox.maturity = DATA.model.maturity_range; sandbox.active = false; updateSandbox(); } }),
            note
          )
        );
      })(),
      el('p', { class: 'sub', text: 'TVL and seven-day growth come from the snapshot. Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses ' + m.unknown_age_days + ' days. The early radar is every rankable pre-token protocol below the watchlist floor, and the live-token protocols are set aside with their market caps shown.' })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function comparables(row) {
    var same = DATA.live.filter(function (l) { return (l.category || 'Other') === (row.category || 'Other'); }).slice(0, 4);
    if (same.length === 0) return null;
    return el('section', { class: 'detail-section' },
      el('h3', { text: 'Comparables: live ' + (row.category || 'Other') + ' tokens' }),
      el('table', { class: 'mini' },
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Mcap / TVL' }))),
        el('tbody', null, same.map(function (l) {
          return el('tr', null,
            el('td', { text: l.name }),
            el('td', { class: 'num', text: fmtUsd(l.mcap_usd) }),
            el('td', { class: 'num', text: fmtMult(l.multiple) })
          );
        }))
      ),
      el('p', { class: 'sub', text: 'These live multiples are the calibration behind this row\u2019s ' + fmtMult(row.multiple) + ' category multiple.' })
    );
  }

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row);
    var value = shownValue(row);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + (sandbox.active ? 'sandbox' : row.rank) + ' of ' + DATA.board_size }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Category multiple' }), el('b', { class: 'num', text: fmtMult(row.multiple) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { class: 'num', text: String(row.growth_multiplier) })),
        el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { class: 'num', text: String(row.maturity_multiplier) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(value) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. The page recomputes this row as ' + fmtUsd(impliedOf(row)) + (impliedOf(row) === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' })
    ));
    var comp = comparables(row);
    if (comp) dialog.appendChild(comp);
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function updateSandbox() {
    if (ui.sandbox) {
      if (ui.sandbox.scaleIn.value !== String(sandbox.scale)) ui.sandbox.scaleIn.value = String(sandbox.scale);
      if (ui.sandbox.growthIn.value !== String(sandbox.growth)) ui.sandbox.growthIn.value = String(sandbox.growth);
      if (ui.sandbox.matIn.value !== String(sandbox.maturity)) ui.sandbox.matIn.value = String(sandbox.maturity);
      ui.sandbox.scaleOut.textContent = sandbox.scale.toFixed(1) + 'x';
      ui.sandbox.growthOut.textContent = sandbox.growth.toFixed(1);
      ui.sandbox.matOut.textContent = sandbox.maturity.toFixed(1);
      ui.sandbox.note.textContent = sandbox.active ? 'Sandbox values shown: the board\u2019s ranks are unchanged in board.json.' : 'Move a slider to try other weights.';
    }
    updatePodium();
    updateCount();
    updateTable();
  }

  function render() {
    app.textContent = '';
    ui = {};
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    ui.podiumSlot = el('div');
    shell.appendChild(ui.podiumSlot);
    shell.appendChild(controls());
    ui.tableSlot = el('div');
    shell.appendChild(ui.tableSlot);
    ui.modelSlot = el('div');
    ui.modelSlot.appendChild(modelPanel());
    shell.appendChild(ui.modelSlot);
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    syncTab();
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
