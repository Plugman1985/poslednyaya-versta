// Маленький помощник для разметки.
import { iconURL } from './icons.js';
export function h(tag, p, ...ch) {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
  if (p) for (const k in p) { const v = p[k]; if (v === undefined || v === null || v === false) continue; if (k === 'on') for (const n in v) e.addEventListener(n, v[n]); else if (k === 'css') e.style.cssText = v; else if (k === 'f') { e.setAttribute('data-f', ''); e.addEventListener('click', v); } else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  add(e, ch); return e;
}
export function add(e, ch) { for (const c of ch) { if (c === null || c === undefined || c === false) continue; if (Array.isArray(c)) add(e, c); else e.append(c.nodeType ? c : document.createTextNode(String(c))); } return e; }
export const ic = (id, big) => h('img.' + (big ? 'ic2' : 'ic'), { src: iconURL(id), alt: '', draggable: false });
export const wipe = e => { while (e.firstChild) e.firstChild.remove(); return e; };
