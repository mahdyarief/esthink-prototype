// Chat markdown renderer — port of HEAD:src/components/ChatMarkdown.jsx +
// HEAD:src/components/markdownParse.js (parseInline / parseMarkdown) to plain JS.
// Pure functions returning Safe values; no libs, no network.
(function () {
  'use strict';
  var h = App.h;

  function parseInline(text) {
    var tokens = [];
    var re = /\*\*([^*]+)\*\*|`([^`]+)`/g;
    var last = 0, m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) tokens.push({ type: 'text', value: text.slice(last, m.index) });
      if (m[1] !== undefined) tokens.push({ type: 'bold', value: m[1] });
      else tokens.push({ type: 'code', value: m[2] });
      last = m.index + m[0].length;
    }
    if (last < text.length) tokens.push({ type: 'text', value: text.slice(last) });
    return tokens;
  }

  function splitRow(row) {
    var r = row.trim();
    if (r.charAt(0) === '|') r = r.slice(1);
    if (r.slice(-1) === '|') r = r.slice(0, -1);
    return r.split('|').map(function (c) { return c.trim(); });
  }
  function isTableSeparator(row) {
    if (!row || row.indexOf('-') === -1 || row.indexOf('|') === -1) return false;
    var cells = splitRow(row);
    return cells.length > 0 && cells.every(function (c) { return /^:?-{1,}:?$/.test(c); });
  }
  var BULLET = /^\s*[-*–•]\s+(.*)$/;
  var ORDERED = /^\s*(\d+)[.)]\s+(.*)$/;
  var HEADING = /^\s*(#{1,4})\s+(.*)$/;
  function isListLine(line) { return BULLET.test(line) || ORDERED.test(line); }
  function startsSpecial(lines, i) {
    var line = lines[i];
    if (line == null || line.trim() === '') return true;
    if (HEADING.test(line) || isListLine(line)) return true;
    if (line.indexOf('|') !== -1 && isTableSeparator(lines[i + 1] || '')) return true;
    return false;
  }

  function parseMarkdown(input) {
    var lines = String(input == null ? '' : input).replace(/\r\n/g, '\n').split('\n');
    var blocks = [], i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (line.trim() === '') { i++; continue; }
      if (line.indexOf('|') !== -1 && isTableSeparator(lines[i + 1] || '')) {
        var header = splitRow(line), rows = [], j = i + 2;
        while (j < lines.length && lines[j].indexOf('|') !== -1 && lines[j].trim() !== '') {
          rows.push(splitRow(lines[j])); j++;
        }
        blocks.push({ type: 'table', header: header, rows: rows });
        i = j; continue;
      }
      var hm = line.match(HEADING);
      if (hm) { blocks.push({ type: 'heading', level: hm[1].length, tokens: parseInline(hm[2]) }); i++; continue; }
      if (isListLine(line)) {
        var items = [], ordered = false;
        while (i < lines.length && isListLine(lines[i])) {
          var om = lines[i].match(ORDERED);
          if (om) { ordered = true; items.push({ marker: om[1] + '.', tokens: parseInline(om[2]) }); }
          else { var bm = lines[i].match(BULLET); items.push({ marker: null, tokens: parseInline(bm[1]) }); }
          i++;
        }
        blocks.push({ type: 'list', ordered: ordered, items: items });
        continue;
      }
      var para = [line]; i++;
      while (i < lines.length && lines[i].trim() !== '' && !startsSpecial(lines, i)) { para.push(lines[i]); i++; }
      blocks.push({ type: 'para', tokens: parseInline(para.join('\n')) });
    }
    return blocks;
  }

  function inlineHtml(tokens) {
    return (tokens || []).map(function (t) {
      if (t.type === 'bold') return h`<strong style="color:var(--text-100);font-weight:700">${t.value}</strong>`;
      if (t.type === 'code') return h`<code style="font-family:var(--font-mono);font-size:0.9em;background:var(--bg-elevated);border:1px solid var(--border-dim);border-radius:4px;padding:1px 5px;color:var(--cyan)">${t.value}</code>`;
      return h`<span style="white-space:pre-wrap">${t.value}</span>`;
    });
  }

  function chatMarkdown(text) {
    var blocks = parseMarkdown(text);
    return h`<div style="display:flex;flex-direction:column;gap:10px">${blocks.map(function (b, i) {
      if (b.type === 'heading') {
        var size = b.level <= 1 ? 15 : b.level === 2 ? 14 : 13;
        return h`<div style="font-family:var(--font-display);font-weight:700;font-size:${size}px;color:var(--text-100);margin-top:${i ? 2 : 0}px">${inlineHtml(b.tokens)}</div>`;
      }
      if (b.type === 'list') {
        return h`<div style="display:flex;flex-direction:column;gap:5px">${b.items.map(function (it) {
          return h`<div style="display:flex;gap:8px;align-items:flex-start">${it.marker
            ? h`<span style="flex-shrink:0;font-family:var(--font-mono);font-size:12px;font-weight:700;color:var(--cyan);min-width:16px">${it.marker}</span>`
            : h`<span style="flex-shrink:0;width:5px;height:5px;border-radius:50%;background:var(--cyan);display:block;margin-top:7px"></span>`}<span style="flex:1;line-height:1.6">${inlineHtml(it.tokens)}</span></div>`;
        })}</div>`;
      }
      if (b.type === 'table') {
        return h`<div style="overflow-x:auto;border:1px solid var(--border-dim);border-radius:6px"><div class="table-container"><table class="table" style="border-collapse:collapse;width:100%;font-size:12px"><thead><tr>${b.header.map(function (hh) {
          return h`<th style="text-align:left;padding:7px 10px;background:var(--bg-elevated);color:var(--text-200);font-weight:600;border-bottom:1px solid var(--border-base);white-space:nowrap">${inlineHtml(parseInline(hh))}</th>`;
        })}</tr></thead><tbody>${b.rows.map(function (r, ri) {
          return h`<tr>${r.map(function (c) {
            return h`<td style="padding:7px 10px;color:var(--text-100);vertical-align:top;border-bottom:${ri < b.rows.length - 1 ? '1px solid var(--border-dim)' : 'none'}">${inlineHtml(parseInline(c))}</td>`;
          })}</tr>`;
        })}</tbody></table></div></div>`;
      }
      return h`<div style="line-height:1.7">${inlineHtml(b.tokens)}</div>`;
    })}</div>`;
  }

  window.ChatMarkdownRender = { parseInline: parseInline, parseMarkdown: parseMarkdown, inlineHtml: inlineHtml, render: chatMarkdown };
})();
