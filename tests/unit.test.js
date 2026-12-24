const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const R = require('../lib/rules.js'), code = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const ok = (a, b) => R.checkReviewPeriod(a, b, '2026-12-24').pass;
test('7.1: 28 days or more, both end days counted, is a month', () => {
  [['01-10-2026', '31-10-2026'], ['01-11-2026', '30-11-2026'], ['01-02-2026', '28-02-2026'], ['15-10-2026', '14-11-2026'], ['01-10-2026', '28-10-2026'], ['01-04-2026', '30-09-2026'], ['01-04-2026', '01-10-2026']].forEach(([a, b]) => assert(ok(a, b), a + ' ' + b));
  [['01-10-2026', '27-10-2026'], ['01-04-2026', '02-10-2026'], ['01-12-2026', '31-12-2026'], ['31-10-2026', '01-10-2026']].forEach(([a, b]) => assert(!ok(a, b), a + ' ' + b));
});
test('page code has nothing for final submit, declaration, accept or reject', () => assert.doesNotMatch(code('content/portal.js').replace(/const accept = .*|needsAccept.*/g, ''), /final|declar|accept|reject/i));
