const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

test('home page puts matches after tournaments and sends My Tournaments to its own page', async ({ page }) => {
  await page.route('**/api/v1/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/me')) return route.fulfill({ json: { authenticated: false, account: null, roles: [] } });
    return route.fulfill({ json: { data: [] } });
  });
  await page.goto('/#/home');
  const order = await page.evaluate(() => {
    const tournaments = document.querySelector('#homeFeaturedTournaments').closest('section');
    const matches = document.querySelector('#homeMatches').closest('section');
    return !!(tournaments.compareDocumentPosition(matches) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(order).toBe(true);
  await expect(page.locator('.ma-shortcuts a').filter({ hasText: 'Мои турниры' })).toHaveAttribute('href', '#/my-tournaments');
  await expect(page.locator('.ma-rank-copy small')).toHaveText('СТАТИСТИКА ПЛАТФОРМЫ');
});

test('My Tournaments page shows team registrations for the signed-in player', async ({ page }) => {
  await page.route('**/api/v1/my-tournaments', route => route.fulfill({ json: { data: [{
    id: 991, title: 'MERCY TEAM CUP', format: 'single_elimination', tier: 'T3',
    starts_at: '2026-12-22T12:00:00Z', prize_pool: '5000', prize_currency: 'RUB',
    registration_status: 'approved', team_name: 'MERCY PRIME', team_tag: 'MPR', matches_count: 3
  }] } }));
  await page.goto('/#/my-tournaments');
  await expect(page.locator('#myTournamentsRoot')).toContainText('MERCY TEAM CUP');
  await expect(page.locator('#myTournamentsRoot')).toContainText('MERCY PRIME');
  await expect(page.locator('#myTournamentsRoot')).toContainText('5000 ₽');
});

test('ordinary team member can open the team workspace from the public team profile', async ({ page }) => {
  await page.route('**/api/v1/teams?id=7', route => route.fulfill({ json: { data: [{
    id: 7, name: 'MERCY PRIME', tag: 'MPR', region: 'EU', status: 'active',
    captain_name: 'TeamCaptain', is_captain: false, is_member: true,
    roster: [{ id: 11, nickname: 'TeamCaptain', role: 'JUNGLE', roster_role: 'captain' }],
    stats: { matches_played: 0, wins: 0, losses: 0 }, tournaments: []
  }] } }));
  await page.goto('/#/team/7');
  await expect(page.locator('.team-manage-link')).toContainText('МОЯ КОМАНДА');
  await expect(page.locator('.team-manage-link')).toHaveAttribute('href', '#/teams');
});

test('player profile history includes tournament participation', async ({ page }) => {
  await page.route('**/api/v1/players?id=321', route => route.fulfill({ json: { data: [{
    id: 321, nickname: 'VerifiedPlayer', game_id: '123456789', role: 'JUNGLE',
    stats: { matches_played: 2, wins: 1, losses: 1, points: 3, win_rate: 50 },
    recent_matches: [],
    recent_tournaments: [{ id: 44, title: 'MERCY CUP', team_name: 'MERCY PRIME', team_tag: 'MPR', starts_at: '2026-12-01T12:00:00Z', registration_status: 'approved' }]
  }] } }));
  await page.route('**/api/v1/teams', route => route.fulfill({ json: { data: [] } }));
  await page.goto('/#/player/321');
  await page.locator('[data-profile-tab="history"]').click();
  await expect(page.locator('#profileContent')).toContainText('ИСТОРИЯ ТУРНИРОВ');
  await expect(page.locator('#profileContent')).toContainText('MERCY CUP');
  await expect(page.locator('#profileContent')).toContainText('MERCY PRIME');
});

test('my tournaments API scopes registrations to the current player or team roster', () => {
  const api = fs.readFileSync(path.join(process.cwd(), 'functions/api/v1/my-tournaments.js'), 'utf8');
  const teams = fs.readFileSync(path.join(process.cwd(), 'functions/api/v1/teams.js'), 'utf8');
  const players = fs.readFileSync(path.join(process.cwd(), 'functions/api/v1/players.js'), 'utf8');
  expect(api).toContain('tm.captain_id=? OR EXISTS');
  expect(api).toContain('p.user_id=?');
  expect(teams).toContain('is_member: Boolean(membership)');
  expect(players).toContain('recent_tournaments: recentTournaments || []');
});
