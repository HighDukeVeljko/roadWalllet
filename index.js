// index.js
// Road Wallet - Firebase Realtime Database integration (client-side)
// Uses Vite environment variables (import.meta.env.VITE_*) for Firebase config.
// Make sure to add a .env file with the VITE_FIREBASE_* keys described below.

/*
  .env example (place in project root; do NOT commit secrets to a public repo):
  VITE_FIREBASE_API_KEY="your-api-key"
  VITE_FIREBASE_AUTH_DOMAIN="your-project.firebaseapp.com"
  VITE_FIREBASE_PROJECT_ID="your-project-id"
  VITE_FIREBASE_DATABASE_URL="https://your-project-default-rtdb.firebaseio.com"
  VITE_FIREBASE_STORAGE_BUCKET="your-project.appspot.com"
  VITE_FIREBASE_MESSAGING_SENDER_ID="..."
  VITE_FIREBASE_APP_ID="..."
*/

import { initializeApp } from "https://www.gstatic.com/firebasejs/9.20.0/firebase-app.js";
import {
  getDatabase,
  ref,
  push,
  onValue,
  remove
} from "https://www.gstatic.com/firebasejs/9.20.0/firebase-database.js";

// Read Firebase config from Vite env vars exposed to the client.
// These must be defined as VITE_FIREBASE_... in a .env file for Vite to inject them.
// Example keys: VITE_FIREBASE_API_KEY, VITE_FIREBASE_DATABASE_URL, etc.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// Basic validation to help diagnose missing env vars early
if (!firebaseConfig.databaseURL) {
  console.warn(
    "VITE_FIREBASE_DATABASE_URL is not set. Make sure you added VITE_FIREBASE_DATABASE_URL to your .env file."
  );
}

// Initialize Firebase app and database
const app = initializeApp(firebaseConfig);
const database = getDatabase(app);

// References under root "roadWallet"
const rootRef = ref(database, "roadWallet");
const expensesRef = ref(database, "roadWallet/expenses");
const travelersRef = ref(database, "roadWallet/travelers");

// DOM elements
const expenseForm = document.getElementById("expense-form");
const totalExpensesAmountElement = document.getElementById("total-expenses-amount");
const expenseList = document.getElementById("expense-list");
const modal = document.getElementById("travelers-modal");
const openModalButton = document.getElementById("open-modal-button");
const closeButton = document.querySelector(".close-button");
const travelersForm = document.getElementById("travelers-form");
const travelerNameInput = document.getElementById("traveler-name");
const travelersList = document.getElementById("travelers-list");

// Local state mirrors data from Firebase
let expenses = []; // array of { key, category, amount }
let travelers = []; // array of { key, name, amountOwed }

// Modal event listeners
openModalButton.addEventListener("click", () => modal.classList.add("display-modal"));
closeButton.addEventListener("click", () => modal.classList.remove("display-modal"));
window.addEventListener("click", (event) => {
  if (event.target === modal) modal.classList.remove("display-modal");
});

// Form event listeners
expenseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  handleNewExpense();
});

travelersForm.addEventListener("submit", (event) => {
  event.preventDefault();
  handleNewTraveler();
});

/* ---------------------------
   Realtime DB listeners
   ---------------------------
   We listen for changes on both expenses and travelers. Whenever either changes,
   we update local arrays and re-render UI. This ensures the UI stays in sync
   across clients in realtime.
*/
onValue(expensesRef, (snapshot) => {
  const data = snapshot.val() || {};
  // Convert object map to array of { key, ...fields }
  expenses = Object.entries(data).map(([key, value]) => ({
    key,
    category: value.category,
    amount: Number(value.amount)
  }));
  updateDisplays();
});

onValue(travelersRef, (snapshot) => {
  const data = snapshot.val() || {};
  travelers = Object.entries(data).map(([key, value]) => ({
    key,
    name: value.name,
    amountOwed: 0 // will be calculated below
  }));
  updateDisplays();
});

/* ---------------------------
   Create / Add handlers
   --------------------------- */
function handleNewExpense() {
  const categoryEl = document.getElementById("expense-category");
  const amountEl = document.getElementById("expense-amount");
  const category = categoryEl.value;
  const amount = Number(amountEl.value) || 0;

  // Push new expense to Firebase. push() generates a unique key.
  push(expensesRef, { category, amount })
    .then(() => {
      expenseForm.reset();
      // onValue will pick up the change and re-render
    })
    .catch((err) => {
      console.error("Failed to add expense:", err);
      alert("Failed to add expense. See console for details.");
    });
}

function handleNewTraveler() {
  const travelerName = travelerNameInput.value.trim();
  if (!travelerName) return;

  // Push new traveler to Firebase
  push(travelersRef, { name: travelerName })
    .then(() => {
      travelerNameInput.value = "";
      // onValue will pick up the change and re-render
    })
    .catch((err) => {
      console.error("Failed to add traveler:", err);
      alert("Failed to add traveler. See console for details.");
    });
}

/* ---------------------------
   Delete handlers (by key)
   --------------------------- */
function deleteExpenseByKey(key) {
  // remove() the node at roadWallet/expenses/<key>
  const itemRef = ref(database, `roadWallet/expenses/${key}`);
  remove(itemRef).catch((err) => {
    console.error("Failed to delete expense:", err);
    alert("Failed to delete expense. See console for details.");
  });
}

function removeTravelerByKey(key) {
  const itemRef = ref(database, `roadWallet/travelers/${key}`);
  remove(itemRef).catch((err) => {
    console.error("Failed to remove traveler:", err);
    alert("Failed to remove traveler. See console for details.");
  });
}

/* ---------------------------
   UI rendering and helpers
   --------------------------- */
function updateDisplays() {
  calculateAmountOwed();
  updateTotalExpensesAmount();
  updateExpenseList();
  updateTravelersList();
}

function calculateAmountOwed() {
  if (travelers.length === 0) {
    // Reset amounts to zero
    travelers.forEach((t) => (t.amountOwed = 0));
    return;
  }
  const totalExpense = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  // amountPerTraveler as number with 2 decimal places
  const amountPerTraveler = Number((totalExpense / travelers.length).toFixed(2));
  travelers.forEach((traveler) => {
    traveler.amountOwed = amountPerTraveler;
  });
}

function updateTotalExpensesAmount() {
  const totalExpense = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  totalExpensesAmountElement.textContent = "$" + totalExpense.toFixed(2);
}

function updateExpenseList() {
  expenseList.innerHTML = "";
  // expenses is already an array of { key, category, amount }
  expenses.forEach((expense) => {
    addExpenseToList(expense);
  });
}

function addExpenseToList(expense) {
  const expenseItem = document.createElement("li");
  expenseItem.textContent = `${expense.category}: $${Number(expense.amount).toFixed(2)}`;
  const deleteButton = createDeleteButton(() => deleteExpenseByKey(expense.key));
  expenseItem.appendChild(deleteButton);
  expenseList.appendChild(expenseItem);
}

function updateTravelersList() {
  travelersList.innerHTML = "";
  travelers.forEach((traveler) => {
    addTravelerToList(traveler);
  });
}

function addTravelerToList(traveler) {
  const travelerItem = document.createElement("div");
  travelerItem.classList.add("traveler-item");
  travelerItem.textContent = `${traveler.name}: $${Number(traveler.amountOwed).toFixed(2)}`;
  const removeButton = createDeleteButton(() => removeTravelerByKey(traveler.key));
  travelerItem.appendChild(removeButton);
  travelersList.appendChild(travelerItem);
}

/* Helper to create a delete button with an action callback */
function createDeleteButton(onClick) {
  const button = document.createElement("button");
  button.innerHTML = "<i class='fas fa-trash-alt'></i>";
  button.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
  button.classList.add("delete-button");
  return button;
}