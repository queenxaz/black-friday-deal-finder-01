// The deal finder: search, filters, sorting and the verdict on each deal.
// The site is one page with two hash routes:
//
//   #/            the board, with search and filters
//   #/deal/<id>   one deal, with its full check record
//
// window.__shotReady is false while a page renders and true once it is on
// screen, so a screenshot script knows when to capture.

import { deals, stores, categories } from './deals.js';

const app = document.getElementById('app');

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const usd = (n) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\.00$/, '')}`;
const percentOff = (d) => Math.round((1 - d.price / d.was) * 100);
const saved = (d) => d.was - d.price;
const checkedWhen = (iso) =>
  new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';

// The verdict: is this really a deal? A record low wins outright; otherwise
// the size of the cut and the dollars saved decide. The evidence behind the
// verdict is the deal's own note, shown on the card.
export function verdictFor(d) {
  if (d.recordLow) return { label: 'NEW LOW', rank: 0, cls: 'new-low' };
  const pct = percentOff(d);
  if (pct >= 40 || saved(d) >= 300) return { label: 'STRONG DEAL', rank: 1, cls: 'strong' };
  if (pct >= 20 || saved(d) >= 50) return { label: 'SOLID DEAL', rank: 2, cls: 'solid' };
  return { label: 'ROUTINE SALE', rank: 3, cls: 'routine' };
}

const state = {
  query: '',
  category: 'All',
  store: 'All',
  minOff: 0,
  signal: 'All',
  sort: 'discount',
};

export function filterDeals(all, s) {
  const q = s.query.trim().toLowerCase();
  return all.filter((d) => {
    if (q && !`${d.title} ${d.store} ${d.category}`.toLowerCase().includes(q)) return false;
    if (s.category !== 'All' && d.category !== s.category) return false;
    if (s.store !== 'All' && d.store !== s.store) return false;
    if (percentOff(d) < s.minOff) return false;
    if (s.signal !== 'All' && verdictFor(d).label !== s.signal) return false;
    return true;
  });
}

export function sortDeals(list, sort) {
  const copy = [...list];
  if (sort === 'discount') copy.sort((a, b) => percentOff(b) - percentOff(a) || saved(b) - saved(a));
  else if (sort === 'saving') copy.sort((a, b) => saved(b) - saved(a));
  else if (sort === 'price-low') copy.sort((a, b) => a.price - b.price);
  else if (sort === 'price-high') copy.sort((a, b) => b.price - a.price);
  return copy;
}

function option(value, current, label) {
  return `<option value="${escape(value)}"${value === current ? ' selected' : ''}>${escape(label ?? value)}</option>`;
}

function dealCard(d) {
  const v = verdictFor(d);
  return `<article class="card">
  <div class="card-top"><span class="store">${escape(d.store)}</span><span class="cat">${escape(d.category)}</span></div>
  <h3><a href="#/deal/${encodeURIComponent(d.id)}">${escape(d.title)}</a></h3>
  <p class="price">${usd(d.price)} <s>${usd(d.was)}</s> <b class="pct">${percentOff(d)}% off</b></p>
  <p class="save">You save ${usd(saved(d))}</p>
  <p><span class="verdict ${v.cls}">${v.label}</span></p>
  <p class="note">${escape(d.note)}</p>
  <p class="checked">Checked ${checkedWhen(d.checked)}</p>
  <p><a class="go" href="${escape(d.url)}" rel="noopener" target="_blank">View at ${escape(d.store)} &rarr;</a></p>
</article>`;
}

function board() {
  const shown = sortDeals(filterDeals(deals, state), state.sort);
  const biggest = Math.max(...deals.map((d) => saved(d)));
  const topPct = Math.max(...deals.map((d) => percentOff(d)));
  return `<section class="stats">
  <div><b>${deals.length}</b><span>checked deals</span></div>
  <div><b>${stores.length}</b><span>stores</span></div>
  <div><b>${topPct}%</b><span>deepest cut</span></div>
  <div><b>${usd(biggest)}</b><span>biggest saving</span></div>
</section>
<form class="controls" id="controls">
  <label>Search <input type="search" id="q" value="${escape(state.query)}" placeholder="AirPods, Dyson, LEGO&hellip;"></label>
  <label>Category <select id="category">${option('All', state.category, 'All categories')}${categories
    .map((c) => option(c, state.category))
    .join('')}</select></label>
  <label>Store <select id="store">${option('All', state.store, 'All stores')}${stores
    .map((s) => option(s, state.store))
    .join('')}</select></label>
  <label>Discount <select id="minOff">
    ${option('0', String(state.minOff), 'Any discount')}
    ${option('20', String(state.minOff), '20% off or more')}
    ${option('40', String(state.minOff), '40% off or more')}
    ${option('50', String(state.minOff), '50% off or more')}
  </select></label>
  <label>Verdict <select id="signal">
    ${option('All', state.signal, 'Any verdict')}
    ${option('NEW LOW', state.signal)}
    ${option('STRONG DEAL', state.signal)}
    ${option('SOLID DEAL', state.signal)}
    ${option('ROUTINE SALE', state.signal)}
  </select></label>
  <label>Sort <select id="sort">
    ${option('discount', state.sort, 'Biggest discount first')}
    ${option('saving', state.sort, 'Biggest saving first')}
    ${option('price-low', state.sort, 'Lowest price first')}
    ${option('price-high', state.sort, 'Highest price first')}
  </select></label>
</form>
<p class="count" id="count">${shown.length} of ${deals.length} deals &middot; sorted by ${
    state.sort === 'discount'
      ? 'biggest discount'
      : state.sort === 'saving'
        ? 'biggest saving'
        : state.sort === 'price-low'
          ? 'lowest price'
          : 'highest price'
  }</p>
<div class="grid" id="grid">${shown.length ? shown.map(dealCard).join('') : '<p class="empty">No deal matches those filters. Loosen one and try again.</p>'}</div>`;
}

function dealPage(d) {
  const v = verdictFor(d);
  return `<p><a href="#/">&larr; All ${deals.length} deals</a></p>
<article class="detail">
  <div class="card-top"><span class="store">${escape(d.store)}</span><span class="cat">${escape(d.category)}</span></div>
  <h1>${escape(d.title)}</h1>
  <p class="price big">${usd(d.price)} <s>${usd(d.was)}</s> <b class="pct">${percentOff(d)}% off</b></p>
  <p class="save">You save ${usd(saved(d))} (${percentOff(d)}% off the usual price)</p>
  <p><span class="verdict ${v.cls}">${v.label}</span></p>
  <p class="note">${escape(d.note)}</p>
  <dl>
    <dt>Store</dt><dd>${escape(d.store)}</dd>
    <dt>Category</dt><dd>${escape(d.category)}</dd>
    <dt>Price checked</dt><dd>${checkedWhen(d.checked)}</dd>
    <dt>Read in</dt><dd>${escape(d.source)}</dd>
  </dl>
  <p><a class="go" href="${escape(d.url)}" rel="noopener" target="_blank">View it at ${escape(d.store)} &rarr;</a></p>
  <p class="hint">Prices move fast on Black Friday: confirm the price at the store before you buy.</p>
</article>`;
}

function missing() {
  return `<h1>Not found</h1><p>There is no deal at this address. <a href="#/">See all ${deals.length} deals</a>.</p>`;
}

function bindControls() {
  const form = document.getElementById('controls');
  if (!form) return;
  form.addEventListener('submit', (e) => e.preventDefault());
  document.getElementById('q').addEventListener('input', (e) => {
    state.query = e.target.value;
    refreshGrid();
  });
  for (const [id, key] of [
    ['category', 'category'],
    ['store', 'store'],
    ['signal', 'signal'],
    ['sort', 'sort'],
  ]) {
    document.getElementById(id).addEventListener('change', (e) => {
      state[key] = e.target.value;
      render();
    });
  }
  document.getElementById('minOff').addEventListener('change', (e) => {
    state.minOff = Number(e.target.value);
    render();
  });
}

function refreshGrid() {
  const shown = sortDeals(filterDeals(deals, state), state.sort);
  document.getElementById('count').textContent = `${shown.length} of ${deals.length} deals`;
  document.getElementById('grid').innerHTML = shown.length
    ? shown.map(dealCard).join('')
    : '<p class="empty">No deal matches those filters. Loosen one and try again.</p>';
}

export function render() {
  window.__shotReady = false;
  const match = location.hash.match(/^#\/deal\/([^/?]+)/);
  if (match) {
    const found = deals.find((d) => d.id === decodeURIComponent(match[1]));
    document.title = `${found ? found.title : 'Not found'} | Bargain Board`;
    app.innerHTML = found ? dealPage(found) : missing();
  } else {
    // A board link may carry its filters: #/?category=Audio&minOff=40, so a
    // filtered view can be shared and opened as-is.
    const query = new URLSearchParams(location.hash.replace(/^#\/\??/, ''));
    for (const key of ['query', 'category', 'store', 'signal', 'sort']) {
      const value = query.get(key);
      if (value !== null) state[key] = value;
    }
    const off = query.get('minOff');
    if (off !== null && !Number.isNaN(Number(off))) state.minOff = Number(off);
    document.title = 'Bargain Board — Black Friday deals, checked today';
    app.innerHTML = board();
    bindControls();
  }
  window.scrollTo(0, 0);
  window.__shotReady = true;
}

window.addEventListener('hashchange', render);
render();
