const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

test('all static entry pages expose the branded favicon', () => {
  const iconPath = path.join(process.cwd(), 'public/assets/brand/mercy-mark.svg');
  expect(fs.existsSync(iconPath)).toBe(true);

  const pages = ['index.html', 'match.html', 'referee.html'];
  const link = '<link rel="icon" type="image/svg+xml" href="/public/assets/brand/mercy-mark.svg">';

  for (const page of pages) {
    const html = fs.readFileSync(path.join(process.cwd(), page), 'utf8');
    expect(html).toContain(link);
  }
});
