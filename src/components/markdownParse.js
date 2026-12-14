// Minimal, dependency-free Markdown parser tuned to the assistant's output.
// Returns a flat list of block objects that <ChatMarkdown> renders. Kept pure
// (no JSX/React) so the parsing logic can be unit-tested in isolation.

// Inline tokenizer: **bold**, `code`, otherwise plain text.
export function parseInline(text) {
  const tokens = []
  const re = /\*\*([^*]+)\*\*|`([^`]+)`/g
  let last = 0
  let m
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) tokens.push({ type: 'text', value: text.slice(last, m.index) })
    if (m[1] !== undefined) tokens.push({ type: 'bold', value: m[1] })
    else tokens.push({ type: 'code', value: m[2] })
    last = m.index + m[0].length
  }
  if (last < text.length) tokens.push({ type: 'text', value: text.slice(last) })
  return tokens
}

function splitRow(row) {
  let r = row.trim()
  if (r.startsWith('|')) r = r.slice(1)
  if (r.endsWith('|')) r = r.slice(0, -1)
  return r.split('|').map((c) => c.trim())
}

// A GFM table separator row, e.g. "| --- | :--: |".
function isTableSeparator(row) {
  if (!row || row.indexOf('-') === -1 || row.indexOf('|') === -1) return false
  const cells = splitRow(row)
  return cells.length > 0 && cells.every((c) => /^:?-{1,}:?$/.test(c))
}

const BULLET = /^\s*[-*–•]\s+(.*)$/
const ORDERED = /^\s*(\d+)[.)]\s+(.*)$/
const HEADING = /^\s*(#{1,4})\s+(.*)$/

function isListLine(line) {
  return BULLET.test(line) || ORDERED.test(line)
}

// True if line i begins a non-paragraph block (so paragraph gathering stops).
function startsSpecial(lines, i) {
  const line = lines[i]
  if (line == null || line.trim() === '') return true
  if (HEADING.test(line) || isListLine(line)) return true
  if (line.includes('|') && isTableSeparator(lines[i + 1] || '')) return true
  return false
}

export function parseMarkdown(input) {
  const lines = String(input == null ? '' : input).replace(/\r\n/g, '\n').split('\n')
  const blocks = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (line.trim() === '') { i++; continue }

    // Table — header row followed by a separator row.
    if (line.includes('|') && isTableSeparator(lines[i + 1] || '')) {
      const header = splitRow(line)
      const rows = []
      let j = i + 2
      while (j < lines.length && lines[j].includes('|') && lines[j].trim() !== '') {
        rows.push(splitRow(lines[j]))
        j++
      }
      blocks.push({ type: 'table', header, rows })
      i = j
      continue
    }

    // Heading
    const hm = line.match(HEADING)
    if (hm) {
      blocks.push({ type: 'heading', level: hm[1].length, tokens: parseInline(hm[2]) })
      i++
      continue
    }

    // List (bullet or ordered; a run of consecutive list lines)
    if (isListLine(line)) {
      const items = []
      let ordered = false
      while (i < lines.length && isListLine(lines[i])) {
        const om = lines[i].match(ORDERED)
        if (om) {
          ordered = true
          items.push({ marker: `${om[1]}.`, tokens: parseInline(om[2]) })
        } else {
          const bm = lines[i].match(BULLET)
          items.push({ marker: null, tokens: parseInline(bm[1]) })
        }
        i++
      }
      blocks.push({ type: 'list', ordered, items })
      continue
    }

    // Paragraph — gather until a blank line or the start of another block.
    const para = [line]
    i++
    while (i < lines.length && lines[i].trim() !== '' && !startsSpecial(lines, i)) {
      para.push(lines[i])
      i++
    }
    blocks.push({ type: 'para', tokens: parseInline(para.join('\n')) })
  }
  return blocks
}
