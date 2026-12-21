import { useState } from 'react';

// Filters live in the address (#/run?r=12m) so a view can be bookmarked or shared,
// and come back the same when you return to the page.
export function readParams() {
  const q = location.hash.split('?')[1] || '';
  return new URLSearchParams(q);
}
export function useParam(key, fallback) {
  const [value, setValue] = useState(() => readParams().get(key) ?? fallback);
  const set = (v) => {
    setValue(v);
    const [path, q] = location.hash.split('?');
    const p = new URLSearchParams(q || '');
    if (v === fallback || v === '' || v == null) p.delete(key); else p.set(key, v);
    const qs = p.toString();
    history.replaceState(null, '', `${location.pathname}${path || '#/'}${qs ? '?' + qs : ''}`);
  };
  return [value, set];
}
