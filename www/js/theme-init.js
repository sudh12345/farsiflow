/* Synchronous theme bootstrap to prevent light/dark flash on first paint. */
try {
  var s = JSON.parse(localStorage.getItem('farsiflow_v2') || '{}');
  var t = s && s.set && s.set.theme;
  if (t === 'dark' || t === 'light') document.documentElement.setAttribute('data-theme', t);
} catch (e) {}
