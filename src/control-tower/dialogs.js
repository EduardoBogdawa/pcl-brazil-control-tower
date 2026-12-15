// Shared layer stack for modals and popovers: Escape and focus trapping only ever act on the topmost layer.
const stack = [];
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

function focusables(el) {
  return Array.from(el.querySelectorAll(FOCUSABLE)).filter((n) => !n.closest('[hidden]') && (n.offsetParent !== null || n.getClientRects().length));
}

function resolve(el, target) {
  if (!target) return null;
  if (typeof target === 'function') return target();
  if (typeof target === 'string') return el.querySelector(target);
  return target;
}

function focusInto(el, target) {
  const t = resolve(el, target) || focusables(el)[0];
  if (t && t.focus) { t.focus(); return; }
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  el.focus();
}

// Layers hidden by code that bypassed close() are dropped without running their callbacks.
function prune() {
  for (let i = stack.length - 1; i >= 0; i--) {
    const l = stack[i];
    if (!l.el.isConnected || !l.isOpen()) stack.splice(i, 1);
  }
}

function top() { prune(); return stack[stack.length - 1] || null; }

// The legacy confirm modal handles its own keys and sits above every layer.
function confirmOpen() { return !!document.querySelector('#confirmModal.on'); }

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' && e.key !== 'Tab') return;
  if (confirmOpen()) return;
  const layer = top();
  if (!layer) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (layer.onEscape) layer.onEscape(); else layer.close();
    return;
  }
  if (!layer.trap) return;
  const items = focusables(layer.el);
  if (!items.length) { e.preventDefault(); focusInto(layer.el); return; }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  const inside = layer.el.contains(active);
  if (e.shiftKey && (active === first || !inside)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (active === last || !inside)) { e.preventDefault(); first.focus(); }
});

// options: onClose() runs once when the layer closes; initialFocus is an element, selector or function;
// onEscape replaces the default close on Escape; isOpen tells whether the layer is still shown (default: has class "on").
export function openLayer(el, { onClose, initialFocus, onEscape, isOpen, trap = true } = {}) {
  const existing = stack.find((l) => l.el === el);
  if (existing) { stack.splice(stack.indexOf(existing), 1); stack.push(existing); focusInto(el, initialFocus); return existing.close; }
  const layer = {
    el, onEscape, trap,
    isOpen: isOpen || (() => el.classList.contains('on')),
    prev: document.activeElement,
    closed: false,
  };
  layer.close = () => {
    if (layer.closed) return;
    layer.closed = true;
    const i = stack.indexOf(layer);
    if (i > -1) stack.splice(i, 1);
    const active = document.activeElement;
    const hadFocus = !active || active === document.body || el.contains(active);
    if (onClose) onClose();
    const prev = layer.prev;
    if (hadFocus && prev && prev.isConnected && prev.focus && prev !== document.body) prev.focus();
  };
  stack.push(layer);
  focusInto(el, initialFocus);
  return layer.close;
}

export function isTopLayer(el) { const l = top(); return !!l && l.el === el; }
