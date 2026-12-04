/*
 * Budget-Planer – Rechen- und Datenlogik (ohne Oberfläche).
 * Alle Beträge sind ganze Cent-Werte (Integer), damit keine Rundungsfehler entstehen.
 * Läuft im Browser (window.BudgetCore) und in Node (require) für die automatischen Tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BudgetCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SCHEMA_VERSION = 1;

  // ---------- Hilfsfunktionen ----------
  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function todayISO(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function monthOf(dateISO) { return String(dateISO).slice(0, 7); }
  function currentMonthId(d) { return monthOf(todayISO(d)); }
  function addMonths(monthId, n) {
    let [y, m] = monthId.split('-').map(Number);
    m += n;
    y += Math.floor((m - 1) / 12);
    m = ((m - 1) % 12 + 12) % 12 + 1;
    return y + '-' + pad(m);
  }
  function daysInMonth(monthId) {
    const [y, m] = monthId.split('-').map(Number);
    return new Date(y, m, 0).getDate();
  }
  function isValidDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const [y, m, d] = iso.split('-').map(Number);
    return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y + '-' + pad(m));
  }
  const MONTHS_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  function monthLabel(monthId, short) {
    const [y, m] = monthId.split('-').map(Number);
    const name = MONTHS_DE[m - 1];
    return (short ? name.slice(0, 3) : name) + ' ' + y;
  }
  function formatDate(iso) {
    const [y, m, d] = iso.split('-');
    return d + '.' + m + '.' + y;
  }

  // ---------- Geld ----------
  // Formatiert Cent als deutschen Euro-Betrag: 13550 -> "135,50 €"
  function formatEUR(cents, opts) {
    opts = opts || {};
    cents = Math.round(cents || 0);
    const neg = cents < 0;
    const abs = Math.abs(cents);
    const euros = Math.floor(abs / 100);
    const rest = abs % 100;
    const eStr = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    let sign = neg ? '−' : (opts.plus && cents > 0 ? '+' : '');
    return sign + eStr + ',' + pad(rest) + ' €';
  }
  // Wandelt Eingaben wie "35,50", "35.5", "1.234,56", "12 €" in Cent um. Ungültig -> null
  function parseAmount(input) {
    if (typeof input === 'number') return Number.isFinite(input) ? Math.round(input * 100) : null;
    let s = String(input || '').replace(/[€\s ]/g, '').replace('−', '-');
    if (!s) return null;
    let neg = false;
    if (s[0] === '-') { neg = true; s = s.slice(1); }
    if (s.includes(',')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, '');
    }
    const m = /^(\d+)(?:\.(\d{0,2}))?$/.exec(s);
    if (!m) return null;
    const cents = parseInt(m[1], 10) * 100 + parseInt((m[2] || '').padEnd(2, '0') || '0', 10);
    if (!Number.isSafeInteger(cents)) return null;
    return neg ? -cents : cents;
  }
  function centsToInput(cents) {
    if (!cents) return '';
    return (cents / 100).toFixed(2).replace('.', ',');
  }

  // ---------- Standardkategorien (Zuordnung exakt wie vorgegeben) ----------
  const DEFAULT_CATEGORIES = [
    ['c_gehalt', 'Gehalt', 'income'],
    ['c_sonst_einnahmen', 'Sonstige Einnahmen', 'income'],
    ['c_versicherungen', 'Versicherungen', 'fixed'],
    ['c_handy_tarif', 'Handy-Tarif', 'fixed'],
    ['c_handy_rate', 'Handy-Ratenzahlung', 'fixed'],
    ['c_snapchat', 'Snapchat', 'fixed'],
    ['c_icloud', 'iCloud', 'fixed'],
    ['c_zinsen', 'Zinsen', 'fixed'],
    ['c_sparen', 'Sparen', 'fixed', true],
    ['c_mama', 'Mama Geld geben', 'fixed'],
    ['c_fitness', 'Fitness', 'fixed'],
    ['c_claude', 'Claude', 'fixed'],
    ['c_drogerie', 'Drogerie', 'variable'],
    ['c_freizeit', 'Freizeit', 'variable'],
    ['c_lebensmittel', 'Lebensmittel', 'variable'],
    ['c_draussen_essen', 'Draußen essen', 'variable'],
    ['c_spaeter_bezahlen', 'Später bezahlen', 'variable'],
    ['c_sonstiges', 'Sonstiges', 'variable'],
  ];
  function defaultCategories() {
    return DEFAULT_CATEGORIES.map(([id, name, type, savings], i) => ({
      id, name, type, planned: 0, order: i, archived: false, savings: !!savings,
    }));
  }

  // ---------- Zustand ----------
  function emptyState(now) {
    return {
      meta: {
        schemaVersion: SCHEMA_VERSION,
        createdAt: new Date(now || Date.now()).toISOString(),
        lastBackup: null,
        settings: { theme: 'auto', pinHash: null, pinSalt: null },
      },
      months: {},
      transactions: {},
      recurring: {},
    };
  }
  function sortedMonthIds(state) { return Object.keys(state.months).sort(); }
  function previousExistingMonth(state, monthId) {
    const ids = sortedMonthIds(state).filter((id) => id < monthId);
    return ids.length ? ids[ids.length - 1] : null;
  }
  function nearestMonth(state, monthId) {
    return previousExistingMonth(state, monthId) || sortedMonthIds(state).find((id) => id > monthId) || null;
  }
  function getMonth(state, monthId) { return state.months[monthId] || null; }
  function assertOpen(month) {
    if (!month) throw new Error('Dieser Monat ist noch nicht angelegt.');
    if (month.status === 'closed') throw new Error('Der Monat ' + monthLabel(month.id) + ' ist abgeschlossen. Bitte zuerst wieder öffnen.');
  }
  function cloneCats(cats, keepPlanned) {
    return cats.filter((c) => !c.archived).map((c, i) => ({
      id: c.id, name: c.name, type: c.type, planned: keepPlanned ? c.planned : 0,
      order: i, archived: false, savings: !!c.savings,
    }));
  }

  /**
   * Legt einen Monat an.
   * mode: 'copyPlan' (Planung des Vormonats), 'categories' (nur Kategorien), 'fresh' (Standardkategorien, alles 0)
   * Tatsächliche Werte beginnen immer bei 0 – sie ergeben sich ausschließlich aus Buchungen mit Datum im Monat.
   */
  function createMonth(state, monthId, mode, withCarryover) {
    if (state.months[monthId]) throw new Error('Monat existiert bereits.');
    const srcId = nearestMonth(state, monthId);
    const src = srcId ? state.months[srcId] : null;
    let categories;
    if (!src || mode === 'fresh') categories = defaultCategories();
    else categories = cloneCats(src.categories, mode === 'copyPlan');
    const month = {
      id: monthId, status: 'open', createdAt: new Date().toISOString(), closedAt: null,
      categories, carryover: { enabled: false, amount: 0 }, summary: null,
    };
    state.months[monthId] = month;
    if (withCarryover) setCarryover(state, monthId, true);
    return month;
  }
  function ensureMonth(state, monthId) {
    return state.months[monthId] || createMonth(state, monthId, 'categories', false);
  }

  // Übertrag = tatsächliches Restbudget des direkt vorherigen Kalendermonats
  function carryoverSuggestion(state, monthId) {
    const prev = state.months[addMonths(monthId, -1)];
    if (!prev) return 0;
    return computeMonth(state, prev.id).actualRemaining;
  }
  function setCarryover(state, monthId, enabled, amount) {
    const month = state.months[monthId];
    assertOpen(month);
    month.carryover = {
      enabled: !!enabled,
      amount: enabled ? (Number.isInteger(amount) ? amount : carryoverSuggestion(state, monthId)) : 0,
    };
    return month.carryover;
  }

  // ---------- Kategorien ----------
  function findCat(month, catId) { return month.categories.find((c) => c.id === catId) || null; }
  function laterOpenMonths(state, monthId) {
    return sortedMonthIds(state).filter((id) => id > monthId && state.months[id].status === 'open').map((id) => state.months[id]);
  }
  // Strukturänderungen gelten für den gewählten Monat und alle späteren offenen Monate –
  // abgeschlossene Monate und frühere Monate bleiben unverändert.
  function forMonthAndLater(state, monthId, fn) {
    const month = state.months[monthId];
    assertOpen(month);
    fn(month, true);
    laterOpenMonths(state, monthId).forEach((m) => fn(m, false));
  }
  function addCategory(state, monthId, data) {
    const name = String(data.name || '').trim();
    if (!name) throw new Error('Bitte einen Namen eingeben.');
    if (!['income', 'fixed', 'variable'].includes(data.type)) throw new Error('Ungültiger Typ.');
    const cat = { id: uid('c'), name, type: data.type, planned: 0, order: 0, archived: false, savings: !!data.savings };
    forMonthAndLater(state, monthId, (m, isMain) => {
      const c = Object.assign({}, cat, { planned: isMain ? (data.planned || 0) : 0, order: m.categories.length });
      m.categories.push(c);
    });
    return cat;
  }
  function updateCategory(state, monthId, catId, changes) {
    if (changes.name !== undefined) {
      changes.name = String(changes.name).trim();
      if (!changes.name) throw new Error('Bitte einen Namen eingeben.');
    }
    const month = state.months[monthId];
    assertOpen(month);
    const main = findCat(month, catId);
    if (!main) throw new Error('Kategorie nicht gefunden.');
    if (changes.type && (main.type === 'income') !== (changes.type === 'income')) {
      throw new Error('Einnahme-Kategorien können nicht zu Ausgaben verschoben werden.');
    }
    forMonthAndLater(state, monthId, (m, isMain) => {
      const c = findCat(m, catId);
      if (!c) return;
      ['name', 'type', 'archived', 'savings'].forEach((k) => { if (changes[k] !== undefined) c[k] = changes[k]; });
      if (isMain && changes.planned !== undefined) c.planned = changes.planned;
    });
    return main;
  }
  function setPlanned(state, monthId, catId, cents) {
    if (!Number.isInteger(cents) || cents < 0) throw new Error('Ungültiger Betrag.');
    const month = state.months[monthId];
    assertOpen(month);
    const c = findCat(month, catId);
    if (!c) throw new Error('Kategorie nicht gefunden.');
    c.planned = cents;
  }
  function moveCategory(state, monthId, catId, dir) {
    forMonthAndLater(state, monthId, (m) => {
      const c = findCat(m, catId);
      if (!c) return;
      const sorted = m.categories.slice().sort((a, b) => a.order - b.order);
      sorted.forEach((x, i) => { x.order = i; });
      const group = sorted.filter((x) => x.type === c.type && !x.archived);
      const i = group.indexOf(c);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= group.length) return;
      const tmp = group[i].order; group[i].order = group[j].order; group[j].order = tmp;
    });
  }
  function categoryHasTransactions(state, monthId, catId) {
    return Object.values(state.transactions).some((t) => t.month === monthId && t.categoryId === catId);
  }
  function deleteCategory(state, monthId, catId) {
    if (categoryHasTransactions(state, monthId, catId)) {
      throw new Error('Diese Kategorie enthält Buchungen und kann nicht gelöscht werden. Archiviere sie stattdessen – die Buchungen bleiben erhalten.');
    }
    forMonthAndLater(state, monthId, (m) => {
      if (categoryHasTransactions(state, m.id, catId)) return;
      m.categories = m.categories.filter((c) => c.id !== catId);
    });
  }
  // Stellt sicher, dass eine Kategorie im Monat existiert (z. B. bei Buchungen in einem anderen Monat)
  function ensureCategory(state, monthId, catId) {
    const month = state.months[monthId];
    let c = findCat(month, catId);
    if (c) {
      if (c.archived) c.archived = false;
      return c;
    }
    let template = null;
    const ids = sortedMonthIds(state).reverse();
    for (const id of ids) { template = findCat(state.months[id], catId); if (template) break; }
    if (!template) throw new Error('Kategorie nicht gefunden.');
    c = { id: template.id, name: template.name, type: template.type, planned: 0, order: month.categories.length, archived: false, savings: !!template.savings };
    month.categories.push(c);
    return c;
  }

  // ---------- Buchungen ----------
  function validateTx(state, data) {
    const amount = data.amount;
    if (!Number.isInteger(amount) || amount <= 0) throw new Error('Bitte einen Betrag größer als 0 eingeben.');
    if (!isValidDate(data.date)) throw new Error('Bitte ein gültiges Datum wählen.');
    if (!data.categoryId) throw new Error('Bitte eine Kategorie wählen.');
  }
  function addTransaction(state, data) {
    validateTx(state, data);
    const monthId = monthOf(data.date);
    const month = ensureMonth(state, monthId);
    assertOpen(month);
    const cat = ensureCategory(state, monthId, data.categoryId);
    const tx = {
      id: uid('t'), date: data.date, month: monthId, categoryId: cat.id,
      kind: cat.type === 'income' ? 'income' : 'expense',
      amount: data.amount, note: String(data.note || '').trim(),
      recurringId: data.recurringId || null, createdAt: new Date().toISOString(),
    };
    state.transactions[tx.id] = tx;
    return tx;
  }
  function updateTransaction(state, txId, data) {
    const tx = state.transactions[txId];
    if (!tx) throw new Error('Buchung nicht gefunden.');
    assertOpen(state.months[tx.month]);
    const next = Object.assign({}, tx, data);
    validateTx(state, next);
    const monthId = monthOf(next.date);
    const month = ensureMonth(state, monthId);
    assertOpen(month);
    if (next.recurringId && monthId !== tx.month) {
      const dup = Object.values(state.transactions).find((t) => t.id !== txId && t.recurringId === next.recurringId && t.month === monthId);
      if (dup) throw new Error('Diese wiederkehrende Zahlung ist im Zielmonat bereits gebucht.');
    }
    const cat = ensureCategory(state, monthId, next.categoryId);
    Object.assign(tx, {
      date: next.date, month: monthId, categoryId: cat.id, amount: next.amount,
      note: String(next.note || '').trim(), kind: cat.type === 'income' ? 'income' : 'expense',
    });
    return tx;
  }
  function deleteTransaction(state, txId) {
    const tx = state.transactions[txId];
    if (!tx) return;
    assertOpen(state.months[tx.month]);
    delete state.transactions[txId];
  }
  function monthTransactions(state, monthId) {
    return Object.values(state.transactions).filter((t) => t.month === monthId);
  }
  function categoryName(state, tx) {
    const m = state.months[tx.month];
    const c = m && findCat(m, tx.categoryId);
    if (c) return c.name;
    for (const id of sortedMonthIds(state).reverse()) {
      const cc = findCat(state.months[id], tx.categoryId);
      if (cc) return cc.name;
    }
    return 'Unbekannt';
  }

  // ---------- Berechnungen ----------
  function computeMonth(state, monthId) {
    const month = state.months[monthId];
    const empty = {
      exists: false, rows: [], incomePlanned: 0, incomeActual: 0, fixedPlanned: 0, fixedActual: 0,
      variablePlanned: 0, variableActual: 0, expensePlanned: 0, expenseActual: 0, carryover: 0,
      plannedRemaining: 0, actualRemaining: 0, remainingDiff: 0, savingsGoal: 0, savingsActual: 0,
      openPlanned: 0, openIncome: 0, forecast: 0, overBudget: [], txCount: 0,
    };
    if (!month) return empty;
    const actual = {};
    let txCount = 0;
    for (const t of Object.values(state.transactions)) {
      if (t.month !== monthId) continue;
      actual[t.categoryId] = (actual[t.categoryId] || 0) + t.amount;
      txCount++;
    }
    const r = Object.assign({}, empty, { exists: true, txCount });
    const cats = month.categories.slice().sort((a, b) => a.order - b.order);
    for (const c of cats) {
      const a = actual[c.id] || 0;
      if (c.archived && !a && !c.planned) continue; // archiviert & leer -> ausblenden
      const isIncome = c.type === 'income';
      const diff = isIncome ? a - c.planned : c.planned - a;
      const row = {
        id: c.id, name: c.name, type: c.type, archived: c.archived, savings: !!c.savings,
        planned: c.planned, actual: a, diff,
        remaining: isIncome ? 0 : c.planned - a,
        over: !isIncome && a > c.planned,
        progress: c.planned > 0 ? a / c.planned : (a > 0 ? Infinity : 0),
      };
      r.rows.push(row);
      if (isIncome) {
        r.incomePlanned += c.planned; r.incomeActual += a;
        r.openIncome += Math.max(c.planned - a, 0);
      } else {
        if (c.type === 'fixed') { r.fixedPlanned += c.planned; r.fixedActual += a; }
        else { r.variablePlanned += c.planned; r.variableActual += a; }
        r.openPlanned += Math.max(c.planned - a, 0);
        if (row.over) r.overBudget.push(row);
        if (c.savings) { r.savingsGoal += c.planned; r.savingsActual += a; }
      }
    }
    r.expensePlanned = r.fixedPlanned + r.variablePlanned;
    r.expenseActual = r.fixedActual + r.variableActual;
    r.carryover = month.carryover && month.carryover.enabled ? month.carryover.amount : 0;
    r.plannedRemaining = r.incomePlanned + r.carryover - r.expensePlanned;
    r.actualRemaining = r.incomeActual + r.carryover - r.expenseActual;
    r.remainingDiff = r.actualRemaining - r.plannedRemaining;
    // Prognose: aktueller Stand + noch erwartete geplante Einnahmen − noch offene geplante Ausgaben
    r.forecast = r.actualRemaining + r.openIncome - r.openPlanned;
    return r;
  }
  function sectionTotals(rows, type) {
    const list = rows.filter((x) => x.type === type);
    return {
      planned: list.reduce((s, x) => s + x.planned, 0),
      actual: list.reduce((s, x) => s + x.actual, 0),
      diff: list.reduce((s, x) => s + x.diff, 0),
    };
  }

  // ---------- Monatsabschluss ----------
  function closeMonth(state, monthId) {
    const month = state.months[monthId];
    assertOpen(month);
    const c = computeMonth(state, monthId);
    month.summary = {
      createdAt: new Date().toISOString(),
      incomePlanned: c.incomePlanned, incomeActual: c.incomeActual,
      fixedPlanned: c.fixedPlanned, fixedActual: c.fixedActual,
      variablePlanned: c.variablePlanned, variableActual: c.variableActual,
      expensePlanned: c.expensePlanned, expenseActual: c.expenseActual,
      carryover: c.carryover, savingsGoal: c.savingsGoal, savingsActual: c.savingsActual,
      plannedRemaining: c.plannedRemaining, actualRemaining: c.actualRemaining,
      txCount: c.txCount,
      categories: c.rows.map((x) => ({ id: x.id, name: x.name, type: x.type, planned: x.planned, actual: x.actual, diff: x.diff, over: x.over })),
      overBudget: c.overBudget.map((x) => ({ id: x.id, name: x.name, over: x.actual - x.planned })),
    };
    month.status = 'closed';
    month.closedAt = month.summary.createdAt;
    return month.summary;
  }
  function reopenMonth(state, monthId) {
    const month = state.months[monthId];
    if (!month) throw new Error('Monat nicht gefunden.');
    month.status = 'open';
    month.closedAt = null;
    month.summary = null;
  }
  // Planung des Vormonats in einen bestehenden (offenen) Monat übernehmen – überschreibt nur geplante Beträge
  function copyPlanFromPrevious(state, monthId) {
    const month = state.months[monthId];
    assertOpen(month);
    const prevId = previousExistingMonth(state, monthId);
    if (!prevId) throw new Error('Es gibt keinen früheren Monat.');
    const prev = state.months[prevId];
    prev.categories.filter((c) => !c.archived).forEach((pc) => {
      let c = findCat(month, pc.id);
      if (!c) {
        c = { id: pc.id, name: pc.name, type: pc.type, planned: 0, order: month.categories.length, archived: false, savings: !!pc.savings };
        month.categories.push(c);
      }
      c.planned = pc.planned;
    });
    return prevId;
  }

  // ---------- Wiederkehrende Zahlungen ----------
  function addRecurring(state, data) {
    const r = normalizeRecurring(Object.assign({ id: uid('r'), active: true }, data));
    state.recurring[r.id] = r;
    return r;
  }
  function normalizeRecurring(r) {
    if (!String(r.name || '').trim()) throw new Error('Bitte einen Namen eingeben.');
    if (!Number.isInteger(r.amount) || r.amount <= 0) throw new Error('Bitte einen Betrag größer als 0 eingeben.');
    const day = parseInt(r.dueDay, 10);
    if (!(day >= 1 && day <= 31)) throw new Error('Fälligkeitstag muss zwischen 1 und 31 liegen.');
    if (!r.categoryId) throw new Error('Bitte eine Kategorie wählen.');
    return { id: r.id, name: String(r.name).trim(), categoryId: r.categoryId, amount: r.amount, dueDay: day, active: r.active !== false, note: String(r.note || '') };
  }
  function updateRecurring(state, id, data) {
    const r = state.recurring[id];
    if (!r) throw new Error('Nicht gefunden.');
    state.recurring[id] = normalizeRecurring(Object.assign({}, r, data, { id }));
    return state.recurring[id];
  }
  function deleteRecurring(state, id) { delete state.recurring[id]; }
  function dueDateFor(r, monthId) {
    return monthId + '-' + pad(Math.min(r.dueDay, daysInMonth(monthId)));
  }
  function recurringStatus(state, monthId, today) {
    today = today || todayISO();
    const txs = monthTransactions(state, monthId);
    return Object.values(state.recurring)
      .filter((r) => r.active || txs.some((t) => t.recurringId === r.id))
      .map((r) => {
        const booked = txs.find((t) => t.recurringId === r.id) || null;
        const dueDate = dueDateFor(r, monthId);
        return { recurring: r, dueDate, booked, overdue: !booked && dueDate < today };
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.recurring.name.localeCompare(b.recurring.name));
  }
  // Bucht eine wiederkehrende Zahlung erst nach Bestätigung – höchstens einmal pro Monat
  function confirmRecurring(state, id, monthId, opts) {
    opts = opts || {};
    const r = state.recurring[id];
    if (!r) throw new Error('Nicht gefunden.');
    const already = monthTransactions(state, monthId).find((t) => t.recurringId === id);
    if (already) throw new Error('„' + r.name + '“ ist für ' + monthLabel(monthId) + ' bereits gebucht.');
    let date = opts.date || dueDateFor(r, monthId);
    if (monthOf(date) !== monthId) date = dueDateFor(r, monthId);
    return addTransaction(state, {
      date, categoryId: r.categoryId, amount: opts.amount || r.amount,
      note: r.name + (r.note ? ' – ' + r.note : ''), recurringId: r.id,
    });
  }

  // ---------- Jahresübersicht ----------
  function yearSummary(state, year) {
    const ids = sortedMonthIds(state).filter((id) => id.startsWith(year + '-'));
    const res = {
      year: String(year), months: [], incomeActual: 0, incomePlanned: 0, expenseActual: 0, expensePlanned: 0,
      fixedActual: 0, variableActual: 0, savingsActual: 0, savingsGoal: 0, avgExpense: 0, byCategory: [],
    };
    const cat = new Map();
    for (const id of ids) {
      const c = computeMonth(state, id);
      res.months.push({ id, status: state.months[id].status, c });
      // Überträge werden NICHT als Einnahmen gezählt
      res.incomeActual += c.incomeActual; res.incomePlanned += c.incomePlanned;
      res.expenseActual += c.expenseActual; res.expensePlanned += c.expensePlanned;
      res.fixedActual += c.fixedActual; res.variableActual += c.variableActual;
      res.savingsActual += c.savingsActual; res.savingsGoal += c.savingsGoal;
      for (const row of c.rows) {
        if (row.type === 'income') continue;
        const e = cat.get(row.id) || { id: row.id, name: row.name, type: row.type, planned: 0, actual: 0 };
        e.name = row.name; e.type = row.type; e.planned += row.planned; e.actual += row.actual;
        cat.set(row.id, e);
      }
    }
    res.avgExpense = ids.length ? Math.round(res.expenseActual / ids.length) : 0;
    res.byCategory = Array.from(cat.values()).sort((a, b) => b.actual - a.actual);
    res.balance = res.incomeActual - res.expenseActual;
    return res;
  }

  // ---------- Erststart ----------
  function initState(now) {
    const s = emptyState(now);
    createMonth(s, currentMonthId(now ? new Date(now) : undefined), 'fresh', false);
    return s;
  }

  // ---------- Backup ----------
  function exportBackup(state) {
    return {
      app: 'budget-planer', version: SCHEMA_VERSION, exportedAt: new Date().toISOString(),
      data: {
        meta: state.meta,
        months: Object.values(state.months),
        transactions: Object.values(state.transactions),
        recurring: Object.values(state.recurring),
      },
    };
  }
  function importBackup(obj) {
    if (typeof obj === 'string') obj = JSON.parse(obj);
    if (!obj || obj.app !== 'budget-planer' || !obj.data) throw new Error('Die Datei ist kein gültiges Budget-Planer-Backup.');
    const d = obj.data;
    if (!Array.isArray(d.months) || !Array.isArray(d.transactions) || !Array.isArray(d.recurring)) throw new Error('Das Backup ist unvollständig.');
    const s = emptyState();
    s.meta = Object.assign(s.meta, d.meta || {});
    s.meta.settings = Object.assign({ theme: 'auto', pinHash: null, pinSalt: null }, (d.meta && d.meta.settings) || {});
    for (const m of d.months) {
      if (!/^\d{4}-\d{2}$/.test(m.id) || !Array.isArray(m.categories)) throw new Error('Ungültiger Monat im Backup.');
      s.months[m.id] = m;
    }
    for (const t of d.transactions) {
      if (!t.id || !Number.isInteger(t.amount) || !isValidDate(t.date)) throw new Error('Ungültige Buchung im Backup.');
      t.month = monthOf(t.date);
      s.transactions[t.id] = t;
    }
    for (const r of d.recurring) s.recurring[r.id] = r;
    return s;
  }
  function csvEscape(v) {
    v = String(v == null ? '' : v);
    return /[;"\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function exportCSV(state) {
    const lines = [['Datum', 'Monat', 'Art', 'Kategorie', 'Betrag', 'Beschreibung', 'Wiederkehrend'].join(';')];
    const txs = Object.values(state.transactions).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
    for (const t of txs) {
      const signed = t.kind === 'income' ? t.amount : -t.amount;
      const amt = (signed < 0 ? '-' : '') + (Math.abs(signed) / 100).toFixed(2).replace('.', ',');
      lines.push([formatDate(t.date), t.month, t.kind === 'income' ? 'Einnahme' : 'Ausgabe', categoryName(state, t), amt, t.note, t.recurringId ? 'ja' : ''].map(csvEscape).join(';'));
    }
    return '﻿' + lines.join('\r\n');
  }

  return {
    SCHEMA_VERSION, uid, todayISO, monthOf, currentMonthId, addMonths, daysInMonth, isValidDate, monthLabel, formatDate, MONTHS_DE,
    formatEUR, parseAmount, centsToInput, defaultCategories, emptyState, initState, sortedMonthIds, previousExistingMonth,
    getMonth, createMonth, ensureMonth, carryoverSuggestion, setCarryover, findCat, addCategory, updateCategory, setPlanned,
    moveCategory, deleteCategory, categoryHasTransactions, ensureCategory, addTransaction, updateTransaction, deleteTransaction,
    monthTransactions, categoryName, computeMonth, sectionTotals, closeMonth, reopenMonth, copyPlanFromPrevious,
    addRecurring, updateRecurring, deleteRecurring, recurringStatus, confirmRecurring, dueDateFor, yearSummary,
    exportBackup, importBackup, exportCSV,
  };
});
