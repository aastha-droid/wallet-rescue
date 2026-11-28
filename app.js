/* =========================================================
   Wallet Rescue — app.js
   Plain JS, no backend. All data lives in localStorage.
   ========================================================= */
(function () {
  'use strict';

  /* ---------------- constants ---------------- */
  const STORAGE_KEY = 'walletRescue.v1';
  const DEFAULT_CURRENCY = 'HKD';
  // Shown first in the picker; every other ISO currency the browser knows is listed after.
  // Currency picker grouped by continent → country (A–Z). "Country:CODE", separated by ";".
  // Countries sharing a currency (e.g. the euro) each get their own line so they're easy to find.
  const CURRENCY_REGIONS = {
    'Asia': 'Afghanistan:AFN;Armenia:AMD;Azerbaijan:AZN;Bahrain:BHD;Bangladesh:BDT;Bhutan:BTN;Brunei:BND;Cambodia:KHR;China:CNY;Georgia:GEL;Hong Kong:HKD;India:INR;Indonesia:IDR;Iran:IRR;Iraq:IQD;Israel:ILS;Japan:JPY;Jordan:JOD;Kazakhstan:KZT;Kuwait:KWD;Kyrgyzstan:KGS;Laos:LAK;Lebanon:LBP;Macau:MOP;Malaysia:MYR;Maldives:MVR;Mongolia:MNT;Myanmar:MMK;Nepal:NPR;Oman:OMR;Pakistan:PKR;Philippines:PHP;Qatar:QAR;Saudi Arabia:SAR;Singapore:SGD;South Korea:KRW;Sri Lanka:LKR;Syria:SYP;Taiwan:TWD;Tajikistan:TJS;Thailand:THB;Timor-Leste:USD;Turkmenistan:TMT;United Arab Emirates:AED;Uzbekistan:UZS;Vietnam:VND;Yemen:YER',
    'Europe': 'Albania:ALL;Austria:EUR;Belarus:BYN;Belgium:EUR;Bosnia & Herzegovina:BAM;Bulgaria:BGN;Croatia:EUR;Cyprus:EUR;Czechia:CZK;Denmark:DKK;Estonia:EUR;Finland:EUR;France:EUR;Germany:EUR;Greece:EUR;Hungary:HUF;Iceland:ISK;Ireland:EUR;Italy:EUR;Latvia:EUR;Lithuania:EUR;Luxembourg:EUR;Malta:EUR;Moldova:MDL;Netherlands:EUR;North Macedonia:MKD;Norway:NOK;Poland:PLN;Portugal:EUR;Romania:RON;Russia:RUB;Serbia:RSD;Slovakia:EUR;Slovenia:EUR;Spain:EUR;Sweden:SEK;Switzerland:CHF;Turkey:TRY;Ukraine:UAH;United Kingdom:GBP',
    'Africa': 'Algeria:DZD;Angola:AOA;Botswana:BWP;Burundi:BIF;Cameroon:XAF;Cape Verde:CVE;Côte d\'Ivoire:XOF;DR Congo:CDF;Djibouti:DJF;Egypt:EGP;Eritrea:ERN;Eswatini:SZL;Ethiopia:ETB;Gambia:GMD;Ghana:GHS;Guinea:GNF;Kenya:KES;Lesotho:LSL;Liberia:LRD;Libya:LYD;Madagascar:MGA;Malawi:MWK;Mauritania:MRU;Mauritius:MUR;Morocco:MAD;Mozambique:MZN;Namibia:NAD;Nigeria:NGN;Rwanda:RWF;Senegal:XOF;Seychelles:SCR;Sierra Leone:SLE;Somalia:SOS;South Africa:ZAR;South Sudan:SSP;Sudan:SDG;Tanzania:TZS;Tunisia:TND;Uganda:UGX;Zambia:ZMW;Zimbabwe:ZWG',
    'North America': 'Bahamas:BSD;Barbados:BBD;Belize:BZD;Canada:CAD;Costa Rica:CRC;Cuba:CUP;Dominican Republic:DOP;El Salvador:USD;Guatemala:GTQ;Haiti:HTG;Honduras:HNL;Jamaica:JMD;Mexico:MXN;Nicaragua:NIO;Panama:PAB;Trinidad & Tobago:TTD;United States:USD',
    'South America': 'Argentina:ARS;Bolivia:BOB;Brazil:BRL;Chile:CLP;Colombia:COP;Ecuador:USD;Guyana:GYD;Paraguay:PYG;Peru:PEN;Suriname:SRD;Uruguay:UYU;Venezuela:VES',
    'Oceania': 'Australia:AUD;Fiji:FJD;New Zealand:NZD;Papua New Guinea:PGK;Samoa:WST;Solomon Islands:SBD;Tonga:TOP;Vanuatu:VUV'
  };
  const CURRENCY_HOME = {}; // code -> first country listed, for labels like "Bangladesh · ৳ BDT"
  Object.values(CURRENCY_REGIONS).forEach((s) => s.split(';').forEach((p) => { const [c, code] = p.split(':'); if (!CURRENCY_HOME[code]) CURRENCY_HOME[code] = c; }));
  CURRENCY_HOME.EUR = 'Eurozone'; CURRENCY_HOME.USD = 'United States';
  const CATEGORIES = ['Transport', 'Food', 'Shopping', 'Extra', 'Gifts', 'Donate'];
  const FOOD_TAGS = { self: 'eating myself', others: 'buying for others' };
  const QUESTIONS = [
    'How did you treat money today?',
    'Money getting out of hand?',
    'Wallet drained?',
    'How alive is your wallet?',
    'Did your coins behave today?',
    'Any sneaky spending today?',
    'Is your wallet smiling?'
  ];

  /* ---------------- tiny utils ---------------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const sum = (arr, fn = (x) => x) => arr.reduce((t, x) => t + (Number(fn(x)) || 0), 0);
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Currency formatting uses the browser's Intl API, so symbols, separators and
  // decimal places are right for each currency (e.g. HK$1,250.50 · ¥1,251 · €1.250,50).
  const fmtCache = {};
  function currencyCode() { return (Store.state && Store.state.currency) || DEFAULT_CURRENCY; }
  // Many browsers show only the code (e.g. "BDT 1,250") for currencies outside the user's
  // region. Prefer the local sign (৳, RM, ฿, ₦, Rs…) when one exists, but never a bare "$",
  // which would look like US dollars.
  const displayCache = {};
  function symbolOf(code, display) {
    const part = new Intl.NumberFormat(undefined, { style: 'currency', currency: code, currencyDisplay: display }).formatToParts(0).find((p) => p.type === 'currency');
    return part ? part.value.trim() : code;
  }
  function currencyDisplay(code) {
    if (displayCache[code]) return displayCache[code];
    let mode = 'symbol';
    try {
      const sym = symbolOf(code, 'symbol'), narrow = symbolOf(code, 'narrowSymbol');
      if (sym === code && narrow !== code && narrow !== '$') mode = 'narrowSymbol';
    } catch (err) { mode = 'symbol'; }
    return (displayCache[code] = mode);
  }
  function currencyFormatter(code, whole) {
    const key = code + (whole ? ':0' : '');
    if (fmtCache[key] !== undefined) return fmtCache[key];
    let f = null;
    try {
      f = new Intl.NumberFormat(undefined, { style: 'currency', currency: code, currencyDisplay: currencyDisplay(code), ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}) });
    } catch (err) { f = null; }
    fmtCache[key] = f;
    return f;
  }
  function money(n, opts = {}) {
    const v = round2(n);
    const sign = v < 0 ? '-' : (opts.plus && v > 0 ? '+' : '');
    const code = currencyCode();
    const f = currencyFormatter(code, Math.abs(v) % 1 === 0);
    if (f) return sign + f.format(Math.abs(v));
    return sign + code + ' ' + Math.abs(v).toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
  function currencySymbol(code) {
    try { return symbolOf(code, currencyDisplay(code)); } catch (err) { return code; }
  }
  function currencyName(code) {
    try { return new Intl.DisplayNames(undefined, { type: 'currency' }).of(code) || code; } catch (err) { return code; }
  }
  function isValidCurrency(code) {
    try { new Intl.NumberFormat(undefined, { style: 'currency', currency: code }); return true; } catch (err) { return false; }
  }

  // Dates are stored as local "YYYY-MM-DD" strings to avoid timezone drift.
  function toISO(d) {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  const todayISO = () => toISO(new Date());
  const monthKey = (iso) => iso.slice(0, 7);                    // "2026-11"
  const daysInMonth = (y, m0) => new Date(y, m0 + 1, 0).getDate();
  function addDays(iso, n) { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); }
  function prevMonthKey(mk) { const [y, m] = mk.split('-').map(Number); return toISO(new Date(y, m - 2, 1)).slice(0, 7); }
  function monthLabel(mk) { const [y, m] = mk.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); }
  function shortDate(iso) { return parseISO(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }

  /* ---------------- data layer ---------------- */
  function emptyState() {
    return {
      version: 1,
      demo: false,
      currency: DEFAULT_CURRENCY, // ISO 4217 code, display only (amounts are never converted)
      currencyCountry: '',        // country picked in the list, e.g. 'Bangladesh'
      entries: [],  // { id, date, category, amount, tag?, title? }
      incomes: [],   // { id, date, amount, note }
      savings: [],   // { id, date, amount }  (+deposit / -withdrawal)
      goal: 0,       // saving goal
      goalName: '',  // what the user is saving for (optional)
      goalDate: '',  // optional target date for "on track"
      minMonthlySave: 0, // "at least I'll save this much every month" (optional)
      onboarded: false, // first-run setup finished or skipped
      debts: []      // { id, kind: 'owedToMe'|'iOwe', name, amount, date, due, repayments: [{id,date,amount}] }
    };
  }

  const Store = {
    state: emptyState(),
    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        this.state = Object.assign(emptyState(), parsed);
        return true;
      } catch (err) {
        console.warn('Wallet Rescue: could not read saved data, starting fresh.', err);
        this.state = emptyState();
        return false;
      }
    },
    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch (err) {
        console.warn('Wallet Rescue: could not save data.', err);
        toast('Could not save — storage may be full or blocked.');
      }
    },
    reset(toDemo) {
      const currency = this.state.currency, currencyCountry = this.state.currencyCountry; // keep the user's currency choice
      this.state = toDemo ? buildDemoState() : emptyState();
      this.state.currency = currency || DEFAULT_CURRENCY;
      this.state.currencyCountry = currencyCountry || '';
      this.save();
    },

    // ---- backup ----
    exportJSON() {
      return JSON.stringify({ app: 'wallet-rescue', version: 1, exportedAt: new Date().toISOString(), data: this.state }, null, 2);
    },
    importJSON(text) {
      const parsed = JSON.parse(text);
      const data = parsed && parsed.data ? parsed.data : parsed;
      const ok = data && typeof data === 'object' && ['entries', 'incomes', 'savings', 'debts'].every((k) => Array.isArray(data[k]));
      if (!ok) throw new Error('This file is not a Wallet Rescue backup.');
      this.state = Object.assign(emptyState(), data);
      this.save();
    },

    addEntry(date, category, amount, extra = {}) {
      const e = { id: uid(), date, category, amount: round2(amount), ...extra };
      this.state.entries.push(e); this.save(); return e;
    },
    removeEntry(id) { this.state.entries = this.state.entries.filter((e) => e.id !== id); this.save(); },
    addIncome(date, amount, note) {
      this.state.incomes.push({ id: uid(), date, amount: round2(amount), note: note || 'Income' }); this.save();
    },
    removeIncome(id) { this.state.incomes = this.state.incomes.filter((e) => e.id !== id); this.save(); },

    entriesOn(date) { return this.state.entries.filter((e) => e.date === date); },
    entriesInMonth(mk) { return this.state.entries.filter((e) => monthKey(e.date) === mk); },
    incomesInMonth(mk) { return this.state.incomes.filter((e) => monthKey(e.date) === mk); },
    savingsInMonth(mk) { return this.state.savings.filter((e) => monthKey(e.date) === mk); },
    savingsBalance() { return round2(sum(this.state.savings, (s) => s.amount)); }
  };

  /* ---------------- demo data ---------------- */
  // Deterministic pseudo-random so the demo always looks the same.
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildDemoState() {
    const s = emptyState();
    s.demo = true;
    const r = rng(20261128);
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    const today = todayISO();
    const thisMk = monthKey(today);
    const lastMk = prevMonthKey(thisMk);
    const shopItems = ['T-shirt', 'Phone case', 'Notebook', 'Sneakers', 'Skincare', 'Headphones', 'Snacks haul'];

    function fillMonth(mk, untilISO, foodBias) {
      const [y, m] = mk.split('-').map(Number);
      const days = daysInMonth(y, m - 1);
      for (let d = 1; d <= days; d++) {
        const iso = `${mk}-${String(d).padStart(2, '0')}`;
        if (iso > untilISO) break;
        if (r() < 0.12 && iso !== today) continue; // some missed days — that's fine
        s.entries.push({ id: uid(), date: iso, category: 'Transport', amount: round2(12 + r() * 18) });
        const meals = 1 + Math.floor(r() * 3);
        for (let i = 0; i < meals; i++) {
          s.entries.push({ id: uid(), date: iso, category: 'Food', amount: round2(25 + r() * 55 * foodBias), tag: r() < 0.22 ? 'others' : 'self' });
        }
        if (r() < 0.22) s.entries.push({ id: uid(), date: iso, category: 'Shopping', amount: round2(60 + r() * 260), title: pick(shopItems) });
        if (r() < 0.15) s.entries.push({ id: uid(), date: iso, category: 'Extra', amount: round2(20 + r() * 90) });
        if (r() < 0.05) s.entries.push({ id: uid(), date: iso, category: 'Gifts', amount: round2(80 + r() * 150) });
        if (r() < 0.04) s.entries.push({ id: uid(), date: iso, category: 'Donate', amount: round2(20 + r() * 50) });
      }
    }
    fillMonth(lastMk, `${lastMk}-31`, 0.9);
    fillMonth(thisMk, today, 1.15);

    s.incomes.push({ id: uid(), date: `${lastMk}-01`, amount: 9000, note: 'Part-time salary' });
    s.incomes.push({ id: uid(), date: `${lastMk}-15`, amount: 600, note: 'Tutoring' });
    s.incomes.push({ id: uid(), date: `${thisMk}-01`, amount: 6200, note: 'Part-time salary' });
    s.incomes.push({ id: uid(), date: `${thisMk}-01` < today ? `${thisMk}-02` : today, amount: 600, note: 'Tutoring' });
    // a small treat today; the jar starts intact so a live demo spend can crack it
    s.entries.push({ id: uid(), date: today, category: 'Shopping', amount: 60, title: 'Movie ticket' });

    // weekly-ish savings with one withdrawal
    [3, 10, 17, 24].forEach((d) => s.savings.push({ id: uid(), date: `${lastMk}-${String(d).padStart(2, '0')}`, amount: 400 }));
    [2, 9, 16].forEach((d) => { const iso = `${thisMk}-${String(d).padStart(2, '0')}`; if (iso <= today) s.savings.push({ id: uid(), date: iso, amount: 400 }); });
    if (`${thisMk}-12` <= today) s.savings.push({ id: uid(), date: `${thisMk}-12`, amount: -250 });
    s.onboarded = true;
    s.goal = 6000;
    s.goalName = 'New laptop';
    s.minMonthlySave = 1200;
    s.goalDate = toISO(new Date(parseISO(today).getFullYear() + 1, 2, 31)); // end of next March

    s.debts.push({ id: uid(), kind: 'owedToMe', name: 'Mia', amount: 300, date: `${lastMk}-20`, due: `${thisMk}-20`, repayments: [{ id: uid(), date: `${thisMk}-05`, amount: 100 }] });
    s.debts.push({ id: uid(), kind: 'owedToMe', name: 'Leo', amount: 120, date: `${thisMk}-08`, due: '', repayments: [] });
    s.debts.push({ id: uid(), kind: 'iOwe', name: 'Jay', amount: 500, date: `${lastMk}-28`, due: addDays(today, 10), repayments: [{ id: uid(), date: `${thisMk}-10`, amount: 200 }] });
    return s;
  }

  /* ---------------- UI helpers ---------------- */
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast'); if (!el) return;
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  const ui = {
    view: 'home',
    entryDate: todayISO(),
    doneSlots: {} // "date|category" -> true (UI only)
  };

  // Other build steps register their renderers here.
  const renderers = {};
  function renderAll() {
    $('#demoBadge').hidden = !Store.state.demo;
    const chip = $('#curChip'); if (chip) chip.textContent = `${currencySymbol(currencyCode())} ${currencyCode()} ▾`;
    Object.values(renderers).forEach((fn) => { try { fn(); } catch (err) { console.error(err); } });
  }

  function showView(name) {
    ui.view = name;
    $$('.view').forEach((v) => { v.hidden = v.dataset.view !== name; });
    $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.nav === name));
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  /* ---------------- HOME ---------------- */
  function dailyQuestion() {
    const d = parseISO(todayISO());
    const dayOfYear = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
    return QUESTIONS[dayOfYear % QUESTIONS.length];
  }
  renderers.home = function () {
    $('#bubbleText').textContent = dailyQuestion();
    const t = todayISO();
    const todaySpent = sum(Store.entriesOn(t), (e) => e.amount);
    const logged = Store.entriesOn(t).length > 0;
    $('#homeCards').innerHTML = `
      <div class="card lav">
        <h2>Today</h2>
        <div class="stats">
          <div class="stat"><div class="label">Spent today</div><div class="value">${money(todaySpent)}</div></div>
          <div class="stat"><div class="label">Saving pot</div><div class="value">${money(Store.savingsBalance())}</div></div>
        </div>
        <p class="small muted" style="margin-top:10px">${logged ? 'Nice — today is logged. Add more any time.' : 'No entry yet today. Missed days are totally fine.'}</p>
      </div>
      <div id="homeExtra"></div>`;
  };

  /* ---------------- ENTRIES: daily slots ---------------- */
  function slotKey(cat) { return ui.entryDate + '|' + cat; }

  function slotBoxHTML(e) {
    let meta = '';
    if (e.category === 'Food' && e.tag) meta = `<span class="tag">${esc(FOOD_TAGS[e.tag] || e.tag)}</span>`;
    if (e.category === 'Shopping' && e.title) meta = `<span class="meta">${esc(e.title)}</span>`;
    return `<div class="slot-box${e.id === ui.lastAddedId ? ' new' : ''}" data-id="${e.id}">
      <div><strong>${money(e.amount)}</strong>${meta ? '<br>' + meta : ''}</div>
      <button class="btn-x" data-action="del-entry" data-id="${e.id}" aria-label="Remove ${money(e.amount)}">×</button>
    </div>`;
  }

  function slotInputHTML(cat) {
    let extra = '';
    if (cat === 'Food') {
      extra = `<select class="input slot-tag" aria-label="Food type">
        <option value="self">${FOOD_TAGS.self}</option>
        <option value="others">${FOOD_TAGS.others}</option>
      </select>`;
    }
    if (cat === 'Shopping') extra = `<input class="input slot-title" type="text" maxlength="40" placeholder="What did you buy?" aria-label="Shopping item" />`;
    return `<div class="slot-input-row">
      ${extra}
      <input class="input slot-amount" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Amount + Enter" aria-label="${cat} amount" />
    </div>`;
  }

  renderers.entries = function () {
    const date = ui.entryDate;
    $('#entryDate').value = date;
    const dayEntries = Store.entriesOn(date);
    $('#entryDayTotal').textContent = `Spent on ${shortDate(date)}: ${money(sum(dayEntries, (e) => e.amount))}`;

    // every income source this month (any date), each removable
    const mk = monthKey(date);
    const incomes = Store.incomesInMonth(mk).slice().sort((a, b) => b.amount - a.amount);
    $('#incomeList').innerHTML = incomes.map((i) =>
      `<li class="chip" title="${esc(shortDate(i.date))}">+${money(i.amount)} · ${esc(i.note)} <button class="btn-x" data-action="del-income" data-id="${i.id}" aria-label="Remove ${esc(i.note)} income">×</button></li>`).join('');
    const total = sum(incomes, (i) => i.amount);
    const monthName = monthLabel(mk).split(' ')[0];
    $('#incomeTotal').innerHTML = incomes.length
      ? `<strong>${monthName} income: ${money(total)}</strong> from ${incomes.length} source${incomes.length === 1 ? '' : 's'}`
      : `No income added for ${monthName} yet. Add each source: parents, allowance, side hustle…`;

    $('#slots').innerHTML = CATEGORIES.map((cat) => {
      const items = dayEntries.filter((e) => e.category === cat);
      const done = !!ui.doneSlots[slotKey(cat)];
      return `<div class="slot ${done ? 'done' : ''}" data-cat="${cat}">
        <div class="slot-head c-${cat}"><h3>${cat}</h3><span class="slot-total">${money(sum(items, (e) => e.amount))}</span></div>
        <div class="slot-boxes">${items.map(slotBoxHTML).join('')}</div>
        ${slotInputHTML(cat)}
        <div class="slot-actions">
          <button class="btn small btn-blue add-more" type="button" data-action="add-more">Add more</button>
          <button class="btn small ${done ? 'btn-peach' : 'btn-mint'}" type="button" data-action="toggle-done">${done ? 'Edit' : 'Done'}</button>
        </div>
      </div>`;
    }).join('');
  };

  function commitSlot(slotEl) {
    const cat = slotEl.dataset.cat;
    const amtEl = $('.slot-amount', slotEl);
    const amount = parseFloat(amtEl.value);
    if (!(amount > 0)) { amtEl.focus(); return false; }
    const extra = {};
    if (cat === 'Food') extra.tag = $('.slot-tag', slotEl).value;
    if (cat === 'Shopping') extra.title = ($('.slot-title', slotEl).value || '').trim() || 'Item';
    ui.lastAddedId = Store.addEntry(ui.entryDate, cat, amount, extra).id;
    renderAll();
    afterSpendHook(cat);
    // keep typing flow: refocus the new empty box in the same column
    const fresh = $(`.slot[data-cat="${cat}"] ${cat === 'Shopping' ? '.slot-title' : '.slot-amount'}`);
    if (fresh) fresh.focus();
    return true;
  }

  // Later steps can hook into a new spend (e.g. jar crack animation).
  let afterSpendHook = function () {};

  function bindEntries() {
    $('#entryDate').addEventListener('change', (e) => { if (e.target.value) { ui.entryDate = e.target.value; renderAll(); } });

    $('#slots').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const slot = e.target.closest('.slot'); if (!slot) return;
      e.preventDefault();
      if (e.target.classList.contains('slot-title')) { $('.slot-amount', slot).focus(); return; }
      commitSlot(slot);
    });

    $('#slots').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]'); if (!btn) return;
      const slot = btn.closest('.slot');
      const action = btn.dataset.action;
      if (action === 'del-entry') { Store.removeEntry(btn.dataset.id); renderAll(); toast('Removed'); }
      if (action === 'add-more') {
        const amt = $('.slot-amount', slot);
        if (amt.value) commitSlot(slot); else ($('.slot-title', slot) || amt).focus();
      }
      if (action === 'toggle-done') {
        const amt = $('.slot-amount', slot);
        if (amt && amt.value) commitSlot(slot);
        const k = slotKey(slot.dataset.cat);
        ui.doneSlots[k] = !ui.doneSlots[k];
        renderAll();
      }
    });

    function addIncome() {
      const a = parseFloat($('#incomeAmount').value);
      if (!(a > 0)) { $('#incomeAmount').focus(); return; }
      Store.addIncome(ui.entryDate, a, ($('#incomeNote').value || '').trim());
      $('#incomeAmount').value = ''; $('#incomeNote').value = '';
      renderAll(); toast('Income added');
    }
    $('#addIncome').addEventListener('click', addIncome);
    [$('#incomeAmount'), $('#incomeNote')].forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addIncome(); } }));
    $('#incomeList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-action="del-income"]'); if (!b) return;
      Store.removeIncome(b.dataset.id); renderAll();
    });
  }

  /* =========================================================
     STEP 2 — calculations: monthly stats + spending pace
     ========================================================= */
  function monthStats(mk) {
    const entries = Store.entriesInMonth(mk);
    const income = round2(sum(Store.incomesInMonth(mk), (i) => i.amount));
    const spent = round2(sum(entries, (e) => e.amount));
    const saved = round2(sum(Store.savingsInMonth(mk).filter((s) => !s.starting), (s) => s.amount)); // net (deposits - withdrawals); starting balance excluded
    const left = round2(income - spent - saved);
    const byCat = {};
    CATEGORIES.forEach((c) => { byCat[c] = round2(sum(entries.filter((e) => e.category === c), (e) => e.amount)); });
    const trackedDays = new Set(entries.map((e) => e.date)).size;
    return { mk, income, spent, saved, left, byCat, trackedDays, count: entries.length };
  }

  function allMonthKeys() {
    const s = Store.state;
    const keys = new Set([monthKey(todayISO())]);
    [...s.entries, ...s.incomes, ...s.savings].forEach((x) => keys.add(monthKey(x.date)));
    return Array.from(keys).sort().reverse();
  }

  // Pace for the current month. `extra` simulates an extra spend today
  // (used by "Can I afford this?") without saving anything.
  function pace(extra = 0) {
    const t = todayISO();
    const d = parseISO(t);
    const mk = monthKey(t);
    const st = monthStats(mk);
    if (extra > 0) { st.spent = round2(st.spent + extra); st.left = round2(st.left - extra); }
    const day = d.getDate();
    const dim = daysInMonth(d.getFullYear(), d.getMonth());
    const todaySpent = round2(sum(Store.entriesOn(t), (e) => e.amount) + extra);
    const avgDaily = round2(st.spent / day);
    const daysLeftInclToday = dim - day + 1;
    // Limit for today and each remaining day: money left at the start of today spread evenly.
    const safeDaily = st.left <= 0 ? 0 : round2((st.left + todaySpent) / daysLeftInclToday);
    const daysAfterToday = dim - day;
    const projectedEnd = round2(st.left - avgDaily * daysAfterToday); // money left on the last day at this pace
    let runOutDate = null;
    if (st.left <= 0) runOutDate = t;
    else if (avgDaily > 0) runOutDate = addDays(t, Math.floor(st.left / avgDaily));
    const monthEnd = `${mk}-${String(dim).padStart(2, '0')}`;

    let level = 'safe';
    if (st.income <= 0 && st.spent <= 0) {
      return { mk, st, day, dim, todaySpent, avgDaily, safeDaily: 0, projectedEnd: 0, runOutDate: null, monthEnd, level: 'safe', noData: true,
        message: 'Add this month\'s income on the Entries page to see your safe daily limit and pace.' };
    }
    if (st.income <= 0) level = 'watch';
    else if (st.left <= 0 || projectedEnd < 0) level = 'danger';
    else if (projectedEnd < Math.max(50, st.income * 0.05) || (safeDaily > 0 && todaySpent > safeDaily)) level = 'watch';

    let message;
    if (st.income <= 0 && st.spent > 0) message = 'No income logged this month yet, so every spend is eating into savings or borrowing. Add your income on the Entries page.';
    else if (level === 'danger') message = `At this pace you may run out of money before ${shortDate(runOutDate || t)}. Be strict on spending, or you may need to borrow.`;
    else if (level === 'watch') message = `You're cutting it close. Try to keep each day under ${money(safeDaily)} to reach ${shortDate(monthEnd)} safely.`;
    else message = `Nice pace! At this rate you'll finish the month with about ${money(projectedEnd)} to spare.`;

    return { mk, st, day, dim, todaySpent, avgDaily, safeDaily, projectedEnd, runOutDate, monthEnd, level, message };
  }

  const LEVEL_LABEL = { safe: 'Safe', watch: 'Watch out', danger: 'Danger' };

  function bars(byCat) {
    const max = Math.max(1, ...Object.values(byCat));
    const total = sum(Object.values(byCat)) || 1;
    return `<div class="bars">${CATEGORIES.map((c) => `
      <div class="bar-row">
        <span class="bar-label">${c}</span>
        <span class="bar-track"><span class="bar-fill c-${c}" style="width:${(byCat[c] / max) * 100}%"></span></span>
        <span class="bar-val">${money(byCat[c])} <span class="muted tiny">${Math.round((byCat[c] / total) * 100)}%</span></span>
      </div>`).join('')}</div>`;
  }

  function monthCardHTML(mk) {
    const st = monthStats(mk);
    return `<div class="card month-card">
      <div class="row-between"><h2>${monthLabel(mk)}</h2><span class="muted small">${st.trackedDays} day${st.trackedDays === 1 ? '' : 's'} tracked</span></div>
      <div class="stats stats-4">
        <div class="stat"><div class="label">Income</div><div class="value">${money(st.income)}</div></div>
        <div class="stat"><div class="label">Spent</div><div class="value">${money(st.spent)}</div></div>
        <div class="stat"><div class="label">Saved</div><div class="value">${money(st.saved)}</div></div>
        <div class="stat"><div class="label">Left over</div><div class="value ${st.left < 0 ? 'neg' : 'pos'}">${money(st.left)}</div></div>
      </div>
      ${st.spent > 0 ? bars(st.byCat) : '<p class="muted small" style="margin-top:10px">No spending logged this month.</p>'}
    </div>`;
  }

  // "Left today" bar on the entry page (only when the entry date is today).
  renderers.leftToday = function () {
    const el = $('#leftToday'); if (!el) return;
    if (ui.entryDate !== todayISO()) { el.hidden = true; return; }
    el.hidden = false;
    const p = pace();
    if (p.noData || p.st.income <= 0) {
      el.className = 'left-today lt-none';
      el.innerHTML = '<span class="lt-dot">💡</span> Add this month\'s income above to see how much you can spend today.';
      return;
    }
    const left = round2(p.safeDaily - p.todaySpent);
    const used = p.safeDaily > 0 ? clamp((p.todaySpent / p.safeDaily) * 100, 0, 100) : 100;
    let cls = 'lt-ok', dot = '🟢', text;
    if (p.safeDaily <= 0) { cls = 'lt-over'; dot = '🔴'; text = 'No money left this month. Every spend now is borrowed.'; }
    else if (left < 0) { cls = 'lt-over'; dot = '🔴'; text = `<strong>${money(-left)} over</strong> today's limit of ${money(p.safeDaily)}`; }
    else {
      if (left < p.safeDaily * 0.2) { cls = 'lt-near'; dot = '🟡'; }
      text = `<strong>${money(left)} left today</strong> (limit ${money(p.safeDaily)})`;
    }
    el.className = 'left-today ' + cls;
    el.innerHTML = `<div><span class="lt-dot">${dot}</span> ${text}</div><div class="lt-bar"><span style="width:${used}%"></span></div>`;
  };

  renderers.months = function () {
    $('#monthCards').innerHTML = `<h2 class="section-title">Monthly slots</h2>` + allMonthKeys().map(monthCardHTML).join('');
  };

  function paceCardHTML(p) {
    return `<div class="card pace-card level-${p.level}">
      <div class="row-between"><h2>Spending pace</h2><span class="level-pill level-${p.level}">${LEVEL_LABEL[p.level]}</span></div>
      <div class="stats">
        <div class="stat"><div class="label">Avg daily spend</div><div class="value">${money(p.avgDaily)}</div></div>
        <div class="stat"><div class="label">Safe daily limit</div><div class="value">${money(p.safeDaily)}</div></div>
        <div class="stat"><div class="label">Spent today</div><div class="value">${money(p.todaySpent)}</div></div>
        <div class="stat"><div class="label">Runs out</div><div class="value">${p.runOutDate ? (p.runOutDate > p.monthEnd ? 'After ' + shortDate(p.monthEnd) : shortDate(p.runOutDate)) : '—'}</div></div>
      </div>
      <p class="pace-msg">${esc(p.message)}</p>
      <p class="tiny muted">Day ${p.day} of ${p.dim} · left this month ${money(p.st.left)}</p>
    </div>`;
  }

  /* =========================================================
     STEP 3 — saving pot + spending jar
     ========================================================= */
  function debtBalance(d) { return round2(d.amount - sum(d.repayments || [], (r) => r.amount)); }
  function iOweTotal() { return round2(sum(Store.state.debts.filter((d) => d.kind === 'iOwe'), (d) => Math.max(0, debtBalance(d)))); }

  // ---- saving pot ----
  function monthsBetween(aISO, bISO) {
    const a = parseISO(aISO), b = parseISO(bISO);
    return (b - a) / (1000 * 60 * 60 * 24 * 30.44);
  }
  function savingStatus() {
    const s = Store.state;
    const balance = Store.savingsBalance();
    const goal = Number(s.goal) || 0;
    const pct = goal > 0 ? clamp((balance / goal) * 100, 0, 100) : 0;
    const needed = Math.max(0, round2(goal - balance));
    const t = todayISO();
    // recent pace: net savings over the last 60 days, per month
    const since = addDays(t, -60);
    const recentPerMonth = round2(sum(s.savings.filter((x) => !x.starting && x.date > since && x.date <= t), (x) => x.amount) / 2);
    let onTrack = null, neededPerMonth = null, eta = null;
    if (goal > 0 && needed === 0) onTrack = true;
    else if (goal > 0) {
      const monthsLeft = s.goalDate ? Math.max(0.5, monthsBetween(t, s.goalDate)) : 6;
      neededPerMonth = Math.ceil(needed / monthsLeft); // whole amount, rounded up
      onTrack = recentPerMonth >= neededPerMonth;
      if (recentPerMonth > 0) eta = addDays(t, Math.ceil((needed / recentPerMonth) * 30.44));
    }
    return { balance, goal, pct, needed, recentPerMonth, onTrack, neededPerMonth, eta };
  }

  // Monthly minimum saving + reality check against the main goal.
  function monthYear(iso) { return parseISO(iso).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }); }
  function monthlyMinStatus() {
    const s = Store.state;
    const min = Number(s.minMonthlySave) || 0;
    const sv = savingStatus();
    const savedThisMonth = round2(sum(Store.savingsInMonth(monthKey(todayISO())).filter((x) => !x.starting), (x) => x.amount));
    const pct = min > 0 ? clamp((savedThisMonth / min) * 100, 0, 100) : 0;
    const done = min > 0 && savedThisMonth >= min;
    let etaAtMin = null, enough = null;
    if (min > 0 && sv.goal > 0 && sv.needed > 0) {
      etaAtMin = addDays(todayISO(), Math.ceil((sv.needed / min) * 30.44));
      enough = sv.neededPerMonth != null && min >= sv.neededPerMonth;
    }
    return { min, savedThisMonth, pct, done, left: round2(Math.max(0, min - savedThisMonth)), etaAtMin, enough, sv };
  }

  function monthlyMinCardHTML() {
    const m = monthlyMinStatus();
    const s = Store.state;
    const sv = m.sv;
    let body = '';
    if (m.min > 0) {
      body += `<div class="row-between small"><span>Saved this month</span><strong>${money(m.savedThisMonth)} / ${money(m.min)}</strong></div>
        <div class="progress progress-mint"><span style="width:${m.pct}%"></span></div>
        <p class="small ${m.done ? 'pos bold' : ''}">${m.done ? 'Monthly minimum done! 🎉 Anything extra is a bonus.' : `${money(m.left)} more to reach this month's minimum.`}</p>`;
      if (sv.goal > 0 && sv.needed > 0) {
        const goalBy = s.goalDate ? `${shortDate(s.goalDate)} ${parseISO(s.goalDate).getFullYear()}` : null;
        body += `<div class="reality ${m.enough ? 'reality-ok' : 'reality-warn'}">
          <strong>Reality check</strong>
          <p class="small">You still need <strong>${money(sv.needed)}</strong> to reach ${money(sv.goal)}${s.goalName ? ' for ' + esc(s.goalName) : ''}.</p>
          ${goalBy ? `<p class="small">To make it by <strong>${goalBy}</strong> you need about <strong>${money(sv.neededPerMonth)}/month</strong>.</p>` : ''}
          <p class="small">Saving just your minimum (${money(m.min)}/month), you'd reach it around <strong>${monthYear(m.etaAtMin)}</strong>.</p>
          <p class="small bold">${m.enough
            ? 'Your minimum alone gets you there in time ✓'
            : goalBy
              ? `In good months (freelance, sales, projects), aim for ${money(sv.neededPerMonth)} to stay on track for ${goalBy}.`
              : 'Set a goal date above to see the monthly amount you need.'}</p>
        </div>`;
      } else if (sv.goal > 0 && sv.needed === 0) {
        body += '<p class="small pos bold">Main goal reached! Your minimum keeps the habit going.</p>';
      }
    } else {
      body = '<p class="small muted">Income changes month to month? Set the least you want to save no matter what. I\'ll track it and do a reality check against your goal.</p>';
      if (sv.goal > 0 && sv.needed > 0 && sv.neededPerMonth != null && s.goalDate) {
        body += `<p class="small">To reach your goal by ${shortDate(s.goalDate)} ${parseISO(s.goalDate).getFullYear()} you'd need about <strong>${money(sv.neededPerMonth)}/month</strong>.</p>`;
      }
    }
    return `<div class="card mint">
      <h3>Minimum I'll save each month</h3>
      <div class="row">
        <input class="input grow" id="minSaveAmount" type="number" inputmode="decimal" min="0" step="1" placeholder="e.g. 2500" value="${m.min || ''}" aria-label="Minimum monthly saving" />
        <button class="btn btn-mint" id="minSaveBtn" type="button">Set</button>
      </div>
      ${body}
    </div>`;
  }

  function potSVG(pct) {
    const bottom = 182, top = 78;
    const levelY = bottom - (bottom - top) * (pct / 100);
    let coins = '';
    let row = 0;
    for (let y = bottom - 4; y >= levelY - 1 && pct > 0; y -= 7, row++) {
      for (let x = 38 + (row % 2) * 10; x <= 165; x += 20) {
        coins += `<ellipse cx="${x}" cy="${y}" rx="11" ry="5" class="coin"/>`;
      }
    }
    return `<svg class="pot-svg" viewBox="0 0 200 200" role="img" aria-label="Saving pot ${Math.round(pct)}% full">
      <defs><clipPath id="potClip"><path d="M52 72 Q28 112 44 158 Q58 186 100 186 Q142 186 156 158 Q172 112 148 72 Z"/></clipPath></defs>
      <ellipse cx="100" cy="190" rx="62" ry="7" fill="rgba(74,63,92,0.12)"/>
      <path d="M52 72 Q28 112 44 158 Q58 186 100 186 Q142 186 156 158 Q172 112 148 72 Z" fill="#f2b48f" stroke="var(--ink)" stroke-width="3"/>
      <g clip-path="url(#potClip)"><rect x="0" y="0" width="200" height="200" fill="#c97f5a" opacity="0.35"/>${coins}</g>
      <path d="M58 96 Q48 120 56 150" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity="0.5"/>
      <path d="M60 128 Q100 138 140 128" stroke="#d98962" stroke-width="3" fill="none" opacity="0.7"/>
      <rect x="40" y="56" width="120" height="22" rx="10" fill="#e8956b" stroke="var(--ink)" stroke-width="3"/>
      <ellipse cx="100" cy="60" rx="50" ry="5" fill="#8a4f35" opacity="0.55"/>
      <g id="coinDropLayer"></g>
    </svg>`;
  }

  function animateCoin(direction) {
    const layer = $('#coinDropLayer'); if (!layer) return;
    const ns = 'http://www.w3.org/2000/svg';
    for (let i = 0; i < 3; i++) {
      const c = document.createElementNS(ns, 'g');
      c.setAttribute('class', direction === 'in' ? 'coin-drop' : 'coin-fly');
      c.style.animationDelay = i * 0.12 + 's';
      c.innerHTML = `<circle cx="${85 + i * 15}" cy="${direction === 'in' ? 20 : 70}" r="10" class="coin-face"/><text x="${85 + i * 15}" y="${direction === 'in' ? 24 : 74}" text-anchor="middle" class="coin-sign">$</text>`;
      layer.appendChild(c);
      setTimeout(() => c.remove(), 1200);
    }
  }

  renderers.saving = function () {
    const st = savingStatus();
    const s = Store.state;
    const recent = s.savings.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8);
    let paceLine = '';
    if (st.goal <= 0) paceLine = '<p class="small muted">Set a goal to see if you are on track.</p>';
    else if (st.needed === 0) paceLine = '<p class="status-pill ok">Goal reached! 🎉</p>';
    else paceLine = `<p class="status-pill ${st.onTrack ? 'ok' : 'behind'}">${st.onTrack ? 'On track' : 'Behind'}</p>
      <p class="small">You need about <strong>${money(st.neededPerMonth)}/month</strong>${s.goalDate ? ' to reach it by ' + shortDate(s.goalDate) + ' ' + parseISO(s.goalDate).getFullYear() : ''}. Recently you saved <strong>${money(st.recentPerMonth)}/month</strong>.${st.eta ? ' At that pace: ' + shortDate(st.eta) + ' ' + parseISO(st.eta).getFullYear() + '.' : ''}</p>`;

    $('#savingView').innerHTML = `
      <div class="card peach center">
        <h2>Saving pot</h2>
        ${s.goalName ? `<p class="bold goal-name">Saving for: ${esc(s.goalName)}</p>` : ''}
        <div class="pot-wrap">${potSVG(st.pct)}</div>
        <div class="stats stats-4">
          <div class="stat"><div class="label">Balance</div><div class="value">${money(st.balance)}</div></div>
          <div class="stat"><div class="label">Goal</div><div class="value">${money(st.goal)}</div></div>
          <div class="stat"><div class="label">Reached</div><div class="value">${Math.round(st.pct)}%</div></div>
          <div class="stat"><div class="label">Still needed</div><div class="value">${money(st.needed)}</div></div>
        </div>
        <div class="progress"><span style="width:${st.pct}%"></span></div>
        ${paceLine}
      </div>
      ${monthlyMinCardHTML()}
      <div class="card">
        <h3>Move coins</h3>
        <div class="row">
          <input class="input grow" id="saveAmount" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Amount" />
          <button class="btn btn-mint" id="depositBtn" type="button">Save in</button>
          <button class="btn btn-rose" id="withdrawBtn" type="button">Take out</button>
        </div>
        <label class="small muted check-row"><input type="checkbox" id="startingBal" /> Money I'd already saved before (doesn't count as this month's saving)</label>
      </div>
      <div class="card">
        <h3>Goal</h3>
        <div class="row">
          <input class="input grow" id="goalName" type="text" maxlength="40" placeholder="Saving for (e.g. laptop)" value="${esc(s.goalName || '')}" aria-label="What you are saving for" />
          <input class="input grow" id="goalAmount" type="number" inputmode="decimal" min="0" step="1" placeholder="Goal amount" value="${st.goal || ''}" />
          <input class="input grow" id="goalDate" type="date" value="${esc(s.goalDate || '')}" aria-label="Goal date" />
          <button class="btn btn-blue" id="goalBtn" type="button">Set goal</button>
        </div>
      </div>
      <div class="card">
        <h3>Recent coins</h3>
        ${recent.length ? `<ul class="plain-list">${recent.map((x) => `<li><span>${shortDate(x.date)}${x.starting ? ' <span class="tag">starting balance</span>' : ''}</span><span class="${x.amount < 0 ? 'neg' : 'pos'} bold">${money(x.amount, { plus: true })}</span><button class="btn-x" data-del-saving="${x.id}" aria-label="Remove">×</button></li>`).join('')}</ul>` : '<p class="muted small">No savings yet. Drop your first coin!</p>'}
      </div>`;
  };

  const MILESTONE_TEXT = {
    25: '🎉 25% of your goal! Great start.',
    50: '🎉 Halfway there! 50% of your goal.',
    75: '🎉 75%! The finish line is in sight.',
    100: '🏆 Goal reached! Your pot is full!'
  };
  function celebrate() {
    const colors = ['var(--lavender-deep)', 'var(--peach-deep)', 'var(--mint-deep)', 'var(--blue-deep)', 'var(--butter-deep)', 'var(--rose-deep)'];
    const box = document.createElement('div');
    box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 36; i++) {
      const s = document.createElement('span');
      s.style.left = Math.random() * 100 + '%';
      s.style.background = colors[i % colors.length];
      s.style.animationDelay = Math.random() * 0.4 + 's';
      s.style.animationDuration = 1.2 + Math.random() * 0.8 + 's';
      s.style.transform = `rotate(${Math.random() * 360}deg)`;
      if (i % 3 === 0) s.style.borderRadius = '50%';
      box.appendChild(s);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 2600);
  }

  function bindSaving() {
    $('#savingView').addEventListener('click', (e) => {
      const t = e.target;
      if (t.id === 'depositBtn' || t.id === 'withdrawBtn') {
        const amt = parseFloat($('#saveAmount').value);
        if (!(amt > 0)) { $('#saveAmount').focus(); return; }
        const out = t.id === 'withdrawBtn';
        if (out && amt > Store.savingsBalance()) { toast('Not enough coins in the pot'); return; }
        const pctBefore = savingStatus().pct;
        const minDoneBefore = monthlyMinStatus().done;
        const starting = !out && $('#startingBal') && $('#startingBal').checked;
        Store.state.savings.push({ id: uid(), date: todayISO(), amount: round2(out ? -amt : amt), ...(starting ? { starting: true } : {}) });
        Store.save(); renderAll();
        requestAnimationFrame(() => animateCoin(out ? 'out' : 'in'));
        const st = savingStatus();
        const milestone = out || st.goal <= 0 ? null : [100, 75, 50, 25].find((m) => pctBefore < m && st.pct >= m);
        const minJustDone = !out && !minDoneBefore && monthlyMinStatus().done;
        if (milestone) {
          setTimeout(() => celebrate(), 500);
          toast(MILESTONE_TEXT[milestone]);
        } else if (minJustDone) {
          setTimeout(() => celebrate(), 500);
          toast(`🎉 Monthly minimum done! ${money(Store.state.minMonthlySave)} saved this month.`);
        } else toast(out ? `Took out ${money(amt)}` : `Saved ${money(amt)}. Clink!`);
      }
      if (t.id === 'minSaveBtn') {
        const v = parseFloat($('#minSaveAmount').value);
        Store.state.minMonthlySave = v > 0 ? round2(v) : 0;
        Store.save(); renderAll();
        toast(v > 0 ? `Minimum set: ${money(v)} every month` : 'Monthly minimum removed');
        return;
      }
      if (t.id === 'goalBtn') {
        const g = parseFloat($('#goalAmount').value);
        if (!(g >= 0)) { $('#goalAmount').focus(); return; }
        Store.state.goal = round2(g); Store.state.goalDate = $('#goalDate').value || ''; Store.state.goalName = ($('#goalName').value || '').trim();
        Store.save(); renderAll(); toast('Goal updated');
      }
      if (t.dataset.delSaving) {
        Store.state.savings = Store.state.savings.filter((x) => x.id !== t.dataset.delSaving);
        Store.save(); renderAll();
      }
    });
    $('#savingView').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.id === 'saveAmount') { e.preventDefault(); $('#depositBtn').click(); }
      if (e.key === 'Enter' && e.target.id === 'minSaveAmount') { e.preventDefault(); $('#minSaveBtn').click(); }
    });
  }

  // ---- spending jar ----
  const JAR_ORDER = ['intact', 'hairline', 'cracked', 'broken'];
  function jarState(p) {
    p = p || pace();
    const owe = iOweTotal();
    if (p.st.income <= 0) {
      return owe > 0
        ? { state: 'broken', reason: `You owe ${money(owe)} and have no income logged this month.` }
        : { state: 'intact', reason: 'Log this month\'s income so the jar knows your daily limit.' };
    }
    if (p.st.left < 0 || (owe > 0 && owe > Math.max(0, p.st.left))) {
      return { state: 'broken', reason: p.st.left < 0 ? 'You spent more than you have this month, so you are in debt.' : `You owe ${money(owe)}, more than you have left this month.` };
    }
    if (p.todaySpent <= 0 || (p.safeDaily > 0 && p.todaySpent <= p.safeDaily)) {
      return { state: 'intact', reason: `Today ${money(p.todaySpent)} of your ${money(p.safeDaily)} limit. Jar is safe!` };
    }
    const ratio = p.safeDaily > 0 ? p.todaySpent / p.safeDaily : 99;
    if (ratio <= 1.25) return { state: 'hairline', reason: `A little over today's limit (${money(p.todaySpent)} / ${money(p.safeDaily)}). A hairline crack appeared.` };
    return { state: 'cracked', reason: `Way over today's limit (${money(p.todaySpent)} / ${money(p.safeDaily)}). The jar is cracking!` };
  }

  function jarSVG(state, fillPct, idSuffix = '') {
    const bodyPath = 'M62 52 Q40 62 40 92 L40 180 Q40 206 70 206 L130 206 Q160 206 160 180 L160 92 Q160 62 138 52 Z';
    const levelY = 204 - 140 * clamp(fillPct, 0, 1);
    const cracks = {
      intact: '',
      hairline: '<path class="crack" d="M120 70 L112 92 L118 104 L108 126"/>',
      cracked: '<path class="crack" d="M120 70 L112 92 L118 104 L106 130 L114 150"/><path class="crack" d="M58 110 L72 120 L66 138 L80 150 L74 170"/><path class="crack thin" d="M112 92 L126 100"/><path class="crack thin" d="M66 138 L52 146"/>',
      broken: ''
    };
    if (state === 'broken') {
      return `<svg class="jar-svg broken" viewBox="0 0 200 230" role="img" aria-label="Spending jar: broken">
        <ellipse cx="100" cy="216" rx="80" ry="8" fill="rgba(74,63,92,0.12)"/>
        <g class="shard-l"><path d="M62 52 Q40 62 40 92 L40 180 Q40 206 70 206 L96 206 L88 170 L102 140 L90 110 L104 80 L96 52 Z" fill="#e6f2ff" stroke="var(--ink)" stroke-width="3"/></g>
        <g class="shard-r"><path d="M104 52 L112 80 L98 110 L110 140 L96 170 L104 206 L130 206 Q160 206 160 180 L160 92 Q160 62 138 52 Z" fill="#e6f2ff" stroke="var(--ink)" stroke-width="3"/></g>
        <polygon points="20,212 32,200 38,214" fill="#e6f2ff" stroke="var(--ink)" stroke-width="2"/>
        <polygon points="168,214 178,198 186,212" fill="#e6f2ff" stroke="var(--ink)" stroke-width="2"/>
        <circle cx="30" cy="222" r="7" class="coin-face"/><circle cx="175" cy="223" r="6" class="coin-face"/>
        <rect x="60" y="14" width="80" height="18" rx="6" fill="var(--lavender)" stroke="var(--ink)" stroke-width="3" transform="rotate(-18 100 23)"/>
      </svg>`;
    }
    let coins = '';
    for (let y = 200, r = 0; y >= levelY && fillPct > 0; y -= 8, r++) {
      for (let x = 46 + (r % 2) * 9; x <= 156; x += 18) coins += `<ellipse cx="${x}" cy="${y}" rx="10" ry="5" class="coin"/>`;
    }
    return `<svg class="jar-svg ${state}" viewBox="0 0 200 230" role="img" aria-label="Spending jar: ${state}">
      <defs><clipPath id="jarClip${idSuffix}"><path d="${bodyPath}"/></clipPath></defs>
      <ellipse cx="100" cy="214" rx="70" ry="7" fill="rgba(74,63,92,0.12)"/>
      <path d="${bodyPath}" fill="#e6f2ff" stroke="var(--ink)" stroke-width="3"/>
      <g clip-path="url(#jarClip${idSuffix})">${coins}</g>
      <path d="M54 96 L54 176" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity="0.8"/>
      <g class="cracks">${cracks[state]}</g>
      <rect x="66" y="34" width="68" height="20" rx="5" fill="var(--blue)" stroke="var(--ink)" stroke-width="3"/>
      <rect x="58" y="16" width="84" height="20" rx="7" fill="var(--lavender)" stroke="var(--ink)" stroke-width="3"/>
    </svg>`;
  }

  let lastJarState = null;
  function jarCardHTML(p) {
    const j = jarState(p);
    const fill = p.st.income > 0 ? clamp(p.st.left / p.st.income, 0, 1) : 0;
    const label = { intact: 'Intact', hairline: 'Hairline crack', cracked: 'Cracked', broken: 'Broken' }[j.state];
    return { j, html: `<div class="card blue center jar-card">
      <div class="row-between"><h2>Spending jar</h2><span class="jar-pill jar-${j.state}">${label}</span></div>
      <div class="jar-wrap" id="jarWrap">${jarSVG(j.state, fill)}</div>
      <p class="bold">${esc(j.reason)}</p>
      <div class="jar-legend tiny muted">${JAR_ORDER.map((s) => `<span class="${s === j.state ? 'on' : ''}">${s}</span>`).join(' → ')}</div>
    </div>` };
  }

  /* ---- "Can I afford this?" — simulate a purchase, save nothing ---- */
  const JAR_LABEL = { intact: 'Intact', hairline: 'Hairline crack', cracked: 'Cracked', broken: 'Broken' };
  function jarFill(p) { return p.st.income > 0 ? clamp(p.st.left / p.st.income, 0, 1) : 0; }
  function runOutText(p) {
    if (!p.runOutDate) return '—';
    return p.runOutDate > p.monthEnd ? 'after ' + shortDate(p.monthEnd) : shortDate(p.runOutDate);
  }

  function affordResultHTML(price) {
    if (!(price > 0)) return '';
    const now = pace(), after = pace(price);
    if (now.noData || now.st.income <= 0) return '<p class="small">Add this month\'s income on the Entries page first, so I know what you can afford.</p>';
    const jNow = jarState(now), jAfter = jarState(after);
    const LEVELS = ['safe', 'watch', 'danger'];
    let verdict;
    if (jAfter.state === 'broken' || after.level === 'danger') verdict = { cls: 'skip', icon: '🛑', title: 'Skip it', note: after.st.left < 0 ? `You'd be ${money(-after.st.left)} in the red this month.` : 'You would likely run out before the month ends.' };
    else if (jAfter.state !== 'intact' || LEVELS.indexOf(after.level) > LEVELS.indexOf(now.level)) verdict = { cls: 'think', icon: '🤔', title: 'Think twice', note: jAfter.state !== 'intact' ? 'It pushes you over today\'s limit and squeezes the rest of your month.' : 'It fits today, but makes the rest of your month tight.' };
    else verdict = { cls: 'go', icon: '✅', title: 'Go for it', note: now.level === 'watch' ? 'It fits today\'s limit, but your month is tight, so keep it to this.' : 'This fits inside today\'s limit.' };

    const leftToday = round2(now.safeDaily - now.todaySpent - price);
    const todayLine = leftToday >= 0 ? `You'd still have <strong>${money(leftToday)}</strong> left today.` : `You'd be <strong>${money(-leftToday)} over</strong> today's limit of ${money(now.safeDaily)}.`;
    const newDaily = round2(Math.max(0, after.st.left) / Math.max(1, after.dim - after.day));

    return `<div class="verdict verdict-${verdict.cls}"><span class="verdict-icon">${verdict.icon}</span><div><strong>${verdict.title}</strong><br><span class="small">${verdict.note}</span></div></div>
      <div class="afford-jars">
        <div><div class="mini-jar">${jarSVG(jNow.state, jarFill(now), '-now')}</div><span class="tiny bold">Now: ${JAR_LABEL[jNow.state]}</span></div>
        <span class="afford-arrow">→</span>
        <div><div class="mini-jar">${jarSVG(jAfter.state, jarFill(after), '-after')}</div><span class="tiny bold">After: ${JAR_LABEL[jAfter.state]}</span></div>
      </div>
      <ul class="afford-list small">
        <li>${todayLine}</li>
        <li>Left this month: ${money(now.st.left)} → <strong class="${after.st.left < 0 ? 'neg' : ''}">${money(after.st.left)}</strong></li>
        <li>Money runs out: ${runOutText(now)} → <strong>${runOutText(after)}</strong></li>
        ${after.dim > after.day ? `<li>Daily budget for the rest of the month: <strong>${money(newDaily)}</strong></li>` : ''}
      </ul>`;
  }

  function affordCardHTML() {
    return `<div class="card peach afford-card">
      <h2>Can I afford this?</h2>
      <p class="small muted">Type a price <em>before</em> you buy. Nothing is saved.</p>
      <div class="row">
        <input class="input grow" id="affordAmount" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Price" value="${esc(ui.affordValue || '')}" aria-label="Price to check" />
        <button class="btn btn-blue" id="affordClear" type="button">Clear</button>
      </div>
      <div id="affordResult" class="afford-result">${affordResultHTML(parseFloat(ui.affordValue))}</div>
    </div>`;
  }

  function bindSpending() {
    const root = $('#spendingView');
    root.addEventListener('input', (e) => {
      if (e.target.id !== 'affordAmount') return;
      ui.affordValue = e.target.value;
      $('#affordResult').innerHTML = affordResultHTML(parseFloat(e.target.value));
    });
    root.addEventListener('click', (e) => {
      if (e.target.id !== 'affordClear') return;
      ui.affordValue = '';
      $('#affordAmount').value = ''; $('#affordResult').innerHTML = ''; $('#affordAmount').focus();
    });
  }

  renderers.spending = function () {
    const p = pace();
    const jar = jarCardHTML(p);
    $('#spendingView').innerHTML = jar.html + affordCardHTML() + paceCardHTML(p);
    // animate only when the jar gets worse
    if (lastJarState && JAR_ORDER.indexOf(jar.j.state) > JAR_ORDER.indexOf(lastJarState)) {
      const w = $('#jarWrap'); if (w) w.classList.add('jar-hit');
      jarWorsenedTo = jar.j.state;
    }
    lastJarState = jar.j.state;
  };

  // Full-screen crack flash when a spend makes the jar worse.
  let jarWorsenedTo = null;
  function screenCrack() {
    const el = document.createElement('div');
    el.className = 'screen-crack';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none">
      <path d="M62 0 L55 18 L63 30 L50 47 L58 60 L45 78 L52 100"/>
      <path d="M55 18 L40 24"/><path d="M50 47 L68 52"/><path d="M45 78 L30 84"/></svg>`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1400);
  }
  afterSpendHook = function () {
    if (!jarWorsenedTo) return;
    const s = jarWorsenedTo; jarWorsenedTo = null;
    screenCrack();
    toast(s === 'broken' ? '💥 The spending jar broke! Check the Spending tab.' : s === 'cracked' ? '⚠️ Over today\'s limit. The jar cracked!' : '⚠️ A hairline crack. You just passed today\'s limit.');
  };

  /* =========================================================
     STEP 4 — debts
     ========================================================= */
  function debtTotals() {
    const ds = Store.state.debts;
    const owedToMe = round2(sum(ds.filter((d) => d.kind === 'owedToMe'), (d) => Math.max(0, debtBalance(d))));
    const iOwe = iOweTotal();
    return { owedToMe, iOwe, net: round2(owedToMe - iOwe) };
  }
  function isOverdue(d) { return d.due && d.due < todayISO() && debtBalance(d) > 0; }

  function debtItemHTML(d) {
    const bal = debtBalance(d);
    const paid = bal <= 0;
    const reps = d.repayments || [];
    return `<li class="debt-item ${paid ? 'paid' : ''}" data-id="${d.id}">
      <div class="row-between">
        <strong class="debt-name">${esc(d.name)}</strong>
        <span>${paid ? '<span class="tag tag-mint">Paid</span>' : isOverdue(d) ? '<span class="tag tag-rose">Overdue</span>' : ''}
          <button class="btn-x" data-debt-action="delete" aria-label="Delete ${esc(d.name)}">×</button></span>
      </div>
      <div class="debt-meta small muted">Original ${money(d.amount)} · ${shortDate(d.date)}${d.due ? ' · due ' + shortDate(d.due) : ''}</div>
      ${reps.length ? `<div class="small">Repaid: ${reps.map((r) => `<span class="chip chip-sm">${money(r.amount)} · ${shortDate(r.date)}</span>`).join(' ')}</div>` : ''}
      <div class="row-between debt-foot">
        <span class="bold">Left: <span class="${paid ? 'pos' : 'neg'}">${money(Math.max(0, bal))}</span></span>
        ${paid ? '' : `<span class="row"><input class="input repay-input" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Repay" aria-label="Repayment for ${esc(d.name)}"/><button class="btn small btn-mint" data-debt-action="repay">Repay</button></span>`}
      </div>
      ${!paid && d.kind === 'owedToMe' ? `<a class="btn small btn-ghost wa-btn" href="${reminderLink(d)}" target="_blank" rel="noopener">💬 Send a friendly reminder on WhatsApp</a>` : ''}
    </li>`;
  }

  // Opens WhatsApp (app or web) with a pre-written, polite message. The user picks the contact and presses send.
  function reminderLink(d) {
    const bal = debtBalance(d);
    const msg = `Hi ${d.name}! 😊 Just a friendly reminder about the ${money(bal)} from ${shortDate(d.date)}` +
      (d.due ? ` (due ${shortDate(d.due)})` : '') + '. Whenever you can, thanks!';
    return 'https://wa.me/?text=' + encodeURIComponent(msg);
  }

  renderers.debts = function () {
    const t = debtTotals();
    const ds = Store.state.debts.slice().sort((a, b) => (debtBalance(b) > 0) - (debtBalance(a) > 0) || (a.date < b.date ? 1 : -1));
    const list = (kind) => {
      const items = ds.filter((d) => d.kind === kind);
      return items.length ? `<ul class="debt-list">${items.map(debtItemHTML).join('')}</ul>` : '<p class="muted small">Nothing here. 🌱</p>';
    };
    $('#debtsView').innerHTML = `
      <div class="card lav">
        <h2>Debts</h2>
        <div class="stats stats-3">
          <div class="stat"><div class="label">Owed to me</div><div class="value pos">${money(t.owedToMe)}</div></div>
          <div class="stat"><div class="label">I owe</div><div class="value neg">${money(t.iOwe)}</div></div>
          <div class="stat"><div class="label">Net</div><div class="value ${t.net < 0 ? 'neg' : 'pos'}">${money(t.net, { plus: true })}</div></div>
        </div>
      </div>
      <div class="card">
        <h3>Add a debt</h3>
        <div class="debt-form">
          <select class="input" id="debtKind" aria-label="Debt type">
            <option value="owedToMe">Someone owes me</option>
            <option value="iOwe">I owe someone</option>
          </select>
          <input class="input" id="debtName" type="text" maxlength="30" placeholder="Name" />
          <input class="input" id="debtAmount" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Amount" />
          <label class="small muted">Date<input class="input" id="debtDate" type="date" value="${todayISO()}" /></label>
          <label class="small muted">Due (optional)<input class="input" id="debtDue" type="date" /></label>
          <button class="btn btn-peach" id="addDebt" type="button">Add debt</button>
        </div>
      </div>
      <div class="card mint"><h3>People owe me</h3>${list('owedToMe')}</div>
      <div class="card peach"><h3>I owe</h3>${list('iOwe')}</div>`;
  };

  function bindDebts() {
    const root = $('#debtsView');
    root.addEventListener('click', (e) => {
      if (e.target.id === 'addDebt') {
        const name = ($('#debtName').value || '').trim();
        const amount = parseFloat($('#debtAmount').value);
        if (!name) { $('#debtName').focus(); return; }
        if (!(amount > 0)) { $('#debtAmount').focus(); return; }
        Store.state.debts.push({ id: uid(), kind: $('#debtKind').value, name, amount: round2(amount), date: $('#debtDate').value || todayISO(), due: $('#debtDue').value || '', repayments: [] });
        Store.save(); renderAll(); toast('Debt added');
        return;
      }
      const btn = e.target.closest('[data-debt-action]'); if (!btn) return;
      const li = btn.closest('.debt-item');
      const d = Store.state.debts.find((x) => x.id === li.dataset.id); if (!d) return;
      if (btn.dataset.debtAction === 'delete') {
        if (!confirm(`Delete the debt with ${d.name}?`)) return;
        Store.state.debts = Store.state.debts.filter((x) => x.id !== d.id);
      }
      if (btn.dataset.debtAction === 'repay') {
        const inp = $('.repay-input', li);
        const amt = parseFloat(inp.value);
        if (!(amt > 0)) { inp.focus(); return; }
        const pay = Math.min(amt, debtBalance(d));
        d.repayments = d.repayments || [];
        d.repayments.push({ id: uid(), date: todayISO(), amount: round2(pay) });
        toast(debtBalance(d) <= 0 ? `${d.name}: all paid off! 🎉` : `Repayment of ${money(pay)} recorded`);
      }
      Store.save(); renderAll();
    });
    root.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      if (e.target.classList.contains('repay-input')) { e.preventDefault(); $('[data-debt-action="repay"]', e.target.closest('.debt-item')).click(); }
      else if (['debtName', 'debtAmount'].includes(e.target.id)) { e.preventDefault(); $('#addDebt').click(); }
    });
  }

  /* =========================================================
     STEP 5 — money score, monthly analysis, tiers
     ========================================================= */
  function dailyTotals(mk) {
    const map = {};
    Store.entriesInMonth(mk).forEach((e) => { map[e.date] = (map[e.date] || 0) + e.amount; });
    return map;
  }

  function moneyScore() {
    const p = pace();
    const st = p.st;
    const t = todayISO();
    const factors = [];
    const add = (points, label) => { points = Math.round(points); if (points !== 0) factors.push({ points, label }); };

    // + saving regularly: weeks (of the last 4) with a deposit
    let weeks = 0;
    for (let w = 0; w < 4; w++) {
      const from = addDays(t, -7 * (w + 1)), to = addDays(t, -7 * w);
      if (Store.state.savings.some((s) => s.amount > 0 && !s.starting && s.date > from && s.date <= to)) weeks++;
    }
    add((weeks / 4) * 25, `Saved in ${weeks} of the last 4 weeks`);
    const mm = monthlyMinStatus();
    if (mm.done) add(10, `Hit your monthly minimum saving (${money(mm.min)})`);

    // budget = income minus savings, spread over the month
    const dailyBudget = st.income > 0 ? (st.income - Math.max(0, st.saved)) / p.dim : 0;
    const days = dailyTotals(p.mk);
    const trackedDates = Object.keys(days);
    if (dailyBudget > 0) {
      const budgetToDate = dailyBudget * p.day;
      if (st.spent <= budgetToDate) add(20, `Under budget so far (${money(st.spent)} of ${money(budgetToDate)})`);
      const overDays = trackedDates.filter((d) => days[d] > dailyBudget).length;
      if (trackedDates.length) add(-(overDays / trackedDates.length) * 20, `${overDays} day${overDays === 1 ? '' : 's'} over the ${money(dailyBudget)} daily budget`);
    }

    // + tracking days
    add((trackedDates.length / p.day) * 25, `Tracked ${trackedDates.length} of ${p.day} days this month`);

    // debts
    const mine = Store.state.debts.filter((d) => d.kind === 'iOwe');
    if (!mine.length) add(15, 'No debts owed');
    else {
      const good = mine.filter((d) => debtBalance(d) <= 0 || (!isOverdue(d) && (d.repayments || []).some((r) => r.date > addDays(t, -31)))).length;
      add((good / mine.length) * 25, `${good} of ${mine.length} debt${mine.length === 1 ? '' : 's'} paid or being repaid on time`);
      const overdue = mine.filter(isOverdue).length;
      if (overdue) add(-Math.min(25, overdue * 10), `${overdue} overdue debt${overdue === 1 ? '' : 's'}`);
      const owe = iOweTotal();
      if (owe > 0) add(-Math.min(15, st.income > 0 ? (owe / st.income) * 50 : 15), `${money(owe)} still unpaid`);
    }

    // − overspending
    if (st.income > 0 && st.spent > st.income) add(-25, 'Spent more than you earned this month');
    else if (p.level === 'danger') add(-12, 'On pace to run out before month end');

    const score = clamp(Math.round(sum(factors, (f) => f.points)), -100, 100);
    factors.sort((a, b) => b.points - a.points);
    return { score, factors };
  }

  const TIERS = [
    { name: 'Seedling', icon: '🌱' },
    { name: 'Sprout', icon: '🌿' },
    { name: 'Steady Builder', icon: '🧱' },
    { name: 'Money Keeper', icon: '🔐' },
    { name: 'Vault Master', icon: '🏦' }
  ];
  function tierRequirements(score) {
    const totalTracked = new Set(Store.state.entries.map((e) => e.date)).size;
    const sv = savingStatus();
    const goalPct = sv.goal > 0 ? sv.pct : 0;
    const noOverdue = !Store.state.debts.some((d) => d.kind === 'iOwe' && isOverdue(d));
    return [
      [], // Seedling — everyone starts here
      [{ ok: score >= 10, text: 'Money score 10+' }, { ok: totalTracked >= 7, text: `Track 7 days (${Math.min(totalTracked, 7)}/7)` }],
      [{ ok: score >= 30, text: 'Money score 30+' }, { ok: goalPct >= 10, text: `Saving pot at 10% of goal (${Math.round(goalPct)}%)` }],
      [{ ok: score >= 50, text: 'Money score 50+' }, { ok: goalPct >= 40, text: `Saving pot at 40% of goal (${Math.round(goalPct)}%)` }, { ok: noOverdue, text: 'No overdue debts' }],
      [{ ok: score >= 75, text: 'Money score 75+' }, { ok: goalPct >= 80, text: `Saving pot at 80% of goal (${Math.round(goalPct)}%)` }, { ok: noOverdue, text: 'No overdue debts' }]
    ];
  }
  function currentTier(score) {
    const reqs = tierRequirements(score);
    let level = 0;
    for (let i = 1; i < TIERS.length; i++) { if (reqs[i].every((r) => r.ok)) level = i; else break; }
    return { level, tier: TIERS[level], next: TIERS[level + 1] || null, nextReqs: reqs[level + 1] || [] };
  }

  function monthlyAnalysis() {
    const t = todayISO();
    const mk = monthKey(t);
    const prev = prevMonthKey(mk);
    const cur = monthStats(mk), last = monthStats(prev);
    const lines = [];
    if (cur.spent <= 0) return { lines: ['No spending logged yet this month. Log a few days to get your analysis.'], tip: 'Start small: just log today\'s food and transport.' };

    // where money went
    const cats = CATEGORIES.map((c) => ({ c, v: cur.byCat[c] })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
    const pct = (v) => Math.round((v / cur.spent) * 100);
    lines.push(`Most of your money went to <strong>${cats[0].c}</strong> (${pct(cats[0].v)}%)${cats[1] ? `, then ${cats[1].c} (${pct(cats[1].v)}%)` : ''}.`);
    const food = Store.entriesInMonth(mk).filter((e) => e.category === 'Food');
    const forOthers = sum(food.filter((e) => e.tag === 'others'), (e) => e.amount);
    if (forOthers > 0) lines.push(`You spent ${money(forOthers)} on food for others and ${money(cur.byCat.Food - forOthers)} on yourself.`);

    // change from last month — compare average per day so a half month is fair
    const day = parseISO(t).getDate();
    const [py, pm] = prev.split('-').map(Number);
    const prevDays = daysInMonth(py, pm - 1);
    let biggest = null;
    if (last.spent > 0) {
      const curAvg = cur.spent / day, lastAvg = last.spent / prevDays;
      const change = Math.round(((curAvg - lastAvg) / lastAvg) * 100);
      lines.push(change === 0 ? 'Your daily spending is about the same as last month.'
        : `You're spending <strong>${Math.abs(change)}% ${change > 0 ? 'more' : 'less'}</strong> per day than in ${monthLabel(prev).split(' ')[0]} (${money(curAvg)} vs ${money(lastAvg)}).`);
      CATEGORIES.forEach((c) => {
        const diff = cur.byCat[c] / day - last.byCat[c] / prevDays;
        if (!biggest || Math.abs(diff) > Math.abs(biggest.diff)) biggest = { c, diff };
      });
      if (biggest && Math.abs(biggest.diff) >= 3) lines.push(`Biggest change: ${biggest.c} is ${biggest.diff > 0 ? 'up' : 'down'} about ${money(Math.abs(biggest.diff))}/day.`);
    } else lines.push('No data for last month yet, so there is nothing to compare.');

    // one tip — first rule that matches
    const owe = Store.state.debts.filter((d) => d.kind === 'iOwe' && isOverdue(d));
    const p = pace();
    let tip;
    if (cur.income <= 0) tip = 'Log your income for this month so pace, jar and score can work properly.';
    else if (cur.left < 0) tip ='You spent more than you earned. Pause non-essential Shopping and Extra until next income.';
    else if (owe.length) tip = `Pay back ${esc(owe[0].name)} first. Clearing overdue debt lifts your score the fastest.`;
    else if (p.level === 'danger') tip = `Keep each remaining day under ${money(p.safeDaily)} to avoid borrowing.`;
    else if (biggest && biggest.diff > 5) tip = `${biggest.c} grew the most. Set yourself a small weekly cap for it.`;
    else if (cur.byCat.Food > 0 && forOthers / cur.byCat.Food > 0.25) tip = 'Over a quarter of your food money goes to others. Generous! Try taking turns paying.';
    else if (cur.spent > 0 && cur.byCat.Shopping / cur.spent > 0.25) tip = 'Shopping is over a quarter of spending. Try a 24-hour wait before buying.';
    else if (cur.income > 0 && cur.saved < cur.income * 0.1) tip = 'Try moving 10% into the saving pot on the day income arrives.';
    else tip = 'Great balance this month! Consider raising your saving goal a little.';
    return { lines, tip };
  }

  renderers.homeExtra = function () {
    const el = $('#homeExtra'); if (!el) return;
    const { score, factors } = moneyScore();
    const tier = currentTier(score);
    const an = monthlyAnalysis();
    const p = pace();
    const markerPct = (score + 100) / 2;
    el.innerHTML = `
      <div class="card">
        <div class="row-between"><h2>Money score</h2><span class="score-num ${score < 0 ? 'neg' : 'pos'}">${score > 0 ? '+' : ''}${score}</span></div>
        <div class="gauge" aria-label="Score ${score} out of -100 to +100"><span class="gauge-marker" style="left:${markerPct}%"></span></div>
        <div class="row-between tiny muted"><span>-100</span><span>0</span><span>+100</span></div>
        <ul class="factor-list">${factors.map((f) => `<li><span class="factor-pts ${f.points > 0 ? 'up' : 'down'}">${f.points > 0 ? '▲ +' : '▼ '}${f.points}</span>${esc(f.label)}</li>`).join('')}</ul>
      </div>
      <div class="card lav">
        <h2>Your tier</h2>
        <div class="tiers">${TIERS.map((t, i) => `<div class="tier ${i === tier.level ? 'current' : i < tier.level ? 'reached' : ''}"><span class="tier-ico">${t.icon}</span><span class="tier-name">${t.name}</span></div>`).join('')}</div>
        <p class="bold" style="margin-top:10px">You are a ${tier.tier.icon} ${tier.tier.name}!</p>
        ${tier.next ? `<p class="small">To reach <strong>${tier.next.name}</strong>:</p>
          <ul class="req-list">${tier.nextReqs.map((r) => `<li class="${r.ok ? 'ok' : ''}">${r.ok ? '✔' : '○'} ${esc(r.text)}</li>`).join('')}</ul>`
          : '<p class="small">Top tier reached. Your wallet is a fortress. 🏰</p>'}
      </div>
      <div class="card mint">
        <div class="row-between"><h2>This month</h2><span class="level-pill level-${p.level}">${LEVEL_LABEL[p.level]}</span></div>
        ${an.lines.map((l) => `<p class="small">${l}</p>`).join('')}
        <p class="tip"><strong>Tip:</strong> ${an.tip}</p>
      </div>`;
  };

  /* ---------------- init ---------------- */
  function init() {
    const had = Store.load();
    if (!had) Store.reset(true); // first visit: seed demo data

    $$('.nav-btn').forEach((b) => b.addEventListener('click', () => showView(b.dataset.nav)));
    $('#dailyBubble').addEventListener('click', () => { ui.entryDate = todayISO(); renderAll(); showView('entries'); });
    $('#clearDemo').addEventListener('click', () => {
      if (!confirm('Clear all data and start fresh? This removes everything stored in this browser.')) return;
      Store.reset(false); ui.doneSlots = {}; ui.affordValue = ''; renderAll(); openOnboarding();
    });
    $('#loadDemo').addEventListener('click', () => {
      if (!confirm('Replace current data with the demo data?')) return;
      Store.reset(true); ui.doneSlots = {}; ui.affordValue = ''; renderAll(); toast('Demo data loaded');
    });
    bindEntries();
    bindSaving();
    bindDebts();
    bindSpending();
    bindFooter();
    bindOnboarding();
    renderAll();
    showView('home');
    if (needsOnboarding()) openOnboarding();
  }

  /* ---------------- footer: currency + backup ---------------- */
  let currencyOptionsCache = null;
  function currencyOptionsHTML() {
    if (currencyOptionsCache) return currencyOptionsCache;
    // Each option: "Bangladesh — Taka (৳ BDT)". Value is "CODE|Country" so the exact country is remembered.
    currencyOptionsCache = Object.entries(CURRENCY_REGIONS).map(([region, list]) => {
      const opts = list.split(';').map((p) => p.split(':'))
        .filter(([, code]) => isValidCurrency(code))
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([country, code]) => `<option value="${code}|${esc(country)}">${esc(country)} — ${esc(currencyName(code))} (${currencySymbol(code) === code ? code : esc(currencySymbol(code)) + ' ' + code})</option>`)
        .join('');
      return `<optgroup label="${region}">${opts}</optgroup>`;
    }).join('');
    return currencyOptionsCache;
  }
  function fillCurrencySelect(sel = $('#currencySelect')) {
    sel.innerHTML = currencyOptionsHTML();
    const code = currencyCode();
    const country = Store.state.currencyCountry || CURRENCY_HOME[code] || '';
    let opt = $$('option', sel).find((o) => o.value === `${code}|${country}`) || $$('option', sel).find((o) => o.value.startsWith(code + '|'));
    if (!opt) { // a saved code we don't list: still show it
      sel.insertAdjacentHTML('afterbegin', `<option value="${esc(code)}|">${esc(currencyName(code))} (${esc(code)})</option>`);
      opt = sel.options[0];
    }
    sel.value = opt.value;
  }
  // Store the picked option ("CODE|Country").
  function applyCurrencyChoice(value) {
    const [code, country] = String(value).split('|');
    Store.state.currency = code;
    Store.state.currencyCountry = country || '';
    return code;
  }

  /* ---------------- first-run setup (3 steps) ---------------- */
  function needsOnboarding() {
    const s = Store.state;
    return !s.onboarded && !s.demo && !s.entries.length && !s.incomes.length && !s.savings.length && !s.debts.length;
  }
  function openOnboarding() { ui.onboardStep = 0; ui.obIncomeRows = null; renderOnboarding(); $('#onboard').hidden = false; document.body.classList.add('modal-open'); }
  function closeOnboarding() {
    Store.state.onboarded = true; Store.save();
    $('#onboard').hidden = true; document.body.classList.remove('modal-open');
    renderAll(); showView('home');
  }

  function renderOnboarding() {
    const step = ui.onboardStep || 0;
    const s = Store.state;
    const dots = [0, 1, 2].map((i) => `<span class="ob-dot ${i === step ? 'on' : i < step ? 'done' : ''}"></span>`).join('');
    const bodies = [
      `<div class="ob-emoji">👛</div>
       <h2 id="onboardTitle">Welcome to Wallet Rescue!</h2>
       <p class="small">How much money do you get this month? Add <strong>each source</strong> separately: parents, allowance, side hustle…</p>
       <label class="ob-label small bold">Currency<select class="input" id="obCurrency" aria-label="Currency"></select></label>
       <div class="ob-incomes" id="obIncomes">${obIncomeRowsHTML()}</div>
       <button class="btn small btn-blue ob-add" type="button" data-ob="add-income">+ Add another source</button>
       <p class="ob-total bold" id="obIncomeTotal">${obIncomeTotalText()}</p>`,
      `<div class="ob-emoji">🏺</div>
       <h2 id="onboardTitle">What are you saving for?</h2>
       <p class="small">Your saving pot fills with coins as you get closer.</p>
       <input class="input" id="obGoalName" type="text" maxlength="40" placeholder="e.g. New laptop, trip, emergency fund" value="${esc(s.goalName || '')}" aria-label="What you are saving for" />
       <div class="ob-row">
         <input class="input" id="obGoal" type="number" inputmode="decimal" min="0" step="1" placeholder="Goal amount" value="${s.goal || ''}" aria-label="Goal amount" />
         <label class="ob-label small muted">By (optional)<input class="input" id="obGoalDate" type="date" value="${esc(s.goalDate || '')}" /></label>
       </div>
       <label class="ob-label small bold">At least I'll save each month (optional)
         <input class="input" id="obMinSave" type="number" inputmode="decimal" min="0" step="1" placeholder="e.g. 2500" value="${s.minMonthlySave || ''}" />
       </label>
       <label class="ob-label small bold">Already saved (optional)
         <input class="input" id="obSaved" type="number" inputmode="decimal" min="0" step="1" placeholder="e.g. 12000" />
       </label>`,
      `<div class="ob-emoji">🧾</div>
       <h2 id="onboardTitle">Log your first spend</h2>
       <p class="small">What did you spend money on today? Missing days later is totally fine.</p>
       <div class="ob-row">
         <select class="input" id="obCat" aria-label="Category">${CATEGORIES.map((c) => `<option>${c}</option>`).join('')}</select>
         <input class="input" id="obSpend" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Amount" aria-label="Amount spent" />
       </div>`
    ];
    $('#onboard').innerHTML = `<div class="ob-card">
      <div class="ob-dots" aria-label="Step ${step + 1} of 3">${dots}</div>
      ${bodies[step]}
      <div class="ob-actions">
        ${step > 0 ? '<button class="btn btn-ghost" type="button" data-ob="back">Back</button>' : '<button class="btn btn-ghost" type="button" data-ob="skip">Skip setup</button>'}
        <button class="btn btn-mint" type="button" data-ob="next">${step < 2 ? 'Next' : 'Finish 🎉'}</button>
      </div>
      ${step > 0 ? '<button class="ob-skip tiny" type="button" data-ob="skip">Skip the rest</button>' : ''}
    </div>`;
    if (step === 0) fillCurrencySelect($('#obCurrency'));
    const first = $('#onboard input, #onboard select'); if (first && step > 0) first.focus();
  }

  // Income rows in setup step 1 (kept in ui so Back/Next doesn't lose them).
  const SOURCE_SUGGESTIONS = ['Parents', 'Monthly allowance', 'Side hustle', 'Selling paintings', 'Freelance project', 'Part-time job', 'Commission', 'Salary', 'Tutoring', 'Scholarship', 'Pocket money', 'Gift'];
  function obIncomeRows() {
    if (!ui.obIncomeRows || !ui.obIncomeRows.length) ui.obIncomeRows = [{ amount: '', note: '' }];
    return ui.obIncomeRows;
  }
  function obIncomeRowsHTML() {
    const rows = obIncomeRows();
    return rows.map((r, i) => `<div class="ob-income-row" data-i="${i}">
        <input class="input ob-inc-note" type="text" list="incomeSources" maxlength="40" placeholder="${esc(SOURCE_SUGGESTIONS[i % SOURCE_SUGGESTIONS.length])}" value="${esc(r.note)}" aria-label="Source ${i + 1}" />
        <input class="input ob-inc-amt" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Amount" value="${esc(r.amount)}" aria-label="Amount from source ${i + 1}" />
        ${rows.length > 1 ? `<button class="btn-x" type="button" data-ob="del-income" data-i="${i}" aria-label="Remove source ${i + 1}">×</button>` : '<span></span>'}
      </div>`).join('');
  }
  function readObIncomeRows() {
    const box = $('#obIncomes'); if (!box) return;
    ui.obIncomeRows = $$('.ob-income-row', box).map((row) => ({ note: $('.ob-inc-note', row).value, amount: $('.ob-inc-amt', row).value }));
  }
  function obIncomeTotalText() {
    const rows = obIncomeRows().filter((r) => parseFloat(r.amount) > 0);
    if (!rows.length) return '';
    return `Total this month: ${money(sum(rows, (r) => parseFloat(r.amount)))} from ${rows.length} source${rows.length === 1 ? '' : 's'}`;
  }

  function saveOnboardingStep() {
    const step = ui.onboardStep || 0;
    const s = Store.state;
    if (step === 0) {
      if ($('#obCurrency').value) applyCurrencyChoice($('#obCurrency').value);
      fillCurrencySelect();
      readObIncomeRows();
      // replace anything added by an earlier pass through this step (Back → Next)
      s.incomes = s.incomes.filter((i) => !i.fromSetup);
      obIncomeRows().forEach((r) => {
        const amt = parseFloat(r.amount);
        if (amt > 0) s.incomes.push({ id: uid(), date: todayISO(), amount: round2(amt), note: (r.note || '').trim() || 'Income', fromSetup: true });
      });
    }
    if (step === 1) {
      const g = parseFloat($('#obGoal').value);
      s.goalName = ($('#obGoalName').value || '').trim();
      if (g > 0) s.goal = round2(g);
      s.goalDate = $('#obGoalDate').value || '';
      const mn = parseFloat($('#obMinSave').value);
      s.minMonthlySave = mn > 0 ? round2(mn) : 0;
      // starting balance (replaced, not duplicated, if the user goes Back and Next)
      s.savings = s.savings.filter((x) => !x.fromSetup);
      const already = parseFloat($('#obSaved').value);
      if (already > 0) s.savings.push({ id: uid(), date: todayISO(), amount: round2(already), fromSetup: true, starting: true });
    }
    if (step === 2) {
      const amt = parseFloat($('#obSpend').value);
      const cat = $('#obCat').value;
      if (amt > 0) s.entries.push({ id: uid(), date: todayISO(), category: cat, amount: round2(amt), ...(cat === 'Food' ? { tag: 'self' } : {}), ...(cat === 'Shopping' ? { title: 'Item' } : {}) });
    }
    Store.save();
  }

  function bindOnboarding() {
    const root = $('#onboard');
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ob]'); if (!b) return;
      if (b.dataset.ob === 'skip') { closeOnboarding(); toast('No problem. You can set things up any time.'); return; }
      if (b.dataset.ob === 'back') { ui.onboardStep = Math.max(0, ui.onboardStep - 1); renderOnboarding(); return; }
      if (b.dataset.ob === 'add-income') {
        readObIncomeRows(); ui.obIncomeRows.push({ amount: '', note: '' });
        $('#obIncomes').innerHTML = obIncomeRowsHTML();
        const notes = $$('.ob-inc-note', root); notes[notes.length - 1].focus();
        return;
      }
      if (b.dataset.ob === 'del-income') {
        readObIncomeRows(); ui.obIncomeRows.splice(Number(b.dataset.i), 1);
        $('#obIncomes').innerHTML = obIncomeRowsHTML(); $('#obIncomeTotal').textContent = obIncomeTotalText();
        return;
      }
      saveOnboardingStep();
      if (ui.onboardStep < 2) { ui.onboardStep++; renderOnboarding(); }
      else { closeOnboarding(); toast('All set! Your wallet is ready. 🎉'); }
    });
    root.addEventListener('input', (e) => {
      if (!e.target.closest('.ob-income-row')) return;
      readObIncomeRows(); $('#obIncomeTotal').textContent = obIncomeTotalText();
    });
    root.addEventListener('keydown', (e) => {
      // In an income row, Enter moves to the amount, then on to the next source row.
      if (e.key === 'Enter' && e.target.classList.contains('ob-inc-note')) { e.preventDefault(); $('.ob-inc-amt', e.target.closest('.ob-income-row')).focus(); return; }
      if (e.key === 'Enter' && e.target.classList.contains('ob-inc-amt')) {
        e.preventDefault();
        const row = e.target.closest('.ob-income-row');
        if (row.nextElementSibling) $('.ob-inc-note', row.nextElementSibling).focus(); else $('[data-ob="add-income"]', root).click();
        return;
      }
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); $('[data-ob="next"]', root).click(); }
      if (e.key === 'Escape') { closeOnboarding(); }
    });
  }

  function bindFooter() {
    fillCurrencySelect();
    // Top-bar chip: jump to the currency picker and open it.
    $('#curChip').addEventListener('click', () => {
      const sel = $('#currencySelect');
      sel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      sel.focus({ preventScroll: true });
      try { if (sel.showPicker) sel.showPicker(); } catch (err) { /* older browsers: focus is enough */ }
    });
    $('#currencySelect').addEventListener('change', (e) => {
      const code = applyCurrencyChoice(e.target.value);
      Store.save(); renderAll();
      toast(`Currency set to ${currencyName(code)} (${currencySymbol(code)} ${code})`);
    });

    $('#exportBackup').addEventListener('click', () => {
      try {
        const blob = new Blob([Store.exportJSON()], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `wallet-rescue-backup-${todayISO()}.json`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        toast('Backup downloaded. Keep it somewhere safe!');
      } catch (err) { toast('Could not create the backup file.'); }
    });
    $('#importBackup').addEventListener('click', () => $('#importFile').click());
    $('#importFile').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          if (!confirm('Replace all current data with this backup?')) return;
          Store.importJSON(String(reader.result));
          ui.doneSlots = {}; fillCurrencySelect(); renderAll(); toast('Backup restored');
        } catch (err) { toast(err.message || 'That file could not be read.'); }
      };
      reader.onerror = () => toast('That file could not be read.');
      reader.readAsText(file);
    });
  }

  // expose for later sections (same file) and debugging
  // exposed for debugging in the browser console
  window.WR = { Store, pace, monthStats, jarState, savingStatus, moneyScore, currentTier, monthlyAnalysis, renderAll, todayISO };

  document.addEventListener('DOMContentLoaded', init);
})();
