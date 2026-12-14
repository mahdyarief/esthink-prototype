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
const uid = () => `mock_${++_seq}`;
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
        rows.push(row);
        return {
          data: this._single ? row : [row],
          error: null
        };
      }
      if (this._mode === 'update') {
        const hit = rows.filter(r => this._match(r));
        hit.forEach(r => Object.assign(r, this._payload));
        return {
          data: this._single ? hit[0] ?? null : hit,
          error: null
        };
      }
      if (this._mode === 'delete') {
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
          Object.assign(existing, this._payload);
          return {
            data: this._single ? existing : [existing],
            error: null
          };
        }
        const row = {
          id: uid(),
          ...this._payload
        };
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
  from: table => new QB(table)
};
});
