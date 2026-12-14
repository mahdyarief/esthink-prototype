esp.define("lib/aiThreads.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.threadTitle = exports.saveThreads = exports.relTime = exports.newThreadId = exports.loadThreads = void 0;
// Riwayat percakapan AI Chat — disimpan per tenant + user di localStorage.
// Satu "thread" = satu sesi percakapan { id, title, msgs, createdAt, updatedAt }.
const key = (tid, who) => `atlasone_aichat_threads_${tid}_${who}`;
const loadThreads = (tid, who) => {
  try {
    return JSON.parse(localStorage.getItem(key(tid, who)) || '[]');
  } catch {
    return [];
  }
};
exports.loadThreads = loadThreads;
const saveThreads = (tid, who, threads) => {
  try {
    localStorage.setItem(key(tid, who), JSON.stringify(threads));
  } catch {}
};
exports.saveThreads = saveThreads;
const newThreadId = () => 'th_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Judul thread diambil dari pertanyaan pertama pengguna.
exports.newThreadId = newThreadId;
const threadTitle = (msgs = []) => {
  const first = msgs.find(m => m.role === 'user' && m.text);
  if (!first) return 'Chat baru';
  const t = first.text.trim().replace(/\s+/g, ' ');
  return t.length > 42 ? t.slice(0, 42) + '…' : t;
};

// Waktu relatif ringkas (baru saja / 5m / 3j / 2h / 04 Agu).
exports.threadTitle = threadTitle;
const relTime = ts => {
  if (!ts) return '';
  const d = Date.now() - ts;
  const m = Math.floor(d / 60000),
    h = Math.floor(d / 3600000),
    day = Math.floor(d / 86400000);
  if (m < 1) return 'baru saja';
  if (m < 60) return `${m}m`;
  if (h < 24) return `${h}j`;
  if (day < 7) return `${day}h`;
  try {
    return new Date(ts).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short'
    });
  } catch {
    return '';
  }
};
exports.relTime = relTime;
});
