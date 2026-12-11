/*
 * Client-side filtering of ALREADY RENDERED animal cards (progressive enhancement).
 * Markup contract (see src/partials/filters.html and src/templates/archive-animal.html):
 *   form[data-filters][hidden]             filter form (revealed by this script)
 *     select[data-filter-key="species"]    one per taxonomy; value matches the item's data-<key> attribute
 *     [data-filter-count][data-count-one|few|other="... {count} ..."]   live result count (plural forms rendered server-side)
 *     [data-filter-reset]                  reset buttons
 *   [data-filter-list] > [data-filter-item][data-species][data-age][data-size][data-sex]
 *   [data-filter-empty][hidden]            empty state
 * Filters are mirrored into the URL (?species=dog&size=small) so links like /animals/?species=cat work.
 * WordPress: the same markup can be driven by server-side taxonomy queries; this script then only enhances.
 */
(function () {
  'use strict';

  var form = document.querySelector('[data-filters]');
  var list = document.querySelector('[data-filter-list]');
  if (!form || !list) return;

  var items = Array.prototype.slice.call(list.querySelectorAll('[data-filter-item]'));
  var selects = Array.prototype.slice.call(form.querySelectorAll('[data-filter-key]'));
  var empty = document.querySelector('[data-filter-empty]');
  var count = form.querySelector('[data-filter-count]');
  var lang = document.documentElement.lang || 'en';
  var plural = typeof Intl !== 'undefined' && Intl.PluralRules ? new Intl.PluralRules(lang) : null;

  form.hidden = false;

  function readUrl() {
    var params = new URLSearchParams(window.location.search);
    selects.forEach(function (select) {
      var value = params.get(select.getAttribute('data-filter-key'));
      var known = Array.prototype.some.call(select.options, function (option) {
        return option.value === value;
      });
      if (value && known) select.value = value;
    });
  }

  function writeUrl() {
    var params = new URLSearchParams();
    selects.forEach(function (select) {
      if (select.value) params.set(select.getAttribute('data-filter-key'), select.value);
    });
    var query = params.toString();
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : '') + window.location.hash);
    }
  }

  function updateCount(visible) {
    if (!count) return;
    var category = plural ? plural.select(visible) : 'other';
    var template = count.getAttribute('data-count-' + category) || count.getAttribute('data-count-other');
    if (template) count.textContent = template.replace('{count}', visible.toLocaleString(lang));
  }

  function apply() {
    var active = selects.filter(function (select) {
      return select.value !== '';
    });
    var visible = 0;
    items.forEach(function (item) {
      var match = active.every(function (select) {
        return item.getAttribute('data-' + select.getAttribute('data-filter-key')) === select.value;
      });
      item.hidden = !match;
      if (match) visible += 1;
    });
    list.hidden = visible === 0;
    if (empty) empty.hidden = visible !== 0;
    updateCount(visible);
  }

  form.addEventListener('change', function () {
    apply();
    writeUrl();
  });

  form.addEventListener('reset', function () {
    // The reset event fires before the controls are cleared.
    window.setTimeout(function () {
      apply();
      writeUrl();
    }, 0);
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
  });

  // Reset buttons outside the form (empty state).
  Array.prototype.forEach.call(document.querySelectorAll('[data-filter-reset]'), function (button) {
    if (!form.contains(button)) {
      button.addEventListener('click', function () {
        form.reset();
        var first = selects[0];
        if (first) first.focus();
      });
    }
  });

  readUrl();
  apply();
})();
