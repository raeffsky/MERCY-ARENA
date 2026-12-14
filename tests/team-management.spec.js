const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

test('team captain can update the team identity from the team workspace', async ({ page }) => {
  let team = {
    id: 7, name: 'MERCY PRIME', tag: 'MP', region: 'EU', logo_url: '',
    captain_id: 1, captain_name: 'ArenaPlayer', is_captain: true,
    roster: [{ id: 10, nickname: 'ArenaPlayer', role: 'MID', roster_role: 'captain' }],
    stats: { matches_played: 0, wins: 0, losses: 0 }, tournaments: []
  };
  let updateBody = null;
  await page.route('**/api/v1/me', route => route.fulfill({ json: {
    authenticated: true, account: { id: 1, email: 'player@example.com' },
    profile: { id: 10, nickname: 'ArenaPlayer', team_id: 7, profile_status: 'approved' },
    roles: [], access: 'user'
  } }));
  await page.route('**/api/v1/teams**', async route => {
    if (route.request().method() === 'PUT') {
      updateBody = route.request().postDataJSON();
      team = { ...team, ...updateBody, is_captain: true };
      return route.fulfill({ json: { data: team } });
    }
    return route.fulfill({ json: { data: [team] } });
  });
  await page.route('**/api/v1/team-members?team_id=7', route => route.fulfill({ json: { data: [] } }));
  await page.goto('/#/teams');
  const form = page.locator('#teamEditForm');
  await expect(form).toBeVisible();
  await form.locator('input[name="name"]').fill('MERCY PRIME ACADEMY');
  await form.locator('input[name="tag"]').fill('MPA');
  await form.locator('input[name="region"]').fill('EU West');
  await form.getByRole('button', { name: 'Сохранить профиль команды' }).click();
  await expect.poll(() => updateBody).not.toBeNull();
  expect(updateBody).toMatchObject({ team_id: 7, name: 'MERCY PRIME ACADEMY', tag: 'MPA', region: 'EU West' });
  await expect(page.locator('#teamEditForm input[name="name"]')).toHaveValue('MERCY PRIME ACADEMY');
});

test('team profile edits are captain-only and audited', () => {
  const api = fs.readFileSync(path.join(process.cwd(), 'functions/api/v1/teams.js'), 'utf8');
  expect(api).toContain('CAPTAIN_REQUIRED');
  expect(api).toContain('String(before.captain_id)!==String(auth.user.id)');
  expect(api).toContain('team_profile_updated');
  expect(api).toContain('INVALID_LOGO_URL');
});
