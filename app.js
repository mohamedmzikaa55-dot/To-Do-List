"use strict";
/* Todo PWA — vanilla JS, tasks persisted in localStorage */

const STORAGE_KEY = "todo-pwa:tasks:v1";
const THEME_KEY = "todo-pwa:theme";
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

const els = {
  form: document.getElementById("taskForm"),
  title: document.getElementById("taskTitle"),
  notes: document.getElementById("taskNotes"),
  priority: document.getElementById("taskPriority"),
  due: document.getElementById("taskDue"),
  category: document.getElementById("taskCategory"),
  categoryList: document.getElementById("categoryList"),
  list: document.getElementById("taskList"),
  empty: document.getElementById("emptyState"),
  emptyTitle: document.getElementById("emptyTitle"),
  emptyText: document.getElementById("emptyText"),
  listFooter: document.getElementById("listFooter"),
  itemsLeft: document.getElementById("itemsLeft"),
  clearDoneBtn: document.getElementById("clearDoneBtn"),
  search: document.getElementById("searchInput"),
  sort: document.getElementById("sortSelect"),
  tabs: [...document.querySelectorAll(".tab")],
  statTotal: document.getElementById("statTotal"),
  statActive: document.getElementById("statActive"),
  statDone: document.getElementById("statDone"),
  statOverdue: document.getElementById("statOverdue"),
  progressBar: document.getElementById("progressBar"),
  progressText: document.getElementById("progressText"),
  dialog: document.getElementById("editDialog"),
  editForm: document.getElementById("editForm"),
  editId: document.getElementById("editId"),
  editTitle: document.getElementById("editTitle"),
  editNotes: document.getElementById("editNotes"),
  editPriority: document.getElementById("editPriority"),
  editDue: document.getElementById("editDue"),
  editCategory: document.getElementById("editCategory"),
  editCancelBtn: document.getElementById("editCancelBtn"),
  toast: document.getElementById("toast"),
  toastText: document.getElementById("toastText"),
  toastUndoBtn: document.getElementById("toastUndoBtn"),
  themeBtn: document.getElementById("themeBtn"),
  themeIconSun: document.getElementById("themeIconSun"),
  themeIconMoon: document.getElementById("themeIconMoon"),
  installBtn: document.getElementById("installBtn"),
};

/* ---------- State ---------- */
let tasks = loadTasks();
let filter = "all";
let undoSnapshot = null;
let toastTimer = null;
let deferredInstallPrompt = null;

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isValidTask) : [];
  } catch {
    return [];
  }
}
function isValidTask(t) {
  return t && typeof t.id === "string" && typeof t.title === "string";
}
function saveTasks() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); }
  catch { /* storage full/unavailable — app still works in-memory */ }
}

/* ---------- Helpers ---------- */
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
function formatDue(iso) {
  const date = new Date(iso + "T00:00:00");
  if (isNaN(date)) return iso;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
function dueInfo(task) {
  if (!task.due || task.completed) return null;
  const today = todayISO();
  if (task.due < today) return { label: `Overdue · ${formatDue(task.due)}`, cls: "overdue" };
  if (task.due === today) return { label: `Today · ${formatDue(task.due)}`, cls: "today" };
  return { label: `Due ${formatDue(task.due)}`, cls: "" };
}

/* ---------- Rendering ---------- */
function visibleTasks() {
  const q = els.search.value.trim().toLowerCase();
  let result = tasks.filter((t) => {
    if (filter === "active" && t.completed) return false;
    if (filter === "completed" && !t.completed) return false;
    if (q && !`${t.title} ${t.notes || ""} ${t.category || ""}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const by = els.sort.value;
  result = [...result].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    switch (by) {
      case "due": return (a.due || "9999-12-31").localeCompare(b.due || "9999-12-31") || b.createdAt - a.createdAt;
      case "priority": return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || b.createdAt - a.createdAt;
      case "title": return a.title.localeCompare(b.title);
      default: return b.createdAt - a.createdAt;
    }
  });
  return result;
}

function renderTask(task) {
  const li = document.createElement("li");
  li.className = "task" + (task.completed ? " done" : "");
  li.dataset.id = task.id;

  const due = dueInfo(task);
  const notes = task.notes ? `<p class="task-notes">${escapeHtml(task.notes)}</p>` : "";
  const badges = [
    `<span class="badge badge-priority-${escapeHtml(task.priority || "medium")}">${escapeHtml(task.priority || "medium").replace(/^./, (c) => c.toUpperCase())}</span>`,
    task.category ? `<span class="badge">${escapeHtml(task.category)}</span>` : "",
    due ? `<span class="badge badge-due ${due.cls}">${escapeHtml(due.label)}</span>` : "",
  ].join("");

  li.innerHTML = `
    <label class="checkbox">
      <input type="checkbox" data-action="toggle" ${task.completed ? "checked" : ""} aria-label="Mark '${escapeHtml(task.title)}' as ${task.completed ? "active" : "complete"}">
      <span class="box"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span>
    </label>
    <div class="task-body">
      <div class="task-title">${escapeHtml(task.title)}</div>
      ${notes}
      <div class="task-meta">${badges}</div>
    </div>
    <div class="task-actions">
      <button class="icon-btn" data-action="edit" aria-label="Edit task" title="Edit">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
      </button>
      <button class="icon-btn delete" data-action="delete" aria-label="Delete task" title="Delete">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
      </button>
    </div>`;
  return li;
}

function render() {
  const shown = visibleTasks();
  els.list.replaceChildren(...shown.map(renderTask));

  // Stats
  const active = tasks.filter((t) => !t.completed);
  const overdue = active.filter((t) => t.due && t.due < todayISO()).length;
  els.statTotal.textContent = tasks.length;
  els.statActive.textContent = active.length;
  els.statDone.textContent = tasks.length - active.length;
  els.statOverdue.textContent = overdue;
  const pct = tasks.length ? Math.round(((tasks.length - active.length) / tasks.length) * 100) : 0;
  els.progressBar.style.width = pct + "%";
  els.progressText.textContent = `${pct}% done`;

  // Empty state
  const hasQuery = els.search.value.trim().length > 0;
  if (shown.length === 0) {
    els.empty.hidden = false;
    if (hasQuery) { els.emptyTitle.textContent = "No matches"; els.emptyText.textContent = "Try a different search term."; }
    else if (filter === "completed") { els.emptyTitle.textContent = "Nothing completed yet"; els.emptyText.textContent = "Completed tasks will appear here."; }
    else if (filter === "active") { els.emptyTitle.textContent = "All caught up"; els.emptyText.textContent = "You have no active tasks. Nice work."; }
    else { els.emptyTitle.textContent = "No tasks yet"; els.emptyText.textContent = "Add your first task above to get started."; }
  } else {
    els.empty.hidden = true;
  }

  // Footer
  const doneCount = tasks.length - active.length;
  els.listFooter.hidden = tasks.length === 0;
  els.itemsLeft.textContent = `${active.length} item${active.length === 1 ? "" : "s"} left`;
  els.clearDoneBtn.hidden = doneCount === 0;

  // Category suggestions
  const cats = [...new Set(tasks.map((t) => t.category).filter(Boolean))].sort();
  els.categoryList.replaceChildren(...cats.map((c) => {
    const opt = document.createElement("option");
    opt.value = c;
    return opt;
  }));
}

/* ---------- Toast / undo ---------- */
function showToast(message, snapshot) {
  undoSnapshot = snapshot || null;
  els.toastText.textContent = message;
  els.toastUndoBtn.hidden = !snapshot;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 5000);
}
function hideToast() {
  els.toast.hidden = true;
  undoSnapshot = null;
  clearTimeout(toastTimer);
}
els.toastUndoBtn.addEventListener("click", () => {
  if (undoSnapshot) { tasks = undoSnapshot; saveTasks(); render(); }
  hideToast();
});

/* ---------- Actions ---------- */
els.form.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = els.title.value.trim();
  if (!title) { els.title.focus(); return; }
  tasks.unshift({
    id: uid(),
    title,
    notes: els.notes.value.trim(),
    priority: els.priority.value,
    due: els.due.value || "",
    category: els.category.value.trim(),
    completed: false,
    createdAt: Date.now(),
  });
  saveTasks(); render();
  els.form.reset();
  els.priority.value = "medium";
  els.title.focus();
});

// Toggle via "change" (not "click") so the <label> wrapper doesn't double-fire.
els.list.addEventListener("change", (e) => {
  if (e.target.dataset.action !== "toggle") return;
  const task = tasks.find((t) => t.id === e.target.closest(".task")?.dataset.id);
  if (!task) return;
  task.completed = e.target.checked;
  task.completedAt = task.completed ? Date.now() : null;
  saveTasks(); render();
});

els.list.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn || btn.dataset.action === "toggle") return;
  const id = e.target.closest(".task")?.dataset.id;
  const task = tasks.find((t) => t.id === id);
  if (!task) return;

  if (btn.dataset.action === "delete") {
    const snapshot = [...tasks];
    tasks = tasks.filter((t) => t.id !== id);
    saveTasks(); render();
    showToast(`Deleted "${task.title}"`, snapshot);
  } else if (btn.dataset.action === "edit") {
    openEdit(task);
  }
});

els.clearDoneBtn.addEventListener("click", () => {
  if (!tasks.some((t) => t.completed)) return;
  const snapshot = [...tasks];
  tasks = tasks.filter((t) => !t.completed);
  saveTasks(); render();
  showToast("Completed tasks cleared", snapshot);
});

/* ---------- Filter / search / sort ---------- */
els.tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    filter = tab.dataset.filter;
    els.tabs.forEach((t) => {
      const activeTab = t === tab;
      t.classList.toggle("active", activeTab);
      t.setAttribute("aria-selected", String(activeTab));
    });
    render();
  });
});
els.search.addEventListener("input", render);
els.sort.addEventListener("change", render);

/* ---------- Edit dialog ---------- */
function openEdit(task) {
  els.editId.value = task.id;
  els.editTitle.value = task.title;
  els.editNotes.value = task.notes || "";
  els.editPriority.value = task.priority || "medium";
  els.editDue.value = task.due || "";
  els.editCategory.value = task.category || "";
  if (typeof els.dialog.showModal === "function") els.dialog.showModal();
  else els.dialog.setAttribute("open", "");
  els.editTitle.focus();
  els.editTitle.select();
}
els.editCancelBtn.addEventListener("click", () => els.dialog.close());
els.editForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const task = tasks.find((t) => t.id === els.editId.value);
  if (!task) return;
  const title = els.editTitle.value.trim();
  if (!title) { els.editTitle.focus(); return; }
  task.title = title;
  task.notes = els.editNotes.value.trim();
  task.priority = els.editPriority.value;
  task.due = els.editDue.value || "";
  task.category = els.editCategory.value.trim();
  saveTasks(); render();
  els.dialog.close();
  showToast("Task updated");
});
// Close when clicking the backdrop
els.dialog.addEventListener("click", (e) => {
  if (e.target === els.dialog) els.dialog.close();
});

/* ---------- Theme ---------- */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === "dark";
  els.themeIconSun.hidden = dark;
  els.themeIconMoon.hidden = !dark;
  document.querySelector('meta[name="theme-color"]').content = dark ? "#0f1117" : "#4f46e5";
}
function preferredTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
applyTheme(preferredTheme());
els.themeBtn.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
});

/* ---------- Install prompt ---------- */
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  els.installBtn.hidden = false;
});
els.installBtn.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  els.installBtn.hidden = true;
});
window.addEventListener("appinstalled", () => { els.installBtn.hidden = true; });

/* ---------- Service worker ---------- */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Service worker registration failed:", err));
  });
}

render();
