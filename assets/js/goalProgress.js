export async function updateGoalsProgress() {
  try {
    // Usuário logado
    const currentUserJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
    if (!currentUserJSON) return;
    const currentUser = JSON.parse(currentUserJSON);

    // Goals do usuário
    const goalsRes = await fetch('http://localhost:3000/goals');
    const allGoals = await goalsRes.json();
    const goals = allGoals.filter(g => g.userId === currentUser.id);

    // Tasks do usuário
    const tasksRes = await fetch('http://localhost:3000/tasks');
    const allTasks = await tasksRes.json();
    const tasks = allTasks.filter(t => t.userId === currentUser.id);

    // Pomodoros do usuário
    const pomRes = await fetch('http://localhost:3000/pomodoros');
    const allPomodoros = await pomRes.json();
    const pomodoros = allPomodoros.filter(p => p.userId === currentUser.id);

    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];

    // Início/fim do dia
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const endOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

    // Início/fim da semana (domingo–sábado)
    const dayOfWeek = today.getDay(); // 0 = domingo
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - dayOfWeek);
    startOfWeek.setHours(0, 0, 0, 0);

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);

    // Helper: pegar data do pomodoro (start ou end)
    function getPomodoroDate(p) {
      if (p.startTime) return new Date(p.startTime);
      if (p.endTime) return new Date(p.endTime);
      return null;
    }

    for (const goal of goals) {
      // ========= METAS DE TAREFAS =========
      if (goal.category === 'tasks') {
        let relevantTasks;

        if (goal.type === 'daily') {
          relevantTasks = tasks.filter(t =>
            t.completedAt &&
            t.completedAt.split('T')[0] === todayStr
          );
        } else if (goal.type === 'weekly') {
          relevantTasks = tasks.filter(t => {
            if (!t.completedAt) return false;
            const completed = new Date(t.completedAt);
            return completed >= startOfWeek && completed <= endOfWeek;
          });
        } else {
          relevantTasks = [];
        }

        const completedCount = relevantTasks.filter(t => t.completed).length;

        let newProgress;
        if (goal.target === -1) {
          newProgress = completedCount;
        } else {
          newProgress = Math.min(completedCount, goal.target);
        }

        await fetch(`http://localhost:3000/goals/${goal.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ progress: newProgress })
        });

        continue;
      }

      // ========= METAS DE POMODORO (MINUTOS) =========
      if (goal.category === 'pomodoro') {
        // só foco
        let relevantPomodoros = pomodoros.filter(p => p.type === 'focus');

        if (goal.type === 'daily') {
          relevantPomodoros = relevantPomodoros.filter(p => {
            const d = getPomodoroDate(p);
            return d && d >= startOfToday && d < endOfToday;
          });
        } else if (goal.type === 'weekly') {
          relevantPomodoros = relevantPomodoros.filter(p => {
            const d = getPomodoroDate(p);
            return d && d >= startOfWeek && d <= endOfWeek;
          });
        } else {
          relevantPomodoros = [];
        }

        let totalSeconds = 0;
        for (const p of relevantPomodoros) {
          let dur = p.duration;
          if ((!dur || dur <= 0) && p.startTime && p.endTime) {
            dur = (new Date(p.endTime) - new Date(p.startTime)) / 1000;
          }
          if (!dur || dur <= 0) continue;
          totalSeconds += dur;
        }

        const totalMinutes = Math.floor(totalSeconds / 60);

        let newProgress;
        if (goal.target === -1) {
          newProgress = totalMinutes;
        } else {
          newProgress = Math.min(totalMinutes, goal.target);
        }

        await fetch(`http://localhost:3000/goals/${goal.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ progress: newProgress })
        });

        continue;
      }

      // ========= METAS DE POMODORO (SESSÕES) =========
      if (goal.category === 'pomodoro-sessions') {
        let relevantPomodoros = pomodoros.filter(p => p.type === 'focus');

        if (goal.type === 'daily') {
          relevantPomodoros = relevantPomodoros.filter(p => {
            const d = getPomodoroDate(p);
            return d && d >= startOfToday && d < endOfToday;
          });
        } else if (goal.type === 'weekly') {
          relevantPomodoros = relevantPomodoros.filter(p => {
            const d = getPomodoroDate(p);
            return d && d >= startOfWeek && d <= endOfWeek;
          });
        } else {
          relevantPomodoros = [];
        }

        const sessionsCount = relevantPomodoros.length;

        let newProgress;
        if (goal.target === -1) {
          newProgress = sessionsCount;
        } else {
          newProgress = Math.min(sessionsCount, goal.target);
        }

        await fetch(`http://localhost:3000/goals/${goal.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ progress: newProgress })
        });

        continue;
      }

      // Outras categorias são ignoradas
    }
  } catch (error) {
    console.error('Erro ao atualizar progresso das metas:', error);
  }
}
if (typeof window !== 'undefined') {
  window.updateGoalsProgress = updateGoalsProgress;
}