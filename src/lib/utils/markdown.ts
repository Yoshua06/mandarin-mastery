// Lightweight, XSS-safe Markdown renderer for lesson guides and stored study notes.

export function escapeHtml(str = ''): string {
	return String(str)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function renderInline(text: string): string {
	let out = escapeHtml(text);

	const codeSpans: string[] = [];
	out = out.replace(/`([^`]+)`/g, (_, code) => {
		const idx = codeSpans.length;
		codeSpans.push(`<code>${code}</code>`);
		return `\u0000CODE${idx}\u0000`;
	});

	out = out.replace(
		/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
		'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
	);
	out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
	out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');

	out = out.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSpans[Number(idx)] || '');
	return out;
}

export function renderMarkdown(md = '', { interactiveChecks = false } = {}): string {
	const lines = String(md).replace(/\r\n/g, '\n').split('\n');
	const html: string[] = [];
	let listType: 'ul' | 'ol' | null = null;
	let inCode = false;
	let inTable = false;
	let tableRows: string[] = [];
	let codeLines: string[] = [];
	let checkIdx = 0;

	const closeList = () => {
		if (listType) {
			html.push(listType === 'ol' ? '</ol>' : '</ul>');
			listType = null;
		}
	};

	const ensureList = (type: 'ul' | 'ol') => {
		if (listType === type) return;
		closeList();
		html.push(type === 'ol' ? '<ol class="md-list md-ol">' : '<ul class="md-list">');
		listType = type;
	};

	const closeTable = () => {
		if (!inTable) return;
		inTable = false;
		const rows = tableRows;
		tableRows = [];
		if (rows.length === 0) return;
		const parseCells = (r: string) =>
			r
				.replace(/^\|/, '')
				.replace(/\|$/, '')
				.split('|')
				.map((c) => c.trim());
		const header = parseCells(rows[0]);
		const bodyStart = rows.length > 1 && /^[\s|:-]+$/.test(rows[1]) ? 2 : 1;
		const bodyRows = rows.slice(bodyStart).map(parseCells);
		html.push(
			`<div class="md-table-wrap"><table class="md-table"><thead><tr>${header
				.map((c) => `<th>${renderInline(c)}</th>`)
				.join('')}</tr></thead><tbody>${bodyRows
				.map((cells) => `<tr>${cells.map((c) => `<td>${renderInline(c)}</td>`).join('')}</tr>`)
				.join('')}</tbody></table></div>`
		);
	};

	for (const line of lines) {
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

		if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
			closeList();
			inTable = true;
			tableRows.push(trimmed);
			continue;
		} else if (inTable) {
			closeTable();
		}

		const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
		if (hMatch) {
			closeList();
			const level = Math.min(hMatch[1].length + 1, 5);
			html.push(`<h${level}>${renderInline(hMatch[2])}</h${level}>`);
			continue;
		}

		if (trimmed.startsWith('> ')) {
			closeList();
			html.push(`<blockquote>${renderInline(trimmed.slice(2))}</blockquote>`);
			continue;
		}

		const checkMatch = trimmed.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
		if (checkMatch) {
			ensureList('ul');
			const isChecked = checkMatch[1].toLowerCase() === 'x';
			const idx = checkIdx++;
			if (interactiveChecks) {
				html.push(
					`<li class="md-check ${isChecked ? 'is-done' : ''}">` +
						`<label class="md-check-label">` +
						`<input type="checkbox" class="md-check-input" data-check-index="${idx}" ${isChecked ? 'checked' : ''} />` +
						`<span class="md-check-text">${renderInline(checkMatch[2])}</span>` +
						`</label>` +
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

		const ulMatch = line.match(/^(\s*)[-*]\s+(.+)$/);
		if (ulMatch) {
			ensureList('ul');
			const isNested = ulMatch[1].length >= 2;
			html.push(`<li${isNested ? ' class="md-sub-item"' : ''}>${renderInline(ulMatch[2])}</li>`);
			continue;
		}

		const olMatch = line.match(/^(\s*)\d+\.\s+(.+)$/);
		if (olMatch) {
			ensureList('ol');
			const isNested = olMatch[1].length >= 2;
			html.push(`<li${isNested ? ' class="md-sub-item"' : ''}>${renderInline(olMatch[2])}</li>`);
			continue;
		}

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

export function countMarkdownCheckboxes(md = ''): { done: number; total: number } {
	const lines = String(md).replace(/\r\n/g, '\n').split('\n');
	let total = 0;
	let done = 0;
	let inCode = false;
	for (const line of lines) {
		if (line.trim().startsWith('```')) {
			inCode = !inCode;
			continue;
		}
		if (inCode) continue;
		const m = line.trim().match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
		if (m) {
			total++;
			if (m[1].toLowerCase() === 'x') done++;
		}
	}
	return { done, total };
}

export function toggleMarkdownCheckbox(md = '', targetIndex = 0): string {
	let seen = 0;
	let inCode = false;
	return String(md)
		.replace(/\r\n/g, '\n')
		.split('\n')
		.map((line) => {
			if (line.trim().startsWith('```')) {
				inCode = !inCode;
				return line;
			}
			if (inCode) return line;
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
