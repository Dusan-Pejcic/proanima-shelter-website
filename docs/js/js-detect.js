/*
 * Marks the document as JS-capable BEFORE first paint so CSS can show JS-only UI (menu toggle, filters)
 * without a layout flash. Kept as a tiny blocking script in <head>.
 * WordPress: wp_enqueue_script( 'pa-js-detect', ..., [], null, false ) (in head).
 */
document.documentElement.classList.replace('no-js', 'js');
