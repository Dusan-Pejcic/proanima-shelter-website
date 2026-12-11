/** Placeholder body copy. Deliberately generic dummy text: no invented facts. */
const SENTENCES = [
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
  'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
  'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.',
  'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.',
  'Curabitur pretium tincidunt lacus, nulla gravida orci a odio, nullam varius turpis et commodo pharetra.',
  'Pellentesque habitant morbi tristique senectus et netus et malesuada fames ac turpis egestas.',
  'Vestibulum ante ipsum primis in faucibus orci luctus et ultrices posuere cubilia curae.',
  'Integer posuere erat a ante venenatis dapibus posuere velit aliquet, donec ullamcorper nulla non metus auctor fringilla.',
  'Maecenas faucibus mollis interdum, cras mattis consectetur purus sit amet fermentum.',
  'Aenean lacinia bibendum nulla sed consectetur, morbi leo risus porta ac consectetur ac vestibulum at eros.',
];

export function sentences(count, offset = 0) {
  return Array.from({ length: count }, (_, i) => SENTENCES[(offset + i) % SENTENCES.length]).join(' ');
}

/** n paragraphs of `sentencesPerParagraph` sentences each, as HTML. */
export function paragraphs(count, offset = 0, sentencesPerParagraph = 3) {
  return Array.from(
    { length: count },
    (_, i) => `<p>${sentences(sentencesPerParagraph, offset + i * sentencesPerParagraph)}</p>`,
  ).join('\n');
}
