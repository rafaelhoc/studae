document.addEventListener('DOMContentLoaded', async function () {
  const calendarEl = document.getElementById('calendar');
  const tasksURL = "http://localhost:3000";

  // Get the logged-in user
  const currentUserJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
  if (!currentUserJSON) return;
  const currentUser = JSON.parse(currentUserJSON);

  // Fetch only tasks of the logged-in user
  const tasksRes = await fetch(`${tasksURL}/tasks`);
  const tasksData = (await tasksRes.json()).filter(task => task.userId === currentUser.id);

  // Define colors by priority
  function getPriorityColors(task) {
    if (task.completed) {
      return {
        bg: "#6c757d",
        border: "#6c757d"
      };
    }

    switch (task.priority) {
      case "high":
        return { bg: "#dc3545", border: "#dc3545" }; // red
      case "medium":
        return { bg: "#ffc107", border: "#ffc107" }; // yellow
      case "low":
        return { bg: "#198754", border: "#198754" }; // green
      default:
        return { bg: "#0d6efd", border: "#0d6efd" }; // blue
    }
  }

  // Convert tasks into events
  const events = tasksData
    .filter(task => task.deadline)
    .map(task => {
      const colors = getPriorityColors(task);
      return {
        title: `📝 ${task.name}`,
        start: task.deadline,
        backgroundColor: colors.bg,
        borderColor: colors.border,
        extendedProps: {
          description: task.description || "Sem descrição",
          priority: task.priority,
          duration: task.duration,
          completed: task.completed
        }
      };
    });

  // Initialize the calendar
  const calendar = new FullCalendar.Calendar(calendarEl, {
    themeSystem: 'bootstrap5',
    initialView: 'dayGridMonth',
    locale: 'pt-br',
    height: 'auto',
    firstDay: 0, // Sunday
    headerToolbar: {
      left: 'prev,next today',
      center: 'title',
      right: 'dayGridMonth,timeGridWeek,timeGridDay'
    },
    buttonText: {
      today: 'Hoje',
      month: 'Mês',
      week: 'Semana',
      day: 'Dia'
    },
    events: events,

    eventDidMount: function (info) {
      new bootstrap.Tooltip(info.el, {
        title: `📘 ${info.event.extendedProps.description}`,
        placement: "top",
        trigger: "hover",
        container: "body"
      });
    }
  });

  calendar.render();
});