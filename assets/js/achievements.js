const API_BASE = 'http://localhost:3000';
const USER_ACHIEVEMENTS_ENDPOINT = '/achievements';
const USERS_ENDPOINT = '/users';
const STATIC_ACHIEVEMENTS_URL = '/assets/json/achievements.json';
const RARITY_STYLES = {
  common:    { label: 'COMUM',      color: '#ab6834', levelIcon: 2 },
  uncommon:  { label: 'INCOMUM',    color: '#9096aa', levelIcon: 4 },
  rare:      { label: 'RARA',       color: '#2196f3', levelIcon: 6 },
  epic:      { label: 'ÉPICA',      color: '#9c27b0', levelIcon: 8 },
  legendary: { label: 'LENDÁRIA',   color: '#ff9800', levelIcon: 10 }
};
const RARITY_ORDER = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5
};


const LEVEL_POINTS = [121, 243, 364, 546, 728, 910, 1032, 1032, 1094];
const MAX_LEVEL = 10;
const TOTAL_POINTS_FOR_MAX = LEVEL_POINTS.reduce((sum, v) => sum + v, 0);


// ---------- Helpers básicos ----------

function getCurrentUser() {
  const stored = localStorage.getItem('currentUser') || sessionStorage.getItem('currentUser');
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

function setCurrentUser(user) {
  try {
    if (localStorage.getItem('currentUser')) {
      localStorage.setItem('currentUser', JSON.stringify(user));
    } else if (sessionStorage.getItem('currentUser')) {
      sessionStorage.setItem('currentUser', JSON.stringify(user));
    }
  } catch (e) {
    console.error('Erro ao salvar currentUser no storage:', e);
  }
}

function computeLevelFromPoints(totalPoints) {
  if (!Number.isFinite(totalPoints) || totalPoints <= 0) {
    return {
      level: 1,
      totalPoints: 0,
      currentLevelPoints: 0,
      requiredForNextLevel: LEVEL_POINTS[0],
      progressPercent: 0
    };
  }

  let remaining = totalPoints;
  let level = 1;

  for (let i = 0; i < LEVEL_POINTS.length; i++) {
    const need = LEVEL_POINTS[i];
    if (remaining >= need && level < MAX_LEVEL) {
      remaining -= need;
      level++;
    } else {
      break;
    }
  }

  if (level >= MAX_LEVEL) {
    return {
      level: MAX_LEVEL,
      totalPoints,
      currentLevelPoints: LEVEL_POINTS[LEVEL_POINTS.length - 1],
      requiredForNextLevel: 0,
      progressPercent: 100
    };
  }

  const requiredForNextLevel = LEVEL_POINTS[level - 1];
  const currentLevelPoints = remaining;
  const progressPercent = Math.max(
    0,
    Math.min(100, (currentLevelPoints / requiredForNextLevel) * 100)
  );

  return {
    level,
    totalPoints,
    currentLevelPoints,
    requiredForNextLevel,
    progressPercent
  };
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString('pt-BR');
}

function formatHours(value) {
  const n = Number(value || 0);
  return n.toFixed(1).replace('.', ',');
}

async function saveUserTitleStatus(userId, titleStatus) {
  try {
    await fetch(`${API_BASE}${USERS_ENDPOINT}/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ titleStatus })
    });
  } catch (err) {
    console.error('Erro ao salvar titleStatus no usuário:', err);
  }

  const current = getCurrentUser();
  if (current && (current.id === userId || current.userId === userId)) {
    current.titleStatus = titleStatus;
    setCurrentUser(current);
  }
}

function getUserPhotoFromObject(user) {
  if (!user || typeof user !== 'object') return '';

  // tenta campos mais prováveis primeiro
  const directKeys = [
    'photoUrl',
    'photoURL',
    'profilePhoto',
    'profilePhotoUrl',
    'avatarUrl',
    'avatarURL',
    'imageUrl',
    'imageURL'
  ];

  for (const key of directKeys) {
    if (user[key] && typeof user[key] === 'string' && user[key].trim()) {
      return user[key].trim();
    }
  }

  // fallback genérico: qualquer key que contenha "photo", "avatar" ou "image"
  for (const key of Object.keys(user)) {
    const lower = key.toLowerCase();
    if (
      lower.includes('photo') ||
      lower.includes('avatar') ||
      lower.includes('image')
    ) {
      const val = user[key];
      if (typeof val === 'string' && val.trim()) {
        return val.trim();
      }
    }
  }

  return '';
}

function syncAchievementsAvatar() {
  const headerAvatar = document.getElementById('userAvatar');
  const profileAvatar = document.getElementById('achievementsProfileAvatar');
  if (!profileAvatar) return;

  // garante classes base
  profileAvatar.classList.add('user-avatar', 'me-3');

  let bg = '';
  let txt = '';

  // 1) tenta espelhar o avatar do header (usando computedStyle!)
  if (headerAvatar) {
    const styles = window.getComputedStyle(headerAvatar);
    bg = styles.backgroundImage; // ex: url("data:image/png;base64,...")
    txt = (headerAvatar.textContent || headerAvatar.innerText || '').trim();
  }

  // se o header tem imagem, usamos ela e limpamos texto
  if (bg && bg !== 'none' && bg !== 'initial') {
    profileAvatar.style.backgroundImage = bg;
    profileAvatar.textContent = '';
    return;
  }

  // se não tem imagem, mas tem texto (iniciais), copiamos só o texto
  if (txt) {
    profileAvatar.style.backgroundImage = 'none';
    profileAvatar.textContent = txt;
    return;
  }

  // 2) fallback: usa info do usuário logado
  const user = getCurrentUser();
  if (user) {
    const photo = getUserPhotoFromObject(user);

    if (photo) {
      profileAvatar.style.backgroundImage = `url(${photo})`;
      profileAvatar.textContent = '';
      return;
    }

    const name = (user.fullName || user.name || user.username || '').trim();
    if (name) {
      const initials = name
        .split(/\s+/)
        .slice(0, 2)
        .map(p => p[0]?.toUpperCase() || '')
        .join('');

      profileAvatar.style.backgroundImage = 'none';
      profileAvatar.textContent = initials || 'U';
      return;
    }
  }

  // 3) fallback final (sem user, sem nada)
  profileAvatar.style.backgroundImage = 'none';
  profileAvatar.textContent = 'U';
}

function watchHeaderAvatarChanges() {
  const headerAvatar = document.getElementById('userAvatar');
  if (!headerAvatar) return;

  // chama uma vez agora
  syncAchievementsAvatar();

  // e observa futuras mudanças (style/texto)
  const observer = new MutationObserver(() => {
    syncAchievementsAvatar();
  });

  observer.observe(headerAvatar, {
    attributes: true,
    childList: true,
    characterData: true,
    subtree: true
  });
}


async function fetchJSON(path, fallback = []) {
  try {
    const res = await fetch(API_BASE + path);
    if (!res.ok) {
      // Se não existir a coleção no db.json, retorna fallback silenciosamente
      if (res.status === 404) return fallback;
      throw new Error(`Erro ao buscar ${path}: ${res.status}`);
    }
    return res.json();
  } catch (err) {
    console.error('fetchJSON erro em', path, err);
    return fallback;
  }
}

async function fetchAchievementsDefinitions() {
  const res = await fetch(STATIC_ACHIEVEMENTS_URL);
  if (!res.ok) throw new Error('Erro ao carregar achievements.json');
  const data = await res.json();
  return Array.isArray(data) ? data : data.achievements || [];
}

function toDateOnlyStr(date) {
  if (!date) return null;
  const d = new Date(date);
  if (isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getISOWeekIdentifier(date) {
  const d = new Date(date);
  if (isNaN(d.getTime())) return null;
  const dayNum = (d.getDay() + 6) % 7; // 0=segunda
  d.setDate(d.getDate() - dayNum + 3);
  const firstThursday = new Date(d.getFullYear(), 0, 4);
  const diff = d - firstThursday;
  const week = 1 + Math.round(diff / (7 * 24 * 60 * 60 * 1000));
  return `${d.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

function getRarityStyle(rarity) {
  return RARITY_STYLES[rarity] || RARITY_STYLES.common;
}

function computeUserMetrics(userId, pomodoros, tasks, goals) {
  const metrics = {};

  const userPomodoros = pomodoros.filter(p => p.userId === userId);
  const focus = userPomodoros.filter(p => p.type === 'focus');
  const shortBreaks = userPomodoros.filter(p => p.type === 'short_break');
  const longBreaks = userPomodoros.filter(p => p.type === 'long_break');

  metrics.pomodoros_completed_total = focus.length;

  const totalFocusSeconds = focus.reduce((sum, p) => sum + (p.duration || 0), 0);
  metrics.focus_time_hours_total = totalFocusSeconds / 3600; // segundos → horas


  metrics.short_breaks_total = shortBreaks.length;
  metrics.long_breaks_total = longBreaks.length;

  const restSeconds = [...shortBreaks, ...longBreaks].reduce(
    (sum, p) => sum + (p.duration || 0),
    0
  );
  metrics.rest_time_hours_total = restSeconds / 3600;
  metrics.any_break_total = shortBreaks.length + longBreaks.length;

  const userTasks = tasks.filter(t => t.userId === userId);
  metrics.tasks_created_total = userTasks.length;
  metrics.tasks_completed_total = userTasks.filter(
    t => t.completed === true || t.status === 'completed'
  ).length;

  const userGoals = goals.filter(g => g.userId === userId);
  metrics.goals_created_total = userGoals.length;
  metrics.goals_completed_total = userGoals.filter(g => {
    if (g.completed === true) return true;
    if (typeof g.target === 'number' && g.target > 0 && typeof g.progress === 'number') {
      return g.progress >= g.target;
    }
    return false;
  }).length;

  const byDayFocus = {};
  const byDayShortBreaks = {};
  const byWeekendFocus = {};
  const restByMonth = {}; 
  const daysWithAnyAction = new Set();

  let pomodorosBeforeTime = 0;
  let pomodorosAfterMidnight = 0;

  for (const p of focus) {
    const dayStr = toDateOnlyStr(p.startTime || p.endTime);
    if (!dayStr) continue;

    byDayFocus[dayStr] = (byDayFocus[dayStr] || 0) + 1;
    daysWithAnyAction.add(dayStr);

    const d = new Date(p.startTime || p.endTime);
    const hour = d.getHours();

    if (hour < 10) pomodorosBeforeTime++;
    if (hour >= 0) pomodorosAfterMidnight++;

    const dow = d.getDay(); // 0 dom, 6 sáb
    if (dow === 0 || dow === 6) {
      byWeekendFocus[dayStr] = (byWeekendFocus[dayStr] || 0) + 1;
    }
  }

  for (const p of [...shortBreaks, ...longBreaks]) {
    const dStr = toDateOnlyStr(p.startTime || p.endTime);
    if (!dStr) continue;
    daysWithAnyAction.add(dStr);
    const d = new Date(p.startTime || p.endTime);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    restByMonth[ym] = (restByMonth[ym] || 0) + (p.duration || 0) / 3600;
  }

  for (const p of shortBreaks) {
    const dayStr = toDateOnlyStr(p.startTime || p.endTime);
    if (!dayStr) continue;
    byDayShortBreaks[dayStr] = (byDayShortBreaks[dayStr] || 0) + 1;
  }

  const maxPomodorosInAnyDay = Object.values(byDayFocus).reduce(
    (m, v) => (v > m ? v : m),
    0
  );
  const maxPomodorosInWeekendDay = Object.values(byWeekendFocus).reduce(
    (m, v) => (v > m ? v : m),
    0
  );
  const daysWithAtLeastOnePomodoro = Object.values(byDayFocus).filter(v => v >= 1).length;
  const maxShortBreaksInDay = Object.values(byDayShortBreaks).reduce(
    (m, v) => (v > m ? v : m),
    0
  );
  const maxRestHoursInMonth = Object.values(restByMonth).reduce(
    (m, v) => (v > m ? v : m),
    0
  );

  metrics.pomodoros_completed_in_day = maxPomodorosInAnyDay;
  metrics.pomodoros_completed_in_special_day = maxPomodorosInWeekendDay;
  metrics.pomodoros_consecutive = maxPomodorosInAnyDay; // aproximado
  metrics.days_with_min_pomodoros = daysWithAtLeastOnePomodoro;
  metrics.short_breaks_in_day = maxShortBreaksInDay;
  metrics.rest_time_hours_in_month = maxRestHoursInMonth;
  metrics.pomodoros_completed_without_cancel = focus.length;

  const locations = new Set(
    focus.map(p => p.location || p.locationId || null).filter(Boolean)
  );
  metrics.distinct_locations_used = locations.size;

  const today = new Date();
  const todayStr = toDateOnlyStr(today);
  const daysWithFocus = new Set(
    focus.map(p => toDateOnlyStr(p.startTime || p.endTime)).filter(Boolean)
  );

  let streak = 0;
  const cursor = new Date(todayStr);
  while (true) {
    const str = toDateOnlyStr(cursor);
    if (daysWithFocus.has(str)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  metrics.study_streak_days = streak;

  daysWithAnyAction.forEach(dStr => {
    const weekId = getISOWeekIdentifier(dStr);
    if (!metrics._weekSet) metrics._weekSet = new Set();
    if (weekId) metrics._weekSet.add(weekId);
  });
  metrics.active_days_total = daysWithAnyAction.size;
  metrics.weeks_active_total = metrics._weekSet ? metrics._weekSet.size : 0;

  const tabOpened = localStorage.getItem('achievements_tab_opened') === '1';
  metrics.achievements_tab_opened = tabOpened ? 1 : 0;

  return metrics;
}


window.computeUserMetrics = computeUserMetrics; 

// ---------- Avaliação de condições ----------

function compareNumbers(metricValue, operator, targetValue) {
  switch (operator) {
    case '>=': return metricValue >= targetValue;
    case '>':  return metricValue >  targetValue;
    case '<=': return metricValue <= targetValue;
    case '<':  return metricValue <  targetValue;
    case '==':
    case '=':  return metricValue === targetValue;
    default:   return false;
  }
}

function isAchievementUnlockedByMetrics(achievement, metrics) {
  const cond = achievement.conditions;
  if (!cond) return false;

  const metricName = cond.metric;
  if (!metricName) return false;

  const rawValue = cond.value;
  const targetValue =
    typeof rawValue === 'number' ? rawValue : Number(rawValue);

  if (!Number.isFinite(targetValue)) return false;

  const metricValue = metrics[metricName] ?? 0;
  const operator = cond.operator || '>=';

  return compareNumbers(metricValue, operator, targetValue);
}


// ---------- Engine principal: checar & salvar conquistas ----------

async function checkAndUpdateAchievements(triggerSource = null) {
  try {
    const user = getCurrentUser();
    if (!user) return [];

    const userId = user.id || user.userId;
    if (!userId) return [];

    const [
      achievements,
      userAchievementsAll,
      pomodoros,
      tasks,
      goals
    ] = await Promise.all([
      fetchAchievementsDefinitions(),
      fetchJSON(USER_ACHIEVEMENTS_ENDPOINT, []),
      fetchJSON('/pomodoros', []),
      fetchJSON('/tasks', []),
      fetchJSON('/goals', [])
    ]);

    const userAchievements = userAchievementsAll.filter(ua => ua.userId === userId);
    const metrics = computeUserMetrics(userId, pomodoros, tasks, goals);

    const alreadyUnlockedIds = new Set(userAchievements.map(ua => ua.achievementId));
    const newlyUnlocked = [];

    for (const ach of achievements) {
      if (alreadyUnlockedIds.has(ach.id)) continue;

      if (triggerSource === 'pomodoro' && !ach.category.startsWith('pomodoro') &&
          !['pomodoro_count', 'pomodoro_hours', 'pomodoro_special', 'streak_days', 'rest_hours', 'pause_wellbeing', 'long_term', 'event_special', 'onboarding'].includes(ach.category)) {
      }

      if (!isAchievementUnlockedByMetrics(ach, metrics)) continue;

      const payload = {
        id: crypto.randomUUID(),
        userId,
        achievementId: ach.id,
        unlockedAt: new Date().toISOString(),
        points: ach.points
      };

      await fetch(API_BASE + USER_ACHIEVEMENTS_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      newlyUnlocked.push(ach);

      const toastMessage = `Nova conquista: ${ach.name} (+${ach.points} pts)`;

      if (window.showToast) {
        window.showToast(toastMessage, 'success');
      } else if (window.saveToastLater) {
        window.saveToastLater(toastMessage, 'success');
      }
    }

    if (isAchievementsPage()) {
      await renderAchievementsPage();
    }

    return newlyUnlocked;
  } catch (err) {
    console.error('Erro ao checar/atualizar conquistas:', err);
    return [];
  }
}

window.checkAndUpdateAchievements = checkAndUpdateAchievements;

// ---------- Render da página de conquistas ----------

function isAchievementsPage() {
  return window.location.pathname.includes('achievements.html');
}

let achievementModalInstance = null;

function ensureAchievementModal() {
  if (document.getElementById('achievementModal')) {
    achievementModalInstance = new bootstrap.Modal(
      document.getElementById('achievementModal')
    );
    return;
  }

  const modal = document.createElement('div');
  modal.className = 'modal fade';
  modal.id = 'achievementModal';
  modal.tabIndex = -1;
  modal.innerHTML = `
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content modal-achieve">
        <div class="header-achieve d-flex justify-content-center align-items-center" id="achievementModalHeader">
          <img class="svg-achieve" id="achievementModalIcon" src="../assets/img/01.svg" alt="Nível conquista">
        </div>
        <div class="body-achieve">
          <div class="title-achieve d-flex justify-content-between align-items-center">
            <span id="achievementModalTitle" class="fw-bold small"></span>
            <div class="tags-achieve">
              <div id="achievementModalTag" class="badge rounded-pill text-dark bg-light border px-2 py-1"></div>
            </div>
          </div>
          <div class="description-achieve mt-2">
            <span id="achievementModalShort" class="text-muted small d-block"></span>
            <div class="long-desc-achieve mt-2">
              <div id="achievementModalLong" class="small"></div>
            </div>
          </div>
          <div class="progress-achieve mt-3">
            <span id="achievementModalProgress" class="fw-semibold small"></span>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  achievementModalInstance = new bootstrap.Modal(modal);
}

function openAchievementModal(achievement, isUnlocked, metrics) {
  ensureAchievementModal();

  const headerEl = document.getElementById('achievementModalHeader');
  const iconEl = document.getElementById('achievementModalIcon');
  const titleEl = document.getElementById('achievementModalTitle');
  const tagEl = document.getElementById('achievementModalTag');
  const shortEl = document.getElementById('achievementModalShort');
  const longEl = document.getElementById('achievementModalLong');
  const progressEl = document.getElementById('achievementModalProgress');

  const rarityStyle = getRarityStyle(achievement.rarity);
  headerEl.style.background = rarityStyle.color;
  const iconNumber = String(rarityStyle.levelIcon).padStart(2, '0');
  iconEl.src = `../assets/img/${iconNumber}.svg`;

  if (achievement.is_hidden && !isUnlocked) {
    titleEl.textContent = 'Conquista secreta';
    shortEl.textContent = 'Continue usando o app para descobrir esta conquista.';
    longEl.textContent = '';
  } else {
    titleEl.textContent = achievement.name;
    shortEl.textContent = achievement.descriptions?.short || '';
    longEl.textContent = achievement.descriptions?.long || '';
  }

  tagEl.textContent = rarityStyle.label;

  const cond = achievement.conditions;
  let progressText;

  if (isUnlocked) {
    progressText = 'Conquista desbloqueada.';
  } else {
    progressText = 'Progresso rastreado automaticamente.';

    if (cond && cond.metric && cond.value != null) {
      const target = Number(cond.value);
      if (Number.isFinite(target)) {
        const metricCurrent = metrics[cond.metric] ?? 0;
        const currentClamped = metricCurrent > target ? target : metricCurrent;
        progressText = `Progresso: ${currentClamped} / ${target}`;
      }
    }
  }

  progressEl.textContent = progressText;

  achievementModalInstance.show();
}

async function renderAchievementsPage() {
  const user = getCurrentUser();
  if (!user) return;

  const userId = user.id || user.userId;
  if (!userId) return;

  const main = document.getElementById('main');
  if (!main) return;

  localStorage.setItem('achievements_tab_opened', '1');

  const [
    achievements,
    userAchievementsAll,
    pomodoros,
    tasks,
    goals
  ] = await Promise.all([
    fetchAchievementsDefinitions(),
    fetchJSON(USER_ACHIEVEMENTS_ENDPOINT, []),
    fetchJSON('/pomodoros', []),
    fetchJSON('/tasks', []),
    fetchJSON('/goals', [])
  ]);

  const userAchievements = userAchievementsAll.filter(ua => ua.userId === userId);
  const unlockedIds = new Set(userAchievements.map(ua => ua.achievementId));
  const metrics = computeUserMetrics(userId, pomodoros, tasks, goals);
  let lastAchievementName = 'Nenhuma ainda';
  if (userAchievements.length > 0) {
    const sortedByDate = [...userAchievements].sort(
      (a, b) => new Date(b.unlockedAt) - new Date(a.unlockedAt)
    );
    const last = sortedByDate[0];
    const lastAch = achievements.find(a => a.id === last.achievementId);
    if (lastAch && lastAch.name) {
      lastAchievementName = lastAch.name;
    }
  }

  const totalPoints = userAchievements.reduce(
    (sum, ua) => sum + (ua.points || 0),
    0
  );
  const levelInfo = computeLevelFromPoints(totalPoints);

  const displayName =
    user.fullName || user.name || user.username || 'Você';
  const currentTitle = user.titleStatus || '';

  const streakDays = metrics.study_streak_days || 0;
  const pomodorosTotal = metrics.pomodoros_completed_total || 0;
  const focusHoursTotal = metrics.focus_time_hours_total || 0;
  const breaksTotal = metrics.any_break_total || 0;

  const availableTitles = achievements
    .filter(a => unlockedIds.has(a.id))
    .map(a => a.name)
    .filter(Boolean);

  let sectionsWrapper = document.getElementById('achievementsSections');
  if (!sectionsWrapper) {
    sectionsWrapper = document.createElement('div');
    sectionsWrapper.id = 'achievementsSections';
    main.appendChild(sectionsWrapper);
  }

  sectionsWrapper.innerHTML = `
    <section class="mb-4" id="profileSummarySection">
      <div class="card border-0 shadow-sm rounded-3">
        <div class="card-body">
          <div class="d-flex align-items-center mb-3 profile-header">
            <div id="achievementsProfileAvatar" class="user-avatar me-3" style="background-size: cover; background-repeat: no-repeat;"></div>
            <div class="flex-grow-1">
              <div class="fw-bold" id="profileSummaryName">${displayName}</div>
              <div class="text-muted small" id="profileSummaryTitle">
                ${currentTitle || 'Nenhum título selecionado'}
              </div>
            </div>
            <div class="text-end ms-3">
              <div class="small text-muted">Nível</div>
              <div class="fw-bold fs-5" id="profileSummaryLevel">Lvl ${levelInfo.level}</div>
              <div class="small text-muted" id="profileSummaryPoints">
                ${formatNumber(totalPoints)} / ${formatNumber(TOTAL_POINTS_FOR_MAX)} pts
              </div>
            </div>
          </div>

          <div class="mb-3">
            <div class="progress" style="height: 6px;">
              <div id="profileLevelProgress"
                   class="progress-bar"
                   role="progressbar"
                   style="width: ${levelInfo.progressPercent}%;"
                   aria-valuemin="0"
                   aria-valuemax="100"></div>
            </div>
            <div class="d-flex justify-content-between mt-1">
              <span class="small text-muted">Progresso para o próximo nível</span>
              <span class="small text-muted" id="profileLevelPercent">
                ${Math.round(levelInfo.progressPercent)}%
              </span>
            </div>
          </div>

        <div class="row g-3">
          <div class="col-6 col-md-3 col-lg-2">
            <div class="small text-muted">Dias em sequência</div>
            <div class="fw-bold" id="statStreakDays">${formatNumber(streakDays)}</div>
          </div>
          <div class="col-6 col-md-3 col-lg-2">
            <div class="small text-muted">Pomodoros</div>
            <div class="fw-bold" id="statPomodorosTotal">${formatNumber(pomodorosTotal)}</div>
          </div>
          <div class="col-6 col-md-3 col-lg-2">
            <div class="small text-muted">Horas em foco</div>
            <div class="fw-bold" id="statFocusHours">${formatHours(focusHoursTotal)}</div>
          </div>
          <div class="col-6 col-md-3 col-lg-2">
            <div class="small text-muted">Pausas</div>
            <div class="fw-bold" id="statBreaksTotal">${formatNumber(breaksTotal)}</div>
          </div>
          <div class="col-12 col-md-12 col-lg-4">
            <div class="small text-muted">Última conquista</div>
            <div class="fw-bold text-truncate" id="statLastAchievement"
                title="${lastAchievementName}">
              ${lastAchievementName}
            </div>
          </div>
        </div>

          <div class="mt-3">
            <label for="titleStatusSelect" class="form-label small mb-1">Título / status</label>
            <select id="titleStatusSelect" class="form-select form-select-sm">
              <option value="">Nenhum título selecionado</option>
              ${availableTitles
                .map(
                  t => `<option value="${t.replace(/"/g, '&quot;')}">${t}</option>`
                )
                .join('')}
            </select>
          </div>
        </div>
      </div>
    </section>

    <section class="mb-4" id="unlockedSection">
      <h5 class="fw-bold mb-2">Conquistas desbloqueadas</h5>
      <div id="achievementsUnlockedGrid" class="row achievements-grid"></div>
    </section>
    <section id="lockedSection">
      <h5 class="fw-bold mb-2">Conquistas bloqueadas</h5>
      <div id="achievementsLockedGrid" class="row achievements-grid"></div>
    </section>
  `;

  syncAchievementsAvatar();

  const titleSelect = document.getElementById('titleStatusSelect');
  if (titleSelect) {
    if (currentTitle && availableTitles.includes(currentTitle)) {
      titleSelect.value = currentTitle;
    }

    titleSelect.onchange = async (e) => {
      const newTitle = e.target.value || '';
      const titleEl = document.getElementById('profileSummaryTitle');
      if (titleEl) {
        titleEl.textContent = newTitle || 'Nenhum título selecionado';
      }
      await saveUserTitleStatus(userId, newTitle);
    };
  }

  const unlockedGrid = document.getElementById('achievementsUnlockedGrid');
  const lockedGrid = document.getElementById('achievementsLockedGrid');


  achievements.sort((a, b) => {
    const ra = RARITY_ORDER[a.rarity] || 99;
    const rb = RARITY_ORDER[b.rarity] || 99;

    if (ra !== rb) return ra - rb;
    return a.id - b.id;
  });

  achievements.forEach(achievement => {
    const isUnlocked = unlockedIds.has(achievement.id);
    const rarityStyle = getRarityStyle(achievement.rarity);
    const iconNumber = String(rarityStyle.levelIcon).padStart(2, '0');

    const cond = achievement.conditions;
    let progressText = '';
    let displayName;
    let displayShort;

    // TÍTULO
    if (achievement.is_hidden && !isUnlocked) {
      displayName = 'Conquista secreta';
    } else {
      displayName = achievement.name;
    }

    // DESCRIÇÃO + PROGRESSO
    if (isUnlocked) {
      // Uma vez desbloqueada, é para sempre.
      displayShort = achievement.descriptions?.short || '';
      progressText = 'Conquista desbloqueada.';
    } else {
      // CONQUISTA BLOQUEADA:
      if (achievement.is_hidden) {
        displayShort = 'Conquista secreta. Continue usando o app para descobrir.';
      } else {
        displayShort = 'Conquista bloqueada. Continue usando o app para desbloquear.';
      }

      // Só mostra progresso enquanto ainda está bloqueada
      if (cond && cond.metric && cond.value != null) {
        const target = Number(cond.value);
        if (Number.isFinite(target)) {
          const metricCurrent = metrics[cond.metric] ?? 0;
          const currentClamped = metricCurrent > target ? target : metricCurrent;
          progressText = `Progresso: ${currentClamped}/${target}`;
        } else {
          progressText = '';
        }
      } else {
        progressText = '';
      }
    }

    const col = document.createElement('div');
    col.className = 'achievement-col col-12 col-sm-6 col-md-4 col-lg-3';

    col.innerHTML = `
      <div class="modal-achieve achievement-card d-flex shadow-sm h-100 ${isUnlocked ? '' : 'locked'}">
        <div class="header-achieve ${isUnlocked ? '' : 'locked'}">
          <img class="svg-achieve" src="../assets/img/${iconNumber}.svg" alt="Nível conquista">
        </div>
        <div class="body-achieve">
          <div class="title-achieve d-flex justify-content-between align-items-center">
            <span class="fw-semibold">${displayName}</span>
            <div class="tags-achieve">
              <div class="badge rounded-pill text-dark bg-light border px-2 py-1">
                ${rarityStyle.label}
              </div>
            </div>
          </div>
          <div class="description-achieve mt-1">
            <span class="text-muted d-block">${displayShort}</span>
          </div>
          <div class="progress-achieve mt-1">
            <span class="${isUnlocked ? 'fw-semibold' : ''}">
              ${progressText}
            </span>
          </div>
        </div>
      </div>
    `;

    const card = col.querySelector('.achievement-card');

    if (isUnlocked) {
      card.addEventListener('click', () => {
        openAchievementModal(achievement, isUnlocked, metrics);
      });
    }

    if (isUnlocked) {
      unlockedGrid.appendChild(col);
    } else {
      lockedGrid.appendChild(col);
    }
  });
}


// ---------- Inicialização automática na página de conquistas ----------

document.addEventListener('DOMContentLoaded', () => {
  checkAndUpdateAchievements('page_load').catch(err => {
    console.error('Erro ao atualizar conquistas no carregamento da página:', err);
  });

  if (isAchievementsPage()) {
    renderAchievementsPage().catch(err => {
      console.error('Erro ao renderizar conquistas:', err);
    });
  }

  // garantir sync com o avatar do header
  watchHeaderAvatarChanges();
});


export { checkAndUpdateAchievements };
