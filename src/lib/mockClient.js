esp.define("lib/mockClient.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.mockClient = void 0;
var _mockData = require("./mockData");
// ============================================================================
// Mock Supabase client — a tiny in-memory stand-in used ONLY for local preview
// (activated by VITE_USE_MOCK=1). Implements the fluent query chain that
// src/lib/api.js relies on: from().select().eq().like().order()/single()/
// maybeSingle(), plus insert/update/delete/upsert. Data lives in memory
// (resets on reload). Never used in production.
// ============================================================================

const store = (0, _mockData.buildStore)();
let _seq = 1000;
const uid = () => {
  let id;
  do {
    id = `mock_${++_seq}_${Math.random().toString(36).slice(2, 6)}`;
  } while (Object.keys(store).some(t => (store[t] || []).some(r => r && r.id === id)));
  return id;
};
// Perubahan buatan pengguna disimpan per organisasi/tenant di localStorage
// sebagai overlay di atas data contoh; data contoh tidak pernah diubah.
const PERSIST_PREFIX = 'mock_client_v1:';
const PERSIST_TABLES = { tickets: true, ticket_timeline: true };
function shouldPersist(table) {
  return !!PERSIST_TABLES[table];
}
function persistKeyFor(table, row) {
  let scope = 'global';
  if (row && row.tenant_id != null) scope = 't:' + row.tenant_id;
  else if (table === 'ticket_timeline' && row && row.ticket_id) {
    const t = (store.tickets || []).find(x => x && x.id === row.ticket_id);
    if (t && t.tenant_id != null) scope = 't:' + t.tenant_id;
  }
  return PERSIST_PREFIX + scope + ':' + table;
}
function persistRead(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    if (raw && typeof raw === 'object' && raw.rows && typeof raw.rows === 'object') return raw;
  } catch (e) {/* abaikan */}
  return {
    rows: {}
  };
}
function persistWrite(table, row, deleted) {
  if (!shouldPersist(table)) return;
  const key = persistKeyFor(table, row);
  const data = persistRead(key);
  data.rows[row && row.id || (row || deleted).id] = deleted ? null : row;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    const msg = 'Penyimpanan penuh atau tidak tersedia — perubahan tidak tersimpan.';
    try {
      if (typeof window !== 'undefined' && window.App && window.App.ui && typeof window.App.ui.toast === 'function') window.App.ui.toast('error', msg);
    } catch (e2) {/* abaikan */}
    throw new Error(msg);
  }
}
function applyPersisted() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(PERSIST_PREFIX) === 0) keys.push(k);
    }
    keys.sort().forEach(k => {
      const rest = k.slice(PERSIST_PREFIX.length);
      const idx = rest.lastIndexOf(':');
      if (idx < 0) return;
      const table = rest.slice(idx + 1);
      if (!shouldPersist(table)) return;
      let data = null;
      try {
        data = JSON.parse(localStorage.getItem(k) || 'null');
      } catch (e) {
        data = null;
      }
      if (!data || typeof data !== 'object' || !data.rows || typeof data.rows !== 'object') return;
      const rows = store[table] || (store[table] = []);
      Object.keys(data.rows).forEach(id => {
        const row = data.rows[id];
        const at = rows.findIndex(r => r && r.id === id);
        if (row == null) {
          if (at >= 0) rows.splice(at, 1);
        } else if (at >= 0) {
          rows[at] = Object.assign({}, rows[at], row);
        } else {
          rows.push(row);
        }
      });
    });
  } catch (e) {/* abaikan */}
}
applyPersisted();
class QB {
  constructor(table) {
    this.table = table;
    this._filters = [];
    this._order = null;
    this._asc = true;
    this._mode = 'select';
    this._payload = null;
    this._single = false;
    this._maybe = false;
    this._onConflict = null;
  }
  select() {
    return this;
  } // no-op; keeps current mode
  eq(col, val) {
    this._filters.push(['eq', col, val]);
    return this;
  }
  like(col, val) {
    this._filters.push(['like', col, val]);
    return this;
  }
  order(col, opts) {
    this._order = col;
    this._asc = !(opts && opts.ascending === false);
    return this;
  }
  single() {
    this._single = true;
    return this;
  }
  maybeSingle() {
    this._maybe = true;
    return this;
  }
  insert(row) {
    this._mode = 'insert';
    this._payload = row;
    return this;
  }
  update(patch) {
    this._mode = 'update';
    this._payload = patch;
    return this;
  }
  delete() {
    this._mode = 'delete';
    return this;
  }
  upsert(row, opts) {
    this._mode = 'upsert';
    this._payload = row;
    this._onConflict = opts && opts.onConflict;
    return this;
  }
  _rows() {
    return store[this.table] || (store[this.table] = []);
  }
  _match(r) {
    return this._filters.every(([op, col, val]) => {
      const cell = r[col];
      if (op === 'eq') return cell === val;
      if (op === 'like') {
        const p = String(val).replace(/%/g, '');
        return String(cell ?? '').includes(p);
      }
      return true;
    });
  }
  _exec() {
    const rows = this._rows();
    try {
      if (this._mode === 'select') {
        let out = rows.filter(r => this._match(r));
        if (this._order) out = [...out].sort((a, b) => {
          const x = a[this._order],
            y = b[this._order];
          return (x > y ? 1 : x < y ? -1 : 0) * (this._asc ? 1 : -1);
        });
        if (this._single) return {
          data: out[0] ?? null,
          error: out.length ? null : {
            message: 'no rows'
          }
        };
        if (this._maybe) return {
          data: out[0] ?? null,
          error: null
        };
        return {
          data: out,
          error: null
        };
      }
      if (this._mode === 'insert') {
        const row = {
          id: uid(),
          ...this._payload
        };
        persistWrite(this.table, row, false);
        rows.push(row);
        return {
          data: this._single ? row : [row],
          error: null
        };
      }
      if (this._mode === 'update') {
        const hit = rows.filter(r => this._match(r));
        hit.forEach(r => {
          const prev = Object.assign({}, r);
          Object.assign(r, this._payload);
          try {
            persistWrite(this.table, r, false);
          } catch (e) {
            Object.keys(r).forEach(k => delete r[k]);
            Object.assign(r, prev);
            throw e;
          }
        });
        return {
          data: this._single ? hit[0] ?? null : hit,
          error: null
        };
      }
      if (this._mode === 'delete') {
        const hit = rows.filter(r => this._match(r));
        hit.forEach(r => persistWrite(this.table, r, true));
        store[this.table] = rows.filter(r => !this._match(r));
        return {
          data: null,
          error: null
        };
      }
      if (this._mode === 'upsert') {
        const key = this._onConflict || 'id';
        const existing = rows.find(r => r[key] === this._payload[key]);
        if (existing) {
          const prev = Object.assign({}, existing);
          Object.assign(existing, this._payload);
          try {
            persistWrite(this.table, existing, false);
          } catch (e) {
            Object.keys(existing).forEach(k => delete existing[k]);
            Object.assign(existing, prev);
            throw e;
          }
          return {
            data: this._single ? existing : [existing],
            error: null
          };
        }
        const row = {
          id: uid(),
          ...this._payload
        };
        persistWrite(this.table, row, false);
        rows.push(row);
        return {
          data: this._single ? row : [row],
          error: null
        };
      }
      return {
        data: null,
        error: null
      };
    } catch (e) {
      return {
        data: null,
        error: e
      };
    }
  }
  then(onFulfilled, onRejected) {
    return Promise.resolve(this._exec()).then(onFulfilled, onRejected);
  }
}
const mockClient = exports.mockClient = {
  from: table => new QB(table),
  snapshot: table => (store[table] || []).slice()
};
});
