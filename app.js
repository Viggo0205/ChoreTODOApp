const DEFAULT_ROOMMATES = ["Alex", "Jamie"];

const els = {
  roommatesForm: document.querySelector("#roommates-form"),
  roommate1: document.querySelector("#roommate-1"),
  roommate2: document.querySelector("#roommate-2"),

  choreForm: document.querySelector("#chore-form"),
  title: document.querySelector("#chore-title"),
  notes: document.querySelector("#chore-notes"),
  assignee: document.querySelector("#chore-assignee"),
  priority: document.querySelector("#chore-priority"),
  due: document.querySelector("#chore-due"),

  filterStatus: document.querySelector("#filter-status"),
  filterAssignee: document.querySelector("#filter-assignee"),
  filterSearch: document.querySelector("#filter-search"),

  openCount: document.querySelector("#open-count"),
  weekDoneCount: document.querySelector("#week-done-count"),
  completionRate: document.querySelector("#completion-rate"),
  syncStatus: document.querySelector("#sync-status"),

  choreList: document.querySelector("#chore-list"),
  template: document.querySelector("#chore-item-template"),
};

const config = window.SUPABASE_CONFIG || {};
const hasConfig = Boolean(config.SUPABASE_URL && config.SUPABASE_ANON_KEY && config.HOUSEHOLD_ID);
const supabase = hasConfig
  ? window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY)
  : null;
const householdId = config.HOUSEHOLD_ID;

const today = new Date();
const seedDueDate = today.toISOString().split("T")[0];
els.due.value = seedDueDate;
els.due.min = seedDueDate;

const state = {
  roommates: [...DEFAULT_ROOMMATES],
  chores: [],
};

bootstrap();

els.roommatesForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!supabase) {
    setSyncStatus("Add Supabase config first before saving changes.", true);
    return;
  }

  const first = sanitizeName(els.roommate1.value);
  const second = sanitizeName(els.roommate2.value);

  if (!first || !second) {
    return;
  }

  await saveRoommates([first, second]);
});

els.choreForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!supabase) {
    setSyncStatus("Add Supabase config first before saving changes.", true);
    return;
  }

  const title = els.title.value.trim();
  if (!title) {
    return;
  }

  const chore = {
    household_id: householdId,
    title,
    notes: els.notes.value.trim(),
    assignee: els.assignee.value,
    priority: els.priority.value,
    due_date: els.due.value,
    status: "todo",
    completed_at: null,
  };

  const { error } = await supabase.from("chores").insert(chore);
  if (error) {
    setSyncStatus("Could not save chore. Check Supabase setup.", true);
    return;
  }

  els.choreForm.reset();
  els.due.value = seedDueDate;
  await loadChores();
  render();
});

els.filterStatus.addEventListener("change", render);
els.filterAssignee.addEventListener("change", render);
els.filterSearch.addEventListener("input", render);

function persistAndRender() {
  hydrateRoommateInputs();
  refreshAssigneeSelectors();
  render();
}

async function bootstrap() {
  if (!hasConfig) {
    setSyncStatus("Fill config.js with your Supabase values to enable sync.", true);
    persistAndRender();
    return;
  }

  setSyncStatus("Connecting to Supabase...");

  const ready = await ensureHouseholdState();
  if (!ready) {
    persistAndRender();
    return;
  }

  await Promise.all([loadRoommates(), loadChores()]);
  persistAndRender();
  subscribeToUpdates();
  setSyncStatus(`Live sync on household ${householdId}`);
}

async function ensureHouseholdState() {
  const { error } = await supabase.from("household_state").upsert(
    {
      household_id: householdId,
      roommates: DEFAULT_ROOMMATES,
    },
    {
      onConflict: "household_id",
      ignoreDuplicates: true,
    }
  );

  if (error) {
    setSyncStatus("Supabase connection failed. Check config.js and SQL setup.", true);
    return false;
  }

  return true;
}

async function loadRoommates() {
  const { data, error } = await supabase
    .from("household_state")
    .select("roommates")
    .eq("household_id", householdId)
    .single();

  if (error) {
    setSyncStatus("Could not load roommates from Supabase.", true);
    return;
  }

  const cleaned = Array.isArray(data.roommates)
    ? data.roommates.slice(0, 2).map((name) => sanitizeName(String(name))).filter(Boolean)
    : [];

  if (cleaned.length >= 2) {
    state.roommates = cleaned;
  }
}

async function loadChores() {
  const { data, error } = await supabase
    .from("chores")
    .select("id, title, notes, assignee, priority, due_date, status, created_at, completed_at")
    .eq("household_id", householdId)
    .order("created_at", { ascending: false });

  if (error) {
    setSyncStatus("Could not load chores from Supabase.", true);
    return;
  }

  state.chores = data ?? [];
}

async function saveRoommates(nextRoommates) {
  state.roommates = nextRoommates;

  const { error } = await supabase
    .from("household_state")
    .update({ roommates: nextRoommates })
    .eq("household_id", householdId);

  if (error) {
    setSyncStatus("Could not save roommate names.", true);
    return;
  }

  const fixes = state.chores
    .filter((chore) => !nextRoommates.includes(chore.assignee))
    .map((chore) =>
      supabase
        .from("chores")
        .update({ assignee: nextRoommates[0] })
        .eq("id", chore.id)
        .eq("household_id", householdId)
    );

  if (fixes.length) {
    await Promise.all(fixes);
  }

  await Promise.all([loadRoommates(), loadChores()]);
  persistAndRender();
}

function subscribeToUpdates() {
  supabase
    .channel(`household-${householdId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "chores",
        filter: `household_id=eq.${householdId}`,
      },
      async () => {
        await loadChores();
        render();
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "household_state",
        filter: `household_id=eq.${householdId}`,
      },
      async () => {
        await loadRoommates();
        persistAndRender();
      }
    )
    .subscribe();
}

function hydrateRoommateInputs() {
  els.roommate1.value = state.roommates[0] || "Alex";
  els.roommate2.value = state.roommates[1] || "Jamie";
}

function refreshAssigneeSelectors() {
  const existingFilter = els.filterAssignee.value || "all";
  const existingAdd = els.assignee.value || state.roommates[0];

  els.assignee.innerHTML = "";
  state.roommates.forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    els.assignee.appendChild(option);
  });

  els.filterAssignee.innerHTML = "";
  const everyoneOption = document.createElement("option");
  everyoneOption.value = "all";
  everyoneOption.textContent = "Everyone";
  els.filterAssignee.appendChild(everyoneOption);

  state.roommates.forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    els.filterAssignee.appendChild(option);
  });

  els.assignee.value = state.roommates.includes(existingAdd) ? existingAdd : state.roommates[0];
  els.filterAssignee.value =
    existingFilter === "all" || state.roommates.includes(existingFilter) ? existingFilter : "all";
}

function render() {
  const filtered = filterChores(state.chores);

  els.choreList.innerHTML = "";

  if (!filtered.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No chores match your current filter.";
    els.choreList.appendChild(empty);
  } else {
    filtered.forEach((chore) => {
      const node = buildChoreNode(chore);
      els.choreList.appendChild(node);
    });
  }

  renderStats();
}

function filterChores(chores) {
  const statusFilter = els.filterStatus.value;
  const assigneeFilter = els.filterAssignee.value;
  const search = els.filterSearch.value.trim().toLowerCase();

  return chores.filter((chore) => {
    const statusMatch = statusFilter === "all" || chore.status === statusFilter;
    const assigneeMatch = assigneeFilter === "all" || chore.assignee === assigneeFilter;
    const searchMatch =
      search.length === 0 ||
      chore.title.toLowerCase().includes(search) ||
      (chore.notes || "").toLowerCase().includes(search);

    return statusMatch && assigneeMatch && searchMatch;
  });
}

function buildChoreNode(chore) {
  const fragment = els.template.content.cloneNode(true);

  const item = fragment.querySelector(".chore-item");
  const title = fragment.querySelector(".chore-title");
  const notes = fragment.querySelector(".chore-notes");
  const meta = fragment.querySelector(".meta");
  const priority = fragment.querySelector(".priority-pill");
  const statusSelect = fragment.querySelector(".status-select");
  const deleteBtn = fragment.querySelector(".delete-btn");

  title.textContent = chore.title;
  notes.textContent = chore.notes || "No notes";

  const dueText = formatDueDate(chore.due_date);
  meta.textContent = `${chore.assignee} | Due ${dueText}`;

  priority.textContent = chore.priority;
  priority.classList.add(chore.priority);

  statusSelect.value = chore.status;
  statusSelect.addEventListener("change", async () => {
    const nextStatus = statusSelect.value;
    const payload = {
      status: nextStatus,
      completed_at: nextStatus === "done" ? new Date().toISOString() : null,
    };

    const { error } = await supabase
      .from("chores")
      .update(payload)
      .eq("id", chore.id)
      .eq("household_id", householdId);

    if (error) {
      setSyncStatus("Could not update chore status.", true);
      return;
    }

    await loadChores();
    render();
  });

  deleteBtn.addEventListener("click", async () => {
    const { error } = await supabase
      .from("chores")
      .delete()
      .eq("id", chore.id)
      .eq("household_id", householdId);

    if (error) {
      setSyncStatus("Could not delete chore.", true);
      return;
    }

    await loadChores();
    render();
  });

  if (chore.status === "done") {
    item.style.opacity = "0.72";
    title.style.textDecoration = "line-through";
  }

  return fragment;
}

function renderStats() {
  const total = state.chores.length;
  const open = state.chores.filter((chore) => chore.status !== "done").length;
  const done = state.chores.filter((chore) => chore.status === "done").length;
  const weekDone = state.chores.filter(isDoneThisWeek).length;

  els.openCount.textContent = String(open);
  els.weekDoneCount.textContent = String(weekDone);

  const rate = total === 0 ? 0 : Math.round((done / total) * 100);
  els.completionRate.textContent = `${rate}%`;
}

function isDoneThisWeek(chore) {
  if (!chore.completed_at) {
    return false;
  }

  const completedDate = new Date(chore.completed_at);
  const now = new Date();
  const start = new Date(now);
  const day = start.getDay();
  const diff = day === 0 ? 6 : day - 1;
  start.setDate(start.getDate() - diff);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(start.getDate() + 7);

  return completedDate >= start && completedDate < end;
}

function formatDueDate(dateString) {
  if (!dateString) {
    return "No date";
  }

  const date = new Date(`${dateString}T00:00:00`);
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function sanitizeName(name) {
  return name.replace(/\s+/g, " ").trim();
}

function setSyncStatus(message, isError = false) {
  if (!els.syncStatus) {
    return;
  }

  els.syncStatus.textContent = message;
  els.syncStatus.style.background = isError ? "rgba(183, 62, 62, 0.14)" : "rgba(12, 139, 129, 0.12)";
  els.syncStatus.style.color = isError ? "#862f2f" : "#0b625b";
}
