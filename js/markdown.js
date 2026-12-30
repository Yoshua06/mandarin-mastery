// Lightweight, XSS-safe Markdown renderer for lesson guides and stored study notes.

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInline(text) {
  let out = escapeHtml(text);
  // Inline code
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Bold
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Italic
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  // Safe links (http/https only)
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  return out;
}

export function renderMarkdown(md = '', { interactiveChecks = false } = {}) {
  const lines = String(md).replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let inList = false;
  let inCode = false;
  let inTable = false;
  let tableRows = [];
  let codeLines = [];
  let checkIdx = 0;

  const closeList = () => {
    if (inList) {
      html.push('</ul>');
      inList = false;
    }
  };

  const closeTable = () => {
    if (!inTable) return;
    inTable = false;
    const rows = tableRows;
    tableRows = [];
    if (rows.length === 0) return;
    const parseCells = (r) =>
      r
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());
    const header = parseCells(rows[0]);
    const bodyStart = rows.length > 1 && /^[\s|:-]+$/.test(rows[1]) ? 2 : 1;
    const bodyRows = rows.slice(bodyStart).map(parseCells);
    html.push(
      `<div style="overflow-x:auto;margin:10px 0;"><table class="md-table"><thead><tr>${header
        .map((c) => `<th>${renderInline(c)}</th>`)
        .join('')}</tr></thead><tbody>${bodyRows
        .map((cells) => `<tr>${cells.map((c) => `<td>${renderInline(c)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table></div>`
    );
  };

  for (const rawLine of lines) {
    const line = rawLine;

    if (line.trim().startsWith('```')) {
      closeList();
      closeTable();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        inCode = false;
        html.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      closeList();
      closeTable();
      continue;
    }

    // Pipe Table
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      closeList();
      inTable = true;
      tableRows.push(trimmed);
      continue;
    } else if (inTable) {
      closeTable();
    }

    // Headings
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      closeList();
      const level = Math.min(hMatch[1].length + 1, 5);
      html.push(`<h${level}>${renderInline(hMatch[2])}</h${level}>`);
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      closeList();
      html.push(`<blockquote>${renderInline(trimmed.slice(2))}</blockquote>`);
      continue;
    }

    // Bullet list or checklist
    const checkMatch = trimmed.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
    if (checkMatch) {
      if (!inList) {
        html.push('<ul class="md-list">');
        inList = true;
      }
      const isChecked = checkMatch[1].toLowerCase() === 'x';
      const idx = checkIdx++;
      if (interactiveChecks) {
        html.push(
          `<li class="md-check ${isChecked ? 'is-done' : ''}">` +
            `<input type="checkbox" class="md-check-input" data-check-index="${idx}" ${isChecked ? 'checked' : ''} />` +
            `<span class="md-check-text">${renderInline(checkMatch[2])}</span>` +
          `</li>`
        );
      } else {
        html.push(
          `<li class="md-check ${isChecked ? 'is-done' : ''}">` +
            `<span class="md-check-box ${isChecked ? 'checked' : ''}">${isChecked ? '✓' : ''}</span>` +
            `<span class="md-check-text">${renderInline(checkMatch[2])}</span>` +
          `</li>`
        );
      }
      continue;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (!inList) {
        html.push('<ul class="md-list">');
        inList = true;
      }
      html.push(`<li>${renderInline(ulMatch[1])}</li>`);
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      closeList();
      html.push('<hr />');
      continue;
    }

    closeList();
    html.push(`<p>${renderInline(trimmed)}</p>`);
  }

  closeList();
  closeTable();
  if (inCode) {
    html.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }

  return html.join('\n');
}

export function toggleMarkdownCheckbox(md = '', targetIndex = 0) {
  let seen = 0;
  return String(md)
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => {
      const m = line.match(/^(\s*[-*]\s+\[)([ xX])(\]\s+.*)$/);
      if (!m) return line;
      if (seen++ === targetIndex) {
        const nextMark = m[2].toLowerCase() === 'x' ? ' ' : 'x';
        return `${m[1]}${nextMark}${m[3]}`;
      }
      return line;
    })
    .join('\n');
}
