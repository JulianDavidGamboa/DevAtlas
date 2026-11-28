// Inlined verbatim into <head>: keep it small, dependency free and ES5 friendly.
(function () {
  var root = document.documentElement;
  var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function readStoredTheme() {
    try {
      var value = window.localStorage.getItem('dev-atlas:theme');
      return value === 'light' || value === 'dark' ? value : null;
    } catch (error) {
      return null;
    }
  }

  function applyTheme() {
    var theme =
      readStoredTheme() ||
      root.getAttribute('data-theme-choice') ||
      (darkQuery && darkQuery.matches ? 'dark' : 'light');
    root.setAttribute('data-theme', theme);
  }

  applyTheme();

  if (darkQuery && darkQuery.addEventListener) {
    darkQuery.addEventListener('change', applyTheme);
  }

  // A page restored from the back/forward cache may hold an outdated theme.
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) applyTheme();
  });
})();
