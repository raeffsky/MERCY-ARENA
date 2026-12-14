const { test, expect } = require('@playwright/test');

test.describe('MERCY ARENA public shell', () => {
  test('renders the season hub, match center and team ladder', async ({ page }) => {
    const runtimeErrors = [];
    page.on('pageerror', error => runtimeErrors.push(error.message));
    await page.goto('/');
    await expect(page).toHaveTitle(/MERCY ARENA/);
    await expect(page.locator('#app')).toContainText('СЕЗОНЫ И ТУРНИРЫ');
    await expect(page.locator('#homeMatches')).toBeVisible();
    await expect(page.locator('#homeRankings')).toBeVisible();
    await expect(page.locator('#homeMatches')).not.toContainText(/DEMO|Демо-матч|RAEFFSKY|NEXUS|VORTEX|HELLFIRE/);
    expect(runtimeErrors).toEqual([]);
  });




  test('primary navigation is compact and exposes secondary sections on demand', async ({ page, isMobile }) => {
    await page.goto('/#/home');
    await page.getByRole('button', { name: 'Открыть меню' }).click();
    const primary = page.locator('.links > a');
    await expect(primary).toHaveCount(5);
    await expect(page.locator('.nav-more')).toBeVisible();
    await expect(page.locator('.nav-more-links')).toBeHidden();
    await page.locator('#navMore summary').click();
    await expect(page.locator('.nav-more-links a[data-route="crown"]')).toContainText('Защита чемпионского титула');
    await page.locator('.nav-more-links a[data-route="crown"]').click();
    await expect(page).toHaveURL(/#\/crown$/);
    await expect(page.locator('.links a[data-route="crown"]')).toHaveClass(/active/);
    if (isMobile) {
      await expect(page.locator('.mobile-primary-nav')).toBeVisible();
      await expect(page.locator('.mobile-primary-nav a[data-route="tournaments"]')).toBeVisible();
    } else {
      await expect(page.locator('.mobile-primary-nav')).toBeHidden();
    }
  });

  test('homepage upcoming matches open their match room in one tap', async ({ page }) => {
    await page.route('**/api/v1/seasons**', route => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/tournaments**', route => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/news**', route => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/matches**', route => route.fulfill({ json: { data: [
      { id: 902, tournament_id: 72, status: 'scheduled', scheduled_at: '2026-11-21T18:00:00Z',
        team_a_id: 21, team_b_id: 22, team_a_name: 'RAEFFSKY CORE', team_b_name: 'NOVA FIVE' }
    ] } }));
    await page.route('**/api/v1/teams**', route => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/circuit/ranking**', route => route.fulfill({ json: { data: [] } }));
    await page.goto('/#/home');
    const row = page.locator('#homeMatches a.home-match-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('RAEFFSKY CORE');
    await expect(row).toContainText('NOVA FIVE');
    await expect(row).toHaveAttribute('href', '/match.html?id=902');
  });

  test('homepage presents upcoming matches immediately after upcoming tournaments and routes news correctly', async ({ page }) => {
    await page.route('**/api/v1/me', route => route.fulfill({ json: { authenticated: false, account: null, roles: [], access: 'guest' } }));
    await page.route('**/api/v1/seasons**', route => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/tournaments**', route => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/matches**', route => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/teams**', route => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/circuit/ranking**', route => route.fulfill({ json: { data: [] } }));
    await page.goto('/#/home');
    const order = await page.locator('#app').evaluate(root => {
      const tournaments = root.querySelector('#homeFeaturedTournaments')?.closest('section');
      const matches = root.querySelector('#homeMatches')?.closest('section');
      return tournaments && matches ? tournaments.compareDocumentPosition(matches) : 0;
    });
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await page.locator('#homeArenaNews').click();
    await expect(page).toHaveURL(/#\\/news$/);
    await expect(page.locator('#app')).toContainText('НОВОСТИ И СОБЫТИЯ');
  });

  test('newsroom lists published posts and opens a full article', async ({ page }) => {
    await page.route('**/api/v1/news?limit=100', route => route.fulfill({ json: { data: [{
      id: 501, title: 'MERCY ARENA OPEN CUP', summary: 'Регистрация на первый турнир платформы.',
      body: 'Открываем регистрацию. Следи за расписанием и результатами.',
      category: 'tournament', cover_url: null, published_at: '2026-12-14T10:00:00Z'
    }] } }));
    await page.route('**/api/v1/news?id=501', route => route.fulfill({ json: { data: [{
      id: 501, title: 'MERCY ARENA OPEN CUP', summary: 'Регистрация на первый турнир платформы.',
      body: 'Открываем регистрацию. Следи за расписанием и результатами.',
      category: 'tournament', cover_url: null, published_at: '2026-12-14T10:00:00Z'
    }] } }));
    await page.route('**/api/v1/tournaments?limit=100', route => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/seasons?limit=100', route => route.fulfill({ json: { data: [] } }));
    await page.goto('/#/news');
    await expect(page.locator('#newsFeed')).toContainText('MERCY ARENA OPEN CUP');
    await page.locator('#newsFeed a[href="#/news/501"]').click();
    await expect(page).toHaveURL(/#\\/news\\/501$/);
    await expect(page.locator('#newsFeed')).toContainText('Открываем регистрацию.');
    await expect(page.locator('#newsFeed')).toContainText('Все новости');
  });

  test('closed tournament opens its overview instead of participation instructions', async ({ page }) => {
    await page.route('**/api/v1/tournaments?id=7788', route => route.fulfill({ json: { data: [{
      id: 7788, title: 'Closed Cup', description: 'Public tournament overview.', format: 'single_elimination',
      status: 'published', registration_close_at: '2020-01-01T00:00:00Z', prize_pool: '5000',
      prize_currency: 'RUB', tier: 'T3', registered_teams_list: [], occupied_slots: 0
    }] } }));
    await page.route('**/api/v1/matches?tournament_id=7788', route => route.fulfill({ json: { data: [] } }));
    await page.goto('/#/tournament/7788');
    await expect(page.locator('[data-tournament-tab="overview"]')).toHaveClass(/active/);
    await expect(page.locator('[data-tournament-tab="how"]')).toHaveCount(0);
    await expect(page.locator('#tournamentTabContent')).toContainText('Public tournament overview.');
    await expect(page.locator('#tournamentApplyMount')).toBeEmpty();
    await expect(page.locator('.tournament-facts')).toContainText('T3');
    await expect(page.locator('.tournament-facts')).toContainText('5000 ₽');
  });

  test('match bracket cards show context and open the dedicated match room', async ({ page }) => {
    await page.route('**/api/v1/tournaments**', route => route.fulfill({ json: { data: [
      { id: 71, title: 'MERCY SEASON CUP', status: 'published' }
    ] } }));
    await page.route('**/api/v1/matches**', route => route.fulfill({ json: { data: [
      { id: 901, tournament_id: 71, round_number: 2, bracket: 'upper', match_number: 3,
        scheduled_at: '2026-11-20T18:30:00Z', status: 'in_progress', team_a_id: 11, team_b_id: 12,
        score_a: 1, score_b: 0, winner_team_id: null, result_verified_at: null }
    ] } }));
    await page.route('**/api/v1/teams**', route => route.fulfill({ json: { data: [
      { id: 11, name: 'MERCY PRIME' }, { id: 12, name: 'NOVA TEAM' }
    ] } }));
    await page.goto('/#/brackets');
    const card = page.locator('#matchBracket .match-card');
    await expect(card).toContainText('MERCY PRIME');
    await expect(card).toContainText('NOVA TEAM');
    await expect(card).toContainText('MERCY SEASON CUP');
    await expect(card).toContainText('Верхняя сетка');
    await expect(card.locator('a[href="/match.html?id=901"]')).toContainText('ОТКРЫТЬ МАТЧ');
  });

  test('player registration accepts numeric MLBB and server IDs before lookup', async ({ page }) => {
    await page.route('**/api/v1/me', route => route.fulfill({ json: {
      authenticated: false, account: null, roles: [], access: 'guest'
    } }));
    let lookupPayload = null;
    await page.route('**/api/v1/mlbb-lookup', async route => {
      lookupPayload = route.request().postDataJSON();
      await route.fulfill({ json: { data: { game_id: '123456789', server_id: '1234', nickname: 'TestPlayer', verified: true } } });
    });

    await page.goto('/#/my-profile');
    await page.getByRole('button', { name: /Создать аккаунт и игровой профиль/ }).click();
    await page.locator('#playerCreateForm [name="game_id"]').fill('123456789');
    await page.locator('#playerCreateForm [name="server_id"]').fill('1234');
    await page.getByRole('button', { name: 'Проверить игровой аккаунт' }).click();

    await expect.poll(() => lookupPayload).toEqual({ game_id: '123456789', server_id: '1234' });
    await expect(page.locator('#submitPlayerRegistration')).toBeEnabled();
    await expect(page.locator('#mlbbLookupResult')).toContainText('TestPlayer');
  });


  test('player registration can be submitted for manual review when MLBB lookup fails', async ({ page }) => {
    let registrationBody = null;
    await page.route('**/api/v1/me', route => route.fulfill({ json: {
      authenticated: false, account: null, roles: [], access: 'guest'
    } }));
    await page.route('**/api/v1/mlbb-lookup', route => route.fulfill({
      status: 422,
      json: { error: { code: 'MLBB_PLAYER_NOT_FOUND', message: 'Автоматическая проверка не нашла аккаунт.' } }
    }));
    await page.route('**/api/v1/auth/register', async route => {
      registrationBody = route.request().postDataJSON();
      await route.fulfill({ status: 201, json: {
        authenticated: true,
        account: { id: 'user-2', email: 'manual@example.com', name: 'ManualPlayer' },
        profile: { id: 'player-2', status: 'pending', nickname: 'ManualPlayer', game_id: '123456789', server_id: '1234' }
      } });
    });
    await page.goto('/#/my-profile');
    await page.getByRole('button', { name: /Создать аккаунт и игровой профиль/ }).click();
    await page.locator('#playerCreateForm [name="email"]').fill('manual@example.com');
    await page.locator('#playerCreateForm [name="password"]').fill('VeryStrongPassword123!');
    await page.locator('#playerCreateForm [name="game_id"]').fill('123456789');
    await page.locator('#playerCreateForm [name="server_id"]').fill('1234');
    await page.locator('#playerCreateForm [name="role"]').selectOption('MID');
    await page.getByRole('button', { name: 'Проверить игровой аккаунт' }).click();
    await expect(page.locator('#manualNicknameWrap')).toBeVisible();
    await page.locator('#playerCreateForm [name="nickname"]').fill('ManualPlayer');
    await page.getByRole('button', { name: 'Отправить на ручную проверку' }).click();
    await page.getByRole('button', { name: 'Создать аккаунт и профиль' }).click();
    await expect.poll(() => registrationBody?.manual_review).toBe(true);
    await expect(page.locator('#playerCreateMessage')).toContainText('отправлен на ручную проверку');
  });

  test('existing account without a game profile can complete it from My Profile', async ({ page }) => {
    let savedPayload = null;
    await page.route('**/api/v1/me', route => route.fulfill({ json: {
      authenticated: true,
      account: { id: 'user-3', email: 'incomplete@example.com', name: 'Incomplete' },
      profile: null, roles: [], access: 'user'
    } }));
    await page.route('**/api/v1/team-members', route => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/players', async route => {
      if (route.request().method() !== 'PUT') return route.fulfill({ json: { data: [] } });
      savedPayload = route.request().postDataJSON();
      await route.fulfill({ json: { data: {
        id: 31, nickname: 'RecoveredPlayer', game_id: '123456789',
        server_id: '1234', profile_status: 'approved'
      } } });
    });

    await page.goto('/#/my-profile');
    await expect(page.locator('#myProfileContent')).toContainText('ИГРОВОЙ ПРОФИЛЬ НЕ СОЗДАН');
    await page.locator('#myGameId').fill('123456789');
    await page.locator('#myServerId').fill('1234');
    await page.locator('#myRole').selectOption('MID');
    await page.getByRole('button', { name: 'Создать игровой профиль' }).click();

    await expect.poll(() => savedPayload).toMatchObject({
      game_id: '123456789', server_id: '1234', role: 'MID', manual_review: false
    });
    await expect(page.locator('#myProfileMessage')).toContainText('Игровой аккаунт подтверждён');
  });

  test('home join panel is hidden for an account that already has a game profile', async ({ page }) => {
    await page.route('**/api/v1/me', route => route.fulfill({ json: {
      authenticated: true,
      account: { id: 'user-4', email: 'ready@example.com', name: 'Ready' },
      profile: { id: 41, nickname: 'ReadyPlayer', team_id: 17, profile_status: 'approved' },
      roles: ['player'], access: 'user'
    } }));
    await page.goto('/');
    await expect(page.locator('#homeJoin')).toHaveCount(0);
    await expect(page.locator('#homePersonalCenter')).toBeVisible();
    await expect(page.locator('#homePersonalCenter')).toContainText('ReadyPlayer');
    await expect(page.locator('#homePersonalCenter a[href="#/teams"]')).toContainText('Моя команда');
  });

  test('home personal hub guides a pending player to profile review status', async ({ page }) => {
    await page.route('**/api/v1/me', route => route.fulfill({ json: {
      authenticated: true,
      account: { id: 'user-pending', email: 'pending@example.com', name: 'Pending' },
      profile: { id: 42, nickname: 'PendingPlayer', profile_status: 'pending', team_id: null },
      roles: ['player'], access: 'user'
    } }));
    await page.goto('/#/home');
    await expect(page.locator('#homePersonalCenter')).toBeVisible();
    await expect(page.locator('#homePersonalCenter')).toContainText('PendingPlayer');
    await expect(page.locator('#homePersonalCenter')).toContainText('отправлен на проверку');
    await expect(page.getByRole('link', { name: 'Мой профиль' })).toBeVisible();
  });

  test('player account exposes logout and clears the session', async ({ page }) => {
    let meCalls = 0;
    let logoutCalls = 0;
    await page.route('**/api/v1/me', async route => {
      meCalls += 1;
      await route.fulfill({ json: meCalls === 1 ? {
        authenticated: true,
        account: { id: 'user-1', email: 'player@example.com', name: 'Player' },
        profile: { id: 12, nickname: 'PlayerOne', game_id: '123456789', server_id: '1234', role: 'MID', region: 'EU', profile_status: 'approved' },
        roles: [], access: 'user'
      } : { authenticated: false, account: null, roles: [], access: 'guest' } });
    });
    await page.route('**/api/v1/team-members', route => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/auth/logout', async route => {
      logoutCalls += 1;
      expect(route.request().method()).toBe('POST');
      await route.fulfill({ json: { ok: true }, headers: { 'set-cookie': 'mercy_session=; Path=/; Max-Age=0' } });
    });

    await page.goto('/#/my-profile');
    const logoutButton = page.getByRole('button', { name: /Выйти из аккаунта/ });
    await expect(logoutButton).toBeVisible();
    await logoutButton.click();
    await expect.poll(() => logoutCalls).toBe(1);
    await expect(page).toHaveURL(/#\/home$/);
  });


  test('public player profile displays verified match statistics', async ({ page }) => {
    await page.route(/\/api\/v1\/players\?id=123$/, route => route.fulfill({ json: { data: [{
      id: 123, nickname: 'ArenaPlayer', game_id: '123456789', role: 'MID', team_id: null,
      region: 'EU', avatar_url: null,
      stats: { matches_played: 12, wins: 9, losses: 3, points: 27, win_rate: 75 },
      recent_matches: [{ id: 1, opponent_name: 'Team B', tournament_title: 'Season Cup', scheduled_at: '2026-11-01T12:00:00Z', outcome: 'win', player_score: 2, opponent_score: 0 }]
    }] } }));
    await page.route('**/api/v1/teams**', route => route.fulfill({ json: { data: [] } }));

    await page.goto('/#/player/123');
    await expect(page.locator('#profileNickname')).toHaveText('ArenaPlayer');
    await expect(page.locator('#profileMmr')).toHaveText('12');
    await expect(page.locator('#profileBpr')).toHaveText('9');
    await expect(page.locator('#profileLevel')).toHaveText('27');
    await expect(page.locator('#profileKda')).toHaveText('75%');
    await expect(page.locator('#profileContent')).toContainText('Поражения');
    await expect(page.locator('#profileContent')).toContainText('Игровая статистика MLBB пока не подключена');
    await page.locator('[data-profile-tab="achievements"]').click();
    await expect(page.locator('#profileContent')).toContainText('Сильная серия');
    await page.locator('[data-profile-tab="history"]').click();
    await expect(page.locator('.profile-match-row')).toContainText('Team B');
    await expect(page.locator('.profile-match-row')).toContainText('2 : 0');
  });


  test('Circuit Ranking displays season placement points for teams', async ({ page }) => {
    const rankingRequests = [];
    await page.route('**/api/v1/seasons?limit=50', route => route.fulfill({ json: { data: [
      { id: 'season-1', title: 'Season One', season_number: 1, status: 'active', starts_at: '2026-11-01' }
    ] } }));
    await page.route('**/api/v1/circuit/ranking**', async route => {
      const url = new URL(route.request().url());
      rankingRequests.push(url.searchParams.get('season_id'));
      await route.fulfill({ json: {
        season: { id: 'season-1', title: 'Season One', season_number: 1 },
        data: [{ rank: 1, team_id: 42, team_name: 'Zero Match Club', team_tag: 'ZMC', points: 25, tournaments_played: 1, verified_wins: 0 }],
        qualifiers: [], championship: []
      } });
    });

    await page.goto('/#/rankings');
    await expect(page.locator('#rankingRows')).toContainText('Zero Match Club');
    await expect(page.locator('#rankingRows')).toContainText('25');
    await expect(page.locator('#rankingRows')).toContainText('0');
    await expect.poll(() => rankingRequests.includes('season-1')).toBe(true);
    await expect(page.locator('[data-ranking-scope]')).toHaveCount(0);
  });

  test('season hub displays season metrics and linked tournaments', async ({ page }) => {
    await page.route('**/api/v1/seasons?id=season-2', route => route.fulfill({ json: { data: [{
      id: 'season-2', title: 'MERCY Season Two', status: 'active',
      starts_at: '2026-11-01T12:00:00Z', ends_at: '2026-11-30T12:00:00Z',
      image_url: null, tournaments_count: 2, matches_count: 14, verified_matches_count: 9
    }] } }));
    await page.route('**/api/v1/tournaments?season_id=season-2&limit=100', route => route.fulfill({ json: { data: [{
      id: 88, title: 'Season Cup', format: 'single_elimination', status: 'published',
      region: 'EU', starts_at: '2026-11-10T12:00:00Z', max_teams: 8
    }] } }));
    await page.goto('/#/season/season-2');
    await expect(page.locator('#seasonTournaments')).toContainText('MERCY Season Two');
    await expect(page.locator('#seasonTournaments')).toContainText('ТУРНИРЫ');
    await expect(page.locator('#seasonTournaments')).toContainText('14');
    await expect(page.locator('#seasonTournaments')).toContainText('ПОДТВЕРЖДЕНО');
    await expect(page.locator('#seasonTournaments')).toContainText('Season Cup');
  });

  test('tournament application loads captain teams and available roster', async ({ page }) => {
    await page.route('**/api/v1/me', route => route.fulfill({ json: {
      authenticated: true, account: { id: 'captain-1', email: 'captain@example.com', name: 'Captain' },
      profile: { id: 1, nickname: 'Captain', profile_status: 'approved' }, roles: ['team_captain'], access: 'user'
    } }));
    await page.route('**/api/v1/tournaments?id=778', route => route.fulfill({ json: { data: [{
      id: 778, title: 'Application Test Cup', format: 'single_elimination', status: 'published',
      registered_teams_list: [], max_teams: 8, registration_slots: null
    }] } }));
    await page.route('**/api/v1/matches?tournament_id=778', route => route.fulfill({ json: { data: [] } }));
    await page.route('**/api/v1/applications?tournament_id=778', route => route.fulfill({ json: { data: [{
      id: 19, name: 'HAFORS', tag: 'HS', application_status: null, available_slots: [],
      available_players: [
        { id: 1, nickname: 'PlayerOne', role: 'GOLD' },
        { id: 2, nickname: 'PlayerTwo', role: 'MID' },
        { id: 3, nickname: 'PlayerThree', role: 'JUNGLE' },
        { id: 4, nickname: 'PlayerFour', role: 'EXP' },
        { id: 5, nickname: 'PlayerFive', role: 'ROAM' }
      ]
    }] } }));
    await page.goto('/#/tournament/778');
    await page.getByRole('button', { name: 'Подать заявку' }).click();
    await expect(page.locator('#applicationTeam')).toContainText('HAFORS [HS]');
    await page.locator('#applicationTeam').selectOption('19');
    await expect(page.locator('#applicationRoster option')).toHaveCount(5);
    await expect(page.locator('#applicationRosterHint')).toContainText('Выбрано: 5');
    await expect(page.locator('#applicationMessage')).toBeEmpty();
  });

  test('double elimination bracket distinguishes upper, lower and grand final matches', async ({ page }) => {
    await page.route('**/api/v1/tournaments?id=777', route => route.fulfill({ json: { data: [{
      id: 777, title: 'Double Elimination Cup', format: 'double_elimination', status: 'active',
      registered_teams_list: [
        { id: 1, name: 'Alpha', tag: 'ALP' },
        { id: 2, name: 'Bravo', tag: 'BRV' }
      ]
    }] } }));
    await page.route('**/api/v1/matches?tournament_id=777', route => route.fulfill({ json: { data: [
      { id: 1, bracket: 'upper', round_number: 1, match_number: 1, status: 'completed', team_a_id: 1, team_b_id: 2, score_a: 2, score_b: 0, winner_team_id: 1 },
      { id: 2, bracket: 'lower', round_number: 1, match_number: 1, status: 'scheduled', team_a_id: 2, team_b_id: null },
      { id: 3, bracket: 'final', round_number: 1, match_number: 1, status: 'scheduled', team_a_id: null, team_b_id: null }
    ] } }));
    await page.goto('/#/tournament/777');
    await page.locator('[data-tournament-tab="bracket"]').click();
    await expect(page.locator('#tournamentTabContent')).toContainText('ВЕРХНЯЯ СЕТКА');
    await expect(page.locator('#tournamentTabContent')).toContainText('НИЖНЯЯ СЕТКА');
    await expect(page.locator('#tournamentTabContent')).toContainText('ГРАНД-ФИНАЛ');
  });

  test('notifications route renders a useful signed-out state', async ({ page }) => {
    await page.goto('/#/notifications');
    await expect(page.locator('#app')).toContainText('УВЕДОМЛЕНИЯ');
    await expect(page.locator('#notificationsRoot')).toBeVisible();
  });

  test('notifications remain visible after marking them read and unread count updates', async ({ page }) => {
    const writes = [];
    await page.route('**/api/v1/notifications**', async route => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ json: { data: [
          { id: 10, type: 'team_invite', title: 'Новое приглашение', message: 'Тебя пригласили в команду.', link: '#/teams', read_at: null, created_at: '2026-11-06T10:00:00Z' },
          { id: 11, type: 'application_submitted', title: 'Заявка отправлена', message: 'Заявка принята к рассмотрению.', link: '#/tournaments', read_at: null, created_at: '2026-11-06T09:00:00Z' }
        ], meta: { unread: 2, limit: 50 } } });
      }
      const body = route.request().postDataJSON();
      writes.push(body);
      await route.fulfill({ json: { data: body.action === 'read_all' ? { status: 'read_all' } : { id: body.id, read_at: '2026-11-06T11:00:00Z' } } });
    });

    await page.goto('/#/notifications');
    await expect(page.locator('#notificationsRoot')).toContainText('2 НЕПРОЧИТАННЫХ');
    await page.locator('[data-read-notification="10"]').click();
    await expect(page.locator('#notificationsRoot')).toContainText('1 НЕПРОЧИТАННЫХ');
    await expect(page.locator('#notificationCount')).toHaveText('1');
    await expect(page.locator('#notificationsRoot')).toContainText('Новое приглашение');
    await expect(page.locator('#notificationsRoot article').first()).toContainText('Прочитано');
    await page.getByRole('button', { name: 'Прочитать все' }).click();
    await expect(page.locator('#notificationsRoot')).toContainText('0 НЕПРОЧИТАННЫХ');
    await expect(page.locator('#notificationCount')).toBeHidden();
    await expect(page.locator('[data-read-notification]')).toHaveCount(0);
    expect(writes).toEqual([{ id: '10' }, { action: 'read_all' }]);
  });

  test('notification unread total stays accurate when more than 50 items are unread', async ({ page }) => {
    await page.route('**/api/v1/notifications**', async route => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ json: {
          data: Array.from({ length: 50 }, (_, index) => ({
            id: 200 + index, type: 'system', title: 'Уведомление ' + index,
            message: 'Тестовое уведомление', link: '#/teams', read_at: null,
            created_at: '2026-11-10T10:00:00Z'
          })),
          meta: { unread: 60, limit: 50 }
        } });
      }
      await route.fulfill({ json: { data: { id: '200', read_at: '2026-11-10T11:00:00Z' } } });
    });

    await page.goto('/#/notifications');
    await expect(page.locator('#notificationsRoot')).toContainText('60 НЕПРОЧИТАННЫХ');
    await page.locator('[data-read-notification="200"]').click();
    await expect(page.locator('#notificationsRoot')).toContainText('59 НЕПРОЧИТАННЫХ');
    await expect(page.locator('#notificationCount')).toHaveText('59');
  });

  test('read-all remains available when unread notifications are outside the latest 50', async ({ page }) => {
    let readAllCalls = 0;
    await page.route('**/api/v1/notifications**', async route => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ json: {
          data: Array.from({ length: 50 }, (_, index) => ({
            id: 300 + index, type: 'system', title: 'Прочитанное ' + index,
            message: 'Старое уведомление', link: null,
            read_at: '2026-11-10T11:00:00Z',
            created_at: '2026-11-10T10:00:00Z'
          })),
          meta: { unread: 3, limit: 50 }
        } });
      }
      const body = route.request().postDataJSON();
      if (body.action === 'read_all') readAllCalls += 1;
      await route.fulfill({ json: { data: { status: 'read_all' } } });
    });

    await page.goto('/#/notifications');
    await expect(page.locator('#notificationsRoot')).toContainText('3 НЕПРОЧИТАННЫХ');
    await page.getByRole('button', { name: 'Прочитать все' }).click();
    await expect(page.locator('#notificationsRoot')).toContainText('0 НЕПРОЧИТАННЫХ');
    await expect(page.locator('#notificationCount')).toBeHidden();
    expect(readAllCalls).toBe(1);
  });

  test('notification inbox syncs the unread badge and rejects external notification destinations', async ({ page }) => {
    await page.route('**/api/v1/notifications?limit=50', route => route.fulfill({ json: { data: [
      { id: 91, type: 'system', title: 'Внутреннее событие', message: 'Открой раздел команды.', link: '#/teams', read_at: null, created_at: '2026-11-10T10:00:00Z' },
      { id: 92, type: 'system', title: 'Внешняя ссылка', message: 'Не доверяем произвольным адресам.', link: 'https://evil.example/phishing', read_at: null, created_at: '2026-11-10T09:00:00Z' }
    ], meta: { unread: 2, limit: 50 } } }));
    await page.goto('/#/notifications');
    await expect(page.locator('#notificationCount')).toHaveText('2');
    await expect(page.locator('#notificationsRoot')).toContainText('Внутреннее событие');
    await expect(page.locator('#notificationsRoot a[href="#/teams"]')).toBeVisible();
    await expect(page.locator('#notificationsRoot a[href^="https://evil.example"]')).toHaveCount(0);
  });

  test('mobile menu opens, navigates and closes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const open = page.getByRole('button', { name: 'Открыть меню' });
    await expect(open).toBeVisible();
    await open.click();

    const drawer = page.locator('#drawer');
    await expect(drawer).toHaveClass(/open/);
    await drawer.locator('#navMore summary').dispatchEvent('click');
    await drawer.getByRole('link', { name: /Игроки/ }).click();
    await expect(page).toHaveURL(/#\/players$/);
    await expect(drawer).not.toHaveClass(/open/);
    await expect(page.locator('#app')).toContainText('ИГРОКИ');
  });

  test('drawer can be dismissed with its close control and backdrop', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Открыть меню' }).click();
    await page.getByRole('button', { name: 'Закрыть' }).click();
    await expect(page.locator('#drawer')).not.toHaveClass(/open/);

    await page.getByRole('button', { name: 'Открыть меню' }).click();
    await page.locator('#shade').click({ position: { x: 8, y: 400 } });
    await expect(page.locator('#drawer')).not.toHaveClass(/open/);
  });
  test('MERCY CHAMPIONSHIP shows all eight qualification slots', async ({ page }) => {
    await page.route('**/api/v1/seasons?limit=50', route => route.fulfill({json:{data:[
      {id:'s1',title:'Season One',season_number:1,status:'active'}
    ]}}));
    await page.route('**/api/v1/circuit/championship**', route => route.fulfill({json:{
      season:{id:'s1',title:'Season One',season_number:1},
      qualified_count:2,championship_ready:false,
      slots:Array.from({length:8},(_,i)=>({seed:i+1,status:i<2?'qualified':'pending',qualification_source:i<6?'ranking':'qualifier',team:i===0?{id:10,name:'MERCY PRIME',tag:'MP',logo_url:null}:i===1?{id:11,name:'NOVA TEAM',tag:'NOVA',logo_url:null}:null})),
      qualifiers:[{id:1,qualifier_number:1,tournament_id:20,status:'completed',winner_team_id:11,tournament_title:'Qualifier One'}]
    }}));
    await page.goto('/#/championship');
    await expect(page.locator('#championshipSlots .championship-slot')).toHaveCount(8);
    await expect(page.locator('#championshipSlots')).toContainText('MERCY PRIME');
    await expect(page.locator('#championshipSlots')).toContainText('МЕСТО ОЖИДАЕТ УЧАСТНИКА');
    await expect(page.locator('#championshipQualifiers')).toContainText('Qualifier One');
  });

  test('Circuit history renders team achievements, placements and ledger', async ({ page }) => {
    await page.route('**/api/v1/seasons?limit=50', route => route.fulfill({json:{data:[
      {id:'s1',title:'Season One',season_number:1,status:'completed'}
    ]}}));
    await page.route('**/api/v1/circuit/history**', route => route.fulfill({json:{
      season:{id:'s1',title:'Season One'},
      achievements:[{team_id:10,team_name:'MERCY PRIME',team_tag:'MP',tournaments:3,championships:1,runner_ups:1,top_four:2,points:230}],
      results:[{team_id:10,team_name:'MERCY PRIME',team_tag:'MP',tournament_title:'Season Cup',placement:1,points_awarded:100,finalized_at:'2026-11-01T12:00:00Z',is_qualifier:0}],
      transactions:[{id:1,team_id:10,team_name:'MERCY PRIME',tournament_title:'Season Cup',transaction_type:'placement_award',points_delta:100,reason:'Итоговое место: 1',created_at:'2026-11-01T12:00:00Z'}]
    }}));
    await page.goto('/#/circuit-history');
    await expect(page.locator('#circuitAchievements')).toContainText('MERCY PRIME');
    await expect(page.locator('#circuitAchievements')).toContainText('ЧЕМПИОНСТВА');
    await expect(page.locator('#circuitHistoryResults')).toContainText('Season Cup');
    await expect(page.locator('#circuitHistoryResults')).toContainText('#1');
    await expect(page.locator('#circuitHistoryLedger')).toContainText('+100');
  });

});
