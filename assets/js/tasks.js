import { showToast, saveToastLater, checkPendingToast } from './toast.js';
import { updateGoalsProgress } from './goalProgress.js';

// DOM Elements
const currentTasks = document.getElementById('currentTasks');
const completedTasks = document.getElementById('completedTasks');
const allTasks = document.getElementById('allTasks');
const form = document.getElementById('taskForm');
const orderBySelect = document.getElementById('orderBy');

const confirmDeleteModal = new bootstrap.Modal(document.getElementById('confirmDeleteModal'));
const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');
let taskToDeleteId = null;

const detailsTaskModal = new bootstrap.Modal(document.getElementById('detailsTaskModal'));
const detailsName = document.getElementById('detailsName');
const detailsDescription = document.getElementById('detailsDescription');
const detailsDuration = document.getElementById('detailsDuration');
const detailsPriority = document.getElementById('detailsPriority');
const detailsDeadline = document.getElementById('detailsDeadline');
const detailsCreation = document.getElementById('detailsCreation');
const detailsStatus = document.getElementById('detailsStatus');

let tasks = [];
const tasksURL = 'http://localhost:3000/tasks';

// Check if there is a pending toast
document.addEventListener("DOMContentLoaded", checkPendingToast);

// Save and restore the last tab
document.querySelectorAll('[data-bs-toggle="tab"]').forEach(tab => {
    tab.addEventListener("shown.bs.tab", e => {
        localStorage.setItem("lastTaskTab", e.target.id);
    });
});
document.addEventListener("DOMContentLoaded", () => {
    const lastTab = localStorage.getItem("lastTaskTab");
    if (lastTab) {
        const tabEl = document.getElementById(lastTab);
        if (tabEl) {
            new bootstrap.Tab(tabEl).show();
        }
    }
});

// Utility functions
function formatPriority(priority) {
    if (priority === 'low') return 'Baixa';
    if (priority === 'medium') return 'Média';
    if (priority === 'high') return 'Alta';
}

function compareTasks(a, b) {
    const criterion = orderBySelect.value;
    if (criterion === 'priority') {
        const priorityMap = { 'high': 3, 'medium': 2, 'low': 1 };
        return priorityMap[b.priority] - priorityMap[a.priority];
    } else if (criterion === 'deadline') {
        return new Date(a.deadline) - new Date(b.deadline);
    } else if (criterion === 'createdAt') {
        return new Date(a.createdAt) - new Date(b.createdAt);
    }
    return 0;
}

// CRUD
async function fetchTasks() {
    try {
        const res = await fetch(tasksURL);
        const allTasks = await res.json();

        // Filters only the tasks of the logged-in user
        const currentUserJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
        if (!currentUserJSON) {
            tasks = [];
        } else {
            const currentUser = JSON.parse(currentUserJSON);
            tasks = allTasks.filter(t => t.userId === currentUser.id);
        }

        renderTasks();
    } catch (error) {
        console.error(error);
        showToast('Erro ao carregar tarefas', 'danger');
    }
}

async function addTask(task) {
    try {
        // Generate UUID for the task
        task.id = crypto.randomUUID();

        // Add logged-in user's userId
        const currentUserJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
        if (!currentUserJSON) {
            showToast('Usuário não logado!', 'danger');
            return;
        }
        const currentUser = JSON.parse(currentUserJSON);
        task.userId = currentUser.id;

        await fetch(tasksURL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(task)
        });

        saveToastLater('Tarefa adicionada com sucesso!', 'success');
        checkAndUpdateAchievements('tasks');
        fetchTasks();
    } catch (error) {
        console.error(error);
        showToast('Erro ao adicionar tarefa', 'danger');
    }
}

async function updateTask(id, updatedTask) {
    try {
        await fetch(`${tasksURL}/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedTask)
        });

        saveToastLater('Tarefa editada com sucesso!', 'info');
        fetchTasks();
    } catch (error) {
        console.error(error);
        showToast('Erro ao editar tarefa', 'danger');
    }
}

async function patchTask(id, patchData) {
    try {
        await fetch(`${tasksURL}/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patchData)
        });
        fetchTasks();
    } catch (error) {
        console.error(error);
        showToast('Erro ao atualizar tarefa', 'danger');
    }
}

async function deleteTask(id) {
    try {
        await fetch(`${tasksURL}/${id}`, { method: 'DELETE' });

        saveToastLater('Tarefa excluída com sucesso!', 'danger');
        fetchTasks();
    } catch (error) {
        console.error(error);
        showToast('Erro ao excluir tarefa', 'danger');
    }
}

// Rendering
function renderTasks() {
    currentTasks.innerHTML = "";
    completedTasks.innerHTML = "";
    allTasks.innerHTML = "";

    tasks.sort(compareTasks);

    let pendingCount = 0;
    let completedCount = 0;

    tasks.forEach((task) => {
        const card = document.createElement('div');
        card.classList.add('col');
        card.dataset.id = task.id;

        const [year, month, day] = task.deadline.split('-').map(Number);
        const deadline = new Date(year, month - 1, day);

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const late = !task.completed && deadline < today;

        let priorityClass = '';
        if (task.priority === 'high') priorityClass = 'high-priority-card';
        else if (task.priority === 'medium') priorityClass = 'medium-priority-card';
        else priorityClass = 'low-priority-card';

        const iconBtn = task.completed ? "<i class='bx bx-undo fs-4'></i>" : "<i class='bx bx-check fs-4'></i>";
        const textBtn = task.completed ? "Reabrir" : "Concluir";

        let classBtn = '';
        if (task.completed) classBtn = 'btn-outline-secondary';
        else if (task.priority === 'high') classBtn = 'btn-outline-danger';
        else if (task.priority === 'medium') classBtn = 'btn-outline-warning';
        else classBtn = 'btn-outline-success';

        const cardBackground = late ? '#fbebedff' : '#fff';

        card.innerHTML = `
        <div class="card h-100 border-0 shadow-sm position-relative card-hover ${priorityClass}" style="background: ${cardBackground};">
            <div class="position-absolute top-0 end-0 p-3">
                <i class='bx bx-edit me-2 edit-task fs-4' title="Editar" style="cursor:pointer;"></i>
                <i class='bx bx-trash delete-task fs-4' title="Excluir" style="cursor:pointer;"></i>
            </div>
            <div class="card-body">
                <div class="d-flex align-items-center gap-2 mb-2">
                    <h5 class="card-title fw-bold mb-0 title-ellipsis ${late ? "has-badge" : ""}">
                        ${task.name}
                    </h5>
                    ${late ? `<span class="badge bg-danger">Atrasada</span>` : ''}
                </div>
                <p class="card-text text-muted desc-ellipsis">${task.description}</p>
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2">
                    <div class="d-flex align-items-center gap-3 text-secondary">
                        <div class="d-flex align-items-center gap-1">
                            <i class='bx bx-time-five fs-5'></i>
                            <small>${task.duration} min</small>
                        </div>
                        <div class="d-flex align-items-center gap-1">
                            <i class='bx bx-calendar fs-5'></i>
                            <small>${task.deadline.split('-').reverse().join('/')}</small>
                        </div>
                    </div>
                    <button class="btn ${classBtn} btn-sm conclude-btn mt-1 mt-sm-0 d-flex align-items-center gap-1">
                        ${iconBtn} <span class="d-none d-sm-inline">${textBtn}</span>
                    </button>
                </div>
            </div>
        </div>
        `;

        allTasks.appendChild(card);
        if (task.completed) {
            completedTasks.appendChild(card.cloneNode(true));
            completedCount++;
        } else {
            currentTasks.appendChild(card.cloneNode(true));
            pendingCount++;
        }
    });

    if (pendingCount === 0) currentTasks.innerHTML = `<p class="text-muted">Nenhuma tarefa pendente.</p>`;
    if (completedCount === 0) completedTasks.innerHTML = `<p class="text-muted">Nenhuma tarefa concluída.</p>`;
    if (tasks.length === 0) allTasks.innerHTML = `<p class="text-muted">Nenhuma tarefa cadastrada.</p>`;
}

// Events
form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('name').value;
    const description = document.getElementById('description').value;
    const duration = parseInt(document.getElementById('duration').value, 10);
    const priority = document.getElementById('priority').value;
    const deadline = document.getElementById('deadline').value;
    const modalTitle = document.getElementById('taskModalLabel');

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [year, month, day] = deadline.split('-').map(Number);
    const deadlineDate = new Date(year, month - 1, day);

    if (deadlineDate < today) {
        showToast('Não é possível cadastrar uma tarefa com prazo anterior à data atual.', 'danger');
        return;
    }

    if (form.dataset.editId) {
        const id = form.dataset.editId;
        const taskOriginal = tasks.find(t => t.id == id);

        await updateTask(id, {
            ...taskOriginal,
            name,
            description,
            duration,
            priority,
            deadline,
            completedAt: taskOriginal.completedAt || null
        });
        delete form.dataset.editId;
        modalTitle.textContent = "Nova Tarefa";
    } else {
        await addTask({
            name,
            description,
            duration,
            priority,
            deadline,
            completed: false,
            createdAt: new Date().toISOString(),
            completedAt: null
        });
    }

    form.reset();
    bootstrap.Modal.getInstance(document.getElementById('taskModal')).hide();
});

orderBySelect.addEventListener('change', () => renderTasks());

main.addEventListener('click', async (e) => {
    const card = e.target.closest('.col');
    if (!card) return;
    const id = card.dataset.id;
    const task = tasks.find(t => t.id == id);

    if (e.target.classList.contains('delete-task')) {
        taskToDeleteId = id;
        confirmDeleteModal.show();
        return;
    }

    if (e.target.classList.contains('edit-task')) {
        document.getElementById('name').value = task.name;
        document.getElementById('description').value = task.description;
        document.getElementById('duration').value = task.duration;
        document.getElementById('priority').value = task.priority;
        document.getElementById('deadline').value = task.deadline;
        form.dataset.editId = id;
        document.getElementById('taskModalLabel').textContent = "Editar Tarefa";
        new bootstrap.Modal(document.getElementById('taskModal')).show();
        return;
    }

    if (e.target.closest('.conclude-btn')) {
        const newConclusion = !task.completed;

        await patchTask(id, {
            completed: newConclusion,
            completedAt: newConclusion ? new Date().toISOString() : null
        });

        await updateGoalsProgress();
        renderTasks();

        saveToastLater(
            newConclusion ? 'Tarefa concluída!' : 'Tarefa reaberta!',
            newConclusion ? 'success' : 'warning'
        );

        return;
    }

    detailsName.textContent = task.name;
    detailsDescription.textContent = task.description;
    detailsDuration.textContent = task.duration;
    detailsPriority.textContent = formatPriority(task.priority);
    detailsDeadline.textContent = task.deadline.split('-').reverse().join('/');
    detailsCreation.textContent = new Date(task.createdAt).toLocaleDateString('pt-BR');
    detailsStatus.textContent = task.completed ? 'Concluída' : 'Pendente';
    detailsTaskModal.show();
});

confirmDeleteBtn.addEventListener('click', async () => {
    if (taskToDeleteId) {
        await deleteTask(taskToDeleteId);
        taskToDeleteId = null;
        confirmDeleteModal.hide();
    }
});

document.getElementById('newTaskBtn').addEventListener('click', () => {
    form.reset();
    delete form.dataset.editId;
    document.getElementById('taskModalLabel').textContent = "Nova Tarefa";
});

// Initialization
fetchTasks();