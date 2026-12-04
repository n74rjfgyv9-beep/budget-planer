/* Budget-Planer – Oberfläche */
(function () {
  'use strict';
  const C = window.BudgetCore;
  const S = window.BudgetStore;
  const APP_VERSION = '1.0.0';

  let state = null;
  const ui = {
    view: 'home', month: C.currentMonthId(), statsTab: 'month', year: C.currentMonthId().slice(0, 4),
    planEdit: false, lastKind: 'expense', lastCat: { expense: 'c_lebensmittel', income: 'c_gehalt' },
    filters: { q: '', kind: 'all', cat: '', scope: 'month', from: '', to: '' },
    locked: false, hiddenAt: 0,
  };
  const app = document.getElementById('app');

  // ---------- Icons ----------
  const P = {
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18"/><path d="M16 15h2"/><path d="M6 6l9-3 1 3"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v10a1 1 0 001 1h12a1 1 0 001-1V9"/><path d="M10 13h4"/>',
    cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    left: '<path d="M15 18l-6-6 6-6"/>',
    right: '<path d="M9 18l6-6-6-6"/>',
    close: '<path d="M18 6L6 18M6 6l12 12"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    up: '<path d="M18 15l-6-6-6 6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
    repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 013-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 01-3 3H3"/>',
    alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  };
  const icon = (n, cls) => '<svg class="i ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + P[n] + '</svg>';

  // ---------- Helfer ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = (c, o) => '<span class="num">' + C.formatEUR(c, o) + '</span>';
  const signCls = (c) => (c > 0 ? 'pos' : c < 0 ? 'neg' : 'muted');
  const eurSigned = (c) => '<span class="num ' + signCls(c) + '">' + C.formatEUR(c, { plus: true }) + '</span>';
  const TYPE_LABEL = { income: 'Einnahmen', fixed: 'Fixkosten', variable: 'Variable Kosten' };
  const PALETTE = ['#6F8F73', '#C9A66B', '#7FA0B5', '#B98B82', '#A6A16E', '#5E8A8C', '#D4A373', '#9C8AA5', '#8DB08A', '#C4855A', '#7C8C6E', '#B5A28A', '#6D7FA6', '#C7929B', '#94A3A0', '#A88D5F'];
  const month = () => state.months[ui.month] || null;
  const isOpen = () => month() && month().status === 'open';

  function compactEUR(c) {
    const v = c / 100;
    if (Math.abs(v) >= 1000) return (v / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Tsd.';
    return Math.round(v).toLocaleString('de-DE') + ' €';
  }

  // ---------- Speichern ----------
  let saveChain = Promise.resolve();
  function persist() {
    saveChain = saveChain.then(() => S.save(state)).catch((e) => {
      console.error(e);
      toast('Speichern fehlgeschlagen: ' + (e && e.message ? e.message : e), { error: true });
    });
    return saveChain;
  }
  // Führt eine Änderung aus, speichert sofort und aktualisiert alle Ansichten
  function commit(fn, msg, undo) {
    let result;
    try { result = fn(); } catch (e) { toast(e.message, { error: true }); return null; }
    persist();
    render();
    if (msg) toast(msg, undo ? { action: 'Rückgängig', onAction: undo } : {});
    return result === undefined ? true : result;
  }

  // ---------- Toast ----------
  let toastTimer;
  function toast(text, opts) {
    opts = opts || {};
    let wrap = document.querySelector('.toast-wrap');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'toast-wrap'; document.body.appendChild(wrap); }
    wrap.innerHTML = '<div class="toast' + (opts.error ? ' error' : '') + '" role="status"><span>' + esc(text) + '</span>' + (opts.action ? '<button type="button">' + esc(opts.action) + '</button>' : '') + '</div>';
    if (opts.action) wrap.querySelector('button').onclick = () => { wrap.innerHTML = ''; opts.onAction(); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { wrap.innerHTML = ''; }, opts.error ? 5000 : 3800);
  }

  // ---------- Sheets ----------
  let sheetOnClose = null;
  function openSheet(title, body, onMount, onClose) {
    closeSheet(true);
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="grab"></div><div class="sheet-head"><h2>' + esc(title) + '</h2><button class="icon-btn" data-close aria-label="Schließen">' + icon('close') + '</button></div><div class="sheet-body">' + body + '</div></div>';
    ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-close]')) closeSheet(); });
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
    sheetOnClose = onClose || null;
    const sheet = ov.querySelector('.sheet');
    if (onMount) onMount(sheet);
    return sheet;
  }
  function closeSheet(silent) {
    const ov = document.querySelector('.overlay');
    if (ov) ov.remove();
    document.body.style.overflow = '';
    const cb = sheetOnClose; sheetOnClose = null;
    if (cb && !silent) cb();
  }
  function confirmDialog(title, text, okLabel, danger) {
    return new Promise((resolve) => {
      let answered = false;
      openSheet(title, '<p class="muted">' + text + '</p><div class="btn-row" style="margin-top:16px"><button class="btn" data-no>Abbrechen</button><button class="btn ' + (danger ? 'danger solid' : 'primary') + '" data-yes>' + esc(okLabel || 'OK') + '</button></div>', (sh) => {
        sh.querySelector('[data-no]').onclick = () => { answered = true; closeSheet(); resolve(false); };
        sh.querySelector('[data-yes]').onclick = () => { answered = true; closeSheet(); resolve(true); };
      }, () => { if (!answered) resolve(false); });
    });
  }

  // ---------- Theme ----------
  function applyTheme() {
    const t = state.meta.settings.theme;
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
  }

  // ================= RENDER =================
  function render() {
    if (ui.locked) return;
    const scrollY = window.scrollY;
    const prevView = app.dataset.view;
    const m = month();
    const statusChip = !m ? '<span class="chip warn">Nicht angelegt</span>' : m.status === 'closed' ? '<span class="chip closed">' + icon('lock').replace('class="i ', 'style="width:13px;height:13px" class="i ') + ' Abgeschlossen</span>' : (ui.month === C.currentMonthId() ? '<span class="chip">Aktuell</span>' : '<span class="chip">Offen</span>');
    const views = { home: viewHome, budget: viewBudget, tx: viewTx, stats: viewStats, archive: viewArchive, settings: viewSettings };
    const showMonth = ['home', 'budget', 'stats'].includes(ui.view) && !(ui.view === 'stats' && ui.statsTab === 'year');
    const top = showMonth
      ? '<header class="top"><div class="month-switch"><button class="icon-btn" data-act="month-prev" aria-label="Vorheriger Monat">' + icon('left') + '</button><button class="label" data-act="month-pick" aria-label="Monat wählen">' + C.monthLabel(ui.month) + '</button><button class="icon-btn" data-act="month-next" aria-label="Nächster Monat">' + icon('right') + '</button></div>' + statusChip + '</header>'
      : '<header class="top"><div style="font-weight:650;font-size:18px;padding:10px 4px;min-height:44px">' + ({ tx: 'Buchungen', archive: 'Monatsarchiv', settings: 'Einstellungen', stats: 'Jahresübersicht' }[ui.view]) + '</div></header>';
    const navItems = [
      ['home', 'home', 'Übersicht', 'Übersicht'], ['budget', 'wallet', 'Budget', 'Budget'], ['tx', 'list', 'Buchungen', 'Buchung.'],
      ['stats', 'chart', 'Statistik', 'Statistik'], ['archive', 'archive', 'Archiv', 'Archiv'], ['settings', 'cog', 'Einstellungen', 'Einstell.'],
    ];
    app.dataset.view = ui.view;
    app.innerHTML = top + '<main>' + views[ui.view]() + '</main>' +
      '<button class="fab" data-act="quick-add" aria-label="Ausgabe erfassen">' + icon('plus') + '</button>' +
      '<nav class="nav" aria-label="Hauptnavigation">' + navItems.map(([v, ic, l, sh]) => '<button data-nav="' + v + '" class="' + (ui.view === v ? 'on' : '') + '"' + (ui.view === v ? ' aria-current="page"' : '') + '>' + icon(ic) + '<span class="long">' + l + '</span><span class="short">' + sh + '</span></button>').join('') + '</nav>';
    if (prevView === ui.view) window.scrollTo(0, scrollY);
    afterRender();
  }

  function afterRender() {
    // Suchfeld behält Fokus beim Tippen
    const q = app.querySelector('#tx-search');
    if (q && ui._searchFocus) { q.focus(); const v = q.value; q.setSelectionRange(v.length, v.length); }
  }

  function monthMissingCard() {
    const prev = C.previousExistingMonth(state, ui.month);
    return '<div class="card empty"><div style="font-size:17px;font-weight:650;color:var(--text)">' + C.monthLabel(ui.month) + ' ist noch nicht angelegt</div><p>Lege den Monat an, um ihn zu planen. ' + (prev ? 'Du kannst die Planung aus ' + C.monthLabel(prev) + ' übernehmen.' : '') + '</p><button class="btn primary" data-act="create-month" data-month="' + ui.month + '">' + icon('plus') + ' Monat anlegen</button></div>';
  }

  // ---------- Übersicht ----------
  function viewHome() {
    const m = month();
    let h = banners();
    if (!m) return h + monthMissingCard();
    const c = C.computeMonth(state, ui.month);
    h += '<div class="card hero"><div class="k">Verfügbares Restbudget</div><div class="big num ' + (c.actualRemaining < 0 ? 'neg' : '') + '" data-testid="available">' + C.formatEUR(c.actualRemaining) + '</div>' +
      '<div class="sub"><span>Prognose Monatsende: <b class="num ' + (c.forecast < 0 ? 'neg' : '') + '" data-testid="forecast">' + C.formatEUR(c.forecast) + '</b></span><span>Noch offen geplant: <b class="num">' + C.formatEUR(c.openPlanned) + '</b></span></div></div>';
    const kpi = (k, v, s, cls, tid) => '<div class="kpi ' + (cls || '') + '"' + (tid ? ' data-testid="' + tid + '"' : '') + '><div class="k">' + k + '</div><div class="v">' + v + '</div>' + (s ? '<div class="s">' + s + '</div>' : '') + '</div>';
    const savePct = c.savingsGoal > 0 ? Math.min(100, Math.round(c.savingsActual / c.savingsGoal * 100)) : 0;
    h += '<div class="kpis">' +
      kpi('Geplante Gesamteinnahmen', eur(c.incomePlanned), '', '', 'k-inc-plan') +
      kpi('Tatsächliche Gesamteinnahmen', eur(c.incomeActual), '', '', 'k-inc-act') +
      kpi('Geplante Gesamtausgaben', eur(c.expensePlanned), '', '', 'k-exp-plan') +
      kpi('Tatsächliche Gesamtausgaben', eur(c.expenseActual), '', '', 'k-exp-act') +
      kpi('Gesamte Fixkosten', eur(c.fixedActual), 'geplant ' + C.formatEUR(c.fixedPlanned), '', 'k-fixed') +
      kpi('Gesamte variable Kosten', eur(c.variableActual), 'geplant ' + C.formatEUR(c.variablePlanned), '', 'k-var') +
      kpi('Geplantes Restbudget', eur(c.plannedRemaining), '', '', 'k-rest-plan') +
      kpi('Differenz Rest (Ist − Plan)', eurSigned(c.remainingDiff), '', '', 'k-rest-diff') +
      kpi('Monatliches Sparziel', eur(c.savingsGoal), '', '', 'k-save-goal') +
      kpi('Tatsächlich gespart', eur(c.savingsActual), c.savingsGoal ? savePct + ' % vom Ziel' : 'Kategorie „Sparen“', '', 'k-save-act') +
      (c.carryover ? kpi('Übertrag aus Vormonat', eurSigned(c.carryover), 'separat ausgewiesen', 'wide') : '') +
      '</div>';
    if (c.savingsGoal) h += '<div class="bar" style="margin:4px 4px 0"><i style="width:' + savePct + '%"></i></div>';

    // Wiederkehrende Zahlungen
    const rec = C.recurringStatus(state, ui.month);
    if (rec.length) {
      const open = rec.filter((x) => !x.booked);
      h += '<h2>Wiederkehrende Zahlungen <span class="chip ' + (open.some((x) => x.overdue) ? 'warn' : '') + '">' + (rec.length - open.length) + '/' + rec.length + ' bezahlt</span></h2>';
      h += '<div class="card list">' + rec.map(recurringRow).join('') + '</div>';
    }
    // Überschreitungen
    if (c.overBudget.length) {
      h += '<h2>Budget überschritten</h2><div class="card list">' + c.overBudget.map((r) => '<button class="li" data-act="cat-detail" data-id="' + r.id + '"><span class="dot" style="background:var(--neg-soft);color:var(--neg)">' + icon('alert') + '</span><div class="main"><div class="t">' + esc(r.name) + '</div><div class="d">' + C.formatEUR(r.actual) + ' von ' + C.formatEUR(r.planned) + '</div></div><span class="amt num neg">' + C.formatEUR(r.diff) + '</span></button>').join('') + '</div>';
    }
    // Letzte Buchungen
    const last = C.monthTransactions(state, ui.month).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
    h += '<h2>Letzte Buchungen <button class="link" data-nav="tx">Alle</button></h2>';
    h += last.length ? '<div class="card list">' + last.map(txRow).join('') + '</div>' : '<div class="card empty">Noch keine Buchungen in diesem Monat.<br>Tippe auf <b>+</b>, um eine Ausgabe zu erfassen.</div>';
    return h;
  }

  function banners() {
    let h = '';
    if (window.__PREVIEW__) h += '<div class="banner">' + icon('info') + '<div class="main"><b>Vorschau.</b> Hier funktionieren Installation, Offline-Modus und Datei-Download (Backup/CSV) nicht. Für den Alltag die installierbare Version nutzen.</div></div>';
    if (!S.persistent) h += '<div class="banner neg">' + icon('alert') + '<div class="main"><b>Daten werden nicht dauerhaft gespeichert.</b> Diese Umgebung erlaubt keinen lokalen Speicher (z. B. Vorschau oder privates Surfen). Nutze die installierte Version.</div></div>';
    const txCount = Object.keys(state.transactions).length;
    const last = state.meta.lastBackup ? new Date(state.meta.lastBackup) : null;
    const days = last ? Math.floor((Date.now() - last) / 864e5) : null;
    if (S.persistent && txCount >= 5 && (days === null || days >= 30)) {
      h += '<div class="banner warn">' + icon('info') + '<div class="main">' + (days === null ? 'Du hast noch kein Backup erstellt.' : 'Dein letztes Backup ist ' + days + ' Tage alt.') + ' <button class="link" style="padding:0;min-height:0" data-act="backup">Jetzt sichern</button></div></div>';
    }
    return h;
  }

  function recurringRow(x) {
    const r = x.recurring;
    const cat = C.categoryName(state, { month: ui.month, categoryId: r.categoryId });
    const status = x.booked ? '<span class="chip">' + icon('check').replace('class="i ', 'style="width:13px;height:13px" class="i ') + ' bezahlt</span>'
      : (isOpen() ? '<button class="btn small primary" data-act="rec-confirm" data-id="' + r.id + '">Buchen</button>' : '<span class="chip closed">offen</span>');
    return '<div class="li"><span class="dot">' + icon('repeat') + '</span><div class="main"><div class="t">' + esc(r.name) + '</div><div class="d">' + (x.booked ? 'gebucht am ' + C.formatDate(x.booked.date) : (x.overdue ? '<span class="neg">fällig seit ' : 'fällig am ') + C.formatDate(x.dueDate) + (x.overdue ? '</span>' : '')) + ' · ' + esc(cat) + '</div></div><div style="text-align:right"><div class="amt num">' + C.formatEUR(x.booked ? x.booked.amount : r.amount) + '</div></div>' + status + '</div>';
  }

  function txRow(t) {
    const name = C.categoryName(state, t);
    const inc = t.kind === 'income';
    return '<button class="li" data-act="tx-edit" data-id="' + t.id + '"><span class="dot ' + (inc ? 'inc' : '') + '">' + esc(name.slice(0, 1).toUpperCase()) + '</span><div class="main"><div class="t">' + esc(t.note || name) + '</div><div class="d">' + C.formatDate(t.date) + ' · ' + esc(name) + (t.recurringId ? ' · wiederkehrend' : '') + '</div></div><span class="amt num ' + (inc ? 'pos' : '') + '">' + (inc ? '+' : '−') + C.formatEUR(t.amount) + '</span></button>';
  }

  // ---------- Budget ----------
  function viewBudget() {
    const m = month();
    if (!m) return monthMissingCard();
    const c = C.computeMonth(state, ui.month);
    const open = m.status === 'open';
    let h = '';
    if (!open) {
      h += '<div class="banner">' + icon('lock') + '<div class="main"><b>Monat abgeschlossen.</b> Er ist vor versehentlichen Änderungen geschützt.<br><button class="link" style="padding:0" data-act="reopen">Zum Korrigieren wieder öffnen</button></div></div>';
    }
    if (open) {
      h += '<div class="btn-row" style="margin-bottom:12px"><button class="btn small ' + (ui.planEdit ? 'primary' : '') + '" data-act="plan-edit">' + (ui.planEdit ? icon('check') + ' Planung fertig' : 'Planung bearbeiten') + '</button><button class="btn small" data-act="cats">Kategorien verwalten</button></div>';
      if (ui.planEdit) h += '<div class="banner">' + icon('info') + '<div class="main">Trage die geplanten Beträge ein. Jede Eingabe wird sofort gespeichert. Tatsächliche Buchungen ändern die Planung nie.' + (C.previousExistingMonth(state, ui.month) ? ' <button class="link" style="padding:0;min-height:0" data-act="copy-plan">Planung aus Vormonat übernehmen</button>' : '') + '</div></div>';
    }
    h += budgetSection(c, 'income');
    h += budgetSection(c, 'fixed');
    h += budgetSection(c, 'variable');

    // Gesamt
    h += '<div class="card"><h3>Monatsbilanz</h3>' +
      kv('Geplante Einnahmen', eur(c.incomePlanned)) + kv('Tatsächliche Einnahmen', eur(c.incomeActual)) +
      kv('Geplante Ausgaben', eur(c.expensePlanned)) + kv('Tatsächliche Ausgaben', eur(c.expenseActual)) +
      (c.carryover ? kv('Übertrag aus Vormonat', eurSigned(c.carryover)) : '') +
      kv('Geplantes Restbudget', eur(c.plannedRemaining)) + kv('<b>Verfügbares Restbudget</b>', '<b>' + eur(c.actualRemaining) + '</b>') +
      kv('Prognose Monatsende', eur(c.forecast)) + '</div>';

    // Übertrag
    const prevId = C.addMonths(ui.month, -1);
    if (state.months[prevId]) {
      const sug = C.carryoverSuggestion(state, ui.month);
      h += '<div class="card"><div class="toggle"><div><b>Übertrag aus ' + C.monthLabel(prevId) + '</b><div class="small muted">' + (m.carryover.enabled ? 'Übernommen: ' + C.formatEUR(m.carryover.amount) + (m.carryover.amount !== sug ? ' · aktuell wären es ' + C.formatEUR(sug) : '') : 'Restbudget des Vormonats: ' + C.formatEUR(sug)) + '</div></div><label class="switch"><input type="checkbox" data-act="carry-toggle" ' + (m.carryover.enabled ? 'checked' : '') + (open ? '' : ' disabled') + ' aria-label="Übertrag aktivieren"><i></i></label></div>' +
        (m.carryover.enabled && m.carryover.amount !== sug && open ? '<button class="btn small" data-act="carry-refresh">Übertrag aktualisieren</button>' : '') + '</div>';
    }

    // Wiederkehrend
    h += '<h2>Wiederkehrende Zahlungen <button class="link" data-act="rec-manage">Verwalten</button></h2>';
    const rec = C.recurringStatus(state, ui.month);
    h += rec.length ? '<div class="card list">' + rec.map(recurringRow).join('') + '</div>' : '<div class="card empty small">Noch keine wiederkehrenden Zahlungen. Lege z. B. Versicherungen, Handy-Tarif oder Fitness an – sie werden erst nach deiner Bestätigung gebucht.<br><button class="btn small" data-act="rec-add">' + icon('plus') + ' Hinzufügen</button></div>';

    // Monat
    h += '<h2>Monat</h2><div class="btn-row">' +
      (open ? '<button class="btn" data-act="close-month">' + icon('lock') + ' Monat abschließen</button>' : '<button class="btn" data-act="reopen">Wieder öffnen</button>') +
      '<button class="btn" data-act="create-next">Nächsten Monat vorbereiten</button></div>';
    return h;
  }
  const kv = (k, v) => '<div class="kv"><span>' + k + '</span><span>' + v + '</span></div>';

  function budgetSection(c, type) {
    const rows = c.rows.filter((r) => r.type === type);
    const t = C.sectionTotals(c.rows, type);
    const isInc = type === 'income';
    let h = '<div class="card section-card" data-section="' + type + '"><div class="section-head"><h3>' + TYPE_LABEL[type] + '</h3>' + (isOpen() ? '<button class="link" data-act="cat-add" data-type="' + type + '">+ Kategorie</button>' : '') + '</div>';
    h += '<div class="cols head"><span>Geplant</span><span>Tatsächlich</span><span>Differenz</span></div>';
    if (!rows.length) h += '<div class="row muted small">Keine Kategorien.</div>';
    for (const r of rows) {
      const pct = r.planned > 0 ? Math.min(100, Math.round(r.actual / r.planned * 100)) : (r.actual > 0 ? 100 : 0);
      const barCls = isInc ? '' : (r.over ? 'over' : pct >= 85 ? 'warn' : '');
      const plannedCell = ui.planEdit && isOpen()
        ? '<input class="plan-input num" inputmode="decimal" enterkeyhint="next" data-plan="' + r.id + '" value="' + esc(C.centsToInput(r.planned)) + '" placeholder="0,00" aria-label="Geplant ' + esc(r.name) + '">'
        : '<span class="num">' + C.formatEUR(r.planned) + '</span>';
      const tag = ui.planEdit ? 'div' : 'button';
      h += '<' + tag + ' class="row ' + (r.over ? 'over' : '') + '" ' + (ui.planEdit ? '' : 'data-act="cat-detail" data-id="' + r.id + '"') + ' data-cat="' + esc(r.name) + '">' +
        '<div class="name"><span>' + esc(r.name) + (r.archived ? ' <span class="chip closed">archiviert</span>' : '') + (r.savings ? ' <span class="chip">Sparen</span>' : '') + '</span>' + (r.over ? '<span class="chip neg">über Budget</span>' : '') + '</div>' +
        '<div class="cols"><span>' + plannedCell + '</span><span class="num" data-col="actual">' + C.formatEUR(r.actual) + '</span><span class="num ' + signCls(r.diff) + '" data-col="diff">' + C.formatEUR(r.diff, { plus: true }) + '</span></div>' +
        (r.planned || r.actual ? '<div class="bar ' + barCls + '"><i style="width:' + pct + '%"></i></div>' : '') + '</' + tag + '>';
    }
    h += '<div class="sum" data-sum="' + type + '"><div class="lbl">Summe ' + TYPE_LABEL[type] + '</div><div class="cols"><span class="num">' + C.formatEUR(t.planned) + '</span><span class="num">' + C.formatEUR(t.actual) + '</span><span class="num ' + signCls(t.diff) + '">' + C.formatEUR(t.diff, { plus: true }) + '</span></div></div></div>';
    return h;
  }

  // ---------- Buchungen ----------
  function filteredTx() {
    const f = ui.filters;
    const q = f.q.trim().toLowerCase();
    return Object.values(state.transactions).filter((t) => {
      if (f.scope === 'month' && t.month !== ui.month) return false;
      if (f.scope !== 'month' && f.scope !== 'all' && t.month !== f.scope) return false;
      if (f.kind !== 'all' && t.kind !== f.kind) return false;
      if (f.cat && t.categoryId !== f.cat) return false;
      if (f.from && t.date < f.from) return false;
      if (f.to && t.date > f.to) return false;
      if (q) {
        const hay = (t.note + ' ' + C.categoryName(state, t) + ' ' + C.formatDate(t.date) + ' ' + C.formatEUR(t.amount)).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }
  function allCategoryOptions() {
    const map = new Map();
    C.sortedMonthIds(state).forEach((id) => state.months[id].categories.forEach((c) => map.set(c.id, c)));
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }
  function viewTx() {
    const f = ui.filters;
    const list = filteredTx();
    const months = C.sortedMonthIds(state).reverse();
    let h = '<div class="search">' + icon('search') + '<input id="tx-search" class="input" type="search" placeholder="Suchen (Notiz, Kategorie, Betrag)" value="' + esc(f.q) + '" data-filter="q" enterkeyhint="search" autocomplete="off"></div>';
    h += '<div class="filters">' +
      '<select class="input" data-filter="scope" aria-label="Monat"><option value="month"' + (f.scope === 'month' ? ' selected' : '') + '>' + C.monthLabel(ui.month) + '</option><option value="all"' + (f.scope === 'all' ? ' selected' : '') + '>Alle Monate</option>' + months.filter((id) => id !== ui.month).map((id) => '<option value="' + id + '"' + (f.scope === id ? ' selected' : '') + '>' + C.monthLabel(id) + '</option>').join('') + '</select>' +
      '<select class="input" data-filter="kind" aria-label="Art"><option value="all">Alle Arten</option><option value="expense"' + (f.kind === 'expense' ? ' selected' : '') + '>Ausgaben</option><option value="income"' + (f.kind === 'income' ? ' selected' : '') + '>Einnahmen</option></select>' +
      '<select class="input" data-filter="cat" aria-label="Kategorie" style="grid-column:1/-1"><option value="">Alle Kategorien</option>' + allCategoryOptions().map((c) => '<option value="' + c.id + '"' + (f.cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>' +
      '<label class="f" style="margin:0"><span>Von</span><input class="input" type="date" data-filter="from" value="' + esc(f.from) + '"></label>' +
      '<label class="f" style="margin:0"><span>Bis</span><input class="input" type="date" data-filter="to" value="' + esc(f.to) + '"></label>' +
      '</div>';
    const exp = list.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0);
    const inc = list.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0);
    h += '<div class="day-head" style="padding-top:16px"><span data-testid="tx-count">' + list.length + ' Buchung' + (list.length === 1 ? '' : 'en') + '</span><span style="font-weight:500">Ausgaben ' + C.formatEUR(exp) + ' · Einnahmen ' + C.formatEUR(inc) + '</span></div>';
    if (f.q || f.kind !== 'all' || f.cat || f.from || f.to || f.scope !== 'month') h += '<button class="link" data-act="filters-reset">Filter zurücksetzen</button>';
    if (!list.length) return h + '<div class="card empty">Keine Buchungen gefunden.</div>';
    let lastDate = '';
    let group = [];
    const flush = () => { if (group.length) { h += '<div class="card list">' + group.map(txRow).join('') + '</div>'; group = []; } };
    for (const t of list) {
      if (t.date !== lastDate) {
        flush();
        const d = new Date(t.date + 'T12:00:00');
        h += '<div class="day-head"><span>' + d.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }) + '</span></div>';
        lastDate = t.date;
      }
      group.push(t);
    }
    flush();
    return h;
  }

  // ---------- Statistik ----------
  function viewStats() {
    let h = '<div class="seg" style="margin-bottom:14px"><button data-act="stats-tab" data-tab="month" class="' + (ui.statsTab === 'month' ? 'on' : '') + '">Monat</button><button data-act="stats-tab" data-tab="year" class="' + (ui.statsTab === 'year' ? 'on' : '') + '">Jahr</button></div>';
    return h + (ui.statsTab === 'month' ? statsMonth() : statsYear());
  }
  function statsMonth() {
    const m = month();
    if (!m) return monthMissingCard();
    const c = C.computeMonth(state, ui.month);
    const exp = c.rows.filter((r) => r.type !== 'income');
    let h = '';
    // Verteilung
    const parts = exp.filter((r) => r.actual > 0).sort((a, b) => b.actual - a.actual).map((r, i) => ({ label: r.name, value: r.actual, color: PALETTE[i % PALETTE.length] }));
    h += '<div class="card"><h3>Ausgaben nach Kategorien</h3>' + (parts.length ? donut(parts, C.formatEUR(c.expenseActual), 'Ausgaben') + legend(parts, c.expenseActual) : '<div class="empty small">Noch keine Ausgaben.</div>') + '</div>';
    // Fix vs variabel
    const tot = c.fixedActual + c.variableActual;
    const fp = tot ? Math.round(c.fixedActual / tot * 100) : 0;
    h += '<div class="card"><h3>Fixkosten und variable Kosten</h3>' + (tot ? '<div style="display:flex;height:14px;border-radius:9px;overflow:hidden;margin:8px 0 10px"><i style="width:' + fp + '%;background:' + PALETTE[0] + '"></i><i style="flex:1;background:' + PALETTE[1] + '"></i></div>' : '') +
      '<div class="legend"><div class="lg"><i class="sw" style="background:' + PALETTE[0] + '"></i><span class="n">Fixkosten</span><span class="num">' + C.formatEUR(c.fixedActual) + (tot ? ' · ' + fp + ' %' : '') + '</span></div><div class="lg"><i class="sw" style="background:' + PALETTE[1] + '"></i><span class="n">Variable Kosten</span><span class="num">' + C.formatEUR(c.variableActual) + (tot ? ' · ' + (100 - fp) + ' %' : '') + '</span></div></div></div>';
    // Geplant vs tatsächlich
    const pv = exp.filter((r) => r.planned || r.actual);
    h += '<div class="card"><h3>Geplant und tatsächlich</h3>' + (pv.length ? planActualBars(pv) : '<div class="empty small">Noch keine Planung oder Ausgaben.</div>') + '</div>';
    // Fortschritt
    h += '<div class="card"><h3>Budgetfortschritt je Kategorie</h3>' + exp.map((r) => {
      const pct = r.planned > 0 ? Math.round(r.actual / r.planned * 100) : (r.actual ? 100 : 0);
      return '<div style="margin:12px 0"><div style="display:flex;justify-content:space-between;gap:8px;font-size:14px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(r.name) + '</span><span class="num ' + (r.over ? 'neg' : 'muted') + '">' + C.formatEUR(r.actual) + ' / ' + C.formatEUR(r.planned) + (r.planned ? ' · ' + pct + ' %' : '') + '</span></div><div class="bar ' + (r.over ? 'over' : pct >= 85 ? 'warn' : '') + '"><i style="width:' + Math.min(100, pct) + '%"></i></div></div>';
    }).join('') + '</div>';
    // Entwicklung 12 Monate
    const ids = []; for (let i = 11; i >= 0; i--) ids.push(C.addMonths(ui.month, -i));
    const series = ids.map((id) => { const x = C.computeMonth(state, id); return { id, exp: x.expenseActual, inc: x.incomeActual, sav: x.savingsActual, exists: x.exists }; });
    h += '<div class="card"><h3>Monatliche Entwicklung der Ausgaben</h3>' + barsChart(series.map((s) => ({ label: C.MONTHS_DE[+s.id.slice(5) - 1].slice(0, 3), value: s.exp, hi: s.id === ui.month }))) + '</div>';
    let cum = 0;
    const savSeries = series.map((s) => { cum += s.sav; return { label: C.MONTHS_DE[+s.id.slice(5) - 1].slice(0, 3), value: cum, monthly: s.sav }; });
    h += '<div class="card"><h3>Entwicklung der Ersparnisse</h3><div class="small muted">Kumuliert über 12 Monate (Kategorien mit Spar-Kennzeichen)</div>' + lineChart(savSeries) + '</div>';
    return h;
  }
  function statsYear() {
    const years = Array.from(new Set(C.sortedMonthIds(state).map((id) => id.slice(0, 4)).concat([ui.year]))).sort();
    const y = C.yearSummary(state, ui.year);
    let h = '<div class="month-switch" style="justify-content:center;margin-bottom:8px"><button class="icon-btn" data-act="year-prev" aria-label="Vorheriges Jahr">' + icon('left') + '</button><select class="input" data-act="year-pick" style="width:auto;min-height:44px;font-weight:650">' + years.map((yy) => '<option' + (yy === ui.year ? ' selected' : '') + '>' + yy + '</option>').join('') + '</select><button class="icon-btn" data-act="year-next" aria-label="Nächstes Jahr">' + icon('right') + '</button></div>';
    if (!y.months.length) return h + '<div class="card empty">Für ' + ui.year + ' gibt es noch keine Monate.</div>';
    const kpi = (k, v, tid) => '<div class="kpi"' + (tid ? ' data-testid="' + tid + '"' : '') + '><div class="k">' + k + '</div><div class="v">' + v + '</div></div>';
    h += '<div class="kpis">' + kpi('Jahreseinnahmen', eur(y.incomeActual), 'y-inc') + kpi('Jahresausgaben', eur(y.expenseActual), 'y-exp') + kpi('Gesamte Fixkosten', eur(y.fixedActual)) + kpi('Gesamte variable Kosten', eur(y.variableActual)) + kpi('Ø Ausgaben pro Monat', eur(y.avgExpense)) + kpi('Gesamte Ersparnisse', eur(y.savingsActual)) + '</div>';
    h += '<p class="small muted" style="margin:8px 4px">Monatsüberträge werden nicht als Einnahmen gezählt. Basis: ' + y.months.length + ' angelegte' + (y.months.length === 1 ? 'r Monat' : ' Monate') + '.</p>';
    h += '<div class="card"><h3>Geplant und tatsächlich im Jahr</h3><table class="tbl"><tr><th></th><th>Geplant</th><th>Ist</th><th>Diff.</th></tr>' +
      '<tr><td>Einnahmen</td><td class="num">' + C.formatEUR(y.incomePlanned) + '</td><td class="num">' + C.formatEUR(y.incomeActual) + '</td><td>' + eurSigned(y.incomeActual - y.incomePlanned) + '</td></tr>' +
      '<tr><td>Ausgaben</td><td class="num">' + C.formatEUR(y.expensePlanned) + '</td><td class="num">' + C.formatEUR(y.expenseActual) + '</td><td>' + eurSigned(y.expensePlanned - y.expenseActual) + '</td></tr>' +
      '<tr><td>Sparen</td><td class="num">' + C.formatEUR(y.savingsGoal) + '</td><td class="num">' + C.formatEUR(y.savingsActual) + '</td><td>' + eurSigned(y.savingsActual - y.savingsGoal) + '</td></tr></table></div>';
    h += '<div class="card"><h3>Vergleich der Monate</h3>' + barsChart(y.months.map((m) => ({ label: C.MONTHS_DE[+m.id.slice(5) - 1].slice(0, 3), value: m.c.expenseActual, value2: m.c.incomeActual })), true) +
      '<div class="legend" style="grid-template-columns:1fr 1fr"><div class="lg"><i class="sw" style="background:' + PALETTE[2] + '"></i>Einnahmen</div><div class="lg"><i class="sw" style="background:' + PALETTE[0] + '"></i>Ausgaben</div></div>' +
      '<table class="tbl" style="margin-top:12px"><tr><th>Monat</th><th>Einn.</th><th>Ausg.</th><th>Saldo</th></tr>' + y.months.map((m) => '<tr><td>' + C.MONTHS_DE[+m.id.slice(5) - 1] + '</td><td class="num">' + compactEUR(m.c.incomeActual) + '</td><td class="num">' + compactEUR(m.c.expenseActual) + '</td><td class="num ' + signCls(m.c.incomeActual - m.c.expenseActual) + '">' + compactEUR(m.c.incomeActual - m.c.expenseActual) + '</td></tr>').join('') + '</table></div>';
    h += '<div class="card"><h3>Ausgaben je Kategorie im Jahr</h3><table class="tbl"><tr><th>Kategorie</th><th>Geplant</th><th>Ist</th></tr>' + y.byCategory.map((r) => '<tr><td>' + esc(r.name) + '</td><td class="num">' + C.formatEUR(r.planned) + '</td><td class="num ' + (r.actual > r.planned ? 'neg' : '') + '">' + C.formatEUR(r.actual) + '</td></tr>').join('') + '</table></div>';
    return h;
  }

  // ---------- Diagramme (SVG, ohne externe Bibliotheken) ----------
  function donut(parts, centerTop, centerBottom) {
    const total = parts.reduce((s, p) => s + p.value, 0);
    const R = 70, r = 46, cx = 90, cy = 90;
    let a0 = -Math.PI / 2;
    let paths = '';
    if (parts.length === 1) {
      paths = '<circle cx="' + cx + '" cy="' + cy + '" r="' + ((R + r) / 2) + '" fill="none" stroke="' + parts[0].color + '" stroke-width="' + (R - r) + '"/>';
    } else {
      for (const p of parts) {
        const a1 = a0 + (p.value / total) * Math.PI * 2;
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const pt = (rad, a) => (cx + rad * Math.cos(a)).toFixed(2) + ' ' + (cy + rad * Math.sin(a)).toFixed(2);
        paths += '<path d="M' + pt(R, a0) + ' A' + R + ' ' + R + ' 0 ' + large + ' 1 ' + pt(R, a1) + ' L' + pt(r, a1) + ' A' + r + ' ' + r + ' 0 ' + large + ' 0 ' + pt(r, a0) + 'Z" fill="' + p.color + '" stroke="var(--card)" stroke-width="2"><title>' + esc(p.label) + ': ' + C.formatEUR(p.value) + '</title></path>';
        a0 = a1;
      }
    }
    return '<svg class="chart" viewBox="0 0 180 180" style="max-width:220px;margin:6px auto" role="img" aria-label="Ausgabenverteilung">' + paths +
      '<text x="90" y="88" text-anchor="middle" style="font-size:15px;font-weight:700;fill:var(--text)">' + esc(centerTop) + '</text><text x="90" y="106" text-anchor="middle">' + esc(centerBottom) + '</text></svg>';
  }
  function legend(parts, total) {
    return '<div class="legend">' + parts.map((p) => '<div class="lg"><i class="sw" style="background:' + p.color + '"></i><span class="n">' + esc(p.label) + '</span><span class="num">' + C.formatEUR(p.value) + ' · ' + Math.round(p.value / total * 100) + ' %</span></div>').join('') + '</div>';
  }
  function planActualBars(rows) {
    const max = Math.max(1, ...rows.map((r) => Math.max(r.planned, r.actual)));
    return '<div>' + rows.map((r) => '<div style="margin:10px 0"><div style="display:flex;justify-content:space-between;font-size:13.5px;gap:8px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(r.name) + '</span><span class="num ' + (r.over ? 'neg' : 'muted') + '">' + C.formatEUR(r.actual) + ' / ' + C.formatEUR(r.planned) + '</span></div>' +
      '<div style="position:relative;height:16px;margin-top:4px"><i style="position:absolute;left:0;top:0;height:7px;border-radius:4px;background:var(--beige);width:' + (r.planned / max * 100) + '%"></i><i style="position:absolute;left:0;top:9px;height:7px;border-radius:4px;background:' + (r.over ? 'var(--neg)' : 'var(--sage)') + ';width:' + (r.actual / max * 100) + '%"></i></div></div>').join('') +
      '<div class="legend" style="grid-template-columns:1fr 1fr"><div class="lg"><i class="sw" style="background:var(--beige)"></i>Geplant</div><div class="lg"><i class="sw" style="background:var(--sage)"></i>Tatsächlich</div></div></div>';
  }
  function barsChart(data, dual) {
    const W = 340, H = 170, pb = 22, pt = 14, pl = 4;
    const max = Math.max(1, ...data.map((d) => Math.max(d.value, d.value2 || 0)));
    const bw = (W - pl) / data.length;
    let s = '';
    data.forEach((d, i) => {
      const x = pl + i * bw;
      const h1 = (d.value / max) * (H - pb - pt);
      if (dual) {
        const h2 = ((d.value2 || 0) / max) * (H - pb - pt);
        s += '<rect x="' + (x + bw * 0.14).toFixed(1) + '" y="' + (H - pb - h2).toFixed(1) + '" width="' + (bw * 0.34).toFixed(1) + '" height="' + h2.toFixed(1) + '" rx="3" fill="' + PALETTE[2] + '"><title>Einnahmen ' + C.formatEUR(d.value2 || 0) + '</title></rect>';
        s += '<rect x="' + (x + bw * 0.52).toFixed(1) + '" y="' + (H - pb - h1).toFixed(1) + '" width="' + (bw * 0.34).toFixed(1) + '" height="' + h1.toFixed(1) + '" rx="3" fill="' + PALETTE[0] + '"><title>Ausgaben ' + C.formatEUR(d.value) + '</title></rect>';
      } else {
        s += '<rect x="' + (x + bw * 0.18).toFixed(1) + '" y="' + (H - pb - h1).toFixed(1) + '" width="' + (bw * 0.64).toFixed(1) + '" height="' + Math.max(h1, d.value ? 2 : 0).toFixed(1) + '" rx="4" fill="' + (d.hi ? 'var(--sage-strong)' : 'var(--beige)') + '"><title>' + esc(d.label) + ': ' + C.formatEUR(d.value) + '</title></rect>';
      }
      s += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(d.label) + '</text>';
    });
    s += '<text x="' + W + '" y="10" text-anchor="end">max ' + compactEUR(max) + '</text>';
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Balkendiagramm">' + s + '</svg>';
  }
  function lineChart(data) {
    const W = 340, H = 160, pb = 22, pt = 16, pl = 8, pr = 8;
    const max = Math.max(1, ...data.map((d) => d.value));
    const step = (W - pl - pr) / Math.max(1, data.length - 1);
    const pts = data.map((d, i) => [pl + i * step, H - pb - (d.value / max) * (H - pb - pt)]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const area = line + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + (H - pb) + ' L' + pl + ' ' + (H - pb) + 'Z';
    let s = '<path d="' + area + '" fill="var(--sage-soft)"/><path d="' + line + '" fill="none" stroke="var(--sage-strong)" stroke-width="2.5" stroke-linejoin="round"/>';
    pts.forEach((p, i) => {
      s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3" fill="var(--sage-strong)"><title>' + esc(data[i].label) + ': ' + C.formatEUR(data[i].value) + '</title></circle>';
      if (i % 2 === (data.length - 1) % 2) s += '<text x="' + p[0].toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(data[i].label) + '</text>';
    });
    s += '<text x="' + (W - pr) + '" y="11" text-anchor="end">' + compactEUR(data[data.length - 1].value) + '</text>';
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Ersparnisse">' + s + '</svg>';
  }

  // ---------- Archiv ----------
  function viewArchive() {
    const ids = C.sortedMonthIds(state).reverse();
    const next = C.addMonths(ids.length ? ids[0] : C.currentMonthId(), 1);
    let h = '<div class="btn-row" style="margin-bottom:6px"><button class="btn" data-act="create-month" data-month="' + next + '">' + icon('plus') + ' ' + C.monthLabel(next) + ' anlegen</button></div>';
    let year = '';
    for (const id of ids) {
      if (id.slice(0, 4) !== year) { if (year) h += '</div>'; year = id.slice(0, 4); h += '<div class="year-head">' + year + '</div><div class="card list">'; }
      const m = state.months[id];
      const c = C.computeMonth(state, id);
      h += '<button class="li" data-act="archive-open" data-id="' + id + '"><span class="dot">' + (m.status === 'closed' ? icon('lock') : C.MONTHS_DE[+id.slice(5) - 1].slice(0, 2)) + '</span><div class="main"><div class="t">' + C.monthLabel(id) + (id === C.currentMonthId() ? ' <span class="chip">Aktuell</span>' : '') + '</div><div class="d">Einn. ' + C.formatEUR(c.incomeActual) + ' · Ausg. ' + C.formatEUR(c.expenseActual) + (c.overBudget.length ? ' · <span class="neg">' + c.overBudget.length + '× über Budget</span>' : '') + '</div></div><div style="text-align:right"><div class="amt num ' + signCls(c.actualRemaining) + '">' + C.formatEUR(c.actualRemaining) + '</div><div class="small muted">' + (m.status === 'closed' ? 'abgeschlossen' : 'offen') + '</div></div></button>';
    }
    if (year) h += '</div>';
    return h;
  }
  function openArchiveMonth(id) {
    const m = state.months[id];
    const s = m.status === 'closed' && m.summary ? m.summary : null;
    const c = C.computeMonth(state, id);
    const src = s || c;
    const cats = s ? s.categories : c.rows;
    const over = s ? s.overBudget : c.overBudget.map((x) => ({ name: x.name, over: x.actual - x.planned }));
    let body = '<div class="small muted" style="margin-bottom:8px">' + (s ? 'Abschluss vom ' + new Date(s.createdAt).toLocaleDateString('de-DE') + ' · ' + s.txCount + ' Buchungen' : 'Offener Monat · ' + c.txCount + ' Buchungen') + '</div>';
    body += '<div class="card flat">' + kv('Einnahmen geplant / tatsächlich', eur(src.incomePlanned) + ' / ' + eur(src.incomeActual)) + kv('Fixkosten geplant / tatsächlich', eur(src.fixedPlanned) + ' / ' + eur(src.fixedActual)) + kv('Variable geplant / tatsächlich', eur(src.variablePlanned) + ' / ' + eur(src.variableActual)) + kv('Gesamtausgaben', eur(src.expenseActual)) + (src.carryover ? kv('Übertrag', eurSigned(src.carryover)) : '') + kv('Tatsächliche Ersparnisse', eur(src.savingsActual)) + kv('<b>Restbudget</b>', '<b>' + eur(src.actualRemaining) + '</b>') + '</div>';
    if (over.length) body += '<div class="banner neg">' + icon('alert') + '<div class="main"><b>Budgetüberschreitungen:</b> ' + over.map((o) => esc(o.name) + ' (' + C.formatEUR(o.over) + ')').join(', ') + '</div></div>';
    body += '<h3 style="margin-top:14px">Differenzen je Kategorie</h3><table class="tbl"><tr><th>Kategorie</th><th>Plan</th><th>Ist</th><th>Diff.</th></tr>' + cats.map((r) => '<tr><td>' + esc(r.name) + '</td><td class="num">' + compactEUR(r.planned) + '</td><td class="num">' + compactEUR(r.actual) + '</td><td class="num ' + signCls(r.diff) + '">' + compactEUR(r.diff) + '</td></tr>').join('') + '</table>';
    body += '<div class="btn-row" style="margin-top:16px"><button class="btn primary" data-go>Monat ansehen</button>' + (m.status === 'closed' ? '<button class="btn" data-reopen>Wieder öffnen</button>' : '<button class="btn" data-close-m>Abschließen</button>') + '</div>';
    openSheet(C.monthLabel(id), body, (sh) => {
      sh.querySelector('[data-go]').onclick = () => { closeSheet(); ui.month = id; ui.view = 'budget'; render(); window.scrollTo(0, 0); };
      const r = sh.querySelector('[data-reopen]'); if (r) r.onclick = () => { closeSheet(); reopen(id); };
      const cm = sh.querySelector('[data-close-m]'); if (cm) cm.onclick = () => { closeSheet(); closeMonthFlow(id); };
    });
  }

  // ---------- Einstellungen ----------
  function viewSettings() {
    const st = state.meta.settings;
    const txCount = Object.keys(state.transactions).length;
    let h = '<h2>Darstellung</h2><div class="card"><div class="seg">' + [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([v, l]) => '<button data-act="theme" data-v="' + v + '" class="' + (st.theme === v ? 'on' : '') + '">' + l + '</button>').join('') + '</div></div>';
    h += '<h2>Sicherheit</h2><div class="card"><div class="toggle"><div><b>PIN-Sperre</b><div class="small muted">' + (st.pinHash ? 'Aktiv – die App fragt beim Öffnen nach der PIN.' : 'Schützt vor neugierigen Blicken. Kein Ersatz für die Gerätesperre.') + '</div></div><label class="switch"><input type="checkbox" data-act="pin-toggle" ' + (st.pinHash ? 'checked' : '') + ' aria-label="PIN-Sperre"><i></i></label></div>' + (st.pinHash ? '<button class="btn small" data-act="pin-change">PIN ändern</button>' : '') + '</div>';
    h += '<h2>Daten &amp; Backup</h2><div class="card">' +
      '<p class="small muted" style="margin-top:0">Alle Daten liegen nur auf diesem Gerät. ' + (state.meta.lastBackup ? 'Letztes Backup: ' + new Date(state.meta.lastBackup).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) + '.' : 'Noch kein Backup erstellt.') + '</p>' +
      '<div class="btn-row"><button class="btn primary" data-act="backup">Backup exportieren (JSON)</button><button class="btn" data-act="restore">Backup importieren</button><button class="btn" data-act="csv">CSV exportieren</button></div>' +
      '<input type="file" id="restore-file" accept="application/json,.json" hidden>' +
      '<div class="small muted" id="storage-info" style="margin-top:12px">' + txCount + ' Buchungen · ' + Object.keys(state.months).length + ' Monate · ' + Object.keys(state.recurring).length + ' wiederkehrende Zahlungen</div></div>';
    h += '<h2>Wiederkehrende Zahlungen</h2><div class="card"><button class="btn block" data-act="rec-manage">' + icon('repeat') + ' Wiederkehrende Zahlungen verwalten</button></div>';
    h += '<h2>Hilfe</h2><div class="card small">' +
      '<p style="margin-top:0"><b>Auf dem iPhone installieren:</b> In Safari öffnen → Teilen-Symbol → „Zum Home-Bildschirm“.</p>' +
      '<p><b>Speicher:</b> Daten liegen lokal in der Browser-Datenbank (IndexedDB). Wird die App sehr lange nicht geöffnet, die Website-Daten gelöscht oder das iPhone ohne Backup ersetzt, können Daten verloren gehen. Erstelle deshalb regelmäßig ein Backup und speichere es z. B. in der Dateien-App oder iCloud Drive.</p>' +
      '<p class="muted" style="margin-bottom:0">Version ' + APP_VERSION + ' · Speicher: ' + (S.persistent ? 'IndexedDB' : 'nur temporär') + ' <span id="persist-info"></span></p></div>';
    h += '<h2>Gefahrenzone</h2><div class="card"><p class="small muted" style="margin-top:0">Löscht alle Monate, Buchungen und Einstellungen unwiderruflich. Vorher wird ein Backup angeboten.</p><button class="btn danger block" data-act="wipe">Alle Daten löschen</button></div>';
    setTimeout(updatePersistInfo, 0);
    return h;
  }
  async function updatePersistInfo() {
    const el = document.getElementById('persist-info');
    if (!el) return;
    let txt = '';
    try { if (navigator.storage && navigator.storage.persisted) txt = (await navigator.storage.persisted()) ? '· dauerhaft geschützt' : '· nicht dauerhaft geschützt'; } catch (e) { /* */ }
    const est = await S.estimate();
    if (est && est.usage != null) txt += ' · belegt ' + (est.usage / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' MB';
    el.textContent = txt;
  }

  // ================= AKTIONEN =================
  function defaultDateForMonth(mId) {
    const today = C.todayISO();
    if (mId === C.monthOf(today)) return today;
    if (mId < C.monthOf(today)) return mId + '-' + String(C.daysInMonth(mId)).padStart(2, '0');
    return mId + '-01';
  }
  function categoriesForSelect(mId, kind) {
    const m = state.months[mId] || state.months[C.previousExistingMonth(state, mId)] || month();
    if (!m) return [];
    return m.categories.filter((c) => !c.archived && (kind === 'income' ? c.type === 'income' : c.type !== 'income')).sort((a, b) => a.order - b.order);
  }

  // Schnellerfassung (Plus-Button) und Bearbeiten einer Buchung
  function openTxForm(opts) {
    opts = opts || {};
    const tx = opts.txId ? state.transactions[opts.txId] : null;
    let kind = tx ? tx.kind : (opts.kind || ui.lastKind);
    let catId = tx ? tx.categoryId : (opts.categoryId || ui.lastCat[kind]);
    const date = tx ? tx.date : defaultDateForMonth(opts.month || ui.month);
    const locked = tx && state.months[tx.month] && state.months[tx.month].status === 'closed';
    const body = '<form id="txf" novalidate>' +
      (tx ? '' : '<div class="seg" style="margin-bottom:12px"><button type="button" data-kind="expense">Ausgabe</button><button type="button" data-kind="income">Einnahme</button></div>') +
      '<div class="amount-wrap"><input class="input amount-input num" id="f-amount" name="amount" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="0,00" aria-label="Betrag in Euro" value="' + (tx ? esc(C.centsToInput(tx.amount)) : '') + '"><span class="cur">€</span></div>' +
      '<div class="cat-group-title" id="f-cat-title">Kategorie</div><div id="f-cats"></div>' +
      '<label class="f"><span>Datum</span><input class="input" type="date" id="f-date" name="date" value="' + date + '" required></label>' +
      '<label class="f"><span>Beschreibung / Notiz (optional)</span><input class="input" id="f-note" name="note" maxlength="140" autocomplete="off" placeholder="z. B. Wocheneinkauf" value="' + (tx ? esc(tx.note) : '') + '"></label>' +
      '<div class="err" id="f-err"></div>' +
      (locked ? '<div class="banner" style="margin-top:12px">' + icon('lock') + '<div class="main">Dieser Monat ist abgeschlossen. Öffne ihn im Archiv wieder, um die Buchung zu ändern.</div></div>' : '<button class="btn primary block" type="submit" style="margin-top:16px;min-height:54px">Speichern</button>') +
      (tx && !locked ? '<button class="btn danger block" type="button" id="f-del" style="margin-top:10px">Buchung löschen</button>' : '') +
      '</form>';
    openSheet(tx ? 'Buchung bearbeiten' : 'Neue Buchung', body, (sh) => {
      const amountEl = sh.querySelector('#f-amount');
      const dateEl = sh.querySelector('#f-date');
      function drawCats() {
        const mId = C.isValidDate(dateEl.value) ? C.monthOf(dateEl.value) : ui.month;
        let cats = categoriesForSelect(mId, kind);
        if (catId && !cats.some((c) => c.id === catId)) {
          const extra = allCategoryOptions().find((c) => c.id === catId && ((kind === 'income') === (c.type === 'income')));
          if (extra) cats = cats.concat([extra]);
        }
        if (!cats.some((c) => c.id === catId)) catId = cats.length ? cats[0].id : null;
        const groups = kind === 'income' ? [['income', 'Einnahmen']] : [['fixed', 'Fixkosten'], ['variable', 'Variable Kosten']];
        sh.querySelector('#f-cat-title').style.display = 'none';
        sh.querySelector('#f-cats').innerHTML = groups.map(([t, l]) => {
          const list = cats.filter((c) => c.type === t);
          return list.length ? '<div class="cat-group-title">' + l + '</div><div class="cat-grid" role="radiogroup" aria-label="' + l + '">' + list.map((c) => '<button type="button" role="radio" aria-checked="' + (c.id === catId) + '" data-cat="' + c.id + '" class="' + (c.id === catId ? 'on' : '') + '">' + esc(c.name) + '</button>').join('') + '</div>' : '';
        }).join('');
        sh.querySelectorAll('.seg [data-kind]').forEach((b) => b.classList.toggle('on', b.dataset.kind === kind));
      }
      drawCats();
      sh.addEventListener('click', (e) => {
        const k = e.target.closest('[data-kind]');
        if (k) { kind = k.dataset.kind; catId = ui.lastCat[kind]; drawCats(); return; }
        const cb = e.target.closest('[data-cat]');
        if (cb) { catId = cb.dataset.cat; drawCats(); }
      });
      dateEl.addEventListener('change', drawCats);
      const del = sh.querySelector('#f-del');
      if (del) del.onclick = async () => {
        const copy = Object.assign({}, tx);
        closeSheet();
        commit(() => C.deleteTransaction(state, tx.id), 'Buchung gelöscht', () => commit(() => { state.transactions[copy.id] = copy; }, 'Wiederhergestellt'));
      };
      sh.querySelector('#txf').addEventListener('submit', (e) => {
        e.preventDefault();
        if (locked) return;
        const err = sh.querySelector('#f-err');
        const amount = C.parseAmount(amountEl.value);
        if (amount === null || amount <= 0) { err.textContent = 'Bitte einen gültigen Betrag eingeben (z. B. 35,50).'; amountEl.focus(); return; }
        if (!catId) { err.textContent = 'Bitte eine Kategorie wählen.'; return; }
        const data = { amount, categoryId: catId, date: dateEl.value, note: sh.querySelector('#f-note').value };
        let res;
        try {
          res = tx ? C.updateTransaction(state, tx.id, data) : C.addTransaction(state, data);
        } catch (ex) { err.textContent = ex.message; return; }
        ui.lastKind = kind; ui.lastCat[kind] = catId;
        closeSheet();
        persist(); render();
        const name = C.categoryName(state, res);
        if (tx) toast('Buchung gespeichert');
        else toast(C.formatEUR(amount) + ' in „' + name + '“ gebucht' + (res.month !== ui.month ? ' (' + C.monthLabel(res.month) + ')' : ''), { action: 'Rückgängig', onAction: () => commit(() => C.deleteTransaction(state, res.id), 'Buchung entfernt') });
      });
      if (!tx) amountEl.focus();
    });
  }

  function openCategoryDetail(id) {
    const c = C.computeMonth(state, ui.month);
    const r = c.rows.find((x) => x.id === id);
    if (!r) return;
    const txs = C.monthTransactions(state, ui.month).filter((t) => t.categoryId === id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    const isInc = r.type === 'income';
    let body = '<div class="card flat">' + kv('Geplant', eur(r.planned)) + kv('Tatsächlich', eur(r.actual)) + kv(isInc ? 'Differenz (Ist − Plan)' : 'Verbleibend (Plan − Ist)', eurSigned(r.diff)) + '</div>';
    if (isOpen()) {
      body += '<label class="f"><span>Geplanter Betrag für ' + C.monthLabel(ui.month) + '</span><input class="input num" id="cd-plan" inputmode="decimal" value="' + esc(C.centsToInput(r.planned)) + '" placeholder="0,00"></label>';
      body += '<div class="btn-row" style="margin-top:12px"><button class="btn" id="cd-save">Planung speichern</button><button class="btn primary" id="cd-add">' + icon('plus') + (isInc ? ' Einnahme' : ' Ausgabe') + ' erfassen</button></div>';
    }
    body += '<h3 style="margin-top:18px">Buchungen (' + txs.length + ')</h3>' + (txs.length ? '<div class="card list" style="box-shadow:none">' + txs.map(txRow).join('') + '</div>' : '<p class="muted small">Noch keine Buchungen.</p>');
    openSheet(r.name, body, (sh) => {
      const add = sh.querySelector('#cd-add');
      if (add) add.onclick = () => { closeSheet(); openTxForm({ kind: isInc ? 'income' : 'expense', categoryId: id }); setTimeout(() => { const a = document.getElementById('f-amount'); if (a) a.focus(); }, 0); };
      const sv = sh.querySelector('#cd-save');
      if (sv) sv.onclick = () => {
        const v = sh.querySelector('#cd-plan').value.trim();
        const cents = v === '' ? 0 : C.parseAmount(v);
        if (cents === null || cents < 0) { toast('Ungültiger Betrag', { error: true }); return; }
        closeSheet();
        commit(() => C.setPlanned(state, ui.month, id, cents), 'Planung gespeichert');
      };
      sh.querySelectorAll('[data-act="tx-edit"]').forEach((b) => { b.onclick = () => { closeSheet(); openTxForm({ txId: b.dataset.id }); }; });
    });
  }

  function openCategoryManager() {
    const m = month();
    if (!m || m.status !== 'open') return;
    const draw = (sh) => {
      const cats = m.categories.slice().sort((a, b) => a.order - b.order);
      sh.querySelector('.sheet-body').innerHTML = '<p class="small muted" style="margin-top:0">Änderungen gelten für ' + C.monthLabel(ui.month) + ' und alle späteren offenen Monate. Abgeschlossene Monate bleiben unverändert.</p>' +
        ['income', 'fixed', 'variable'].map((t) => {
          const list = cats.filter((c) => c.type === t);
          return '<div class="cat-group-title">' + TYPE_LABEL[t] + '</div><div class="card list" style="box-shadow:none">' + list.map((c, i) => {
            const nonArch = list.filter((x) => !x.archived);
            const ni = nonArch.indexOf(c);
            return '<div class="li" style="gap:6px"><div class="main"><div class="t" style="' + (c.archived ? 'color:var(--faint)' : '') + '">' + esc(c.name) + (c.archived ? ' (archiviert)' : '') + '</div></div>' +
              (c.archived ? '' : '<button class="icon-btn" data-mv="-1" data-id="' + c.id + '" aria-label="Nach oben" ' + (ni <= 0 ? 'disabled style="opacity:.3"' : '') + '>' + icon('up') + '</button><button class="icon-btn" data-mv="1" data-id="' + c.id + '" aria-label="Nach unten" ' + (ni >= nonArch.length - 1 ? 'disabled style="opacity:.3"' : '') + '>' + icon('down') + '</button>') +
              '<button class="btn small" data-edit="' + c.id + '">Bearbeiten</button></div>';
          }).join('') + '</div><button class="link" data-add="' + t + '">+ Kategorie zu ' + TYPE_LABEL[t] + '</button>';
        }).join('');
    };
    openSheet('Kategorien verwalten', '', (sh) => {
      draw(sh);
      sh.addEventListener('click', (e) => {
        const mv = e.target.closest('[data-mv]');
        if (mv) { commit(() => C.moveCategory(state, ui.month, mv.dataset.id, +mv.dataset.mv)); draw(sh); return; }
        const ed = e.target.closest('[data-edit]');
        if (ed) { openCategoryEdit(ed.dataset.edit); return; }
        const ad = e.target.closest('[data-add]');
        if (ad) openCategoryEdit(null, ad.dataset.add);
      });
    });
  }

  function openCategoryEdit(id, type) {
    const m = month();
    const c = id ? C.findCat(m, id) : null;
    type = c ? c.type : type;
    const hasTx = c && C.categoryHasTransactions(state, ui.month, id);
    const body = '<label class="f"><span>Name</span><input class="input" id="ce-name" maxlength="40" value="' + (c ? esc(c.name) : '') + '" placeholder="z. B. Haustier" autocomplete="off"></label>' +
      (type !== 'income' ? '<label class="f"><span>Bereich</span><select class="input" id="ce-type"><option value="fixed"' + (type === 'fixed' ? ' selected' : '') + '>Fixkosten</option><option value="variable"' + (type === 'variable' ? ' selected' : '') + '>Variable Kosten</option></select></label>' +
        '<div class="toggle" style="margin-top:8px"><div><b>Als Sparen zählen</b><div class="small muted">Beträge reduzieren das Restbudget und erscheinen zusätzlich als Ersparnis.</div></div><label class="switch"><input type="checkbox" id="ce-sav" ' + (c && c.savings ? 'checked' : '') + '><i></i></label></div>' : '') +
      '<label class="f"><span>Geplanter Betrag in ' + C.monthLabel(ui.month) + '</span><input class="input num" id="ce-plan" inputmode="decimal" placeholder="0,00" value="' + (c ? esc(C.centsToInput(c.planned)) : '') + '"></label>' +
      '<div class="err" id="ce-err"></div><button class="btn primary block" id="ce-save" style="margin-top:14px">Speichern</button>' +
      (c ? '<div class="btn-row" style="margin-top:10px"><button class="btn" id="ce-arch">' + (c.archived ? 'Wiederherstellen' : 'Archivieren') + '</button><button class="btn danger" id="ce-del" ' + (hasTx ? 'disabled' : '') + '>Löschen</button></div>' + (hasTx ? '<p class="small muted">Löschen ist nicht möglich, weil die Kategorie in diesem Monat Buchungen hat. Archivieren blendet sie aus, die Buchungen bleiben erhalten.</p>' : '') : '');
    openSheet(c ? 'Kategorie bearbeiten' : 'Neue Kategorie', body, (sh) => {
      const back = () => { closeSheet(); openCategoryManager(); };
      sh.querySelector('#ce-save').onclick = () => {
        const name = sh.querySelector('#ce-name').value;
        const pv = sh.querySelector('#ce-plan').value.trim();
        const planned = pv === '' ? 0 : C.parseAmount(pv);
        if (planned === null || planned < 0) { sh.querySelector('#ce-err').textContent = 'Ungültiger Betrag.'; return; }
        const t = sh.querySelector('#ce-type') ? sh.querySelector('#ce-type').value : 'income';
        const sav = sh.querySelector('#ce-sav') ? sh.querySelector('#ce-sav').checked : false;
        try {
          if (c) C.updateCategory(state, ui.month, id, { name, type: t, savings: sav, planned });
          else C.addCategory(state, ui.month, { name, type: t, savings: sav, planned });
        } catch (e) { sh.querySelector('#ce-err').textContent = e.message; return; }
        persist(); render(); toast(c ? 'Kategorie gespeichert' : 'Kategorie „' + name.trim() + '“ angelegt'); back();
      };
      const ar = sh.querySelector('#ce-arch');
      if (ar) ar.onclick = () => { commit(() => C.updateCategory(state, ui.month, id, { archived: !c.archived }), c.archived ? 'Wiederhergestellt' : 'Archiviert – Buchungen bleiben erhalten'); back(); };
      const dl = sh.querySelector('#ce-del');
      if (dl) dl.onclick = async () => {
        if (await confirmDialog('Kategorie löschen?', '„' + esc(c.name) + '“ wird aus diesem und späteren offenen Monaten entfernt.', 'Löschen', true)) {
          commit(() => C.deleteCategory(state, ui.month, id), 'Kategorie gelöscht');
        }
        openCategoryManager();
      };
      if (!c) sh.querySelector('#ce-name').focus();
    });
  }

  function openCreateMonth(mId) {
    const prev = C.previousExistingMonth(state, mId);
    const prevDirect = state.months[C.addMonths(mId, -1)];
    const sug = prevDirect ? C.carryoverSuggestion(state, mId) : 0;
    const body = '<p class="small muted" style="margin-top:0">Tatsächliche Einnahmen und Ausgaben beginnen im neuen Monat immer bei 0 €.</p>' +
      (prev ? '<label class="radio-card"><input type="radio" name="mode" value="copyPlan" checked><div><b>Budgetplanung übernehmen</b><span>Kategorien und geplante Beträge aus ' + C.monthLabel(prev) + '</span></div></label>' +
        '<label class="radio-card"><input type="radio" name="mode" value="categories"><div><b>Nur Kategorien übernehmen</b><span>Gleiche Kategorien, alle geplanten Beträge 0 €</span></div></label>' : '') +
      '<label class="radio-card"><input type="radio" name="mode" value="fresh"' + (prev ? '' : ' checked') + '><div><b>Neue individuelle Planung</b><span>Standardkategorien, alle Beträge 0 € – danach direkt planen</span></div></label>' +
      (prevDirect ? '<div class="toggle" style="margin-top:12px"><div><b>Übertrag aus ' + C.monthLabel(prevDirect.id) + '</b><div class="small muted">Restbudget ' + C.formatEUR(sug) + ' wird separat ausgewiesen</div></div><label class="switch"><input type="checkbox" id="cm-carry"><i></i></label></div>' : '') +
      '<button class="btn primary block" id="cm-go" style="margin-top:16px">' + C.monthLabel(mId) + ' anlegen</button>';
    openSheet('Neuen Monat erstellen', body, (sh) => {
      sh.querySelector('#cm-go').onclick = () => {
        const mode = sh.querySelector('input[name="mode"]:checked').value;
        const carry = sh.querySelector('#cm-carry') ? sh.querySelector('#cm-carry').checked : false;
        closeSheet();
        ui.month = mId;
        ui.view = 'budget';
        ui.planEdit = mode !== 'copyPlan';
        commit(() => C.createMonth(state, mId, mode, carry), C.monthLabel(mId) + ' angelegt');
        window.scrollTo(0, 0);
      };
    });
  }

  async function closeMonthFlow(id) {
    const c = C.computeMonth(state, id);
    const ok = await confirmDialog(C.monthLabel(id) + ' abschließen?', 'Es wird eine Zusammenfassung gespeichert (Restbudget ' + C.formatEUR(c.actualRemaining) + ', ' + c.overBudget.length + ' Überschreitung(en)). Der Monat ist danach vor Änderungen geschützt und kann jederzeit wieder geöffnet werden.', 'Abschließen');
    if (ok) { commit(() => C.closeMonth(state, id), C.monthLabel(id) + ' abgeschlossen'); ui.planEdit = false; render(); }
  }
  async function reopen(id) {
    const ok = await confirmDialog('Monat wieder öffnen?', C.monthLabel(id) + ' kann danach wieder bearbeitet werden. Schließe ihn nach der Korrektur erneut ab.', 'Wieder öffnen');
    if (ok) commit(() => C.reopenMonth(state, id), C.monthLabel(id) + ' ist wieder offen');
  }

  // ---------- Wiederkehrende Zahlungen ----------
  function openRecurringManager() {
    const list = Object.values(state.recurring).sort((a, b) => a.dueDay - b.dueDay);
    const body = '<p class="small muted" style="margin-top:0">Wiederkehrende Zahlungen werden nicht automatisch gebucht. Bestätige sie mit „Buchen“ – jede Zahlung kann pro Monat nur einmal gebucht werden.</p>' +
      (list.length ? '<div class="card list" style="box-shadow:none">' + list.map((r) => '<button class="li" data-rid="' + r.id + '"><span class="dot">' + r.dueDay + '.</span><div class="main"><div class="t">' + esc(r.name) + (r.active ? '' : ' (pausiert)') + '</div><div class="d">monatlich am ' + r.dueDay + '. · ' + esc(C.categoryName(state, { month: ui.month, categoryId: r.categoryId })) + '</div></div><span class="amt num">' + C.formatEUR(r.amount) + '</span></button>').join('') + '</div>' : '<p class="muted">Noch keine Einträge.</p>') +
      '<button class="btn primary block" data-new style="margin-top:12px">' + icon('plus') + ' Wiederkehrende Zahlung</button>';
    openSheet('Wiederkehrende Zahlungen', body, (sh) => {
      sh.addEventListener('click', (e) => {
        const b = e.target.closest('[data-rid]');
        if (b) openRecurringEdit(b.dataset.rid);
        if (e.target.closest('[data-new]')) openRecurringEdit(null);
      });
    });
  }
  function openRecurringEdit(id) {
    const r = id ? state.recurring[id] : null;
    const cats = allCategoryOptions().filter((c) => c.type !== 'income' || true);
    const body = '<label class="f"><span>Name</span><input class="input" id="re-name" maxlength="40" value="' + (r ? esc(r.name) : '') + '" placeholder="z. B. Handy-Tarif"></label>' +
      '<label class="f"><span>Betrag</span><input class="input num" id="re-amount" inputmode="decimal" placeholder="0,00" value="' + (r ? esc(C.centsToInput(r.amount)) : '') + '"></label>' +
      '<label class="f"><span>Kategorie</span><select class="input" id="re-cat">' + ['fixed', 'variable', 'income'].map((t) => '<optgroup label="' + TYPE_LABEL[t] + '">' + cats.filter((c) => c.type === t).map((c) => '<option value="' + c.id + '"' + (r && r.categoryId === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</optgroup>').join('') + '</select></label>' +
      '<label class="f"><span>Fällig am (Tag im Monat)</span><input class="input num" id="re-day" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="' + (r ? r.dueDay : '1') + '"></label>' +
      (r ? '<div class="toggle" style="margin-top:8px"><b>Aktiv</b><label class="switch"><input type="checkbox" id="re-active" ' + (r.active ? 'checked' : '') + '><i></i></label></div>' : '') +
      '<div class="err" id="re-err"></div><button class="btn primary block" id="re-save" style="margin-top:14px">Speichern</button>' +
      (r ? '<button class="btn danger block" id="re-del" style="margin-top:10px">Löschen</button><p class="small muted">Bereits gebuchte Zahlungen bleiben als Buchungen erhalten.</p>' : '');
    openSheet(r ? 'Wiederkehrende Zahlung' : 'Neue wiederkehrende Zahlung', body, (sh) => {
      const nameEl = sh.querySelector('#re-name');
      const catEl = sh.querySelector('#re-cat');
      if (!r) {
        catEl.onchange = () => { if (!nameEl.value.trim()) nameEl.value = catEl.options[catEl.selectedIndex].text; };
      }
      sh.querySelector('#re-save').onclick = () => {
        const data = {
          name: nameEl.value || catEl.options[catEl.selectedIndex].text,
          amount: C.parseAmount(sh.querySelector('#re-amount').value),
          categoryId: catEl.value, dueDay: sh.querySelector('#re-day').value,
          active: sh.querySelector('#re-active') ? sh.querySelector('#re-active').checked : true,
        };
        try { if (r) C.updateRecurring(state, id, data); else C.addRecurring(state, data); }
        catch (e) { sh.querySelector('#re-err').textContent = e.message; return; }
        persist(); render(); toast('Gespeichert'); openRecurringManager();
      };
      const del = sh.querySelector('#re-del');
      if (del) del.onclick = () => { commit(() => C.deleteRecurring(state, id), 'Gelöscht'); openRecurringManager(); };
    });
  }
  async function confirmRecurringFlow(id) {
    const r = state.recurring[id];
    const due = C.dueDateFor(r, ui.month);
    const body = '<div class="card flat">' + kv('Betrag', eur(r.amount)) + kv('Kategorie', esc(C.categoryName(state, { month: ui.month, categoryId: r.categoryId }))) + kv('Fällig', C.formatDate(due)) + '</div>' +
      '<label class="f"><span>Tatsächlicher Betrag (falls abweichend)</span><input class="input num" id="rc-amount" inputmode="decimal" value="' + esc(C.centsToInput(r.amount)) + '"></label>' +
      '<label class="f"><span>Buchungsdatum</span><input class="input" type="date" id="rc-date" value="' + (ui.month === C.currentMonthId() ? C.todayISO() : due) + '" min="' + ui.month + '-01" max="' + ui.month + '-' + C.daysInMonth(ui.month) + '"></label>' +
      '<div class="err" id="rc-err"></div><button class="btn primary block" id="rc-go" style="margin-top:14px">Als bezahlt buchen</button>';
    openSheet(r.name + ' buchen', body, (sh) => {
      sh.querySelector('#rc-go').onclick = () => {
        const amount = C.parseAmount(sh.querySelector('#rc-amount').value);
        if (!amount || amount <= 0) { sh.querySelector('#rc-err').textContent = 'Ungültiger Betrag.'; return; }
        try { C.confirmRecurring(state, id, ui.month, { amount, date: sh.querySelector('#rc-date').value }); }
        catch (e) { sh.querySelector('#rc-err').textContent = e.message; return; }
        closeSheet(); persist(); render(); toast('„' + r.name + '“ gebucht');
      };
    });
  }

  // ---------- Backup ----------
  function stamp() { const d = new Date(); return C.todayISO(d) + '_' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0'); }
  async function shareOrDownload(content, filename, mime) {
    if (window.__PREVIEW__) { toast('In der Vorschau sind Downloads gesperrt. In der installierten App funktioniert das.', { error: true }); return false; }
    const blob = new Blob([content], { type: mime });
    try {
      const file = new File([blob], filename, { type: mime });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
        await navigator.share({ files: [file], title: filename });
        return true;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return false;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  }
  async function doBackup() {
    const json = JSON.stringify(C.exportBackup(state), null, 1);
    const ok = await shareOrDownload(json, 'budget-backup_' + stamp() + '.json', 'application/json');
    if (ok) { state.meta.lastBackup = new Date().toISOString(); persist(); render(); toast('Backup erstellt'); }
    return ok;
  }
  function doRestore() {
    const input = document.getElementById('restore-file');
    input.value = '';
    input.onchange = async () => {
      const f = input.files[0];
      if (!f) return;
      let next;
      try { next = C.importBackup(await f.text()); } catch (e) { toast(e.message || 'Datei konnte nicht gelesen werden', { error: true }); return; }
      const nTx = Object.keys(next.transactions).length, nM = Object.keys(next.months).length;
      const ok = await confirmDialog('Backup wiederherstellen?', 'Das Backup enthält ' + nM + ' Monate und ' + nTx + ' Buchungen. Alle aktuellen Daten auf diesem Gerät werden dadurch ersetzt.', 'Wiederherstellen', true);
      if (!ok) return;
      await S.clearAll();
      state = next;
      ui.month = C.currentMonthId();
      if (!state.months[ui.month] && !Object.keys(state.months).length) C.createMonth(state, ui.month, 'fresh');
      await persist(); applyTheme(); render(); toast('Backup wiederhergestellt');
    };
    input.click();
  }
  async function doWipe() {
    const body = '<p>Damit werden <b>alle</b> Monate, Buchungen, Kategorien und Einstellungen gelöscht. Das kann nicht rückgängig gemacht werden.</p><button class="btn block" id="w-backup">Zuerst Backup erstellen</button><label class="f"><span>Tippe LÖSCHEN zur Bestätigung</span><input class="input" id="w-confirm" autocomplete="off" autocapitalize="characters"></label><button class="btn danger solid block" id="w-go" style="margin-top:14px" disabled>Endgültig löschen</button>';
    openSheet('Alle Daten löschen', body, (sh) => {
      const inp = sh.querySelector('#w-confirm');
      const go = sh.querySelector('#w-go');
      inp.oninput = () => { go.disabled = inp.value.trim().toUpperCase() !== 'LÖSCHEN'; };
      sh.querySelector('#w-backup').onclick = () => doBackup();
      go.onclick = async () => {
        closeSheet();
        await S.clearAll();
        state = C.initState();
        ui.month = C.currentMonthId(); ui.view = 'home';
        await persist(); applyTheme(); render(); toast('Alle Daten gelöscht');
      };
    });
  }

  // ---------- PIN ----------
  async function hashPin(pin, salt) {
    const data = new TextEncoder().encode(salt + ':' + pin);
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 2166136261; for (const b of data) { h ^= b; h = Math.imul(h, 16777619); } return 'f' + (h >>> 0).toString(16);
  }
  function pinPad(title, onDone, opts) {
    opts = opts || {};
    let pin = '';
    const el = document.createElement('div');
    el.className = 'lock';
    el.innerHTML = '<div style="color:var(--sage-strong)">' + icon('lock') + '</div><div style="font-size:19px;font-weight:650" id="pin-title">' + esc(title) + '</div><div class="pin-dots">' + '<i></i>'.repeat(4) + '</div><div class="pad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => '<button data-n="' + n + '">' + n + '</button>').join('') + '<button class="ghost" data-x>' + (opts.cancel ? 'Abbrechen' : '') + '</button><button data-n="0">0</button><button class="ghost" data-del>Löschen</button></div>';
    document.body.appendChild(el);
    const dots = () => el.querySelectorAll('.pin-dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
    el.addEventListener('click', async (e) => {
      const n = e.target.closest('[data-n]');
      if (n && pin.length < 4) {
        pin += n.dataset.n; dots();
        if (pin.length === 4) {
          const res = await onDone(pin);
          if (res === true) el.remove();
          else if (res === false) { pin = ''; dots(); }
          else { el.querySelector('.pin-dots').classList.add('shake'); if (typeof res === 'string') el.querySelector('#pin-title').textContent = res; setTimeout(() => { pin = ''; dots(); el.querySelector('.pin-dots').classList.remove('shake'); }, 400); }
        }
      }
      if (e.target.closest('[data-del]')) { pin = pin.slice(0, -1); dots(); }
      if (e.target.closest('[data-x]') && opts.cancel) { el.remove(); opts.cancel(); }
    });
    return el;
  }
  function lockApp() {
    if (!state.meta.settings.pinHash || ui.locked) return;
    ui.locked = true;
    closeSheet(true);
    app.innerHTML = '';
    pinPad('PIN eingeben', async (pin) => {
      const h = await hashPin(pin, state.meta.settings.pinSalt);
      if (h === state.meta.settings.pinHash) { ui.locked = false; render(); return true; }
      return 'Falsche PIN';
    });
  }
  function setPinFlow() {
    let first = null;
    pinPad('Neue 4-stellige PIN', async (pin) => {
      if (!first) { first = pin; document.getElementById('pin-title').textContent = 'PIN wiederholen'; return false; }
      if (pin !== first) { first = null; return 'Stimmt nicht überein – neue PIN'; }
      const salt = Math.random().toString(36).slice(2);
      state.meta.settings.pinSalt = salt;
      state.meta.settings.pinHash = await hashPin(pin, salt);
      persist(); render(); toast('PIN aktiviert');
      return true;
    }, { cancel: () => render() });
  }
  function verifyPinThen(fn) {
    pinPad('Aktuelle PIN', async (pin) => {
      const h = await hashPin(pin, state.meta.settings.pinSalt);
      if (h !== state.meta.settings.pinHash) return 'Falsche PIN';
      setTimeout(fn, 0);
      return true;
    }, { cancel: () => render() });
  }

  // ================= EVENTS =================
  app.addEventListener('click', async (e) => {
    const nav = e.target.closest('[data-nav]');
    if (nav) {
      ui.view = nav.dataset.nav;
      if (ui.view !== 'budget') ui.planEdit = false;
      ui._searchFocus = false;
      render(); window.scrollTo(0, 0); return;
    }
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act;
    const id = a.dataset.id;
    switch (act) {
      case 'month-prev': ui.month = C.addMonths(ui.month, -1); ui.planEdit = false; render(); break;
      case 'month-next': ui.month = C.addMonths(ui.month, 1); ui.planEdit = false; render(); break;
      case 'month-pick': openMonthPicker(); break;
      case 'quick-add': openTxForm({ kind: 'expense' }); break;
      case 'create-month': openCreateMonth(a.dataset.month); break;
      case 'create-next': {
        const nx = C.addMonths(ui.month, 1);
        if (state.months[nx]) { ui.month = nx; render(); toast(C.monthLabel(nx) + ' existiert bereits'); } else openCreateMonth(nx);
        break;
      }
      case 'cat-detail': openCategoryDetail(id); break;
      case 'tx-edit': openTxForm({ txId: id }); break;
      case 'plan-edit': ui.planEdit = !ui.planEdit; render(); break;
      case 'cats': openCategoryManager(); break;
      case 'cat-add': openCategoryEdit(null, a.dataset.type); break;
      case 'copy-plan': {
        const ok = await confirmDialog('Planung übernehmen?', 'Die geplanten Beträge aus ' + C.monthLabel(C.previousExistingMonth(state, ui.month)) + ' ersetzen die aktuelle Planung. Buchungen bleiben unverändert.', 'Übernehmen');
        if (ok) commit(() => C.copyPlanFromPrevious(state, ui.month), 'Planung übernommen');
        break;
      }
      case 'close-month': closeMonthFlow(ui.month); break;
      case 'reopen': reopen(ui.month); break;
      case 'carry-refresh': commit(() => C.setCarryover(state, ui.month, true), 'Übertrag aktualisiert'); break;
      case 'rec-confirm': confirmRecurringFlow(id); break;
      case 'rec-manage': openRecurringManager(); break;
      case 'rec-add': openRecurringEdit(null); break;
      case 'stats-tab': ui.statsTab = a.dataset.tab; render(); break;
      case 'year-prev': ui.year = String(+ui.year - 1); render(); break;
      case 'year-next': ui.year = String(+ui.year + 1); render(); break;
      case 'archive-open': openArchiveMonth(id); break;
      case 'theme': state.meta.settings.theme = a.dataset.v; applyTheme(); persist(); render(); break;
      case 'pin-change': verifyPinThen(setPinFlow); break;
      case 'backup': doBackup(); break;
      case 'restore': doRestore(); break;
      case 'csv': shareOrDownload(C.exportCSV(state), 'budget-buchungen_' + stamp() + '.csv', 'text/csv;charset=utf-8'); break;
      case 'wipe': doWipe(); break;
      case 'filters-reset': ui.filters = { q: '', kind: 'all', cat: '', scope: 'month', from: '', to: '' }; render(); break;
    }
  });
  app.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.act === 'carry-toggle') { commit(() => C.setCarryover(state, ui.month, t.checked), t.checked ? 'Übertrag aktiviert' : 'Übertrag entfernt'); return; }
    if (t.dataset.act === 'pin-toggle') {
      if (t.checked) setPinFlow();
      else verifyPinThen(() => { state.meta.settings.pinHash = null; state.meta.settings.pinSalt = null; persist(); render(); toast('PIN entfernt'); });
      return;
    }
    if (t.dataset.act === 'year-pick') { ui.year = t.value; render(); return; }
    if (t.dataset.plan) {
      const v = t.value.trim();
      const cents = v === '' ? 0 : C.parseAmount(v);
      if (cents === null || cents < 0) { toast('Ungültiger Betrag: ' + v, { error: true }); t.value = C.centsToInput(C.findCat(month(), t.dataset.plan).planned); return; }
      commit(() => C.setPlanned(state, ui.month, t.dataset.plan, cents));
      return;
    }
    if (t.dataset.filter && t.dataset.filter !== 'q') { ui.filters[t.dataset.filter] = t.value; ui._searchFocus = false; render(); }
  });
  app.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.filter === 'q') { ui.filters.q = t.value; ui._searchFocus = true; render(); }
  });
  app.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.dataset.plan) {
      e.preventDefault();
      const inputs = Array.from(app.querySelectorAll('[data-plan]'));
      const i = inputs.indexOf(e.target);
      const nextId = inputs[i + 1] && inputs[i + 1].dataset.plan;
      e.target.blur();
      if (nextId) { const n = app.querySelector('[data-plan="' + nextId + '"]'); if (n) n.focus(); }
    }
  });

  function openMonthPicker() {
    const y = +ui.month.slice(0, 4);
    let year = y;
    const draw = (sh) => {
      sh.querySelector('.sheet-body').innerHTML = '<div class="month-switch" style="justify-content:center"><button class="icon-btn" data-y="-1" aria-label="Vorheriges Jahr">' + icon('left') + '</button><b style="font-size:18px;padding:0 10px">' + year + '</b><button class="icon-btn" data-y="1" aria-label="Nächstes Jahr">' + icon('right') + '</button></div>' +
        '<div class="cat-grid" style="grid-template-columns:repeat(3,1fr);margin-top:10px">' + C.MONTHS_DE.map((n, i) => {
          const id = year + '-' + String(i + 1).padStart(2, '0');
          const m = state.months[id];
          return '<button data-m="' + id + '" class="' + (id === ui.month ? 'on' : '') + '" style="min-height:58px">' + n.slice(0, 3) + '<br><span class="small" style="opacity:.7">' + (m ? (m.status === 'closed' ? 'abgeschl.' : 'offen') : '–') + '</span></button>';
        }).join('') + '</div><button class="btn block" data-today style="margin-top:12px">Aktueller Monat</button>';
    };
    openSheet('Monat wählen', '', (sh) => {
      draw(sh);
      sh.addEventListener('click', (e) => {
        const yb = e.target.closest('[data-y]');
        if (yb) { year += +yb.dataset.y; draw(sh); return; }
        const mb = e.target.closest('[data-m]');
        if (mb) { ui.month = mb.dataset.m; ui.planEdit = false; closeSheet(); render(); return; }
        if (e.target.closest('[data-today]')) { ui.month = C.currentMonthId(); closeSheet(); render(); }
      });
    });
  }

  // Sperre beim Zurückkehren nach mehr als 60 Sekunden im Hintergrund
  document.addEventListener('visibilitychange', () => {
    if (!state) return;
    if (document.hidden) { ui.hiddenAt = Date.now(); return; }
    if (ui.hiddenAt && Date.now() - ui.hiddenAt > 60000) {
      if (state.meta.settings.pinHash) lockApp();
      // Nach längerer Pause wieder den aktuellen Kalendermonat zeigen
      if (ui.month !== C.currentMonthId() && Date.now() - ui.hiddenAt > 30 * 60000) { ui.month = C.currentMonthId(); render(); }
    }
  });

  // ================= START =================
  async function start() {
    await S.init();
    try { state = await S.load(); } catch (e) { console.error(e); state = null; }
    if (!state) { state = C.initState(); await persist(); }
    // Beim Öffnen immer den aktuellen Kalendermonat anzeigen
    ui.month = C.currentMonthId();
    ui.year = ui.month.slice(0, 4);
    if (!state.months[ui.month] && !C.previousExistingMonth(state, ui.month)) { C.createMonth(state, ui.month, 'fresh'); persist(); }
    applyTheme();
    S.requestPersist();
    if (state.meta.settings.pinHash) lockApp(); else render();
    const secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if ('serviceWorker' in navigator && secure && !window.__NO_SW__) {
      navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service Worker nicht registriert', e));
    }
    window.__budgetReady = true;
  }
  // Für automatische Tests
  window.__budget = { get state() { return state; }, ui, render };
  start();
})();
