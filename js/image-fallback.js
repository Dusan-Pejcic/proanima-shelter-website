/*
 * Image fallback (progressive enhancement). If an external placeholder image (or the logo) fails to load,
 * swap in the local SVG named by the image's data-fallback attribute. The width/height attributes and CSS
 * aspect-ratio are unchanged, so the layout does not shift either way.
 * No inline onerror handlers: `error` events do not bubble, so we listen in the capture phase.
 */
(function () {
  'use strict';

  function swap(img) {
    var fallback = img.getAttribute('data-fallback');
    if (!fallback || img.getAttribute('data-fallback-applied')) return;
    img.setAttribute('data-fallback-applied', 'true');
    img.removeAttribute('srcset');
    img.removeAttribute('sizes');
    img.classList.add('is-fallback');
    img.src = fallback;
  }

  document.addEventListener(
    'error',
    function (event) {
      var target = event.target;
      if (target && target.tagName === 'IMG') swap(target);
    },
    true
  );

  // Images that already failed before this deferred script ran.
  function sweep() {
    Array.prototype.forEach.call(document.querySelectorAll('img[data-fallback]'), function (img) {
      var lazy = img.getAttribute('loading') === 'lazy';
      var nearViewport = img.getBoundingClientRect().top < window.innerHeight * 1.5;
      if (img.complete && img.naturalWidth === 0 && img.currentSrc && (!lazy || nearViewport)) swap(img);
    });
  }

  sweep();
  window.addEventListener('load', sweep);
})();
