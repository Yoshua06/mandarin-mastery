const FOCUSABLE =
	'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])';

/** Svelte attachment: keeps Tab focus inside an open dialog. */
export function trapFocus(node: HTMLElement): () => void {
	const onKeyDown = (e: KeyboardEvent) => {
		if (e.key !== 'Tab') return;
		const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
			(el) => el.offsetParent !== null
		);
		if (items.length === 0) {
			e.preventDefault();
			return;
		}
		const first = items[0];
		const last = items[items.length - 1];
		const active = document.activeElement;
		if (e.shiftKey && (active === first || active === node)) {
			e.preventDefault();
			last.focus();
		} else if (!e.shiftKey && active === last) {
			e.preventDefault();
			first.focus();
		}
	};
	node.addEventListener('keydown', onKeyDown);
	return () => node.removeEventListener('keydown', onKeyDown);
}

/**
 * Svelte attachment: closes an overlay only when the press both starts and ends on the backdrop,
 * so dragging a text selection out of a field does not throw away what was typed.
 */
export function onBackdropPress(close: () => void): (node: HTMLElement) => () => void {
	return (node) => {
		let startedOnBackdrop = false;
		const down = (e: PointerEvent) => {
			startedOnBackdrop = e.target === node;
		};
		const click = (e: MouseEvent) => {
			if (startedOnBackdrop && e.target === node) close();
			startedOnBackdrop = false;
		};
		node.addEventListener('pointerdown', down);
		node.addEventListener('click', click);
		return () => {
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('click', click);
		};
	};
}
