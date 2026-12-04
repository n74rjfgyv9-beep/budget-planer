/*
 * Budget-Planer – Speicherschicht (IndexedDB).
 * Jede Änderung wird sofort geschrieben. Es werden nur geänderte Datensätze gespeichert.
 * Fällt IndexedDB aus (z. B. in manchen Vorschau-Umgebungen), läuft die App im Speicher weiter und warnt.
 */
(function (root) {
  'use strict';
  const DB_NAME = 'budget-planer';
  const DB_VERSION = 1;
  const STORES = ['meta', 'months', 'transactions', 'recurring'];

  function req(r) {
    return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  }
  function open() {
    return new Promise((res, rej) => {
      let r;
      try { r = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { rej(e); return; }
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
        if (!db.objectStoreNames.contains('months')) db.createObjectStore('months', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('transactions')) {
          const t = db.createObjectStore('transactions', { keyPath: 'id' });
          t.createIndex('month', 'month');
        }
        if (!db.objectStoreNames.contains('recurring')) db.createObjectStore('recurring', { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('Datenbank blockiert'));
    });
  }

  const Store = {
    db: null,
    persistent: false,
    snapshot: { meta: '', months: new Map(), transactions: new Map(), recurring: new Map() },

    async init() {
      try {
        if (!('indexedDB' in root)) throw new Error('kein IndexedDB');
        this.db = await open();
        this.persistent = true;
      } catch (e) {
        console.warn('IndexedDB nicht verfügbar – Daten nur im Speicher', e);
        this.db = null;
        this.persistent = false;
      }
      return this.persistent;
    },

    async load() {
      if (!this.db) return null;
      const tx = this.db.transaction(STORES, 'readonly');
      const meta = await req(tx.objectStore('meta').get('meta'));
      if (!meta) return null;
      const [months, transactions, recurring] = await Promise.all([
        req(tx.objectStore('months').getAll()),
        req(tx.objectStore('transactions').getAll()),
        req(tx.objectStore('recurring').getAll()),
      ]);
      const state = { meta, months: {}, transactions: {}, recurring: {} };
      months.forEach((m) => { state.months[m.id] = m; });
      transactions.forEach((t) => { state.transactions[t.id] = t; });
      recurring.forEach((r) => { state.recurring[r.id] = r; });
      this.remember(state);
      return state;
    },

    remember(state) {
      this.snapshot.meta = JSON.stringify(state.meta);
      ['months', 'transactions', 'recurring'].forEach((k) => {
        const map = new Map();
        Object.values(state[k]).forEach((v) => map.set(v.id, JSON.stringify(v)));
        this.snapshot[k] = map;
      });
    },

    // Schreibt alle Unterschiede zum letzten gespeicherten Stand in einer Transaktion
    async save(state) {
      if (!this.db) return false;
      const tx = this.db.transaction(STORES, 'readwrite');
      const done = new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('Abgebrochen')); });
      const metaStr = JSON.stringify(state.meta);
      if (metaStr !== this.snapshot.meta) tx.objectStore('meta').put(state.meta, 'meta');
      const next = { meta: metaStr };
      ['months', 'transactions', 'recurring'].forEach((k) => {
        const store = tx.objectStore(k);
        const old = this.snapshot[k];
        const map = new Map();
        Object.values(state[k]).forEach((v) => {
          const s = JSON.stringify(v);
          map.set(v.id, s);
          if (old.get(v.id) !== s) store.put(v);
        });
        old.forEach((_, id) => { if (!map.has(id)) store.delete(id); });
        next[k] = map;
      });
      await done;
      this.snapshot = next;
      return true;
    },

    async clearAll() {
      if (!this.db) return;
      const tx = this.db.transaction(STORES, 'readwrite');
      STORES.forEach((s) => tx.objectStore(s).clear());
      await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
      this.snapshot = { meta: '', months: new Map(), transactions: new Map(), recurring: new Map() };
    },

    // Bittet den Browser, die Daten nicht automatisch zu löschen (Safari/Chrome entscheiden selbst)
    async requestPersist() {
      try {
        if (navigator.storage && navigator.storage.persist) {
          if (await navigator.storage.persisted()) return true;
          return await navigator.storage.persist();
        }
      } catch (e) { /* ignorieren */ }
      return false;
    },
    async estimate() {
      try { if (navigator.storage && navigator.storage.estimate) return await navigator.storage.estimate(); } catch (e) { /* */ }
      return null;
    },
  };

  root.BudgetStore = Store;
})(typeof self !== 'undefined' ? self : this);
