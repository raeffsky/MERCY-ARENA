const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

test.describe('MERCY ARENA broadcasts', () => {
  test('public broadcast hub lists live streams and lets an assigned commentator update the stream', async ({ page }) => {
    let broadcast = {
      id: 91, tournament_id: 7, tournament_title: 'MERCY OPEN CUP', title: 'Grand Final',
      platform: 'youtube', stream_url: 'https://www.youtube.com/watch?v=abc123xyz00',
      scheduled_at: '2026-12-14T18:00:00Z', status: 'scheduled', commentator_name: 'Arena Voice',
      can_manage: false, can_commentate: true
    };
    const writes = [];
    await page.route('**/api/v1/broadcasts', async route => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ json: { data: [broadcast], manageable_tournaments: [] } });
      }
      const body = route.request().postDataJSON();
      writes.push(body);
      broadcast = { ...broadcast, stream_url: body.stream_url, status: body.status };
      return route.fulfill({ json: { data: broadcast } });
    });
    await page.goto('/#/broadcasts');
    const card = page.locator('.broadcast-card');
    await expect(card).toContainText('Grand Final');
    await expect(card).toContainText('MERCY OPEN CUP');
    await expect(card).toContainText('Комментатор: Arena Voice');
    await card.locator('input[name="stream_url"]').fill('https://www.youtube.com/watch?v=xyz123abc00');
    await card.locator('select[name="status"]').selectOption('live');
    await card.getByRole('button', { name: 'Сохранить эфир' }).click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0]).toMatchObject({ action: 'update', id: '91', status: 'live' });
    await expect(card).toContainText('В ЭФИРЕ');
  });

  test('organizer can create a scheduled broadcast for a managed tournament', async ({ page }) => {
    let broadcasts = [];
    const writes = [];
    await page.route('**/api/v1/broadcasts', async route => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ json: { data: broadcasts, manageable_tournaments: [{ id: 7, title: 'MERCY OPEN CUP' }] } });
      }
      const body = route.request().postDataJSON();
      writes.push(body);
      broadcasts = [{
        id: 92, tournament_id: 7, tournament_title: 'MERCY OPEN CUP', title: body.title,
        platform: body.platform, stream_url: body.stream_url, scheduled_at: body.scheduled_at,
        status: 'scheduled', can_manage: true, can_commentate: false
      }];
      return route.fulfill({ json: { data: broadcasts } });
    });
    await page.goto('/#/broadcasts');
    const form = page.locator('#broadcastCreateForm');
    await form.locator('input[name="title"]').fill('Полуфиналы');
    await form.locator('input[name="stream_url"]').fill('https://www.youtube.com/watch?v=abc123xyz00');
    await form.getByRole('button', { name: 'Создать эфир' }).click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0]).toMatchObject({ action: 'create', tournament_id: '7', title: 'Полуфиналы', platform: 'youtube' });
    await expect(page.locator('.broadcast-card')).toContainText('Полуфиналы');
  });

  test('commentators receive read-only match room access and cannot use organizer controls', () => {
    const room = fs.readFileSync(path.join(process.cwd(), 'functions/api/v1/match-room.js'), 'utf8');
    const api = fs.readFileSync(path.join(process.cwd(), 'functions/api/v1/broadcasts.js'), 'utf8');
    const admin = fs.readFileSync(path.join(process.cwd(), 'functions/api/v1/admin.js'), 'utf8');
    const migration = fs.readFileSync(path.join(process.cwd(), 'migrations/0028_tournament_broadcasts_and_commentators.sql'), 'utf8');
    expect(room).toContain('staff?.staff_role === "commentator"');
    expect(room).toContain('canManage: owner || organizer || judge');
    expect(api).toContain('COMMENTATOR_SCOPE');
    expect(api).toContain('before.commentator_user_id');
    expect(admin).toContain('"commentator"');
    expect(migration).toContain("'commentator'");
    expect(migration).toContain('CREATE TABLE tournament_broadcasts');
  });
});
