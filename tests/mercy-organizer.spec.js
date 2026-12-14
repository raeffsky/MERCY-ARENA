const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

test.describe('MERCY ORGANIZER private workspace', () => {
  test('assigned organizer can access the private cabinet and create a draft tournament', async ({ page }) => {
    let createdPayload = null;
    let created = false;
    const tournaments = () => created ? [{
      id: 74, title: 'AUTUMN ARENA CUP', format: 'single_elimination', status: 'draft',
      max_teams: 8, applications_count: 0, approved_teams: 0, matches_count: 0
    }] : [];
    await page.route('**/api/v1/me', route => route.fulfill({json:{
      authenticated:true,is_owner:false,access:'organizer',
      account:{id:'organizer-uid',email:'organizer@example.test',name:'Tournament Staff'},
      roles:['organizer'],profile:null,notifications:{unread_count:0}
    }}));
    await page.route('**/api/v1/organizer', async route => {
      if (route.request().method() === 'POST') {
        createdPayload = route.request().postDataJSON();
        created = true;
        await route.fulfill({json:{data:{id:74,title:createdPayload.data.title,status:'draft'}}});
        return;
      }
      await route.fulfill({json:{data:{
        tournaments:tournaments(),applications:[],matches:[],seasons:[]
      }}});
    });
    await page.goto('/#/organizer');
    await expect(page.locator('#adminDashboard')).toBeVisible();
    await expect(page.locator('#orgContent')).toContainText('Твои турниры');
    await page.locator('[data-org-tab="tournaments"]').click();
    await page.locator('#orgCreateTournament [name="title"]').fill('AUTUMN ARENA CUP');
    await page.locator('#orgCreateTournament [name="max_teams"]').fill('8');
    await page.locator('#orgCreateTournament [name="tier"]').selectOption('T2');
    await page.locator('#orgCreateTournament [name="prize_pool"]').fill('1500');
    await page.locator('#orgCreateTournament [name="prize_currency"]').selectOption('DIAMONDS');
    await page.locator('#orgCreateTournament').getByRole('button',{name:'Создать черновик'}).click();
    await expect.poll(() => createdPayload && createdPayload.action).toBe('create_tournament');
    expect(createdPayload.data.title).toBe('AUTUMN ARENA CUP');
    expect(createdPayload.data.max_teams).toBe('8');
    expect(createdPayload.data.tier).toBe('T2');
    expect(createdPayload.data.prize_pool).toBe('1500');
    expect(createdPayload.data.prize_currency).toBe('DIAMONDS');
    await expect(page.locator('#orgContent')).toContainText('AUTUMN ARENA CUP');
  });

  test('assigned organizer can start a published tournament after teams and bracket are ready', async ({ page }) => {
    let started = false;
    let startPayload = null;
    await page.route('**/api/v1/me', route => route.fulfill({json:{
      authenticated:true,is_owner:false,access:'organizer',
      account:{id:'organizer-uid',email:'organizer@example.test',name:'Tournament Staff'},
      roles:['organizer'],profile:null,notifications:{unread_count:0}
    }}));
    await page.route('**/api/v1/organizer', async route => {
      if (route.request().method() === 'POST') {
        startPayload = route.request().postDataJSON();
        started = startPayload.action === 'start_tournament';
        await route.fulfill({json:{data:{id:75,title:'MERCY START CUP',status:'active'}}});
        return;
      }
      await route.fulfill({json:{data:{tournaments:[{
        id:75,title:'MERCY START CUP',format:'single_elimination',
        status:started?'active':'published',approved_teams:2,matches_count:4,
        applications_count:2,max_teams:8
      }],applications:[],matches:[],seasons:[]}}});
    });
    page.on('dialog', dialog => dialog.accept());
    await page.goto('/#/organizer');
    await page.locator('[data-org-tab="tournaments"]').click();
    const startButton = page.locator('[data-org-start="75"]');
    await expect(startButton).toBeVisible();
    await startButton.click();
    await expect.poll(() => startPayload && startPayload.action).toBe('start_tournament');
    expect(startPayload.id).toBe('75');
    await expect(page.locator('#orgContent')).toContainText('Идёт');
    await expect(page.locator('[data-org-start="75"]')).toHaveCount(0);
  });
});

test('server start action requires an owned published tournament, two approved teams and a generated bracket', () => {
  const api = fs.readFileSync(path.join(process.cwd(), 'functions/api/v1/organizer.js'), 'utf8');
  expect(api).toContain('if(action==="start_tournament")');
  expect(api).toContain('before.status!=="published"');
  expect(api).toContain('NOT_ENOUGH_TEAMS');
  expect(api).toContain('BRACKET_REQUIRED');
  expect(api).toContain("SET status='active'");
  expect(api).toContain('organizer_tournament_started');
});


test('assigned commentator can update only the broadcast URL from the broadcast workspace', async ({ page }) => {
  let saved = null;
  await page.route('**/api/v1/me', route => route.fulfill({ json: {
    authenticated: true,
    account: { id: 42, email: 'commentator@example.test', name: 'Caster' },
    roles: ['player'],
    has_commentator_access: true
  } }));
  await page.route('**/api/v1/broadcasts', async route => {
    if (route.request().method() === 'POST') {
      saved = route.request().postDataJSON();
      await route.fulfill({ json: { data: {
        tournament_id: 91, stream_url: saved.stream_url, updated_at: '2026-12-14T12:00:00Z'
      } } });
      return;
    }
    await route.fulfill({ json: { data: [{
      id: 91, title: 'MERCY OPEN CUP', status: 'published',
      starts_at: '2026-12-20T12:00:00Z', stream_url: '', matches_count: 4
    }] } });
  });

  await page.goto('/#/commentator');
  await expect(page.locator('#commentatorWorkspace')).toContainText('MERCY OPEN CUP');
  const form = page.locator('.commentator-broadcast-form');
  await form.locator('[name="stream_url"]').fill('https://youtu.be/abcdefghijk');
  await form.getByRole('button', { name: 'Сохранить эфир' }).click();
  await expect.poll(() => saved && saved.stream_url).toBe('https://youtu.be/abcdefghijk');
  expect(saved.tournament_id).toBe('91');
  await expect(form).toContainText('Ссылка на эфир сохранена.');
});

test('commentator broadcast API remains scoped to the assigned tournament role', () => {
  const api = fs.readFileSync(path.join(process.cwd(), 'functions/api/v1/broadcasts.js'), 'utf8');
  expect(api).toContain("s.staff_role='commentator'");
  expect(api).toContain("staff_role='commentator')");
  expect(api).toContain('sameOrigin(request, env)');
  expect(api).toContain('tournament_broadcast_updated');
});
