import { showToast, saveToastLater, checkPendingToast } from './toast.js';
import { updateGoalsProgress } from './goalProgress.js';

// DOM Elements
const goalTypeSelect = document.getElementById("goalType");
const goalPresetSelect = document.getElementById("goalPreset");
const goalPresetWrapper = document.getElementById("goalPresetWrapper");
const form = document.getElementById('goalForm');
const goalModal = document.getElementById("goalModal");
const confirmDeleteModal = new bootstrap.Modal(document.getElementById('confirmDeleteModal'));
const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');
const goalModalLabel = document.getElementById('goalModalLabel');
const goalModalInstance = new bootstrap.Modal(goalModal);

let goals = [];
let goalToDeleteId = null;
let editingGoalId = null;

const goalsURL = 'http://localhost:3000/goals';
const tasksURL = 'http://localhost:3000/tasks';

// Check if there is a pending toast
document.addEventListener("DOMContentLoaded", checkPendingToast);

// Presets
const PRESETS = {
  daily: [
    { pid: "tasks-1", name: "Concluir 1 tarefa", category: "tasks", target: 1 },
    { pid: "tasks-2", name: "Concluir 2 tarefas", category: "tasks", target: 2 },
    { pid: "tasks-3", name: "Concluir 3 tarefas", category: "tasks", target: 3 },
    { pid: "tasks-all-day", name: "Concluir todas as tarefas do dia", category: "tasks", target: -1 },
    { pid: "pomodoro-15", name: "Fazer 15 minutos de pomodoro", category: "pomodoro", target: 15 },
    { pid: "pomodoro-30", name: "Fazer 30 minutos de pomodoro", category: "pomodoro", target: 30 },
    { pid: "pomodoro-60", name: "Fazer 60 minutos de pomodoro", category: "pomodoro", target: 60 }
  ],
  weekly: [
    { pid: "tasks-5-week", name: "Concluir 5 tarefas", category: "tasks", target: 5 },
    { pid: "tasks-10-week", name: "Concluir 10 tarefas", category: "tasks", target: 10 },
    { pid: "tasks-all-week", name: "Concluir todas as tarefas da semana", category: "tasks", target: -1 },
    { pid: "pomodoro-5-week", name: "Fazer 5 sessões de pomodoro", category: "pomodoro-sessions", target: 5 },
    { pid: "pomodoro-120-week", name: "Fazer 120 minutos de pomodoro", category: "pomodoro", target: 120 },
    { pid: "pomodoro-240-week", name: "Fazer 240 minutos de pomodoro", category: "pomodoro", target: 240 }
  ]
};

// CRUD
async function fetchGoals() {
  try {

    const res = await fetch(goalsURL);
    const allGoals = await res.json();

    const currentUserJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
    if (!currentUserJSON) {
      goals = [];
    } else {
      const currentUser = JSON.parse(currentUserJSON);
      goals = allGoals.filter(g => g.userId === currentUser.id);
    }

    await renderGoals();
  } catch (error) {
    console.error(error);
    showToast('Erro ao carregar metas', 'danger');
  }
}

async function addGoal(goal) {
  try {
    // Generate UUID for the goal
    goal.id = crypto.randomUUID();

    // Add logged-in user's userId
    const currentUserJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
    if (!currentUserJSON) {
      showToast('Usuário não logado!', 'danger');
      return;
    }
    const currentUser = JSON.parse(currentUserJSON);
    goal.userId = currentUser.id;

    await fetch(goalsURL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(goal)
    });

    saveToastLater('Meta adicionada com sucesso!', 'success');

    await fetchGoals();

    if (window.checkAndUpdateAchievements) {
      await window.checkAndUpdateAchievements('goals');
    }
  } catch (error) {
    console.error(error);
    showToast('Erro ao adicionar meta', 'danger');
  }
}


async function deleteGoal(id) {
  try {
    await fetch(`${goalsURL}/${id}`, { method: 'DELETE' });

    saveToastLater('Meta excluída com sucesso!', 'danger');

    await fetchGoals();

    if (window.checkAndUpdateAchievements) {
      await window.checkAndUpdateAchievements('goals');
    }
  } catch (error) {
    console.error(error);
    showToast('Erro ao excluir meta', 'danger');
  }
}


// Task filter
async function fetchTasksForGoal(type) {
  try {
    const res = await fetch(tasksURL);
    let tasks = await res.json();

    // Filter only tasks of the logged-in user
    const currentUserJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
    if (currentUserJSON) {
        const currentUser = JSON.parse(currentUserJSON);
        tasks = tasks.filter(t => t.userId === currentUser.id);
    } else {
        tasks = [];
    }

    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];

    if (type === "daily") {
      return tasks.filter(task => task.prazo === todayStr);
    }

    if (type === "weekly") {
      const day = today.getDay();
      const start = new Date(today);
      start.setDate(today.getDate() - day);
      start.setHours(0, 0, 0, 0);

      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);

      return tasks.filter(task => {
        if (!task.prazo) return false;
        const [y, m, d] = task.prazo.split('-').map(Number);
        const taskDate = new Date(y, m - 1, d);
        return taskDate >= start && taskDate <= end;
      });
    }

    return [];
  } catch (error) {
    console.error("Erro ao buscar tarefas:", error);
    return [];
  }
}

// Rendering
async function renderGoals() {
  document.querySelectorAll(".goal-section").forEach(el => el.remove());

  const dailyGoals = goals.filter(g => g.type === "daily");
  const weeklyGoals = goals.filter(g => g.type === "weekly");

  await createGoalSection("Diárias", dailyGoals);
  await createGoalSection("Semanais", weeklyGoals);
}

async function createGoalSection(title, goalArray) {
  const main = document.getElementById("main");
  const section = document.createElement("div");
  section.className = "goal-section mt-4";
  section.innerHTML = `<h4 class="mb-3">${title}</h4>`;

  if (goalArray.length === 0) {
    const emptyMsg = document.createElement("p");
    emptyMsg.className = "text-muted fst-italic";
    emptyMsg.textContent = title === "Diárias"
      ? "Nenhuma meta diária foi adicionada."
      : "Nenhuma meta semanal foi adicionada.";
    section.appendChild(emptyMsg);
  } else {
    const row = document.createElement("div");
    row.className = "row g-3";

    for (const goal of goalArray) {
      let percentage = 0;
      let progressText = "";

      if (goal.target === -1 && goal.category === "tasks") {
        const filter = goal.type === "daily" ? "daily" : "weekly";
        const tasksInPeriod = await fetchTasksForGoal(filter);

        const total = tasksInPeriod.length;
        const completed = tasksInPeriod.filter(t => !!t.completed).length;

        percentage = total > 0 ? (completed / total) * 100 : 0;

        progressText =
          total > 0
            ? `${completed} / ${total}`
            : goal.type === "daily"
              ? "Não há tarefas com prazo para hoje."
              : "Não há tarefas com prazo para esta semana.";
      } else {
        percentage = goal.target === -1 ? 100 : Math.min(100, (goal.progress / goal.target) * 100);
        progressText = goal.target === -1 ? "Todas concluídas" : `${goal.progress} / ${goal.target}`;
      }

      const col = document.createElement("div");
      col.className = "col-12 col-md-6 col-lg-4 goal-col";
      col.dataset.id = goal.id;

      col.innerHTML = `
        <div class="card h-100 border-0 shadow-sm position-relative card-hover">
          <div class="position-absolute top-0 end-0 p-3">
            <i class='bx bx-edit me-2 edit-goal fs-4' style="cursor:pointer;"></i>
            <i class='bx bx-trash delete-goal fs-4' style="cursor:pointer;"></i>
          </div>
          <div class="card-body">
            <h5 class="card-title title-ellipsis" style="font-size: 1.2rem;">${goal.name}</h5>
            <div class="progress mt-3 mb-1">
              <div class="progress-bar bg-primary" style="width: ${percentage}%"></div>
            </div>
            <small class="text-muted mt-2">${progressText}</small>
          </div>
        </div>
      `;
      row.appendChild(col);
    }

    section.appendChild(row);
  }

  main.appendChild(section);
}

// Popular presets
function populateGoalPreset(type, editingId = null) {
  goalPresetSelect.innerHTML = '';

  const existingNames = goals
    .filter(g => g.id !== editingId && g.type === type)
    .map(g => g.name);

  const availablePresets = PRESETS[type].filter(p => !existingNames.includes(p.name));

  availablePresets.forEach(preset => {
    const option = document.createElement('option');
    option.value = preset.pid;
    option.textContent = preset.name;
    goalPresetSelect.appendChild(option);
  });

  goalPresetWrapper.classList.add('show');
}

// Events
goalTypeSelect.addEventListener('change', () => {
  const type = goalTypeSelect.value;
  if (!type) {
    goalPresetWrapper.classList.remove('show');
    goalPresetSelect.innerHTML = '';
    return;
  }
  populateGoalPreset(type, editingGoalId);
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  const type = goalTypeSelect.value;
  const presetPid = goalPresetSelect.value;
  if (!type || !presetPid) return;

  const preset = PRESETS[type].find(p => p.pid === presetPid);
  if (!preset) return;

  const goalData = {
    name: preset.name,
    type: type,
    category: preset.category,
    target: preset.target,
    progress: 0,
    lastUpdate: new Date().toISOString().split('T')[0]
  };

  if (editingGoalId !== null) {
    goalData.id = editingGoalId;
    await updateGoal(editingGoalId, goalData);
    editingGoalId = null;
  } else {
    await addGoal(goalData);
  }

  form.reset();
  goalPresetWrapper.classList.remove('show');
  goalModalInstance.hide();
});

document.getElementById("main").addEventListener("click", async e => {
  const card = e.target.closest(".goal-col");
  if (!card) return;
  const id = card.dataset.id;

  if (e.target.classList.contains('delete-goal')) {
    goalToDeleteId = id;
    confirmDeleteModal.show();
    return;
  }

  if (e.target.classList.contains("edit-goal")) {
    const goal = goals.find(g => g.id === id);
    editingGoalId = id;

    goalTypeSelect.value = goal.type;
    populateGoalPreset(goal.type, editingGoalId);

    const preset = PRESETS[goal.type].find(p => p.name === goal.name);
    if (preset) goalPresetSelect.value = preset.pid;

    goalModalLabel.textContent = "Editar meta";
    goalModalInstance.show();
  }
});

confirmDeleteBtn.addEventListener('click', async () => {
  if (goalToDeleteId !== null) {
    await deleteGoal(goalToDeleteId);
    goalToDeleteId = null;
    confirmDeleteModal.hide();
  }
});

document.getElementById('newGoalBtn').addEventListener('click', () => {
  form.reset();
  editingGoalId = null;
  goalPresetWrapper.classList.remove('show');
  goalModalLabel.textContent = "Nova Meta";
  goalModalInstance.show();
});

// Initialization
fetchGoals();