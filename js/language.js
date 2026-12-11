/*
 * Language switcher behaviour (progressive enhancement).
 * - Remembers the visitor's chosen language (localStorage) so the root redirect can use it.
 * - Keeps the current query string and hash when switching (e.g. ?species=cat on the animals page).
 * The links themselves already point at the equivalent page in the other language, rendered by the build.
 * WordPress: Polylang/WPML render the same links; this script still works unchanged.
 */
(function () {
  'use strict';

  Array.prototype.forEach.call(document.querySelectorAll('[data-lang-switch]'), function (link) {
    link.addEventListener('click', function (event) {
      try {
        window.localStorage.setItem('pa-lang', link.getAttribute('data-lang-switch'));
      } catch (error) {
        /* storage unavailable (private mode): the link still works */
      }
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var url = new URL(link.href, window.location.href);
      url.search = window.location.search;
      url.hash = window.location.hash;
      link.href = url.href;
    });
  });
})();
