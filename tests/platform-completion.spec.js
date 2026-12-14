const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

async function openOwnerAdmin(page, adminData = {}) {
  await page.route('**/api/v1/me', route => route.fulfill({ json: {
    authenticated: true,
    is_owner: true,
    account: { id: 'owner-1', email: 'admin@example.com', name: 'Owner' },
    roles: ['administrator'],
    access: 'admin'
  } }));
  await page.route('**/api/v1/admin**', async route => {
    const url = new URL(route.request().url());
    const resource = url.searchParams.get('resource');
    await route.fulfill({ json: { data: adminData[resource] || [] } });
  });
  await page.goto('/#/organizer');
  await expect(page.locator('[data-admin-tab="overview"]')).toBeVisible();
}

test.describe('MERCY ARENA completion flows', () => {
  test('player profile links the real team and restores its overview tab without reloading', async ({ page }) => {
    let documentRequests = 0;
    page.on('request', request => {
      if (request.isNavigationRequest()) documentRequests += 1;
    });
    await page.route('**/api/v1/players?id=123', route => route.fulfill({ json: { data: [{
      id: 123,
      nickname: 'ArenaPlayer',
      game_id: '123456789',
      role: 'MID',
      team_id: 7,
      region: 'EU',
      avatar_url: null,
      stats: { matches_played: 12, wins: 9, losses: 3, points: 27, win_rate: 75 },
      recent_matches: []
    }] } }));
    await page.route('**/api/v1/teams', route => route.fulfill({ json: { data: [
      { id: 7, name: 'MERCY PRIME', tag: 'MP', region: 'EU' }
    ] } }));

    await page.goto('/#/player/123');
    await expect(page.locator('#profileNickname')).toHaveText('ArenaPlayer');
    await page.locator('[data-profile-tab="team"]').click();
    await expect(page.locator('#profileContent')).toContainText('MERCY PRIME');
    await expect(page.locator('#profileContent')).toContainText('Матчи игрока');
    await expect(page.locator('#profileContent a[href="#/team/7"]')).toBeVisible();
    await page.locator('[data-profile-tab="overview"]').click();
    await expect(page.locator('#profileContent')).toContainText('ТУРНИРНЫЙ РЕЙТИНГ');
    expect(documentRequests).toBe(1);
  });

  test('tournament detail exposes a chronological match schedule', async ({ page }) => {
    await page.route('**/api/v1/tournaments?id=778', route => route.fulfill({ json: { data: [{
      id: 778,
      title: 'MERCY Season Cup',
      description: 'Official season event',
      format: 'single_elimination',
      status: 'published',
      region: 'EU',
      starts_at: '2026-11-10T12:00:00Z',
      max_teams: 8,
      registered_teams_list: [
        { id: 1, name: 'Alpha', tag: 'ALP' },
        { id: 2, name: 'Bravo', tag: 'BRV' }
      ]
    }] } }));
    await page.route('**/api/v1/matches?tournament_id=778', route => route.fulfill({ json: { data: [
      { id: 2, tournament_id: 778, bracket: 'main', round_number: 2, match_number: 1, status: 'scheduled', team_a_id: null, team_b_id: 2, scheduled_at: '2026-11-11T14:00:00Z' },
      { id: 1, tournament_id: 778, bracket: 'main', round_number: 1, match_number: 1, status: 'completed', team_a_id: 1, team_b_id: 2, score_a: 2, score_b: 1, scheduled_at: '2026-11-10T14:00:00Z' }
    ] } }));

    await page.goto('/#/tournament/778');
    await page.locator('[data-tournament-tab="schedule"]').click();
    const schedule = page.locator('#tournamentTabContent .tournament-schedule');
    await expect(schedule).toContainText('Alpha');
    await expect(schedule).toContainText('Bravo');
    await expect(schedule).toContainText('Ожидает команду');
    await expect(schedule).toContainText('2 : 1');
    const rows = schedule.locator('.tournament-schedule-row');
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText('ЗАВЕРШЁН');
  });

  test('expired tournament registration is labeled closed in the public catalogue', async ({ page }) => {
    await page.route('**/api/v1/tournaments', route => route.fulfill({ json: { data: [{
      id: 782,
      title: 'MERCY Expired Registration Cup',
      format: 'single_elimination',
      status: 'published',
      registration_open_at: '2026-01-01T10:00:00Z',
      registration_close_at: '2026-01-02T10:00:00Z',
      starts_at: '2026-01-03T10:00:00Z',
      max_teams: 8,
      occupied_slots: 2
    }] } }));
    await page.goto('/#/tournaments');
    const card = page.locator('.tournament-list-card');
    await expect(card).toContainText('Регистрация закрыта');
    await expect(card).not.toContainText('Регистрация открыта');
    await expect(card.locator('.tournament-list-apply')).toHaveCount(0);
  });

  test('tournament cards explain future registration, sold-out capacity and cancellation', async ({ page }) => {
    await page.route('**/api/v1/tournaments', route => route.fulfill({ json: { data: [
      { id: 783, title: 'MERCY Future Cup', format: 'single_elimination', status: 'published',
        registration_open_at: '2099-01-01T10:00:00Z', registration_close_at: '2099-01-02T10:00:00Z',
        max_teams: 8, occupied_slots: 0 },
      { id: 784, title: 'MERCY Sold Out Cup', format: 'single_elimination', status: 'published',
        max_teams: 8, occupied_slots: 8 },
      { id: 785, title: 'MERCY Cancelled Cup', format: 'single_elimination', status: 'cancelled',
        max_teams: 8, occupied_slots: 0 }
    ] } }));
    await page.goto('/#/tournaments');
    const future = page.locator('.tournament-list-card').filter({ hasText: 'MERCY Future Cup' });
    const full = page.locator('.tournament-list-card').filter({ hasText: 'MERCY Sold Out Cup' });
    const cancelled = page.locator('.tournament-list-card').filter({ hasText: 'MERCY Cancelled Cup' });
    await expect(future).toContainText('Регистрация скоро');
    await expect(future).toContainText('СКОРО ОТКРЫТИЕ');
    await expect(full).toContainText('Набор закрыт: нет мест');
    await expect(full).toContainText('МЕСТ НЕТ');
    await expect(cancelled).toContainText('Отменён');
    await expect(cancelled).toContainText('ТУРНИР ОТМЕНЁН');
  });

  test('match center uses bracket progression order and readable empty team slots', async ({ page }) => {
    await page.route('**/api/v1/tournaments', route => route.fulfill({ json: { data: [
      { id: 55, title: 'MERCY Test Cup', format: 'double_elimination', status: 'active' }
    ] } }));
    await page.route('**/api/v1/matches', route => route.fulfill({ json: { data: [
      { id: 1, tournament_id: 55, bracket: 'final', round_number: 1, match_number: 1, status: 'scheduled', team_a_id: null, team_b_id: null },
      { id: 2, tournament_id: 55, bracket: 'lower', round_number: 1, match_number: 1, status: 'scheduled', team_a_id: 2, team_b_id: null },
      { id: 3, tournament_id: 55, bracket: 'upper', round_number: 1, match_number: 1, status: 'scheduled', team_a_id: 1, team_b_id: 2 }
    ] } }));
    await page.route('**/api/v1/teams', route => route.fulfill({ json: { data: [
      { id: 1, name: 'Alpha' },
      { id: 2, name: 'Bravo' }
    ] } }));

    await page.goto('/#/brackets');
    await expect(page.locator('#matchBracket')).toContainText('Ожидает команду');
    await expect(page.locator('#matchBracket')).not.toContainText('Команда #null');
    await expect(page.locator('#matchBracket .match-round-title')).toHaveText([
      'Верхняя сетка · РАУНД 1',
      'Нижняя сетка · РАУНД 1',
      'Финал · РАУНД 1'
    ]);
    await page.locator('[data-match-view="schedule"]').click();
    await expect(page.locator('#matchSchedule')).toContainText('MERCY Test Cup');
  });

  test('full tournament counts pending applications and does not offer a new application', async ({ page }) => {
    await page.route('**/api/v1/tournaments?id=781', route => route.fulfill({ json: { data: [{
      id: 781,
      title: 'MERCY Sold Out Cup',
      format: 'single_elimination',
      status: 'published',
      max_teams: 8,
      registered_teams: 3,
      occupied_slots: 8,
      registered_teams_list: [
        { id: 1, name: 'Alpha', tag: 'ALP' },
        { id: 2, name: 'Bravo', tag: 'BRV' },
        { id: 3, name: 'Charlie', tag: 'CHL' }
      ]
    }] } }));
    await page.route('**/api/v1/matches?tournament_id=781', route => route.fulfill({ json: { data: [] } }));

    await page.goto('/#/tournament/781');
    await expect(page.locator('.tournament-facts')).toContainText('8 / 8');
    await expect(page.locator('#openTournamentApplication')).toHaveCount(0);
  });

  test('tournament watch tab embeds a validated YouTube livestream and has an empty state', async ({ page }) => {
    await page.route('**/api/v1/tournaments?id=779', route => route.fulfill({ json: { data: [{
      id: 779,
      title: 'MERCY Live Cup',
      description: 'Live event',
      format: 'single_elimination',
      status: 'active',
      stream_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      registered_teams_list: []
    }] } }));
    await page.route('**/api/v1/matches?tournament_id=779', route => route.fulfill({ json: { data: [] } }));

    await page.goto('/#/tournament/779');
    await page.locator('[data-tournament-tab="watch"]').click();
    await expect(page.locator('#tournamentTabContent iframe')).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'
    );
    await expect(page.locator('#tournamentTabContent')).toContainText('ТРАНСЛЯЦИЯ ТУРНИРА');
  });

  test('tournament watch tab does not render an unsafe or missing stream URL', async ({ page }) => {
    await page.route('**/api/v1/tournaments?id=780', route => route.fulfill({ json: { data: [{
      id: 780,
      title: 'MERCY Offline Cup',
      format: 'single_elimination',
      status: 'completed',
      stream_url: 'javascript:alert(1)',
      registered_teams_list: []
    }] } }));
    await page.route('**/api/v1/matches?tournament_id=780', route => route.fulfill({ json: { data: [] } }));

    await page.goto('/#/tournament/780');
    await page.locator('[data-tournament-tab="watch"]').click();
    await expect(page.locator('#tournamentTabContent')).toContainText('Трансляция пока не добавлена');
    await expect(page.locator('#tournamentTabContent iframe')).toHaveCount(0);
  });

  test('owner admin can inspect an immutable audit log', async ({ page }) => {
    await openOwnerAdmin(page, {
      audit: [{
        id: 'audit-1',
        actor_id: 'owner-1',
        actor_email: 'admin@example.com',
        action: 'match_result_corrected',
        entity_type: 'matches',
        entity_id: '42',
        before_json: '{"score_a":1,"score_b":0}',
        after_json: '{"score_a":0,"score_b":1}',
        created_at: '2026-11-07T10:00:00Z'
      }]
    });

    await page.locator('[data-admin-tab="audit"]').click();
    await expect(page.locator('#adminContent')).toContainText('match_result_corrected');
    await expect(page.locator('#adminContent')).toContainText('admin@example.com');
    await page.getByText('Показать', { exact: true }).click();
    await expect(page.locator('.audit-details')).toContainText('"score_a":0');
  });

  test('admin record search filters the current dataset without changing it', async ({ page }) => {
    await openOwnerAdmin(page, {
      players: [
        { id: 1, user_id: 'user-1', nickname: 'AlphaPlayer', game_id: '11111', role: 'MID', team_id: null, profile_status: 'approved' },
        { id: 2, user_id: 'user-2', nickname: 'BravoPlayer', game_id: '22222', role: 'GOLD', team_id: null, profile_status: 'pending' }
      ],
      users: [
        { id: 'user-1', email: 'alpha@example.com', display_name: 'Alpha' },
        { id: 'user-2', email: 'bravo@example.com', display_name: 'Bravo' }
      ]
    });

    await page.locator('[data-admin-tab="players"]').click();
    const rows = page.locator('[data-admin-row]');
    await expect(rows).toHaveCount(2);
    await page.locator('#adminTableSearch').fill('BravoPlayer');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toBeHidden();
    await expect(rows.nth(1)).toBeVisible();
    await expect(page.locator('#adminTableCount')).toContainText('1 из 2');
  });
});

test('unread notification badge refreshes on focus, tab visibility and periodically', () => {
  const page = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  expect(page).toContain('window.addEventListener(\'focus\',refreshNotificationBadge)');
  expect(page).toContain("document.addEventListener('visibilitychange'");
  expect(page).toContain('window.setInterval(refreshNotificationBadge,60000)');
});


test('tournament opens on Overview instead of How to play', async ({ page }) => {
  await page.route('**/api/v1/tournaments?id=779', route => route.fulfill({ json: { data: [{
    id: 779,
    title: 'MERCY OVERVIEW CUP',
    description: 'Главная информация о соревновании.',
    tier: 'T1',
    prize_pool: '5000',
    prize_currency: 'RUB',
    format: 'single_elimination',
    status: 'published',
    registered_teams_list: []
  }] } }));
  await page.route('**/api/v1/matches?tournament_id=779', route => route.fulfill({ json: { data: [] } }));

  await page.goto('/#/tournament/779');
  await expect(page.locator('[data-tournament-tab="overview"]')).toHaveClass(/active/);
  await expect(page.locator('#tournamentTabContent')).toContainText('Главная информация о соревновании.');
  await expect(page.locator('.tournament-facts')).toContainText('T1');
  await expect(page.locator('.tournament-facts')).toContainText('5000 ₽');
  await expect(page.locator('[data-tournament-tab="how"]')).not.toHaveClass(/active/);
});

test('home places nearest matches directly after upcoming tournaments and uses My profile shortcut', async ({ page }) => {
  await page.route('**/api/v1/me', route => route.fulfill({ json: {
    authenticated: false, account: null, roles: [], access: 'guest'
  } }));
  for (const endpoint of ['seasons', 'tournaments', 'matches', 'teams', 'circuit/ranking']) {
    await page.route('**/api/v1/' + endpoint + '**', route => route.fulfill({ json: { data: [] } }));
  }

  await page.goto('/#/home');
  const order = await page.evaluate(() => {
    const tournaments = document.querySelector('#homeFeaturedTournaments').closest('section');
    const matches = document.querySelector('#homeMatches').closest('section');
    return !!(tournaments.compareDocumentPosition(matches) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(order).toBe(true);
  await expect(page.locator('.ma-shortcuts')).toContainText('Мой профиль');
  await expect(page.locator('.ma-shortcuts')).not.toContainText('Настройки');
});


test('featured tournament prize displays the selected currency instead of a fixed diamond icon', async ({ page }) => {
  await page.route('https://cdn.example.test/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/b2cAAAAASUVORK5CYII=', 'base64') }));
  await page.route('**/api/v1/me', route => route.fulfill({ json: {
    authenticated: false, account: null, roles: [], access: 'guest'
  } }));
  await page.route('**/api/v1/seasons**', route => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/tournaments**', route => route.fulfill({ json: { data: [{
    id: 780, title: 'MERCY DIAMOND CUP', status: 'published', tier: 'T2',
    poster_url: 'https://cdn.example.test/mercy-diamond-cup.jpg',
    starts_at: '2026-12-20T12:00:00Z', max_teams: 8,
    prize_pool: '1500', prize_currency: 'DIAMONDS'
  }] } }));
  await page.route('**/api/v1/matches**', route => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/teams**', route => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/circuit/ranking**', route => route.fulfill({ json: { data: [] } }));

  await page.goto('/#/home');
  const card = page.locator('#homeFeaturedTournaments .ma-tournament-card');
  await expect(card).toContainText('MERCY DIAMOND CUP');
  await expect(card.locator('.ma-tournament-art img')).toHaveAttribute('src', 'https://cdn.example.test/mercy-diamond-cup.jpg');
  await expect(card.locator('.ma-tier-label')).toHaveText('T2');
  await expect(card.locator('.ma-prize')).toContainText('1500 алмазов');
  await expect(card.locator('.ma-prize iconify-icon')).toHaveAttribute('icon', 'mdi:diamond-stone');
});


test('home news card opens the real events feed, not the seasons page', async ({ page }) => {
  await page.route('**/api/v1/me', route => route.fulfill({ json: {
    authenticated: false, account: null, roles: [], access: 'guest'
  } }));
  await page.route('**/api/v1/seasons**', route => route.fulfill({ json: { data: [{
    id: 12, title: 'MERCY SEASON ONE', season_number: 1, status: 'active'
  }] } }));
  await page.route('**/api/v1/tournaments**', route => route.fulfill({ json: { data: [{
    id: 781, title: 'MERCY EVENT CUP', status: 'published', tier: 'T3',
    starts_at: '2026-12-20T12:00:00Z', format: 'single_elimination'
  }] } }));
  await page.route('**/api/v1/matches**', route => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/teams**', route => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/circuit/ranking**', route => route.fulfill({ json: { data: [] } }));

  await page.goto('/#/home');
  await expect(page.locator('#homeArenaNews')).toHaveAttribute('href', '#/events');
  await page.locator('#homeArenaNews').click();
  await expect(page).toHaveURL(/#\/events$/);
  await expect(page.locator('#eventsFeed')).toContainText('MERCY EVENT CUP');
  await expect(page.locator('#eventsFeed')).toContainText('MERCY SEASON ONE');
});

test('closed tournament remains readable but has no application action', async ({ page }) => {
  await page.route('**/api/v1/tournaments?id=783', route => route.fulfill({ json: { data: [{
    id: 783, title: 'MERCY CLOSED CUP', description: 'Соревнование доступно для просмотра.',
    status: 'published', format: 'single_elimination',
    registration_open_at: '2026-12-01T10:00:00Z',
    registration_close_at: '2026-12-02T10:00:00Z',
    tier: 'T3', registered_teams_list: []
  }] } }));
  await page.route('**/api/v1/matches?tournament_id=783', route => route.fulfill({ json: { data: [] } }));

  await page.goto('/#/tournament/783');
  await expect(page.locator('#tournamentTabContent')).toContainText('Соревнование доступно для просмотра.');
  await expect(page.locator('#openTournamentApplication')).toHaveCount(0);
  await expect(page.locator('[data-tournament-tab="overview"]')).toHaveClass(/active/);
});


test('ordinary team members can open their team workspace from the public team profile', async ({ page }) => {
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

test('team settings update endpoint is captain-only and audited', () => {
  const api = fs.readFileSync(path.join(process.cwd(), 'functions/api/v1/teams.js'), 'utf8');
  expect(api).toContain('is_member: Boolean(membership)');
  expect(api).toContain('Изменять настройки команды может только её капитан.');
  expect(api).toContain('UPDATE teams SET name=?,tag=?,region=?,logo_url=?,updated_at=?');
  expect(api).toContain('"team_updated"');
});


test('tournament metadata and commentator schema migrations preserve legacy records', () => {
  const tierMigration = fs.readFileSync(path.join(process.cwd(), 'migrations/0026_tournament_tier_and_prize_currency.sql'), 'utf8');
  const commentatorMigration = fs.readFileSync(path.join(process.cwd(), 'migrations/0027_tournament_commentator_role.sql'), 'utf8');
  expect(tierMigration).toContain("DEFAULT 'T3'");
  expect(tierMigration).toContain("IN ('RUB','DIAMONDS')");
  expect(tierMigration).not.toContain("DEFAULT 'RUB'");
  expect(commentatorMigration).toContain("INSERT INTO tournament_staff_next");
  expect(commentatorMigration).toContain("'commentator'");
  expect(commentatorMigration).toContain("SELECT tournament_id,user_id,staff_role,granted_by,granted_at FROM tournament_staff");
});


test('My tournaments shortcut opens the authenticated team participation list', async ({ page }) => {
  let requested = false;
  await page.route('**/api/v1/my-tournaments', async route => {
    requested = true;
    await route.fulfill({ json: { data: [{
      id: 991, title: 'MERCY TEAM CUP', status: 'published', format: 'single_elimination',
      tier: 'T3', starts_at: '2026-12-22T12:00:00Z', prize_pool: '5000',
      prize_currency: 'RUB', registration_status: 'approved', team_name: 'MERCY PRIME',
      team_tag: 'MPR', matches_count: 3
    }] } });
  });
  await page.goto('/#/my-tournaments');
  await expect(page.locator('#myTournamentsRoot')).toContainText('MERCY TEAM CUP');
  await expect(page.locator('#myTournamentsRoot')).toContainText('MERCY PRIME');
  await expect(page.locator('#myTournamentsRoot')).toContainText('5000 ₽');
  expect(requested).toBe(true);
});


test('player profile shows real tournament history and milestones from verified match statistics', async ({ page }) => {
  await page.route('**/api/v1/players?id=321', route => route.fulfill({ json: { data: [{
    id: 321, nickname: 'VerifiedPlayer', game_id: '123456789', role: 'JUNGLE',
    stats: { matches_played: 12, wins: 8, losses: 4, points: 24, win_rate: 66.7 },
    recent_matches: [{ id: 1, outcome: 'win', opponent_name: 'RIVAL', tournament_title: 'MERCY CUP', player_score: 2, opponent_score: 1 }],
    recent_tournaments: [{ id: 44, title: 'MERCY CUP', team_name: 'MERCY PRIME', starts_at: '2026-12-01T12:00:00Z', registration_status: 'approved' }]
  }] } }));
  await page.route('**/api/v1/teams', route => route.fulfill({ json: { data: [] } }));

  await page.goto('/#/player/321');
  await page.locator('[data-profile-tab="history"]').click();
  await expect(page.locator('#profileContent')).toContainText('MERCY CUP');
  await expect(page.locator('#profileContent')).toContainText('MERCY PRIME');
  await page.locator('[data-profile-tab="achievements"]').click();
  await expect(page.locator('#profileContent')).toContainText('Дебют');
  await expect(page.locator('#profileContent')).toContainText('Десятка');
  await expect(page.locator('#profileContent')).toContainText('Стабильная форма');
});


test('commentator role is included in staff assignment and does not become organizer access', () => {
  const admin = fs.readFileSync(path.join(process.cwd(), 'functions/api/v1/admin.js'), 'utf8');
  const me = fs.readFileSync(path.join(process.cwd(), 'functions/api/v1/me.js'), 'utf8');
  const broadcasts = fs.readFileSync(path.join(process.cwd(), 'functions/api/v1/broadcasts.js'), 'utf8');
  expect(admin).toContain('["organizer","admin","referee","observer","commentator"].includes(staffRole)');
  expect(me).toContain("staff_role='commentator'");
  expect(me).toContain('has_commentator_access: !!assignedCommentator');
  expect(broadcasts).toContain("s.staff_role='commentator'");
  expect(broadcasts).not.toContain("staff_role IN ('organizer','admin','commentator')");
});
