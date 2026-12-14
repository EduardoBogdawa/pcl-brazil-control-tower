import { icon } from '@/control-tower/icons.js';
import { tr, getLang } from '@/control-tower/i18n';
import { fetchRates } from '@/control-tower/store';

// Rates change once a day, so one fetch per hour per browser is plenty.
const CACHE_KEY = 'ct-rates-v1';
const CACHE_MS = 60 * 60 * 1000;
const NAMES = { USD: 'Dólar', EUR: 'Euro', CNY: 'Yuan' };
const SYMBOL = { USD: 'US$', EUR: '€', CNY: '¥' };

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const loc = () => (getLang() === 'en' ? 'en-US' : 'pt-BR');
const dateLabel = (iso) => { const p = String(iso).split('-'); return p[2] + '/' + p[1]; };

let pending = null;
export function loadRates() {
  try {
    const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
    if (c && Date.now() - c.at < CACHE_MS && Array.isArray(c.rates)) return Promise.resolve(c.rates);
  } catch { /* cache is optional */ }
  if (!pending) {
    pending = fetchRates()
      .then((rates) => { try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), rates })); } catch { /* optional */ } return rates; })
      .finally(() => { pending = null; });
  }
  return pending;
}

export function rateCardsHtml(rates, cls) {
  return rates.map((r) => {
    const ch = typeof r.changePct === 'number' ? r.changePct : null;
    const dir = ch === null || Math.abs(ch) < 0.005 ? 'flat' : ch > 0 ? 'up' : 'down';
    return '<div class="' + cls + ' ' + dir + '"><div class="fx-top"><span class="fx-code">' + esc(r.code) + '</span><small>' + esc(tr(NAMES[r.code] || r.code)) + '</small></div>'
      + '<b>R$ ' + esc(r.sell.toLocaleString(loc(), { minimumFractionDigits: 4, maximumFractionDigits: 4 })) + '</b>'
      + '<div class="fx-foot"><span class="fx-ch">' + (ch === null ? '—' : (ch > 0 ? '▲ ' : ch < 0 ? '▼ ' : '') + esc(Math.abs(ch).toLocaleString(loc(), { maximumFractionDigits: 2 })) + '%') + '</span>'
      + '<small>' + esc(SYMBOL[r.code] || '') + ' 1 · ' + esc(r.source === 'PTAX' ? 'PTAX' : tr('ref. BCE')) + ' · ' + esc(dateLabel(r.date)) + '</small></div></div>';
  }).join('');
}

function stripBody(state) {
  if (state === null) return '<p class="fx-msg"><span class="spin"></span>' + esc(tr('Buscando cotações...')) + '</p>';
  if (state === false || !state.length) return '<p class="fx-msg">' + esc(tr('Cotações indisponíveis no momento. Tente novamente mais tarde.')) + '</p>';
  return rateCardsHtml(state, 'fx-card');
}

function previewHtml(state) {
  if (!Array.isArray(state) || !state.length) return '';
  return '<span class="fx-peek">' + state.map((r) => '<i>' + esc(r.code) + ' <b>' + esc(r.sell.toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })) + '</b></i>').join('') + '</span>';
}

// Collapsed by default: the summary previews each rate so the full cards are one click away.
export function mountRates(root) {
  const el = document.createElement('details');
  el.className = 'fx-strip';
  const paint = (state) => {
    const open = el.open;
    el.innerHTML = '<summary class="fx-head"><span>' + icon('trend') + esc(tr('Cotações do dia')) + '</span>' + previewHtml(state) + '<small>' + esc(tr('Venda em reais · PTAX Banco Central (yuan: referência do BCE)')) + '</small>' + icon('chevronDown') + '</summary><div class="fx-grid" aria-live="polite">' + stripBody(state) + '</div>';
    el.open = open;
  };
  paint(null);
  root.prepend(el);
  loadRates().then((r) => { if (el.isConnected) paint(r); }).catch((cause) => { console.error('rates load failed', cause); if (el.isConnected) paint(false); });
}
