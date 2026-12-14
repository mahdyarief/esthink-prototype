import { parseMarkdown, parseInline } from './markdownParse'

// Renders a list of inline tokens (text / **bold** / `code`).
function Inline({ tokens }) {
  return tokens.map((t, i) => {
    if (t.type === 'bold') {
      return (
        <strong key={i} style={{ color: 'var(--text-100)', fontWeight: 700 }}>{t.value}</strong>
      )
    }
    if (t.type === 'code') {
      return (
        <code key={i} style={{
          fontFamily: 'var(--font-mono)', fontSize: '0.9em',
          background: 'var(--bg-elevated)', border: '1px solid var(--border-dim)',
          borderRadius: 4, padding: '1px 5px', color: 'var(--cyan)',
        }}>{t.value}</code>
      )
    }
    return <span key={i} style={{ whiteSpace: 'pre-wrap' }}>{t.value}</span>
  })
}

// Lightweight Markdown renderer for assistant messages — turns the model's
// **bold**, bullet/numbered lists, and pipe tables into themed rich text instead
// of showing raw "**" asterisks.
export default function ChatMarkdown({ text }) {
  const blocks = parseMarkdown(text)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {blocks.map((b, i) => {
        if (b.type === 'heading') {
          const size = b.level <= 1 ? 15 : b.level === 2 ? 14 : 13
          return (
            <div key={i} style={{
              fontFamily: 'var(--font-display)', fontWeight: 700,
              fontSize: size, color: 'var(--text-100)', marginTop: i ? 2 : 0,
            }}>
              <Inline tokens={b.tokens} />
            </div>
          )
        }

        if (b.type === 'list') {
          return (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {b.items.map((it, j) => (
                <div key={j} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  {it.marker ? (
                    <span style={{
                      flexShrink: 0, fontFamily: 'var(--font-mono)', fontSize: 12,
                      fontWeight: 700, color: 'var(--cyan)', minWidth: 16,
                    }}>{it.marker}</span>
                  ) : (
                    <span style={{
                      flexShrink: 0, width: 5, height: 5, borderRadius: '50%',
                      background: 'var(--cyan)', display: 'block', marginTop: 7,
                    }} />
                  )}
                  <span style={{ flex: 1, lineHeight: 1.6 }}><Inline tokens={it.tokens} /></span>
                </div>
              ))}
            </div>
          )
        }

        if (b.type === 'table') {
          return (
            <div key={i} style={{ overflowX: 'auto', border: '1px solid var(--border-dim)', borderRadius: 6 }}>
              <div className="table-container">
              <table className="table" style={{ borderCollapse: 'collapse', width: '100%', fontSize: 12 }}>
                <thead>
                  <tr>
                    {b.header.map((h, k) => (
                      <th key={k} style={{
                        textAlign: 'left', padding: '7px 10px', background: 'var(--bg-elevated)',
                        color: 'var(--text-200)', fontWeight: 600,
                        borderBottom: '1px solid var(--border-base)', whiteSpace: 'nowrap',
                      }}>
                        <Inline tokens={parseInline(h)} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, ri) => (
                    <tr key={ri}>
                      {r.map((c, ci) => (
                        <td key={ci} style={{
                          padding: '7px 10px', color: 'var(--text-100)', verticalAlign: 'top',
                          borderBottom: ri < b.rows.length - 1 ? '1px solid var(--border-dim)' : 'none',
                        }}>
                          <Inline tokens={parseInline(c)} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          )
        }

        // Paragraph
        return (
          <div key={i} style={{ lineHeight: 1.7 }}>
            <Inline tokens={b.tokens} />
          </div>
        )
      })}
    </div>
  )
}
