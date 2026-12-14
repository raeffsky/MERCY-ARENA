const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const root = process.cwd();
const entryFiles = ['index.html', 'match.html', 'referee.html'];
const legacyLime = /#d7ff5e|#b9e85a|#b8e84a|#9dcf3e|#eaff8a|#8fbf37|rgba?\(\s*215\s*,\s*255\s*,\s*94/i;

test('all public entry points and brand mark use the violet palette', () => {
  for (const file of entryFiles) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    expect(source, file + ' contains a legacy lime accent').not.toMatch(legacyLime);
  }

  const homepage = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  expect(fs.existsSync(path.join(root, 'public/assets/brand/mercy-mark.png'))).toBe(true);
  expect(homepage).toContain('public/assets/brand/mercy-mark.png');
  expect(homepage).toContain('hue-rotate(235deg)');
  expect(homepage).not.toContain('public/assets/brand/mercy-mark.svg');

  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  expect(readme).toContain('Основной акцент: `#A855F7`');
  expect(readme).not.toMatch(legacyLime);
});

test('main routes keep the violet visual tokens and shared navigation', async ({ page }) => {
  await page.goto('/#/home');
  const routes = ['/home', '/tournaments', '/tournament/123', '/brackets', '/rankings', '/teams', '/team/123', '/players', '/player/123', '/seasons', '/season/123', '/crown', '/scout', '/championship', '/circuit-history', '/notifications', '/organizer', '/commentator', '/events', '/my-tournaments', '/rules', '/about', '/my-profile'];
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  for (const route of routes) {
    await page.goto('/#' + route);
    await expect(page.locator('.header')).toBeVisible();
    const theme = await page.evaluate(() => ({
      accent: getComputedStyle(document.documentElement).getPropertyValue('--lime').trim(),
      background: getComputedStyle(document.body).backgroundColor,
      logo: document.querySelector('.header .brandmark')?.getAttribute('src')
    }));
    expect(theme.accent, route + ' accent').toBe('#a855f7');
    expect(theme.logo, route + ' logo').toContain('mercy-mark.png');
  }
  expect(pageErrors, 'runtime errors while opening public routes').toEqual([]);
});

test('mobile bottom navigation remains visible and uses the shared purple accent', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile navigation assertion');
  await page.goto('/#/tournaments');
  const nav = page.locator('.mobile-primary-nav');
  await expect(nav).toBeVisible();
  await expect(nav.locator('a')).toHaveCount(4);
  const activeColor = await nav.locator('a.active').evaluate(el => getComputedStyle(el).color);
  expect(activeColor).toBe('rgb(216, 180, 254)');
  const columns = await nav.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(columns).toBe(4);
});
