(() => {
  'use strict';

  const data = window.CAMPBUDDY_GUIDES;
  const app = document.getElementById('app');
  const ageGate = document.getElementById('ageGate');
  const confirmAgeBtn = document.getElementById('confirmAgeBtn');
  const leaveBtn = document.getElementById('leaveBtn');
  const resetAllProgressBtn = document.getElementById('resetAllProgressBtn');

  const STORAGE_KEYS = {
    ageConfirmed: 'campbuddy_age_confirmed',
    progress: 'campbuddy_progress_v1',
  };

  const CHECKPOINTS = [8, 15, 22, 30];
  const ROUTE_STICKERS = {
    natsumi: '🍓',
    hiro: '🍔',
    hunter: '🦉',
    yoichi: '🕶️',
    taiga: '🐯',
  };

  const state = {
    routeFilter: 'all',
    routeSearch: {},
    progress: loadProgress(),
  };

  if (!data || !Array.isArray(data.routes)) {
    app.innerHTML =
      '<section class="empty-state"><h2>数据加载失败</h2><p>未找到攻略数据，请确认 <code>data/guides.js</code> 已加载。</p></section>';
    return;
  }

  const routeMap = new Map(data.routes.map((route) => [route.id, route]));

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.progress);
      if (!raw) {
        return {};
      }
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveProgress() {
    localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify(state.progress));
  }

  function getVariantKey(route, queryBranch) {
    if (route.variantMode !== 'branch') {
      return 'default';
    }
    return queryBranch === 'bottom' ? 'bottom' : 'top';
  }

  function getRouteDays(route, branchKey) {
    if (route.variantMode !== 'branch') {
      return route.days;
    }

    const mergedByDay = new Map();
    const addDay = (day) => {
      const existing = mergedByDay.get(day.dayNumber);
      if (existing) {
        existing.choices.push(...day.choices);
        return;
      }

      mergedByDay.set(day.dayNumber, {
        dayNumber: day.dayNumber,
        choices: [...day.choices],
        isCheckpoint: Boolean(day.isCheckpoint),
      });
    };

    for (const day of route.sharedDays) {
      addDay(day);
    }

    for (const day of route.branches[branchKey].days) {
      addDay(day);
    }

    return [...mergedByDay.values()].sort((a, b) => a.dayNumber - b.dayNumber);
  }

  function getChoice(routeId, variant, dayNumber, choiceIndex) {
    return Boolean(
      state.progress[routeId]?.[variant]?.[String(dayNumber)]?.[String(choiceIndex)] === true,
    );
  }

  function setChoice(routeId, variant, dayNumber, choiceIndex, value) {
    const dayKey = String(dayNumber);
    const choiceKey = String(choiceIndex);

    if (!state.progress[routeId]) {
      state.progress[routeId] = {};
    }

    if (!state.progress[routeId][variant]) {
      state.progress[routeId][variant] = {};
    }

    if (!state.progress[routeId][variant][dayKey]) {
      state.progress[routeId][variant][dayKey] = {};
    }

    if (value) {
      state.progress[routeId][variant][dayKey][choiceKey] = true;
    } else {
      delete state.progress[routeId][variant][dayKey][choiceKey];
      if (Object.keys(state.progress[routeId][variant][dayKey]).length === 0) {
        delete state.progress[routeId][variant][dayKey];
      }
      if (Object.keys(state.progress[routeId][variant]).length === 0) {
        delete state.progress[routeId][variant];
      }
      if (Object.keys(state.progress[routeId]).length === 0) {
        delete state.progress[routeId];
      }
    }
  }

  function setDayChoices(routeId, variant, day, checked) {
    for (let idx = 0; idx < day.choices.length; idx += 1) {
      setChoice(routeId, variant, day.dayNumber, idx, checked);
    }
    saveProgress();
  }

  function computeProgress(route, variantKey) {
    const days = getRouteDays(route, variantKey);
    let totalChoices = 0;
    let doneChoices = 0;

    for (const day of days) {
      totalChoices += day.choices.length;
      for (let idx = 0; idx < day.choices.length; idx += 1) {
        if (getChoice(route.id, variantKey, day.dayNumber, idx)) {
          doneChoices += 1;
        }
      }
    }

    const percent = totalChoices === 0 ? 0 : Math.round((doneChoices / totalChoices) * 100);
    return { doneChoices, totalChoices, percent };
  }

  function isDayDone(routeId, variantKey, day) {
    if (day.choices.length === 0) {
      return false;
    }
    return day.choices.every((_, idx) => getChoice(routeId, variantKey, day.dayNumber, idx));
  }

  function getRouteStats() {
    let dayTotal = 0;
    let choiceTotal = 0;

    for (const route of data.routes) {
      if (route.variantMode === 'single') {
        dayTotal += route.days.length;
        choiceTotal += route.days.reduce((sum, day) => sum + day.choices.length, 0);
      } else {
        const topDays = getRouteDays(route, 'top');
        const bottomDays = getRouteDays(route, 'bottom');
        dayTotal += Math.max(topDays.length, bottomDays.length);
        choiceTotal += Math.max(
          topDays.reduce((sum, day) => sum + day.choices.length, 0),
          bottomDays.reduce((sum, day) => sum + day.choices.length, 0),
        );
      }
    }

    return { routeTotal: data.routes.length, dayTotal, choiceTotal };
  }

  function parseHash() {
    const cleaned = (window.location.hash || '#/routes').replace(/^#/, '');
    const [pathPart, queryPart = ''] = cleaned.split('?');
    const path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;
    const query = new URLSearchParams(queryPart);
    const segments = path.split('/').filter(Boolean);

    if (segments[0] === 'route' && segments[1]) {
      return { view: 'route', routeId: segments[1], query };
    }

    if (segments[0] === 'routes' || segments.length === 0) {
      return { view: 'routes', query };
    }

    return { view: 'not-found', query };
  }

  function toRouteUrl(routeId, params = {}) {
    const query = new URLSearchParams();

    if (params.branch && params.branch !== 'top') {
      query.set('branch', params.branch);
    }
    if (params.day) {
      query.set('day', String(params.day));
    }

    const queryString = query.toString();
    return `#/route/${routeId}${queryString ? `?${queryString}` : ''}`;
  }

  function renderStickerPile(routeId, tone = 'warm') {
    const mainSticker = ROUTE_STICKERS[routeId] || '🎒';
    return `
      <div class="sticker-pile ${tone}" aria-hidden="true">
        <span class="sticker main">${mainSticker}</span>
        <span class="sticker side-a">⭐</span>
        <span class="sticker side-b">⚡</span>
      </div>
    `;
  }

  function escapeHtml(input) {
    return String(input)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function renderRoutesPage() {
    const stats = getRouteStats();
    const filteredRoutes = data.routes.filter((route) => {
      if (state.routeFilter === 'single') {
        return route.variantMode === 'single';
      }
      if (state.routeFilter === 'branch') {
        return route.variantMode === 'branch';
      }
      return true;
    });

    const cards = filteredRoutes
      .map((route) => {
        if (route.variantMode === 'single') {
          const progress = computeProgress(route, 'default');
          return `
            <article class="route-card">
              ${renderStickerPile(route.id, 'warm')}
              <div>
                <h3>${escapeHtml(route.name)}</h3>
                <small>${escapeHtml(route.summary || '')}</small>
              </div>
              <div class="route-meta">
                <span>${route.days.length} Days</span>
                <strong>${progress.percent}%</strong>
              </div>
              <div class="progress-track"><div class="progress-value" style="width:${progress.percent}%"></div></div>
              <div class="route-meta">
                <span>${progress.doneChoices}/${progress.totalChoices} 项</span>
                <a class="button-link" href="${toRouteUrl(route.id)}">进入路线</a>
              </div>
            </article>
          `;
        }

        const topProgress = computeProgress(route, 'top');
        const bottomProgress = computeProgress(route, 'bottom');
        const displayDays = getRouteDays(route, 'top').length;

        const totalDone = topProgress.doneChoices + bottomProgress.doneChoices;
        const totalAll = topProgress.totalChoices + bottomProgress.totalChoices;
        const totalPercent = totalAll === 0 ? 0 : Math.round((totalDone / totalAll) * 100);

        return `
          <article class="route-card">
            ${renderStickerPile(route.id, 'cool')}
            <div>
              <h3>${escapeHtml(route.name)}</h3>
              <small>${escapeHtml(route.summary || '')}</small>
            </div>
            <div class="route-meta">
              <span>${displayDays} Days</span>
              <span>Top ${topProgress.percent}% / Bottom ${bottomProgress.percent}%</span>
            </div>
            <div class="progress-track"><div class="progress-value" style="width:${totalPercent}%"></div></div>
            <div class="route-meta">
              <span>${totalDone}/${totalAll} 项</span>
              <a class="button-link" href="${toRouteUrl(route.id, { branch: 'top' })}">进入路线</a>
            </div>
          </article>
        `;
      })
      .join('');

    app.innerHTML = `
      <section class="hero">
        <div class="hero-sticker-row" aria-hidden="true">
          <span>🎮</span>
          <span>🔥</span>
          <span>📸</span>
          <span>👟</span>
          <span>🧭</span>
        </div>
        <h1>Camp Buddy Perfect Ending<br />互动攻略中心</h1>
        <p>按路线浏览每日关键选项，勾选进度自动保存在本地浏览器。</p>
        <div class="hero-stats">
          <div class="stat-card"><small>路线数量</small><b>${stats.routeTotal}</b></div>
          <div class="stat-card"><small>覆盖天数</small><b>${stats.dayTotal}</b></div>
          <div class="stat-card"><small>选项条目</small><b>${stats.choiceTotal}</b></div>
        </div>
      </section>

      <h2 class="section-title">路线筛选</h2>
      <div class="filter-row">
        <button class="filter-chip ${state.routeFilter === 'all' ? 'active' : ''}" data-filter="all">全部</button>
        <button class="filter-chip ${state.routeFilter === 'single' ? 'active' : ''}" data-filter="single">单线角色</button>
        <button class="filter-chip ${state.routeFilter === 'branch' ? 'active' : ''}" data-filter="branch">双分支角色</button>
      </div>

      <section class="route-grid">${cards || '<div class="empty-state">没有符合筛选条件的路线。</div>'}</section>
    `;
  }

  function renderRoutePage(route, query, options = {}) {
    const branchKey = getVariantKey(route, query.get('branch'));
    const focusDay = Number.parseInt(query.get('day') || '', 10);
    const searchKey = `${route.id}:${branchKey}`;
    const searchValue = state.routeSearch[searchKey] || '';
    const normalizedSearch = searchValue.trim().toLowerCase();

    const days = getRouteDays(route, branchKey);
    const progress = computeProgress(route, branchKey);

    const dayCards = [];
    const dayLinks = [];

    for (const day of days) {
      const visibleChoiceIndexes = day.choices
        .map((choice, idx) => ({ choice, idx }))
        .filter(({ choice }) => !normalizedSearch || choice.toLowerCase().includes(normalizedSearch));

      if (normalizedSearch && visibleChoiceIndexes.length === 0) {
        continue;
      }

      const isCurrent = Number.isInteger(focusDay) && focusDay === day.dayNumber;
      const linkClass = ['day-link'];
      if (isCurrent) {
        linkClass.push('current');
      }
      if (isDayDone(route.id, branchKey, day)) {
        linkClass.push('hit');
      }

      dayLinks.push(
        `<a class="${linkClass.join(' ')}" href="${toRouteUrl(route.id, { branch: branchKey, day: day.dayNumber })}">Day ${day.dayNumber}</a>`,
      );

      const choices =
        visibleChoiceIndexes.length === 0
          ? '<li class="empty-state">该天无固定选项。</li>'
          : visibleChoiceIndexes
              .map(({ choice, idx }) => {
                const checked = getChoice(route.id, branchKey, day.dayNumber, idx);
                const inputId = `choice-${route.id}-${branchKey}-${day.dayNumber}-${idx}`;

                return `
                  <li class="choice-item ${checked ? 'done' : ''}">
                    <input
                      id="${inputId}"
                      type="checkbox"
                      ${checked ? 'checked' : ''}
                      data-choice-checkbox="true"
                      data-route-id="${route.id}"
                      data-variant-key="${branchKey}"
                      data-day-number="${day.dayNumber}"
                      data-choice-index="${idx}"
                    />
                    <label for="${inputId}">${escapeHtml(choice)}</label>
                  </li>
                `;
              })
              .join('');

      dayCards.push(`
        <article class="day-card ${isCurrent ? 'highlight' : ''}" id="day-${day.dayNumber}">
          <div class="day-head">
            <h3><span class="day-mascot" aria-hidden="true">${CHECKPOINTS.includes(day.dayNumber) ? '🎯' : '🌱'}</span>Day ${day.dayNumber}</h3>
            <div class="day-actions">
              ${CHECKPOINTS.includes(day.dayNumber) ? '<span class="tag checkpoint">关键分歧</span>' : ''}
              <button
                type="button"
                data-day-action="fill"
                data-route-id="${route.id}"
                data-variant-key="${branchKey}"
                data-day-number="${day.dayNumber}"
              >全选</button>
              <button
                type="button"
                data-day-action="clear"
                data-route-id="${route.id}"
                data-variant-key="${branchKey}"
                data-day-number="${day.dayNumber}"
              >清空</button>
            </div>
          </div>
          <ul class="choice-list">${choices}</ul>
        </article>
      `);
    }

    const branchSwitcher =
      route.variantMode === 'branch'
        ? `
          <div class="branch-toggle-row" role="tablist" aria-label="Taiga 分支切换">
            <a class="branch-toggle ${branchKey === 'top' ? 'active' : ''}" href="${toRouteUrl(route.id, { branch: 'top' })}">Top</a>
            <a class="branch-toggle ${branchKey === 'bottom' ? 'active' : ''}" href="${toRouteUrl(route.id, { branch: 'bottom' })}">Bottom</a>
          </div>
        `
        : '';

    const checkpointLinks = route.checkpoints
      .filter((checkpoint) => days.some((day) => day.dayNumber === checkpoint))
      .map(
        (checkpoint) =>
          `<a class="tag checkpoint" href="${toRouteUrl(route.id, { branch: branchKey, day: checkpoint })}">Day ${checkpoint}</a>`,
      )
      .join('');

    const tips = (route.recoveryTips || []).map((tip) => `<li>${escapeHtml(tip)}</li>`).join('');
    const sources = (route.sources || [])
      .map((source) => `<li><a href="${source}" target="_blank" rel="noreferrer">${escapeHtml(source)}</a></li>`)
      .join('');

    app.innerHTML = `
      <section class="route-header">
        ${renderStickerPile(route.id, branchKey === 'bottom' ? 'cool' : 'warm')}
        <div class="route-header-top">
          <a class="button-link" href="#/routes">← 返回路线总览</a>
          <strong>当前完成：${progress.doneChoices}/${progress.totalChoices}（${progress.percent}%）</strong>
        </div>
        <h2>${escapeHtml(route.name)}</h2>
        <p>${escapeHtml(route.summary || '')}</p>
        ${branchSwitcher}
        <div class="tag-row">${checkpointLinks}</div>
        <div class="progress-track"><div class="progress-value" style="width:${progress.percent}%"></div></div>
      </section>

      <section class="route-layout">
        <aside class="day-nav">
          <h4>Day 快速导航</h4>
          <div class="day-nav-list">
            ${dayLinks.join('')}
          </div>
        </aside>

        <div class="route-main">
          <div class="control-row">
            <input
              id="routeSearchInput"
              type="search"
              placeholder="搜索当前路线选项（英文关键字）"
              value="${escapeHtml(searchValue)}"
              data-search-key="${searchKey}"
            />
          </div>

          ${dayCards.join('') || '<div class="empty-state">没有匹配当前搜索的选项。</div>'}

          <section class="recovery-card">
            <h4>结局确认与补救</h4>
            <ul>${tips || '<li>暂无补救说明。</li>'}</ul>
            <div class="sources">
              <strong>Sources</strong>
              <ul>${sources || '<li>暂无来源信息。</li>'}</ul>
            </div>
          </section>
        </div>
      </section>
    `;

    if (Number.isInteger(focusDay) && !options.skipScroll) {
      const target = document.getElementById(`day-${focusDay}`);
      if (target) {
        target.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    }
  }

  function renderNotFound() {
    app.innerHTML = `
      <section class="empty-state">
        <h2>页面不存在</h2>
        <p>请从路线总览重新进入。</p>
        <a class="button-link" href="#/routes">返回路线总览</a>
      </section>
    `;
  }

  function render(options = {}) {
    const routeState = parseHash();

    if (routeState.view === 'routes') {
      renderRoutesPage();
      return;
    }

    if (routeState.view === 'route') {
      const route = routeMap.get(routeState.routeId);
      if (!route) {
        renderNotFound();
        return;
      }

      renderRoutePage(route, routeState.query, options);
      return;
    }

    renderNotFound();
  }

  function attachEvents() {
    window.addEventListener('hashchange', render);

    app.addEventListener('click', (event) => {
      const filterButton = event.target.closest('[data-filter]');
      if (filterButton) {
        state.routeFilter = filterButton.getAttribute('data-filter') || 'all';
        renderRoutesPage();
        return;
      }

      const dayAction = event.target.closest('[data-day-action]');
      if (dayAction) {
        const action = dayAction.getAttribute('data-day-action');
        const routeId = dayAction.getAttribute('data-route-id');
        const variantKey = dayAction.getAttribute('data-variant-key');
        const dayNumber = Number.parseInt(dayAction.getAttribute('data-day-number') || '', 10);

        const route = routeMap.get(routeId);
        if (!route || !Number.isInteger(dayNumber)) {
          return;
        }

        const day = getRouteDays(route, variantKey).find((item) => item.dayNumber === dayNumber);
        if (!day) {
          return;
        }

        setDayChoices(routeId, variantKey, day, action === 'fill');
        render({ skipScroll: true });
      }
    });

    app.addEventListener('change', (event) => {
      const checkbox = event.target.closest('[data-choice-checkbox]');
      if (!checkbox) {
        return;
      }

      const routeId = checkbox.getAttribute('data-route-id');
      const variantKey = checkbox.getAttribute('data-variant-key');
      const dayNumber = Number.parseInt(checkbox.getAttribute('data-day-number') || '', 10);
      const choiceIndex = Number.parseInt(checkbox.getAttribute('data-choice-index') || '', 10);

      if (!routeId || !variantKey || !Number.isInteger(dayNumber) || !Number.isInteger(choiceIndex)) {
        return;
      }

      setChoice(routeId, variantKey, dayNumber, choiceIndex, checkbox.checked);
      saveProgress();
      render({ skipScroll: true });
    });

    app.addEventListener('input', (event) => {
      const input = event.target.closest('#routeSearchInput');
      if (!input) {
        return;
      }

      const searchKey = input.getAttribute('data-search-key');
      if (!searchKey) {
        return;
      }

      const caret = input.selectionStart || 0;
      state.routeSearch[searchKey] = input.value;
      render({ skipScroll: true });

      const nextInput = document.getElementById('routeSearchInput');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(caret, caret);
      }
    });

    resetAllProgressBtn.addEventListener('click', () => {
      if (!window.confirm('确定清空所有路线勾选进度吗？')) {
        return;
      }

      state.progress = {};
      saveProgress();
      render();
    });

    confirmAgeBtn.addEventListener('click', () => {
      localStorage.setItem(STORAGE_KEYS.ageConfirmed, 'true');
      ageGate.classList.remove('show');
      document.body.style.overflow = '';
    });

    leaveBtn.addEventListener('click', () => {
      window.location.href = 'about:blank';
    });
  }

  function initAgeGate() {
    const accepted = localStorage.getItem(STORAGE_KEYS.ageConfirmed) === 'true';
    if (!accepted) {
      ageGate.classList.add('show');
      document.body.style.overflow = 'hidden';
    }
  }

  function init() {
    attachEvents();
    initAgeGate();

    if (!window.location.hash) {
      window.location.hash = '#/routes';
    } else {
      render();
    }
  }

  init();
})();
