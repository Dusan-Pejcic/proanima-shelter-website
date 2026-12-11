/*
 * Root page only (static hosting): send visitors to their language.
 * Order: remembered choice (localStorage 'pa-lang') > browser language > default language.
 * Without JS the page shows language links and a <noscript> meta refresh to the default language.
 */
(function () {
  'use strict';

  var links = Array.prototype.slice.call(document.querySelectorAll('[data-lang-code]'));
  var codes = links.map(function (link) {
    return link.getAttribute('data-lang-code');
  });
  var script = document.currentScript;
  var chosen = null;

  try {
    chosen = window.localStorage.getItem('pa-lang');
  } catch (error) {
    chosen = null;
  }

  if (codes.indexOf(chosen) === -1) {
    chosen = null;
    var preferred = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
    for (var i = 0; i < preferred.length && !chosen; i++) {
      var short = String(preferred[i] || '').toLowerCase().split('-')[0];
      if (codes.indexOf(short) !== -1) chosen = short;
    }
  }

  chosen = chosen || (script && script.getAttribute('data-default-lang')) || codes[0];

  var target = links.filter(function (link) {
    return link.getAttribute('data-lang-code') === chosen;
  })[0];
  if (target) window.location.replace(target.href);
})();
