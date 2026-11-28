// Inlined verbatim into <head>: keep it small, dependency free and ES5 friendly.
// The static page shows the default filters. When the URL asks for others, the
// results stay hidden until the island applies them, so the wrong ones never flash.
(function () {
  if (!/[?&](area|nivel)=/.test(window.location.search)) return;

  var root = document.documentElement;
  root.setAttribute('data-filters-pending', '');

  // If the island never loads, the default results are better than none.
  window.setTimeout(function () {
    root.removeAttribute('data-filters-pending');
  }, 5000);
})();
