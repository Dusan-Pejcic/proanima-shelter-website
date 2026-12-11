/*
 * Mobile menu toggle (progressive enhancement).
 * Without JS the navigation is simply visible; with JS it collapses on small screens.
 * Hooks: [data-nav-toggle] button, [data-nav-panel] container.
 */
(function () {
  'use strict';

  var toggle = document.querySelector('[data-nav-toggle]');
  var panel = document.querySelector('[data-nav-panel]');
  if (!toggle || !panel) return;

  var desktop = window.matchMedia('(min-width: 70em)');

  function isOpen() {
    return toggle.getAttribute('aria-expanded') === 'true';
  }

  function setOpen(open) {
    toggle.setAttribute('aria-expanded', String(open));
    panel.classList.toggle('is-open', open);
    document.documentElement.classList.toggle('nav-open', open);
  }

  toggle.addEventListener('click', function () {
    setOpen(!isOpen());
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && isOpen()) {
      setOpen(false);
      toggle.focus();
    }
  });

  // Leaving the mobile layout (rotate / resize) resets the open state.
  var onChange = function (event) {
    if (event.matches) setOpen(false);
  };
  if (desktop.addEventListener) desktop.addEventListener('change', onChange);
  else desktop.addListener(onChange);
})();
