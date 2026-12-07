// Qisma: track shared expenses and settle them in as few transfers as possible.
const STORAGE_KEY = "qisma.v1";

const els = {
  personForm: document.getElementById("person-form"),
  personName: document.getElementById("person-name"),
  people: document.getElementById("people"),
  peopleEmpty: document.getElementById("people-empty"),
  expenseForm: document.getElementById("expense-form"),
  desc: document.getElementById("expense-desc"),
  amount: document.getElementById("expense-amount"),
  payer: document.getElementById("expense-payer"),
  expensePeople: document.getElementById("expense-people"),
  expenseError: document.getElementById("expense-error"),
  summary: document.getElementById("summary"),
  balances: document.getElementById("balances"),
  settlements: document.getElementById("settlements"),
  historyCard: document.getElementById("history-card"),
  history: document.getElementById("history"),
  reset: document.getElementById("reset")
};

let state = load();
// People ticked in the expense form. Kept outside the DOM so a new name is
// included by default instead of coming in unticked.
let selected = new Set(state.people);

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Array.isArray(parsed.people) && Array.isArray(parsed.expenses)) return parsed;
  } catch (error) {
    /* fall through to a fresh sheet */
  }
  return { people: [], expenses: [] };
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    /* storage blocked: the sheet still works for this visit */
  }
}

const money = (cents) => `EGP ${(cents / 100).toFixed(2)}`;

// Split an amount in piasters so the shares always add back up to the total.
function shares(amountCents, count) {
  const base = Math.floor(amountCents / count);
  const remainder = amountCents - base * count;
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
}

function balances() {
  const net = new Map(state.people.map((name) => [name, 0]));
  state.expenses.forEach((expense) => {
    const cents = Math.round(expense.amount * 100);
    if (!net.has(expense.payer)) return;
    net.set(expense.payer, net.get(expense.payer) + cents);
    const participants = expense.participants.filter((name) => net.has(name));
    if (!participants.length) {
      net.set(expense.payer, net.get(expense.payer) - cents);
      return;
    }
    const parts = shares(cents, participants.length);
    participants.forEach((name, index) => {
      net.set(name, net.get(name) - parts[index]);
    });
  });
  return net;
}

// Greedy settlement: biggest debtor pays biggest creditor until everyone is even.
function settlements(net) {
  const debtors = [];
  const creditors = [];
  net.forEach((value, name) => {
    if (value < -0) debtors.push({ name, amount: -value });
    else if (value > 0) creditors.push({ name, amount: value });
  });
  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const transfers = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const pay = Math.min(debtors[d].amount, creditors[c].amount);
    if (pay > 0) transfers.push({ from: debtors[d].name, to: creditors[c].name, amount: pay });
    debtors[d].amount -= pay;
    creditors[c].amount -= pay;
    if (debtors[d].amount <= 0) d += 1;
    if (creditors[c].amount <= 0) c += 1;
  }
  return transfers;
}

function renderPeople() {
  els.people.innerHTML = "";
  state.people.forEach((name) => {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.append(document.createTextNode(name));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${name}`);
    remove.addEventListener("click", () => {
      const paid = state.expenses.some((expense) => expense.payer === name);
      if (paid) {
        showError(`${name} paid for an expense. Delete that expense first, then remove the name.`);
        return;
      }
      state.expenses = state.expenses
        .map((expense) => ({ ...expense, participants: expense.participants.filter((p) => p !== name) }))
        .filter((expense) => expense.participants.length);
      state.people = state.people.filter((person) => person !== name);
      selected.delete(name);
      save();
      render();
    });
    chip.appendChild(remove);
    els.people.appendChild(chip);
  });
  els.peopleEmpty.hidden = state.people.length >= 2;
}

function renderForm() {
  const previousPayer = els.payer.value;
  els.payer.innerHTML = "";
  state.people.forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    els.payer.appendChild(option);
  });
  if (state.people.includes(previousPayer)) els.payer.value = previousPayer;

  selected = new Set([...selected].filter((name) => state.people.includes(name)));
  if (!selected.size) selected = new Set(state.people);

  els.expensePeople.innerHTML = "";
  state.people.forEach((name) => {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = name;
    box.checked = selected.has(name);
    box.addEventListener("change", () => {
      if (box.checked) selected.add(name);
      else selected.delete(name);
    });
    label.append(box, document.createTextNode(name));
    els.expensePeople.appendChild(label);
  });
}

function renderSummary() {
  const net = balances();
  els.balances.innerHTML = "";
  net.forEach((cents, name) => {
    const row = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = name;
    const value = document.createElement("span");
    if (Math.abs(cents) < 1) {
      value.textContent = "settled";
      value.className = "pos";
    } else if (cents > 0) {
      value.textContent = `gets back ${money(cents)}`;
      value.className = "pos";
    } else {
      value.textContent = `owes ${money(-cents)}`;
      value.className = "neg";
    }
    row.append(label, value);
    els.balances.appendChild(row);
  });

  const transfers = settlements(net);
  els.settlements.innerHTML = "";
  if (!transfers.length) {
    const row = document.createElement("li");
    row.textContent = "Nothing to settle: everyone is even.";
    els.settlements.appendChild(row);
  }
  transfers.forEach((transfer) => {
    const row = document.createElement("li");
    const from = document.createElement("strong");
    from.textContent = transfer.from;
    const to = document.createElement("strong");
    to.textContent = transfer.to;
    row.append(from, document.createTextNode(` pays ${money(transfer.amount)} to `), to);
    els.settlements.appendChild(row);
  });

  els.summary.hidden = !state.expenses.length;
}

function renderHistory() {
  els.history.innerHTML = "";
  const list = [...state.expenses].reverse();
  list.forEach((expense) => {
    const row = document.createElement("li");
    const left = document.createElement("span");
    const title = document.createElement("span");
    title.textContent = `${expense.desc} — ${money(Math.round(expense.amount * 100))}`;
    const meta = document.createElement("span");
    meta.className = "meta";
    meta.textContent = `${expense.payer} paid, split between ${expense.participants.length}`;
    left.append(title, meta);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Delete";
    remove.addEventListener("click", () => {
      state.expenses = state.expenses.filter((item) => item.id !== expense.id);
      save();
      render();
    });

    row.append(left, remove);
    els.history.appendChild(row);
  });
  els.historyCard.hidden = !state.expenses.length;
}

function showError(message) {
  els.expenseError.textContent = message;
  els.expenseError.hidden = false;
}

function render() {
  renderPeople();
  renderForm();
  renderSummary();
  renderHistory();
}

els.personForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = els.personName.value.trim();
  if (!name) return;
  if (state.people.some((person) => person.toLowerCase() === name.toLowerCase())) {
    els.personName.value = "";
    return;
  }
  state.people.push(name);
  selected.add(name);
  save();
  els.personName.value = "";
  els.expenseError.hidden = true;
  render();
});

els.expenseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const desc = els.desc.value.trim();
  const amount = Number(els.amount.value);
  const payer = els.payer.value;
  const participants = state.people.filter((name) => selected.has(name));

  if (!desc || !payer || !participants.length || !(amount > 0)) {
    showError("Add a description, an amount above zero, a payer and at least one person to split between.");
    return;
  }

  state.expenses.push({
    id: `${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
    desc,
    amount,
    payer,
    participants
  });
  save();
  els.expenseError.hidden = true;
  els.expenseForm.reset();
  selected = new Set(state.people);
  renderForm();
  render();
});

els.reset.addEventListener("click", () => {
  if (!state.people.length && !state.expenses.length) return;
  state = { people: [], expenses: [] };
  save();
  els.expenseError.hidden = true;
  render();
});

render();
