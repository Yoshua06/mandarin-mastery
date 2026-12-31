import { describe, expect, test } from 'bun:test';
import {
	countMarkdownCheckboxes,
	escapeHtml,
	renderMarkdown,
	toggleMarkdownCheckbox
} from '../src/lib/utils/markdown';

describe('markdown renderer & checklists', () => {
	test('escapeHtml neutralizes HTML injection characters', () => {
		expect(escapeHtml('<script>alert("xss")</script>')).toBe(
			'&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'
		);
	});

	test('renderMarkdown blocks javascript: URLs while allowing https links', () => {
		const md =
			'[Safe](https://example.com) and [Evil](javascript:alert(1)) and `<img src=x onerror=alert(1)>`';
		const html = renderMarkdown(md);
		expect(html).toContain('<a href="https://example.com" target="_blank" rel="noopener noreferrer">Safe</a>');
		expect(html).not.toContain('href="javascript:');
		expect(html).toContain('<code>&lt;img src=x onerror=alert(1)&gt;</code>');
	});

	test('renderMarkdown renders pipe tables and code blocks cleanly', () => {
		const md = '| Tone | Pitch |\n| --- | --- |\n| 1st | 55 |\n| 4th | 51 |';
		const html = renderMarkdown(md);
		expect(html).toContain('<table class="md-table">');
		expect(html).toContain('<th>Tone</th>');
		expect(html).toContain('<td>55</td>');
	});

	test('countMarkdownCheckboxes and toggleMarkdownCheckbox ignore fenced code blocks', () => {
		const md = [
			'- [ ] Step 1',
			'- [x] Step 2',
			'```md',
			'- [ ] Not a real step',
			'```',
			'- [ ] Step 3'
		].join('\n');

		expect(countMarkdownCheckboxes(md)).toEqual({ done: 1, total: 3 });

		const toggled = toggleMarkdownCheckbox(md, 2);
		expect(countMarkdownCheckboxes(toggled)).toEqual({ done: 2, total: 3 });
		expect(toggled).toContain('- [x] Step 3');
		expect(toggled).toContain('```md\n- [ ] Not a real step\n```');
	});

	test('renderMarkdown preserves asterisks inside URLs and resists null-byte placeholder injection', () => {
		const md = '[Docs](https://example.com/path/*foo*/*bar*) and \u0000CODE0\u0000 with `code`';
		const html = renderMarkdown(md);
		expect(html).toContain('href="https://example.com/path/*foo*/*bar*"');
		expect(html).not.toContain('href="https://example.com/path/<em>');
		expect(html).toContain('<code>code</code>');
		expect(html).toContain('CODE0');
	});

	test('checkbox index alignment ignores empty checkbox lines consistently across render/count/toggle', () => {
		const md = ['- [ ] ', '- [ ] First real task', '- [ ] Second real task'].join('\n');
		expect(countMarkdownCheckboxes(md)).toEqual({ done: 0, total: 2 });
		const html = renderMarkdown(md, { interactiveChecks: true });
		expect(html).toContain('data-check-index="0"');
		expect(html).toContain('data-check-index="1"');
		expect(html).not.toContain('data-check-index="2"');

		const toggled = toggleMarkdownCheckbox(md, 1);
		expect(toggled).toContain('- [x] Second real task');
		expect(toggled).toContain('- [ ] First real task');
	});
});
