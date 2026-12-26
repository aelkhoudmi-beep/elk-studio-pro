import {
  db,
  auth,
  isFirebaseConfigured,
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "./firebase-config.js";

const configWarning = document.getElementById("configWarning");
const loginSection = document.getElementById("loginSection");
const dashboardSection = document.getElementById("dashboardSection");
const loginForm = document.getElementById("loginForm");
const loginBtn = document.getElementById("loginBtn");
const loginMsg = document.getElementById("loginMsg");
const logoutBtn = document.getElementById("logoutBtn");
const adminStats = document.getElementById("adminStats");
const globalMsg = document.getElementById("globalMsg");
const adminReviewsList = document.getElementById("adminReviewsList");

let unsubscribeReviews = null;

function formatDate(ts) {
  if (!ts || typeof ts.toDate !== "function") return "Adesso";
  try {
    return ts.toDate().toLocaleString("it-IT", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return "";
  }
}

function showGlobalMessage(text, type = "") {
  globalMsg.textContent = text;
  globalMsg.className = type ? `msg ${type}` : "msg";
}

function renderAdminReviews(reviews) {
  adminReviewsList.innerHTML = "";

  if (reviews.length === 0) {
    adminStats.textContent = "0 recensioni presenti.";
    const empty = document.createElement("div");
    empty.className = "box";
    empty.textContent = "Non ci sono ancora recensioni pubblicate.";
    adminReviewsList.appendChild(empty);
    return;
  }

  const sum = reviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
  const avg = (sum / reviews.length).toFixed(1).replace(".", ",");
  adminStats.textContent = `Totale: ${reviews.length} ${reviews.length === 1 ? "recensione" : "recensioni"} • Media: ★ ${avg} / 5`;

  reviews.forEach((rev) => {
    const box = document.createElement("div");
    box.className = "box";

    const head = document.createElement("div");
    head.className = "review-head";

    const stars = document.createElement("span");
    stars.className = "stars";
    const safeRating = Math.min(5, Math.max(1, Math.round(Number(rev.rating) || 5)));
    stars.textContent = "★".repeat(safeRating) + "☆".repeat(5 - safeRating);

    const date = document.createElement("span");
    date.className = "date";
    date.textContent = formatDate(rev.createdAt);

    head.append(stars, date);

    const author = document.createElement("div");
    author.className = "author";
    author.textContent = rev.name;

    const body = document.createElement("p");
    body.className = "review-body";
    body.textContent = `"${rev.message}"`;

    const replyLabel = document.createElement("label");
    replyLabel.textContent = "La tua risposta (visibile sotto la recensione)";

    const replyArea = document.createElement("textarea");
    replyArea.rows = 3;
    replyArea.maxLength = 600;
    replyArea.placeholder = "Scrivi una risposta firmata Qudmi Agency...";
    replyArea.value = rev.reply || "";

    const actions = document.createElement("div");
    actions.className = "actions";

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "btn-gold";
    saveBtn.textContent = rev.reply && rev.reply.trim() ? "Aggiorna risposta" : "Pubblica risposta";

    saveBtn.addEventListener("click", async () => {
      const replyText = replyArea.value.trim();
      if (!replyText) {
        showGlobalMessage("Scrivi il testo della risposta prima di salvare.", "error");
        return;
      }
      saveBtn.disabled = true;
      try {
        await updateDoc(doc(db, "reviews", rev.id), {
          reply: replyText,
          replyAt: serverTimestamp()
        });
        showGlobalMessage("Risposta salvata e pubblicata sul sito.", "success");
      } catch (err) {
        if (err && err.code === "permission-denied") {
          showGlobalMessage("Permesso negato: verifica email autorizzata nelle regole Firestore.", "error");
        } else {
          showGlobalMessage("Errore durante il salvataggio della risposta.", "error");
        }
      } finally {
        saveBtn.disabled = false;
      }
    });

    actions.appendChild(saveBtn);

    if (rev.reply && rev.reply.trim()) {
      const clearReplyBtn = document.createElement("button");
      clearReplyBtn.type = "button";
      clearReplyBtn.className = "btn-outline";
      clearReplyBtn.textContent = "Elimina risposta";
      clearReplyBtn.addEventListener("click", async () => {
        if (!window.confirm("Vuoi rimuovere la tua risposta da questa recensione?")) return;
        clearReplyBtn.disabled = true;
        try {
          await updateDoc(doc(db, "reviews", rev.id), {
            reply: "",
            replyAt: null
          });
          showGlobalMessage("Risposta eliminata.", "success");
        } catch {
          showGlobalMessage("Impossibile eliminare la risposta.", "error");
        } finally {
          clearReplyBtn.disabled = false;
        }
      });
      actions.appendChild(clearReplyBtn);
    }

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn-danger";
    deleteBtn.textContent = "Elimina recensione";
    deleteBtn.addEventListener("click", async () => {
      if (!window.confirm(`Vuoi eliminare definitivamente la recensione di "${rev.name}"?`)) return;
      deleteBtn.disabled = true;
      try {
        await deleteDoc(doc(db, "reviews", rev.id));
        showGlobalMessage("Recensione eliminata definitivamente.", "success");
      } catch (err) {
        if (err && err.code === "permission-denied") {
          showGlobalMessage("Permesso negato: verifica email autorizzata nelle regole Firestore.", "error");
        } else {
          showGlobalMessage("Errore durante l'eliminazione.", "error");
        }
      } finally {
        deleteBtn.disabled = false;
      }
    });
    actions.appendChild(deleteBtn);

    box.append(head, author, body, replyLabel, replyArea, actions);
    adminReviewsList.appendChild(box);
  });
}

function startReviewsListener() {
  if (unsubscribeReviews) unsubscribeReviews();
  const q = query(collection(db, "reviews"), orderBy("createdAt", "desc"));
  unsubscribeReviews = onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data()
      }));
      renderAdminReviews(list);
    },
    () => {
      showGlobalMessage("Errore nel caricamento delle recensioni da Firestore.", "error");
    }
  );
}

if (!isFirebaseConfigured || !auth || !db) {
  configWarning.hidden = false;
} else {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginMsg.textContent = "";
    loginMsg.className = "msg";
    loginBtn.disabled = true;

    const email = document.getElementById("adminEmail").value.trim();
    const password = document.getElementById("adminPassword").value;

    try {
      await signInWithEmailAndPassword(auth, email, password);
      loginForm.reset();
    } catch (err) {
      let text = "Accesso non riuscito. Controlla email e password.";
      if (err && err.code === "auth/too-many-requests") {
        text = "Troppi tentativi falliti. Attendi qualche minuto e riprova.";
      } else if (err && err.code === "auth/network-request-failed") {
        text = "Errore di rete. Controlla la connessione internet.";
      }
      loginMsg.textContent = text;
      loginMsg.className = "msg error";
    } finally {
      loginBtn.disabled = false;
    }
  });

  logoutBtn.addEventListener("click", async () => {
    await signOut(auth);
  });

  onAuthStateChanged(auth, (user) => {
    if (user) {
      loginSection.hidden = true;
      dashboardSection.hidden = false;
      logoutBtn.hidden = false;
      showGlobalMessage("");
      startReviewsListener();
    } else {
      if (unsubscribeReviews) {
        unsubscribeReviews();
        unsubscribeReviews = null;
      }
      dashboardSection.hidden = true;
      logoutBtn.hidden = true;
      loginSection.hidden = false;
      adminReviewsList.innerHTML = "";
    }
  });
}