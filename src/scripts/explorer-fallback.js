// Inlined verbatim into <head>: keep it small, dependency free and ES5 friendly.
// Astro announces that the code of an island could not load. If it is the home
// explorer, its filters would stay dead and hide most of the catalog, so the page
// switches to the view it offers without scripting (see the explorer stylesheet).
document.addEventListener('astro:hydration-error', function (event) {
  var island = event.target;
  if (!island || !island.querySelector || !island.querySelector('[data-explorer]')) return;

  var root = document.documentElement;
  root.setAttribute('data-explorer-failed', '');
  root.removeAttribute('data-filters-pending');
});
