import {
  db,
  isFirebaseConfigured,
  collection,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp
} from "./firebase-config.js";

const VISIBLE_LIMIT = 3;

const reviewsSummary = document.getElementById("reviewsSummary");
const reviewsList = document.getElementById("reviewsList");
const reviewsToggleWrap = document.getElementById("reviewsToggleWrap");
const reviewsToggleBtn = document.getElementById("reviewsToggleBtn");
const reviewForm = document.getElementById("reviewForm");
const starRating = document.getElementById("starRating");
const ratingValue = document.getElementById("ratingValue");
const ratingText = document.getElementById("ratingText");
const reviewSubmitBtn = document.getElementById("reviewSubmitBtn");
const reviewFeedback = document.getElementById("reviewFeedback");
const reviewerNameInput = document.getElementById("reviewerName");
const reviewMessageInput = document.getElementById("reviewMessage");
const reviewWebsiteInput = document.getElementById("reviewWebsite");

if (reviewForm && reviewsList && starRating) {
  const stars = Array.from(starRating.querySelectorAll(".star"));
  let selectedRating = 0;
  let allReviews = [];
  let showAll = false;

  function highlightStars(val) {
    stars.forEach((star) => {
      star.classList.toggle("active", Number(star.dataset.value) <= val);
    });
  }

  function setRatingLabel(val) {
    if (!ratingText) return;
    if (val === 0) {
      ratingText.textContent = "Seleziona da 1 a 5 stelle";
    } else if (val === 1) {
      ratingText.textContent = "1 stella su 5";
    } else {
      ratingText.textContent = `${val} stelle su 5`;
    }
  }

  function formatDate(ts) {
    if (!ts || typeof ts.toDate !== "function") return "Adesso";
    try {
      return ts.toDate().toLocaleDateString("it-IT", {
        day: "2-digit",
        month: "short",
        year: "numeric"
      });
    } catch {
      return "";
    }
  }

  function renderEmptyState(line1, line2) {
    reviewsList.innerHTML = "";
    const emptyCard = document.createElement("div");
    emptyCard.className = "card show no-reviews";
    const p1 = document.createElement("p");
    p1.textContent = line1;
    const p2 = document.createElement("p");
    p2.textContent = line2;
    emptyCard.append(p1, p2);
    reviewsList.appendChild(emptyCard);
  }

  function renderReviews() {
    if (allReviews.length === 0) {
      if (reviewsSummary) reviewsSummary.hidden = true;
      if (reviewsToggleWrap) reviewsToggleWrap.hidden = true;
      renderEmptyState(
        "Ancora nessuna recensione.",
        "Sei stato un nostro cliente? Lascia la tua opinione qui sotto!"
      );
      return;
    }

    // Calcolo media stelle
    const sum = allReviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
    const avg = (sum / allReviews.length).toFixed(1).replace(".", ",");
    if (reviewsSummary) {
      reviewsSummary.textContent = `★ ${avg} / 5 • ${allReviews.length} ${allReviews.length === 1 ? "recensione" : "recensioni"}`;
      reviewsSummary.hidden = false;
    }

    // Mostra solo le ultime 3 oppure tutte se espanso
    const visible = showAll ? allReviews : allReviews.slice(0, VISIBLE_LIMIT);
    reviewsList.innerHTML = "";

    visible.forEach((rev) => {
      const card = document.createElement("div");
      card.className = "card show review-card";

      const starsEl = document.createElement("div");
      starsEl.className = "review-stars";
      const safeRating = Math.min(5, Math.max(1, Math.round(Number(rev.rating) || 5)));
      starsEl.textContent = "★".repeat(safeRating) + "☆".repeat(5 - safeRating);

      const textEl = document.createElement("p");
      textEl.className = "review-text";
      textEl.textContent = `"${rev.message}"`;

      const metaEl = document.createElement("div");
      metaEl.className = "review-meta";
      const authorEl = document.createElement("strong");
      authorEl.textContent = `- ${rev.name}`;
      const dateEl = document.createElement("span");
      dateEl.textContent = formatDate(rev.createdAt);
      metaEl.append(authorEl, dateEl);

      card.append(starsEl, textEl, metaEl);

      if (rev.reply && rev.reply.trim() !== "") {
        const replyBox = document.createElement("div");
        replyBox.className = "admin-reply";

        const replyLabel = document.createElement("strong");
        replyLabel.textContent = "Risposta di Qudmi Agency";

        const replyText = document.createElement("p");
        replyText.textContent = rev.reply;

        replyBox.append(replyLabel, replyText);
        card.appendChild(replyBox);
      }

      reviewsList.appendChild(card);
    });

    // Pulsante per vedere le altre recensioni
    const remaining = allReviews.length - VISIBLE_LIMIT;
    if (reviewsToggleWrap && reviewsToggleBtn) {
      if (remaining > 0) {
        reviewsToggleWrap.hidden = false;
        reviewsToggleBtn.textContent = showAll
          ? "Mostra solo le ultime 3 recensioni"
          : `Clicca qui per vedere altre recensioni (${remaining})`;
      } else {
        reviewsToggleWrap.hidden = true;
      }
    }
  }

  // Gestione stelle
  stars.forEach((star) => {
    const val = Number(star.dataset.value);
    star.addEventListener("mouseenter", () => highlightStars(val));
    star.addEventListener("click", () => {
      selectedRating = val;
      if (ratingValue) ratingValue.value = String(val);
      highlightStars(val);
      setRatingLabel(val);
    });
  });

  starRating.addEventListener("mouseleave", () => {
    highlightStars(selectedRating);
  });

  if (reviewsToggleBtn) {
    reviewsToggleBtn.addEventListener("click", () => {
      showAll = !showAll;
      renderReviews();
    });
  }

  // Connessione in tempo reale a Firestore
  if (!isFirebaseConfigured || !db) {
    if (reviewSubmitBtn) reviewSubmitBtn.disabled = true;
    renderEmptyState(
      "Ancora nessuna recensione.",
      "La sezione recensioni sarà attiva a breve."
    );
    if (reviewFeedback) {
      reviewFeedback.textContent = "Database recensioni non ancora collegato (completa firebase-config.js).";
      reviewFeedback.className = "review-feedback";
    }
  } else {
    const reviewsQuery = query(
      collection(db, "reviews"),
      orderBy("createdAt", "desc")
    );

    onSnapshot(
      reviewsQuery,
      (snapshot) => {
        allReviews = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data()
        }));
        renderReviews();
      },
      () => {
        renderEmptyState(
          "Impossibile caricare le recensioni al momento.",
          "Riprova tra qualche istante."
        );
      }
    );

    // Invio nuova recensione direttamente sul sito
    reviewForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (reviewFeedback) reviewFeedback.className = "review-feedback";

      // Controllo honeypot anti-bot
      if (reviewWebsiteInput && reviewWebsiteInput.value.trim() !== "") {
        reviewForm.reset();
        return;
      }

      const name = reviewerNameInput.value.trim();
      const message = reviewMessageInput.value.trim();

      if (selectedRating < 1 || selectedRating > 5) {
        reviewFeedback.textContent = "Seleziona da 1 a 5 stelle prima di pubblicare.";
        reviewFeedback.classList.add("error");
        return;
      }

      if (name.length < 2 || name.length > 60) {
        reviewFeedback.textContent = "Inserisci un nome valido (tra 2 e 60 caratteri).";
        reviewFeedback.classList.add("error");
        return;
      }

      if (message.length < 5 || message.length > 600) {
        reviewFeedback.textContent = "Scrivi una recensione tra 5 e 600 caratteri.";
        reviewFeedback.classList.add("error");
        return;
      }

      if (reviewSubmitBtn) reviewSubmitBtn.disabled = true;
      reviewFeedback.textContent = "Pubblicazione in corso...";

      try {
        await addDoc(collection(db, "reviews"), {
          name,
          rating: Math.round(selectedRating),
          message,
          reply: "",
          replyAt: null,
          createdAt: serverTimestamp()
        });

        reviewForm.reset();
        selectedRating = 0;
        if (ratingValue) ratingValue.value = "0";
        highlightStars(0);
        setRatingLabel(0);

        reviewFeedback.textContent = "Grazie! La tua recensione è stata pubblicata.";
        reviewFeedback.classList.add("success");
      } catch {
        reviewFeedback.textContent = "Errore durante la pubblicazione. Riprova tra poco.";
        reviewFeedback.classList.add("error");
      } finally {
        if (reviewSubmitBtn) reviewSubmitBtn.disabled = false;
      }
    });
  }
}