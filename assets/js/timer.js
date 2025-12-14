// ===== API =====
var API_URL = 'http://localhost:3000/pomodoros'

// ===== GLOBAL =====
var pomodoroStartTime = null; 
const currentUser = JSON.parse(localStorage.getItem('currentUser') || sessionStorage.getItem('currentUser'));
var isAutoAdvance = false;

// ======================= TIMER =======================
// elemento base do tempo ativo (usa os inputs ocultos)
var activeTime = document.querySelector("#focus-min");

// botões de navegar modo
var forwardBtn = document.querySelector('.forward');
var backwardBtn = document.querySelector('.backward');

// estado auxiliar
var inputIsActive = false;

var timer = document.getElementById('time');

// ===== restaura padrão se input ficar vazio =====
(function () {
  var mapa = [
    ['focus-min', 25],
    ['short-min', 5],
    ['long-min', 30]
  ];
  for (var i = 0; i < mapa.length; i++) {
    var id = mapa[i][0];
    var padrao = mapa[i][1];
    var el = document.getElementById(id);
    if (!el) continue;
    var def = (String(el.value || '')).trim() !== '' ? el.value : String(padrao);
    el.setAttribute('data-default', def);
    el.addEventListener('blur', function (evt) {
      var v = String(evt.target.value || '').trim();
      if (v === '') {
        evt.target.value = evt.target.getAttribute('data-default');
        evt.target.dispatchEvent(new Event('input', { bubbles: true }));
        evt.target.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
  }
})();

// ===== timer circular (anel) =====
var ring = document.getElementById('ring-progress');
var R = 100;
var CIRC = 2 * Math.PI * R;
if (ring) {
  ring.style.strokeDasharray = CIRC + " " + CIRC;
  ring.style.strokeDashoffset = String(CIRC);
}

// ===== botões de modo e modal de configuração =====
var hiddenFocus = document.getElementById('focus-min');
var hiddenShort = document.getElementById('short-min');
var hiddenLong  = document.getElementById('long-min');

var modeButtons = document.querySelectorAll('.mode-btn');
var openConfigBtn = document.getElementById('open-config');

var modal = document.getElementById('config-modal');
var cfgFocus = document.getElementById('cfg-focus-min');
var cfgShort = document.getElementById('cfg-short-min');
var cfgLong  = document.getElementById('cfg-long-min');
var cfgSave  = document.getElementById('cfg-save');
var cfgCancel= document.getElementById('cfg-cancel');

// ===== modal de confirmação =====
var confirmModal = document.getElementById('confirm-modal');
var confirmText  = document.getElementById('confirm-text');
var confirmYes   = document.getElementById('confirm-yes');
var confirmNo    = document.getElementById('confirm-no');

function openConfirm(message) {
  return new Promise(function(resolve){
    if (!confirmModal) return resolve(true);
    if (confirmText) confirmText.textContent = message || 'Tem certeza?';
    confirmModal.hidden = false;

    function onYes(){ cleanup(); resolve(true); }
    function onNo(){ cleanup(); resolve(false); }
    function onOutside(e){
      if (e.target === confirmModal) { cleanup(); resolve(false); }
    }
    function cleanup(){
      confirmModal.hidden = true;
      confirmYes && confirmYes.removeEventListener('click', onYes);
      confirmNo && confirmNo.removeEventListener('click', onNo);
      confirmModal && confirmModal.removeEventListener('click', onOutside);
    }

    if (confirmYes) confirmYes.addEventListener('click', onYes, { once: true });
    if (confirmNo) confirmNo.addEventListener('click', onNo, { once: true });
    if (confirmModal) confirmModal.addEventListener('click', onOutside, { once: true });
  });
}

// ===== LOGS =====
var timerLog = {
  startTime: new Date().toISOString(),
  sessionsCompleted: { focus: 0, short: 0, long: 0, total: 0 },
  events: []
};
window.timerLog = timerLog; // útil pra debugar no console

// eventos aceitos no histórico (pra não poluir)
var allowedTypes = ['mode','play','pause','reset','advance','back','done','save'];

function logEvent(type, details) {
  if (details == null) details = {};
  var ok = false;
  for (var i = 0; i < allowedTypes.length; i++) {
    if (allowedTypes[i] === type) { ok = true; break; }
  }
  if (!ok) return;

  var entry = { ts: new Date().toISOString(), type: type };
  for (var k in details) { entry[k] = details[k]; }
  timerLog.events.push(entry);

  // só log visual/local
  renderLogs();
}

function saveCompletedPomodoro(pomodoro) {
  // não tenta salvar se não tiver início/fim
  if (!pomodoro || !pomodoro.startTime || !pomodoro.endTime) return;

  fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(pomodoro)
  })
  .then(() => {
    // 1) Atualiza metas, se existir
    if (window.updateGoalsProgress) {
      return window.updateGoalsProgress();
    }
  })
  .then(() => {
    // 2) SEMPRE depois, checa conquistas
    if (window.checkAndUpdateAchievements) {
      return window.checkAndUpdateAchievements('pomodoro');
    }
  })
  .catch(function (err) {
    console.error('Erro ao salvar pomodoro ou atualizar metas/conquistas', err);
  });
}



// ===== helpers de tempo/modo =====
var logListEl = document.getElementById('log-list');

function timeFromISO(iso) {
  var d = new Date(iso);
  var hh = String(d.getHours()).padStart(2, '0');
  var mm = String(d.getMinutes()).padStart(2, '0');
  var ss = String(d.getSeconds()).padStart(2, '0');
  return hh + ":" + mm + ":" + ss;
}

function fmtMMSS(sec) {
  var s = Math.max(0, sec|0);
  var m = Math.floor(s / 60);
  var r = s % 60;
  return String(m).padStart(2,'0') + ":" + String(r).padStart(2,'0');
}

function currentModeKey() {
  var currentBtn = document.querySelector('.mode-btn[aria-pressed="true"]');
  var target = currentBtn ? currentBtn.getAttribute('data-target') : 'focus-min';
  if (target === 'focus-min') return 'focus';
  if (target === 'short-min') return 'short';
  if (target === 'long-min')  return 'long';
  return 'focus';
}

function describeEvent(e) {
  var mode = e.mode || currentModeKey(); // 'focus' | 'short' | 'long'
  var label = (mode === 'focus') ? 'Foco' : (mode === 'short') ? 'Pausa Curta' : 'Pausa Longa';

  if (e.type === 'play') {
    if (e.resumed) return 'Retomado (' + fmtMMSS(e.secondsLeft || 0) + ' restantes)';
    var total = (typeof e.secondsLeft === 'number') ? e.secondsLeft : ((activeTime.value|0) * 60);
    return label + ' iniciado (' + fmtMMSS(total) + ')';
  }
  if (e.type === 'pause') return 'Pausado (' + fmtMMSS(e.secondsLeft || 0) + ' restantes)';
  if (e.type === 'done')  return label + ' concluído';
  if (e.type === 'reset') return label + ' reiniciado';
  if (e.type === 'save')  return 'Config salva (' + (e.new && e.new.focus) + '/' + (e.new && e.new.short) + '/' + (e.new && e.new.long) + ' min)';
  // os outros não aparecem (mas ficam no JSON)
  return '';
}

// ===== render dos logs (com bolinha entre hora e texto) =====
function renderLogs() {
  if (!logListEl) return;
  var frag = document.createDocumentFragment();

  for (var i = 0; i < timerLog.events.length; i++) {
    var ev = timerLog.events[i];
    var msg = describeEvent(ev);
    if (!msg) continue;

    var li = document.createElement('li');
    var t  = document.createElement('span');
    var dot = document.createElement('span');
    var m  = document.createElement('span');

    t.className = 'log-time';
    m.className = 'log-msg';
    dot.className = 'log-dot';

    t.textContent = timeFromISO(ev.ts);
    m.textContent = msg;

    // classe por modo (pinta a bolinha via CSS)
    var modeClass = ev.mode || currentModeKey();
    li.classList.add('log-item');
    li.classList.add(modeClass);

    // ordem: [hora] [bolinha] [mensagem]
    li.appendChild(t);
    li.appendChild(dot);
    li.appendChild(m);
    frag.appendChild(li);
  }

  logListEl.innerHTML = '';
  logListEl.appendChild(frag);
  logListEl.scrollTop = logListEl.scrollHeight;
}

// ===== inicializa labels dos botões =====
(function () {
  var labels = document.querySelectorAll('.min-label');
  for (var i = 0; i < labels.length; i++) {
    var lbl = labels[i];
    var target = lbl.getAttribute('data-for');
    var el = document.getElementById(target);
    var val = el ? el.value : '';
    if (val) lbl.textContent = val;
  }
})();

// ===== troca de modo =====
for (var mb = 0; mb < modeButtons.length; mb++) {
  modeButtons[mb].addEventListener('click', function () {
    // pausa se estiver rodando
    if (typeof pausar === 'function') pausar();

    // visual
    for (var j = 0; j < modeButtons.length; j++) {
      modeButtons[j].setAttribute('aria-pressed', 'false');
    }
    this.setAttribute('aria-pressed', 'true');

    // minutos do modo
    var targetId = this.getAttribute('data-target');
    var tgt = document.getElementById(targetId);
    var min = parseInt(tgt ? tgt.value : '1', 10) || 1;

    // estado do timer
    activeTime = tgt;
    segundos = min * 60; // ressincroniza parado
    wasPaused = false;

    // UI
    var spanLabel = this.querySelector('span');
    var modeText = spanLabel ? spanLabel.textContent : '';
    var modoEl = document.getElementById('modo');
    if (modoEl) modoEl.textContent = modeText.toUpperCase();

    if (typeof atualizarTela === 'function') atualizarTela();
    if (typeof progressoBarra === 'function') progressoBarra();

    logEvent('mode', { mode: currentModeKey(), minutes: min });
  });
}

// ===== modal de config =====
if (openConfigBtn) {
  openConfigBtn.addEventListener('click', function () {
    if (cfgFocus) cfgFocus.value = hiddenFocus && hiddenFocus.value ? hiddenFocus.value : '25';
    if (cfgShort) cfgShort.value = hiddenShort && hiddenShort.value ? hiddenShort.value : '5';
    if (cfgLong)  cfgLong.value  = hiddenLong  && hiddenLong.value  ? hiddenLong.value  : '30';
    if (modal) modal.hidden = false;
  });
}
if (cfgCancel) {
  cfgCancel.addEventListener('click', function () {
    if (modal) modal.hidden = true;
  });
}
if (cfgSave) {
  cfgSave.addEventListener('click', function () {
    if (hiddenFocus) hiddenFocus.value = (cfgFocus && cfgFocus.value ? cfgFocus.value : '25').trim();
    if (hiddenShort) hiddenShort.value = (cfgShort && cfgShort.value ? cfgShort.value : '5').trim();
    if (hiddenLong)  hiddenLong.value  = (cfgLong  && cfgLong.value  ? cfgLong.value  : '30').trim();

    var lblFocus = document.querySelector('.min-label[data-for="focus-min"]');
    var lblShort = document.querySelector('.min-label[data-for="short-min"]');
    var lblLong  = document.querySelector('.min-label[data-for="long-min"]');
    if (lblFocus && hiddenFocus) lblFocus.textContent = hiddenFocus.value;
    if (lblShort && hiddenShort) lblShort.textContent = hiddenShort.value;
    if (lblLong  && hiddenLong)  lblLong.textContent  = hiddenLong.value;

    // se o modo atual está ativo, ressincroniza
    var currentBtn = document.querySelector('.mode-btn[aria-pressed="true"]');
    if (currentBtn) {
      var targetId = currentBtn.getAttribute('data-target');
      var tgt = document.getElementById(targetId);
      var min = parseInt(tgt ? tgt.value : '1', 10) || 1;

      activeTime = tgt;
      segundos = min * 60;

      if (typeof atualizarTela === 'function') atualizarTela();
      if (typeof progressoBarra === 'function') progressoBarra();
    }

    if (modal) modal.hidden = true;
    logEvent('save', { new: { focus: hiddenFocus.value, short: hiddenShort.value, long: hiddenLong.value } });
  });
}
if (modal) {
  modal.addEventListener('click', function (e) {
    if (e.target === modal) { modal.hidden = true; }
  });
}

// ===== funções do timer =====
var segundos = (activeTime.value) * 60;
var intervalo = null;
var wasPaused = false;

function progressoBarra() {
  var total = (activeTime.value) * 60;
  var progress = total > 0 ? (1 - (segundos / total)) : 0;
  if (ring) {
    ring.style.strokeDashoffset = String(CIRC * (1 - progress));
  }
}

function modoNome() {
  var currentBtn = document.querySelector('.mode-btn[aria-pressed="true"]');
  var label = currentBtn ? (currentBtn.querySelector('span') ? currentBtn.querySelector('span').textContent : '') : 'Em foco';
  var modoEl = document.querySelector("#modo");
  if (modoEl) modoEl.textContent = String(label).toUpperCase();
}

function atualizarTela() {
  if (segundos > 0) {
    progressoBarra();
    var h = Math.floor(segundos / 3600);
    var m = Math.floor((segundos % 3600) / 60);
    var s = segundos % 60;

    var hh = String(h).padStart(2, '0');
    var mm = String(m).padStart(2, '0');
    var ss = String(s).padStart(2, '0');

    if (timer) timer.textContent = hh + ":" + mm + ":" + ss;
  } else if (segundos === 0 && inputIsActive === false) {
  
  // sessão concluída
  var doneMode = currentModeKey();
  timerLog.sessionsCompleted[doneMode] += 1;
  timerLog.sessionsCompleted.total += 1;
  logEvent('done', { mode: doneMode });

  // monta objeto do pomodoro concluído
  var endTime = new Date().toISOString();
  var durationSeconds = (parseInt(activeTime.value, 10) || 0) * 60;

  saveCompletedPomodoro({
    type: doneMode,              // 'focus' | 'short' | 'long'
    duration: durationSeconds,   // em segundos (se quiser em minutos, é só mandar activeTime.value)
    startTime: pomodoroStartTime,
    endTime: endTime,
    userId: currentUser.id  // pode continuar null, é opcional
    });

  // limpa início, pra próxima sessão
  pomodoroStartTime = null;

  // avanço automático: usa o mesmo fluxo do botão, mas sem popup
  advanceMode();
  }
}

function iniciar() {
  if (intervalo) return;

  var total = (activeTime.value) * 60;
  var resumed = wasPaused && (segundos < total);

  // se não for retomada, é um pomodoro novo
  if (!resumed) {
    pomodoroStartTime = new Date().toISOString();
  }

  intervalo = setInterval(function () {
    segundos--;
    atualizarTela();
  }, 1000);

  var playBtn = document.querySelector('.play-button');
  var pauseBtn = document.querySelector('.pause-button');
  if (playBtn) playBtn.style.display = "none";
  if (pauseBtn) pauseBtn.style.display = "block";

  logEvent('play', { mode: currentModeKey(), secondsLeft: segundos, resumed: resumed });
  wasPaused = false;
}

function pausar() {
  if (!intervalo) return;
  clearInterval(intervalo);
  intervalo = null;
  var playBtn = document.querySelector('.play-button');
  var pauseBtn = document.querySelector('.pause-button');
  if (playBtn) playBtn.style.display = "block";
  if (pauseBtn) pauseBtn.style.display = "none";
  logEvent('pause', { mode: currentModeKey(), secondsLeft: segundos });
  wasPaused = true;
}

function zerar() {
  modoNome();
  progressoBarra();
  pausar();
  segundos = (activeTime.value) * 60;
  atualizarTela();
  wasPaused = false;
  logEvent('reset', { mode: currentModeKey(), minutes: activeTime.value });
}

// botões play/pause
var playIcon = document.querySelector('.play-button');
var pauseIcon = document.querySelector('.pause-button');
if (playIcon) playIcon.addEventListener('click', function(){ iniciar(); });
if (pauseIcon) pauseIcon.addEventListener('click', function(){ pausar(); });

// confirmação em backward / forward
if (backwardBtn) {
  backwardBtn.addEventListener('click', function () {
    openConfirm('Reiniciar a contagem deste modo?').then(function(ok){
      if (ok) { logEvent('back'); zerar(); }
    });
  });
}
if (forwardBtn) {
  forwardBtn.addEventListener('click', function () {
    advanceMode();
  });
}
function advanceMode() {
  var buttons = document.querySelectorAll('.mode-btn');
  var arr = [];
  for (var i = 0; i < buttons.length; i++) arr.push(buttons[i]);

  var idx = -1;
  for (var j = 0; j < arr.length; j++) {
    if (arr[j].getAttribute('aria-pressed') === 'true') { idx = j; break; }
  }

  if (idx === -1) idx = 0;
  var next = arr[(idx + 1) % arr.length];
  if (next) next.click();

  logEvent('advance');
}

// estado inicial
modoNome();
atualizarTela();
renderLogs();

// ================== TAREFAS & METAS NA LATERAL DO POMODORO ================== //

var TASKS_API_URL = 'http://localhost:3000/tasks';
var GOALS_API_URL = 'http://localhost:3000/goals';

// caches locais
var tasksCache = [];
var goalsCache = [];
var showOnlyCompleted = false;

// helpers reaproveitados
function truncateText(text, maxChars) {
  if (!text) return '';
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars - 1).trim() + '…';
}

function formatTaskDeadline(deadlineStr) {
  if (!deadlineStr) return '-';
  var d = new Date(deadlineStr);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function formatTaskDuration(duration) {
  if (!duration || duration <= 0) return '-';
  return duration + ' min';
}

// renderização das tarefas (mesmo padrão do dashboard)
function renderTasks(tasks) {
  var wrapper = document.getElementById('mini-task-wrapper');
  if (!wrapper) return;

  wrapper.innerHTML = '';

  if (!tasks || tasks.length === 0) {
    wrapper.innerHTML = '<p class="text-muted small mb-0">Nenhuma tarefa cadastrada.</p>';
    return;
  }

  // Ordena: não concluídas primeiro, depois por deadline
  var ordered = tasks.slice().sort(function(a, b) {
    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }
    var da = a.deadline ? new Date(a.deadline) : null;
    var db = b.deadline ? new Date(b.deadline) : null;
    if (!da || isNaN(da)) return 1;
    if (!db || isNaN(db)) return -1;
    return da - db;
  });

  // Aplica filtro: ou só concluídas, ou só pendentes
  var filtered = ordered.filter(function(t) {
    return showOnlyCompleted ? !!t.completed : !t.completed;
  });

  if (filtered.length === 0) {
    wrapper.innerHTML = showOnlyCompleted
      ? '<p class="text-muted small mb-0">Nenhuma tarefa concluída.</p>'
      : '<p class="text-muted small mb-0">Nenhuma tarefa pendente.</p>';
    return;
  }

  var isMobile = window.innerWidth <= 576;
  var maxNameChars = isMobile ? 26 : 50;
  var maxDescChars = isMobile ? 40 : 80;

  filtered.forEach(function(task) {
    var item = document.createElement('div');

    // prioridade => cor de fundo / borda
    var priorityClass = '';
    if (task.priority === 'low') priorityClass = ' priority-low';
    else if (task.priority === 'medium') priorityClass = ' priority-medium';
    else if (task.priority === 'high') priorityClass = ' priority-high';

    item.className = 'mini-task-item' +
      (task.completed ? ' completed' : '') +
      priorityClass;

    var checkId = 'task-' + task.id;

    // LEFT: checkbox + textos
    var left = document.createElement('div');
    left.className = 'form-check';

    var checkbox = document.createElement('input');
    checkbox.className = 'form-check-input';
    checkbox.type = 'checkbox';
    checkbox.id = checkId;
    checkbox.checked = !!task.completed;

    var label = document.createElement('label');
    label.className = 'form-check-label mini-task-text';
    label.setAttribute('for', checkId);

    var titleSpan = document.createElement('span');
    titleSpan.className = 'mini-task-title';
    titleSpan.textContent = truncateText(task.name, maxNameChars);

    var descSmall = document.createElement('small');
    descSmall.className = 'mini-task-desc';
    descSmall.textContent = truncateText(task.description || '', maxDescChars);

    label.appendChild(titleSpan);
    if (task.description) {
      label.appendChild(descSmall);
    }

    left.appendChild(checkbox);
    left.appendChild(label);

    // RIGHT: duração + prazo
    var right = document.createElement('div');
    right.className = 'mini-task-meta';

    var durationDiv = document.createElement('div');
    durationDiv.style.display = 'flex';
    durationDiv.style.gap = '3px';
    durationDiv.style.alignItems = 'center';
    durationDiv.innerHTML = "<i class='bx bx-time-five fs-5'></i><small>" +
      formatTaskDuration(task.duration) + "</small>";

    var deadlineDiv = document.createElement('div');
    deadlineDiv.style.display = 'flex';
    deadlineDiv.style.gap = '3px';
    deadlineDiv.style.alignItems = 'center';
    deadlineDiv.innerHTML = "<i class='bx bx-calendar fs-5'></i><small>" +
      formatTaskDeadline(task.deadline) + "</small>";

    right.appendChild(durationDiv);
    right.appendChild(deadlineDiv);

    item.appendChild(left);
    item.appendChild(right);

    // marcar como concluída (igual dashboard)
    checkbox.addEventListener('change', function() {
      var completed = this.checked;
      item.classList.toggle('completed', completed);
      updateTaskCompletion(task.id, completed);
    });

    wrapper.appendChild(item);
  });
}
function updateTaskCompletion(id, completed) {
  // atualiza cache local
  tasksCache = tasksCache.map(function(t) {
    if (t.id === id) {
      var updated = Object.assign({}, t);
      updated.completed = completed;
      updated.completedAt = completed ? new Date().toISOString() : null;
      return updated;
    }
    return t;
  });

  // re-renderiza
  renderTasks(tasksCache);

  // PATCH na API
  var body = completed
    ? { completed: true, completedAt: new Date().toISOString() }
    : { completed: false, completedAt: null };

  fetch(TASKS_API_URL + '/' + id, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  }).catch(function(err) {
    console.error('Erro ao atualizar tarefa', err);
  });
}

function loadTasks() {
  // reaproveita currentUser já lido no topo do timer.js
  var userId = currentUser && currentUser.id;
  if (!userId) {
    console.warn('[Pomodoro] Não foi possível carregar tarefas: usuário não encontrado');
    return;
  }

  fetch(TASKS_API_URL + '?userId=' + encodeURIComponent(userId))
    .then(function(res) { return res.json(); })
    .then(function(tasks) {
      if (!Array.isArray(tasks)) tasks = [];
      tasksCache = tasks;
      renderTasks(tasksCache);
    })
    .catch(function(err) {
      console.error('Erro ao carregar tarefas', err);
    });
}

// Botão para alternar entre pendentes e concluídas
var toggleCompletedBtn = document.getElementById('btnToggleCompleted');
if (toggleCompletedBtn) {
  toggleCompletedBtn.addEventListener('click', function() {
    showOnlyCompleted = !showOnlyCompleted;
    this.classList.toggle('active', showOnlyCompleted);
    this.setAttribute('title', showOnlyCompleted ? 'Ver pendentes' : 'Ver concluídas');
    renderTasks(tasksCache);
  });
}

// ================== METAS ================== //

function formatGoalPercentage(goal) {
  if (!goal || !goal.target || goal.target <= 0) return 0;
  var pct = (goal.progress / goal.target) * 100;
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  return Math.round(pct);
}

function formatGoalBadge(goal) {
  var typeLabel = '';
  if (goal.type === 'daily') typeLabel = 'Diária';
  else if (goal.type === 'weekly') typeLabel = 'Semanal';
  else typeLabel = goal.type || '';

  var categoryLabel = '';
  if (goal.category === 'tasks') categoryLabel = 'Tarefas';
  else if (goal.category === 'pomodoro') categoryLabel = 'Pomodoro (min)';
  else if (goal.category === 'pomodoro-sessions') categoryLabel = 'Pomodoro (sessões)';
  else categoryLabel = goal.category || '';

  if (typeLabel && categoryLabel) return typeLabel + ' • ' + categoryLabel;
  if (typeLabel) return typeLabel;
  return categoryLabel;
}

function renderGoals(goals) {
  var wrapper = document.getElementById('mini-goal-wrapper');
  if (!wrapper) return;

  wrapper.innerHTML = '';

  if (!goals || goals.length === 0) {
    wrapper.innerHTML = '<p class="text-muted small mb-0">Nenhuma meta cadastrada.</p>';
    return;
  }

  // diárias primeiro, depois semanais etc., e menor % primeiro
  goals = goals.slice().sort(function(a, b) {
    var orderType = { 'daily': 0, 'weekly': 1 };
    var at = orderType[a.type] ?? 99;
    var bt = orderType[b.type] ?? 99;
    if (at !== bt) return at - bt;
    return formatGoalPercentage(a) - formatGoalPercentage(b);
  });

  var isMobile = window.innerWidth <= 576;
  var maxTitleChars = isMobile ? 26 : 42;

  goals.forEach(function(goal) {
    var pct = formatGoalPercentage(goal);

    var item = document.createElement('div');
    item.className = 'mini-goal-item';

    var header = document.createElement('div');
    header.className = 'mini-goal-header';

    var titleSpan = document.createElement('span');
    titleSpan.className = 'mini-goal-title';
    titleSpan.textContent = truncateText(goal.name, maxTitleChars);

    var badgeSpan = document.createElement('span');
    badgeSpan.className = 'mini-goal-badge';
    badgeSpan.textContent = formatGoalBadge(goal);

    header.appendChild(titleSpan);
    header.appendChild(badgeSpan);

    var progressRow = document.createElement('div');
    progressRow.className = 'mini-goal-progress-row';

    var progressText = document.createElement('span');
    progressText.className = 'mini-goal-progress-text';

    var current = goal.progress || 0;
    var target = goal.target || 0;
    progressText.textContent = current + '/' + target + ' • ' + pct + '%';

    var progress = document.createElement('div');
    progress.className = 'mini-goal-progress';

    var bar = document.createElement('div');
    bar.className = 'mini-goal-progress-bar';
    bar.style.width = pct + '%';

    progress.appendChild(bar);
    progressRow.appendChild(progress);
    progressRow.appendChild(progressText);

    item.appendChild(header);
    item.appendChild(progressRow);

    wrapper.appendChild(item);
  });
}

function loadGoals() {
  var userId = currentUser && currentUser.id;
  if (!userId) {
    console.warn('[Pomodoro] Não foi possível carregar metas: usuário não encontrado');
    return;
  }

  fetch(GOALS_API_URL + '?userId=' + encodeURIComponent(userId))
    .then(function(res) { return res.json(); })
    .then(function(goals) {
      if (!Array.isArray(goals)) goals = [];
      goalsCache = goals;
      renderGoals(goalsCache);
    })
    .catch(function(err) {
      console.error('Erro ao carregar metas', err);
    });
}

// Re-renderiza em resize pra ajustar truncagem mobile/desktop
window.addEventListener('resize', function() {
  if (tasksCache && tasksCache.length > 0) {
    renderTasks(tasksCache);
  }
  if (goalsCache && goalsCache.length > 0) {
    renderGoals(goalsCache);
  }
});

// Carrega tarefas e metas quando o DOM estiver pronto
document.addEventListener('DOMContentLoaded', function () {
  loadTasks();
  loadGoals();
});
