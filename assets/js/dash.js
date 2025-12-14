var API_URL = 'http://localhost:3000/pomodoros';
var TASKS_API_URL = 'http://localhost:3000/tasks';
var GOALS_API_URL = 'http://localhost:3000/goals';

function getCurrentUserId() {
  try {
    var raw = localStorage.getItem('currentUser') || sessionStorage.getItem('currentUser');
    if (!raw) {
      console.warn('[Dashboard] Nenhum currentUser no sessionStorage');
      return null;
    }
    var user = JSON.parse(raw);
    if (!user || !user.id) {
      console.warn('[Dashboard] currentUser sem id válido', user);
      return null;
    }
    return user.id;
  } catch (e) {
    console.error('[Dashboard] Erro ao ler currentUser do sessionStorage', e);
    return null;
  }
}

var showOnlyCompleted = false;
var ENABLE_TASK_PATCH = false;

var tasksCache = [];
var goalsCache = [];

var DAY_VIEW_DAYS = 7;      // HOJE: últimos 7 dias (incluindo hoje)
var WEEK_VIEW_DAYS = 14;    // 1 SEMANA: últimos 14 dias (diário)
var MONTH_VIEW_WEEKS = 8;   // 4 SEMANAS: últimas 8 semanas (por semana)
var focusLineChart = null;

var pointValuePlugin = {
  id: 'pointValuePlugin',
  afterDatasetsDraw: function (chart, args, options) {
    // NÃO desenha valores em mobile/tablet (pra não poluir)
    var isMobile = chart.width <= 600 || window.innerWidth <= 768;
    if (isMobile) return;

    var ctx = chart.ctx;
    var dataset = chart.data.datasets[0];
    var meta = chart.getDatasetMeta(0);

    ctx.save();
    ctx.fillStyle = '#333';
    ctx.font = '10px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

    for (var i = 0; i < meta.data.length; i++) {
      var point = meta.data[i];
      var value = dataset.data[i];
      if (value == null) continue;

      var text = value.toFixed(1).replace('.', ',');
      var textWidth = ctx.measureText(text).width;
      var x = point.x - textWidth / 2;
      var y = point.y - 6;

      ctx.fillText(text, x, y);
    }

    ctx.restore();
  }
};

if (window.Chart) {
  Chart.register(pointValuePlugin);
}

if (window.Chart) {
  Chart.register(pointValuePlugin);
}


function secondsToHoursLabel(seconds) {
  if (!seconds || seconds <= 0) return '0 h';
  var hours = seconds / 3600;
  return hours.toFixed(1).replace('.', ',') + ' h';
}

function formatShortDate(date) {
  var d = String(date.getDate()).padStart(2, '0');
  var m = String(date.getMonth() + 1).padStart(2, '0');
  return d + '/' + m;
}

function getPeriodRange(period, index) {
  var now = new Date();
  var todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (index == null) index = 0;

  if (period === 'day') {
    var days = DAY_VIEW_DAYS;
    var start = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() - (days - 1));
    var end = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() + 1);
    return { start: start, end: end };
  }

  if (period === 'week') {
    // semana começando na segunda
    var dow = todayStart.getDay(); // 0 = domingo
    var diffFromMonday = (dow + 6) % 7;
    var baseMonday = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() - diffFromMonday);
    var startW = new Date(baseMonday.getFullYear(), baseMonday.getMonth(), baseMonday.getDate() - (7 * index));
    var endW = new Date(startW.getFullYear(), startW.getMonth(), startW.getDate() + 7);
    return { start: startW, end: endW };
  }

  if (period === 'month') {
    // "month" = últimas 4 semanas (28 dias)
    var baseEnd = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() + 1); // amanhã 00:00
    var daysPerPeriod = 28;
    var endM = new Date(baseEnd.getFullYear(), baseEnd.getMonth(), baseEnd.getDate() - (daysPerPeriod * index));
    var startM = new Date(endM.getFullYear(), endM.getMonth(), endM.getDate() - daysPerPeriod);
    return { start: startM, end: endM };
  }

  // sem período reconhecido: sem filtro
  return { start: null, end: null };
}

// filtra por um range genérico
function filterPomodorosByRange(data, start, end) {
  if (!start || !end) return data;
  var result = [];
  for (var i = 0; i < data.length; i++) {
    var p = data[i];
    var t = null;

    if (p.startTime) {
      t = new Date(p.startTime);
    } else if (p.endTime) {
      t = new Date(p.endTime);
    }

    if (!t || isNaN(t.getTime())) continue;
    if (t >= start && t < end) result.push(p);
  }
  return result;
}

// dados do período atual
function filterPomodorosByPeriod(data, period) {
  var range = getPeriodRange(period, 0);
  return filterPomodorosByRange(data, range.start, range.end);
}

// dados do período anterior
function filterPomodorosByPreviousPeriod(data, period) {
  var range = getPeriodRange(period, 1);
  return filterPomodorosByRange(data, range.start, range.end);
}

// calcula métricas básicas de uma lista de pomodoros
function computeMetrics(list) {
  var totalPomodoros = list.length;
  var totalFocusSeconds = 0;
  var totalPauseSeconds = 0;

  for (var i = 0; i < list.length; i++) {
    var p = list[i];
    var dur = p.duration;

    if (!dur && p.startTime && p.endTime) {
      dur = (new Date(p.endTime) - new Date(p.startTime)) / 1000;
    }

    if (!dur || dur <= 0) continue;

    if (p.type === 'focus') {
      totalFocusSeconds += dur;
    } else if (p.type === 'short' || p.type === 'long') {
      totalPauseSeconds += dur;
    }
  }

  return {
    totalPomodoros: totalPomodoros,
    totalFocusSeconds: totalFocusSeconds,
    totalPauseSeconds: totalPauseSeconds,
    totalSeconds: totalFocusSeconds + totalPauseSeconds
  };
}

// calcula sequência de dias seguidos usando o app (global, não depende do período selecionado)
function computeStreaks(data) {
  if (!data || data.length === 0) return { current: 0, max: 0 };

  var usedDays = {}; // YYYY-MM-DD -> true

  for (var i = 0; i < data.length; i++) {
    var p = data[i];
    var t = p.startTime ? new Date(p.startTime) : (p.endTime ? new Date(p.endTime) : null);
    if (!t || isNaN(t.getTime())) continue;

    var key =
      t.getFullYear() + '-' +
      String(t.getMonth() + 1).padStart(2, '0') + '-' +
      String(t.getDate()).padStart(2, '0');

    usedDays[key] = true;
  }

  var now = new Date();
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // --- CALCULA STREAK ATUAL ---
  var currentStreak = 0;
  var pointer = new Date(today);

  while (true) {
    var key =
      pointer.getFullYear() + '-' +
      String(pointer.getMonth() + 1).padStart(2, '0') + '-' +
      String(pointer.getDate()).padStart(2, '0');

    if (usedDays[key]) {
      currentStreak++;
      pointer = new Date(pointer.getFullYear(), pointer.getMonth(), pointer.getDate() - 1);
    } else {
      break;
    }
  }

  // --- CALCULA MAIOR STREAK JÁ ATINGIDA ---
  var maxStreak = 0;
  var dates = Object.keys(usedDays).sort(); // ordena

  var prevDate = null;
  var streak = 0;

  for (var i = 0; i < dates.length; i++) {
    var d = new Date(dates[i]);
    if (!prevDate) {
      streak = 1;
    } else {
      var diff = (d - prevDate) / 86400000; // diferença em dias
      if (diff === 1) {
        streak++;
      } else {
        streak = 1;
      }
    }
    if (streak > maxStreak) maxStreak = streak;
    prevDate = d;
  }

  return { current: currentStreak, max: maxStreak };
}

function formatPercentageDiff(current, previous) {
  if (previous === 0 && current === 0) return '0';
  if (previous === 0) return '-';

  var diff = ((current - previous) / previous) * 100;
  // var sign = diff > 0 ? '+' : '';
  return diff.toFixed(0);
}

function filterPomodorosToday(data) {
  var now = new Date();
  var start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return filterPomodorosByRange(data, start, end);
}

function loadPomodoroStats(period) {
  var userId = getCurrentUserId();
  if (!userId) {
    console.warn('[Dashboard] Não foi possível carregar pomodoros: usuário não encontrado');
    return;
  }

  fetch(API_URL + '?userId=' + encodeURIComponent(userId))
    .then(function (res) { return res.json(); })
    .then(function (data) {
      if (!Array.isArray(data)) data = [];

      var currentList, previousList;

      if (period === 'day') {
        // Cards usam SOMENTE HOJE
        currentList = filterPomodorosToday(data);

        // Período anterior = ontem
        var now = new Date();
        var startPrev = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        var endPrev = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        previousList = filterPomodorosByRange(data, startPrev, endPrev);
      } else {
        // Week e Month permanecem iguais
        currentList = filterPomodorosByPeriod(data, period);
        previousList = filterPomodorosByPreviousPeriod(data, period);
      }

      var currentMetrics = computeMetrics(currentList);
      var previousMetrics = computeMetrics(previousList);

      // Sequência global (mas só do usuário atual, pois já veio filtrado)
      var streaks = computeStreaks(data);

      // Atualiza mostradores principais
      var focusMain = document.getElementById('focus-hours-main');
      var totalPomEl = document.getElementById('total-pomodoros');
      var pauseHoursEl = document.getElementById('pause-hours');
      var totalHoursEl = document.getElementById('total-hours');
      var streakEl = document.getElementById('streak-days');

      if (focusMain) focusMain.textContent = secondsToHoursLabel(currentMetrics.totalFocusSeconds);
      if (totalPomEl) totalPomEl.textContent = currentMetrics.totalPomodoros;
      if (pauseHoursEl) pauseHoursEl.textContent = secondsToHoursLabel(currentMetrics.totalPauseSeconds);
      if (totalHoursEl) totalHoursEl.textContent = secondsToHoursLabel(currentMetrics.totalSeconds);

      if (streakEl)
        streakEl.textContent = streaks.current + (streaks.current === 1 ? ' dia' : ' dias');

      var streakMaxEl = document.getElementById('streak-max');
      if (streakMaxEl)
        streakMaxEl.textContent = 'Maior: ' + streaks.max + (streaks.max === 1 ? ' dia' : ' dias');

      // Atualiza comparações (vs período anterior)
      var focusCompare = document.getElementById('focus-hours-compare');
      var totalPomCompare = document.getElementById('total-pomodoros-compare');
      var pauseCompare = document.getElementById('pause-hours-compare');
      var totalHoursCompare = document.getElementById('total-hours-compare');

      var growUp = '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24" class="grow-up"><g><path d="M21.92 6.62a1 1 0 0 0-.54-.54A1 1 0 0 0 21 6h-5a1 1 0 0 0 0 2h2.59L13 13.59l-3.29-3.3a1 1 0 0 0-1.42 0l-6 6a1 1 0 0 0 0 1.42 1 1 0 0 0 1.42 0L9 12.41l3.29 3.3a1 1 0 0 0 1.42 0L20 9.41V12a1 1 0 0 0 2 0V7a1 1 0 0 0-.08-.38z" opacity="1"></path></g></svg>';
      var growDown = '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24" class="grow-down"><g><path d="M21.92 6.62a1 1 0 0 0-.54-.54A1 1 0 0 0 21 6h-5a1 1 0 0 0 0 2h2.59L13 13.59l-3.29-3.3a1 1 0 0 0-1.42 0l-6 6a1 1 0 0 0 0 1.42 1 1 0 0 0 1.42 0L9 12.41l3.29 3.3a1 1 0 0 0 1.42 0L20 9.41V12a1 1 0 0 0 2 0V7a1 1 0 0 0-.08-.38z" opacity="1"></path></g></svg>';

      if (focusCompare) {
        let value = formatPercentageDiff(currentMetrics.totalFocusSeconds, previousMetrics.totalFocusSeconds);
        let svg = value > 0 ? growUp : growDown;
        focusCompare.innerHTML = `${svg} ${value}%`;
      }

      if (totalPomCompare) {
        let value = formatPercentageDiff(currentMetrics.totalPomodoros, previousMetrics.totalPomodoros);
        let svg = value > 0 ? growUp : growDown;
        totalPomCompare.innerHTML = `${svg} ${value}%`;
      }

      if (pauseCompare) {
        let value = formatPercentageDiff(currentMetrics.totalPauseSeconds, previousMetrics.totalPauseSeconds);
        let svg = value > 0 ? growUp : growDown;
        pauseCompare.innerHTML = `${svg} ${value}%`;
      }

      if (totalHoursCompare) {
        let value = formatPercentageDiff(currentMetrics.totalSeconds, previousMetrics.totalSeconds);
        let svg = value > 0 ? growUp : growDown;
        totalHoursCompare.innerHTML = `${svg} ${value}%`;
      }

      // Heatmap com dados do período atual
      buildFocusHeatmap(currentList, period);

      // Gráfico de linha com dados globais (já filtrados pelo usuário), respeitando o período selecionado
      buildFocusLineChart(data, period);
    })
    .catch(function (err) {
      console.error('Erro ao carregar pomodoros', err);
    });
}

// Agrupa total de minutos de foco e renderiza o Cal-Heatmap
function buildFocusHeatmap(pomodoros, period) {
  var byBucket = {};
  var earliestDate = null;
  var isMobile = window.innerWidth <= 768;

  var container = document.getElementById('focus-heatmap');
  if (container) {
    container.innerHTML = '';
  }

  // normalização dos buckets conforme período
  for (var i = 0; i < pomodoros.length; i++) {
    var p = pomodoros[i];
    if (p.type !== 'focus') continue;

    var start = p.startTime ? new Date(p.startTime) : (p.endTime ? new Date(p.endTime) : null);
    if (!start || isNaN(start.getTime())) continue;

    var dur = p.duration;
    if (!dur && p.endTime && p.startTime) {
      dur = (new Date(p.endTime) - new Date(p.startTime)) / 1000;
    }
    if (!dur || dur <= 0) continue;

    var minutes = dur / 60;

    var bucketDate;
    if (period === 'day' || period === 'week') {
      // agrupando por HORA (começo da hora)
      bucketDate = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate(),
        start.getHours()
      );
    } else {
      // "month" (4 semanas): agrupando por DIA
      bucketDate = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate()
      );
    }

    var key = Math.floor(bucketDate.getTime() / 1000); // timestamp em segundos
    if (!byBucket[key]) byBucket[key] = 0;
    byBucket[key] += minutes;

    // earliestDate em nível de dia
    var dayOnly = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    if (!earliestDate || dayOnly < earliestDate) {
      earliestDate = dayOnly;
    }
  }

  // Se não tiver nenhum foco registrado, não pinta nada
  if (!earliestDate) {
    if (container) {
      container.innerHTML = '<p>Nenhum pomodoro de foco concluído ainda.</p>';
    }
    return;
  }

  // Ajusta earliestDate para início da semana quando domínio for "week"
  if (period === 'week' || period === 'month') {
    var dow = earliestDate.getDay(); // 0=domingo
    var diffFromMonday = (dow + 6) % 7;
    earliestDate = new Date(
      earliestDate.getFullYear(),
      earliestDate.getMonth(),
      earliestDate.getDate() - diffFromMonday
    );
  }

  var cal = new CalHeatMap();

  // Config base
  var options = {
    itemSelector: '#focus-heatmap',
    data: byBucket,
    dataType: 'json',
    weekStartOnMonday: true,
    tooltip: true,
    cellPadding: 4,
    cellRadius: 3,
    domainGutter: 0,
    legend: [5, 10, 25, 30], // minutos
    legendVerticalPosition: 'center',
    legendHorizontalPosition: 'right',
    legendOrientation: 'vertical',
    legendMargin: [0, 0, 0, 10]
  };

  // Ajusta por período
if (period === 'day') {
  options.domain = 'day';
  options.subDomain = 'hour';

  var days = DAY_VIEW_DAYS;
  var today = new Date();
  var startDay = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1));

  options.start = startDay;
  options.range = days;

  options.cellSize = isMobile ? 20 : 20;
  options.subDomainDateFormat = '%Hh';
  options.subDomainTitleFormat = {
    empty: 'Nenhum foco às {date}',
    filled: '{count} min de foco às {date}'
  };
  } else if (period === 'week') {
    // 1 SEMANA: domínio = semana, subdomínio = hora
    options.domain = 'week';
    options.subDomain = 'hour';
    options.start = earliestDate;
    options.range = 1;
    options.cellSize = isMobile ? 20 : 20;
    options.subDomainDateFormat = '%a %Hh';
    options.subDomainTitleFormat = {
      empty: 'Nenhum foco em {date}',
      filled: '{count} min de foco em {date}'
    };
  } else {
    // 4 SEMANAS: domínio = semana, subdomínio = dia
    options.domain = 'month';
    options.subDomain = 'day';
    options.start = earliestDate;
    options.range = 4; // 4 semanas
    options.cellSize = isMobile ? 20 : 20;
    options.subDomainDateFormat = '%d/%m';
    options.subDomainTitleFormat = {
      empty: 'Nenhum foco em {date}',
      filled: '{count} min de foco em {date}'
    };
  }

  cal.init(options);
  if (period === 'day') {
    setTimeout(function () {
      var wrapper = document.querySelector('.widget-heatmap');
      if (wrapper) {
        wrapper.scrollLeft = wrapper.scrollWidth - wrapper.clientWidth;
      }
    }, 0);
  }
}

function buildFocusLineChart(allPomodoros, period) {
  var canvas = document.getElementById('focus-line-chart');
  var emptyEl = document.getElementById('focus-line-chart-empty');
  if (!canvas) return;

  // limpa mensagem
  if (emptyEl) emptyEl.style.display = 'none';

  var labels = [];
  var dataHours = [];

  var now = new Date();
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  function addBucket(start, end, label) {
    var list = filterPomodorosByRange(allPomodoros, start, end);
    var metrics = computeMetrics(list); // já soma só foco/pausa
    labels.push(label);
    dataHours.push(metrics.totalFocusSeconds / 3600); // horas de foco
  }

  if (period === 'day') {
    // Hoje: últimos N dias (diário)
    var days = DAY_VIEW_DAYS;
    var start0 = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1));

    for (var i = 0; i < days; i++) {
      var dStart = new Date(start0.getFullYear(), start0.getMonth(), start0.getDate() + i);
      var dEnd = new Date(dStart.getFullYear(), dStart.getMonth(), dStart.getDate() + 1);
      addBucket(dStart, dEnd, formatShortDate(dStart));
    }

  } else if (period === 'week') {
    // 1 SEMANA: últimos 14 dias (diário)
    var daysW = WEEK_VIEW_DAYS;
    var startW0 = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (daysW - 1));

    for (var j = 0; j < daysW; j++) {
      var wdStart = new Date(startW0.getFullYear(), startW0.getMonth(), startW0.getDate() + j);
      var wdEnd = new Date(wdStart.getFullYear(), wdStart.getMonth(), wdStart.getDate() + 1);
      addBucket(wdStart, wdEnd, formatShortDate(wdStart));
    }

  } else if (period === 'month') {
    // 4 SEMANAS: últimas 8 semanas (por semana)
    var weeks = MONTH_VIEW_WEEKS;
    var baseEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1); // amanhã 00:00

    for (var k = weeks - 1; k >= 0; k--) {
      var wEnd = new Date(baseEnd.getFullYear(), baseEnd.getMonth(), baseEnd.getDate() - k * 7);
      var wStart = new Date(wEnd.getFullYear(), wEnd.getMonth(), wEnd.getDate() - 7);
      var label = formatShortDate(wStart); // começo da semana
      addBucket(wStart, wEnd, label);
    }

  } else {
    // fallback: usa mesma lógica de "day"
    var dfltDays = DAY_VIEW_DAYS;
    var dfltStart0 = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (dfltDays - 1));

    for (var z = 0; z < dfltDays; z++) {
      var dfStart = new Date(dfltStart0.getFullYear(), dfltStart0.getMonth(), dfltStart0.getDate() + z);
      var dfEnd = new Date(dfStart.getFullYear(), dfStart.getMonth(), dfStart.getDate() + 1);
      addBucket(dfStart, dfEnd, formatShortDate(dfStart));
    }
  }

  // Verifica se tem dados
  var total = 0;
  for (var t = 0; t < dataHours.length; t++) {
    total += dataHours[t];
  }

 if (total === 0) {
  if (emptyEl) {
    emptyEl.textContent = 'Nenhum dado de foco neste período.';
    emptyEl.style.display = 'block';
  }
  if (focusLineChart) {
    focusLineChart.destroy();
    focusLineChart = null;
  }
  return;
}

  canvas.style.display = 'block';

  var ctx = canvas.getContext('2d');

  if (focusLineChart) {
    // Atualiza gráfico existente
    focusLineChart.data.labels = labels;
    focusLineChart.data.datasets[0].data = dataHours;
    focusLineChart.update();
} else {
  // Cria gradiente da linha para baixo
  var gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, 'rgba(13, 110, 253, 0.45)');
  gradient.addColorStop(1, 'rgba(13, 110, 253, 0)');

  // Cria novo gráfico
  focusLineChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Horas de foco',
        data: dataHours,
        tension: 0.3,
        fill: true,
        borderWidth: 2,
        borderColor: 'rgba(13, 110, 253, 1)',
        backgroundColor: gradient,
        pointRadius: 3,
        pointHoverRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: function (ctx) {
              var v = ctx.parsed.y || 0;
              return v.toFixed(1).replace('.', ',') + ' h';
            }
          }
        }
      },
      scales: {
        x: {
          grid: {
            display: false,
            drawBorder: false
          },
          ticks: {
            maxRotation: 0,
            autoSkip: true
          }
        },
        y: {
          beginAtZero: true,
          grid: {
            display: false,
            drawBorder: false
          },
          ticks: {
            callback: function (value) {
              return value + ' h';
            }
          }
        }
      }
    }
  });
}
}


// ================== TAREFAS ================== //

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

    // monta classe de prioridade
    var priorityClass = '';
    if (task.priority === 'low') priorityClass = ' priority-low';
    else if (task.priority === 'medium') priorityClass = ' priority-medium';
    else if (task.priority === 'high') priorityClass = ' priority-high';

    // aplica classes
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

    // RIGHT: meta (duração + deadline)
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

    // Evento de marcar como concluída
    checkbox.addEventListener('change', function() {
      var completed = this.checked;
      item.classList.toggle('completed', completed);
      updateTaskCompletion(task.id, completed);
    });

    wrapper.appendChild(item);
  });
}


function updateTaskCompletion(id, completed) {
  // Atualiza cache local primeiro (pra interface responder na hora)
  tasksCache = tasksCache.map(function(t) {
    if (t.id === id) {
      var updated = Object.assign({}, t);
      updated.completed = completed;
      updated.completedAt = completed ? new Date().toISOString() : null;
      return updated;
    }
    return t;
  });

  // Re-renderiza só com o cache (não depende do servidor)
  renderTasks(tasksCache);

  // Se estiver habilitado, envia PATCH normalmente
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
  var userId = getCurrentUserId();
  if (!userId) {
    console.warn('[Dashboard] Não foi possível carregar tarefas: usuário não encontrado');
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


// Re-renderiza tarefas ao redimensionar para ajustar truncagem no mobile/desktop
window.addEventListener('resize', function() {
  if (tasksCache && tasksCache.length > 0) {
    renderTasks(tasksCache);
  }
});

// ================== FIM TAREFAS ================== //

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

  // Ordena: diárias primeiro, depois semanais, etc.
  goals = goals.slice().sort(function(a, b) {
    var orderType = { 'daily': 0, 'weekly': 1 };
    var at = orderType[a.type] ?? 99;
    var bt = orderType[b.type] ?? 99;
    if (at !== bt) return at - bt;
    // dentro do mesmo tipo, metas com menor % primeiro (pra chamar mais atenção)
    return formatGoalPercentage(a) - formatGoalPercentage(b);
  });

  var isMobile = window.innerWidth <= 576;
  var maxTitleChars = isMobile ? 26 : 42;

  goals.forEach(function(goal) {
    var pct = formatGoalPercentage(goal);

    var item = document.createElement('div');
    item.className = 'mini-goal-item';

    // header: título + badge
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

    // linha de progresso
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
  var userId = getCurrentUserId();
  if (!userId) {
    console.warn('[Dashboard] Não foi possível carregar metas: usuário não encontrado');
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


// Re-renderiza metas ao redimensionar (pra ajustar truncagem)
window.addEventListener('resize', function() {
  if (goalsCache && goalsCache.length > 0) {
    renderGoals(goalsCache);
  }
});

// ================== FIM METAS ================== //

document.addEventListener('DOMContentLoaded', function () {
  loadPomodoroStats('day');
  loadTasks();
  loadGoals();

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
});


function callSetDash(button, time) {
    console.log(button); // botão clicado
    console.log(time);   // day, week ou month
    loadPomodoroStats(time);
    document.querySelectorAll(".changeTime").forEach(btn => {
        btn.removeAttribute("active");
    });
    button.setAttribute("active", "");
}