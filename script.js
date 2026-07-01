(() => {
  "use strict";

  /* ===== Content banks ===== */
  const WORDS = [
    "the","of","and","a","to","in","is","you","that","it","he","was","for","on","are","as",
    "with","his","they","at","be","this","have","from","or","one","had","by","word","but","not",
    "what","all","were","we","when","your","can","said","there","use","each","which","she","how",
    "their","will","other","about","out","many","then","them","these","so","some","her","would",
    "make","like","him","into","time","has","look","two","more","write","go","see","number","no",
    "way","could","people","my","than","first","water","been","call","who","oil","its","now","find",
    "long","down","day","did","get","come","made","may","part","over","new","sound","take","only",
    "little","work","know","place","year","live","me","back","give","most","very","after","thing",
    "our","just","name","good","sentence","man","think","say","great","where","help","through","much",
    "before","line","right","too","mean","old","any","same","tell","boy","follow","came","want","show"
  ];

  const LINES = [
    "The typewriter hums quietly while the page waits for its first word.",
    "Every carriage return is a small decision to keep going.",
    "Ink fades but the shape of a well-placed sentence stays sharp.",
    "A steady rhythm on the keys matters more than sudden bursts of speed.",
    "Practice turns a stiff hand into one that barely notices the keyboard.",
    "The best drafts are typed quickly and edited slowly, afterward.",
    "A blank page is just a paragraph that has not been written yet.",
    "Accuracy first, speed later, and confidence somewhere in between.",
    "Some habits are built one clumsy sentence at a time.",
    "Good typing feels less like typing and more like thinking out loud.",
    "The margin holds its shape even when the sentence wanders.",
    "Fingers remember what the mind has already decided to say."
  ];

  /* ===== State ===== */
  const state = {
    mode: "words",
    duration: 30,
    text: "",
    chars: [],          // {char, status: 'pending'|'correct'|'incorrect'}
    pos: 0,
    startedAt: null,
    timerId: null,
    timeLeft: 30,
    finished: false,
    totalKeystrokes: 0,
    incorrectKeystrokes: 0
  };

  /* ===== DOM refs ===== */
  const el = {
    textDisplay: document.getElementById("textDisplay"),
    hiddenInput: document.getElementById("hiddenInput"),
    focusHint: document.getElementById("focusHint"),
    paperCard: document.getElementById("paperCard"),
    ribbonFill: document.getElementById("ribbonFill"),
    ribbonMarker: document.getElementById("ribbonMarker"),
    statWpm: document.getElementById("statWpm"),
    statAcc: document.getElementById("statAcc"),
    statTime: document.getElementById("statTime"),
    statErr: document.getElementById("statErr"),
    restartBtn: document.getElementById("restartBtn"),
    bestWpm: document.getElementById("bestWpm"),
    historyDots: document.getElementById("historyDots"),
    timeGroup: document.getElementById("timeGroup"),
    modal: document.getElementById("resultModal"),
    modalTitle: document.getElementById("modalTitle"),
    modalWpm: document.getElementById("modalWpm"),
    modalAcc: document.getElementById("modalAcc"),
    modalTimeVal: document.getElementById("modalTimeVal"),
    modalErr: document.getElementById("modalErr"),
    modalBadge: document.getElementById("modalBadge"),
    modalRestart: document.getElementById("modalRestart"),
    modeBtns: document.querySelectorAll(".mode-btn"),
    timeBtns: document.querySelectorAll(".time-btn")
  };

  /* ===== Text generation ===== */
  function pick(arr, n) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(arr[Math.floor(Math.random() * arr.length)]);
    return out;
  }

  function buildText() {
    if (state.mode === "quotes") {
      return LINES[Math.floor(Math.random() * LINES.length)];
    }
    // words mode: generate a generous batch so a fast typist won't run out
    const count = state.duration <= 30 ? 45 : state.duration <= 60 ? 80 : 140;
    return pick(WORDS, count).join(" ");
  }

  function renderText() {
    state.text = buildText();
    state.chars = state.text.split("").map(c => ({ char: c, status: "pending" }));
    state.pos = 0;
    el.textDisplay.innerHTML = state.chars
      .map((c, i) => `<span class="char${i === 0 ? " current" : ""}" data-i="${i}">${escapeHtml(c.char)}</span>`)
      .join("");
    updateRibbon();
  }

  function escapeHtml(ch) {
    if (ch === " ") return " ";
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
    return map[ch] || ch;
  }

  /* ===== Rendering updates ===== */
  const spans = () => el.textDisplay.querySelectorAll(".char");

  function paintChar(i, status, stamp) {
    const span = spans()[i];
    if (!span) return;
    span.classList.remove("correct", "incorrect", "current");
    if (status) span.classList.add(status);
    if (stamp) {
      span.classList.remove("stamp");
      void span.offsetWidth; // restart animation
      span.classList.add("stamp");
    }
  }

  function setCurrent(i) {
    const list = spans();
    list.forEach(s => s.classList.remove("current"));
    if (list[i]) list[i].classList.add("current");
  }

  function updateRibbon() {
    const pct = state.chars.length ? Math.min(100, (state.pos / state.chars.length) * 100) : 0;
    el.ribbonFill.style.width = pct + "%";
    el.ribbonMarker.style.left = pct + "%";
  }

  /* ===== Timer ===== */
  function startTimerIfNeeded() {
    if (state.startedAt) return;
    state.startedAt = performance.now();
    if (state.mode === "words") {
      state.timeLeft = state.duration;
      el.statTime.textContent = state.timeLeft;
      state.timerId = setInterval(() => {
        state.timeLeft -= 1;
        el.statTime.textContent = Math.max(0, state.timeLeft);
        recomputeLiveStats();
        if (state.timeLeft <= 0) finish();
      }, 1000);
    } else {
      // quotes mode: count up, update live stats each second
      state.timerId = setInterval(() => {
        el.statTime.textContent = elapsedSeconds();
        recomputeLiveStats();
      }, 1000);
    }
  }

  function elapsedSeconds() {
    if (!state.startedAt) return 0;
    return Math.max(1, Math.round((performance.now() - state.startedAt) / 1000));
  }

  function stopTimer() {
    if (state.timerId) clearInterval(state.timerId);
    state.timerId = null;
  }

  /* ===== Stats ===== */
  function recomputeLiveStats() {
    const correctChars = state.chars.slice(0, state.pos).filter(c => c.status === "correct").length;
    const minutes = Math.max(elapsedSeconds() / 60, 1 / 60);
    const wpm = Math.round((correctChars / 5) / minutes);
    const acc = state.totalKeystrokes
      ? Math.round(((state.totalKeystrokes - state.incorrectKeystrokes) / state.totalKeystrokes) * 100)
      : 100;
    el.statWpm.textContent = Math.max(0, wpm);
    el.statAcc.textContent = Math.max(0, acc) + "%";
    el.statErr.textContent = state.incorrectKeystrokes;
    return { wpm: Math.max(0, wpm), acc: Math.max(0, acc) };
  }

  /* ===== Input handling ===== */
  function onKey(e) {
    if (e.key === "Tab") {
      e.preventDefault();
      resetTest();
      return;
    }
    if (state.finished) return;
    if (e.key === "Backspace") {
      e.preventDefault();
      if (state.pos > 0) {
        state.pos -= 1;
        state.chars[state.pos].status = "pending";
        paintChar(state.pos, "pending");
        setCurrent(state.pos);
        updateRibbon();
      }
      return;
    }
    if (e.key.length !== 1) return; // ignore modifiers/arrows/etc
    e.preventDefault();

    startTimerIfNeeded();
    el.focusHint.classList.add("hidden");

    const expected = state.chars[state.pos];
    if (!expected) return;

    state.totalKeystrokes += 1;
    const isCorrect = e.key === expected.char;
    if (!isCorrect) state.incorrectKeystrokes += 1;
    expected.status = isCorrect ? "correct" : "incorrect";
    paintChar(state.pos, expected.status, true);

    state.pos += 1;
    updateRibbon();
    recomputeLiveStats();

    if (state.pos >= state.chars.length) {
      if (state.mode === "quotes") {
        finish();
      } else {
        extendWords();
        setCurrent(state.pos);
      }
    } else {
      setCurrent(state.pos);
    }
  }

  function extendWords() {
    const extra = pick(WORDS, 30).join(" ");
    const startIdx = state.chars.length;
    state.text += " " + extra;
    const newChars = (" " + extra).split("").map(c => ({ char: c, status: "pending" }));
    state.chars = state.chars.concat(newChars);
    const frag = document.createDocumentFragment();
    newChars.forEach((c, i) => {
      const span = document.createElement("span");
      span.className = "char";
      span.dataset.i = startIdx + i;
      span.textContent = c.char;
      frag.appendChild(span);
    });
    el.textDisplay.appendChild(frag);
  }

  /* ===== Finish / results ===== */
  function finish() {
    if (state.finished) return;
    state.finished = true;
    stopTimer();
    el.hiddenInput.blur();

    const { wpm, acc } = recomputeLiveStats();
    const timeTaken = elapsedSeconds();

    el.modalWpm.textContent = wpm;
    el.modalAcc.textContent = acc + "%";
    el.modalTimeVal.textContent = timeTaken + "s";
    el.modalErr.textContent = state.incorrectKeystrokes;

    const best = Number(localStorage.getItem("tm_best_wpm") || 0);
    let badge = "";
    if (wpm > best) {
      localStorage.setItem("tm_best_wpm", String(wpm));
      badge = "New personal best!";
    }
    el.modalBadge.textContent = badge;
    el.bestWpm.textContent = Math.max(best, wpm);

    pushHistory(wpm);
    el.modal.classList.add("show");
  }

  function pushHistory(wpm) {
    const raw = JSON.parse(localStorage.getItem("tm_history") || "[]");
    raw.push(wpm);
    while (raw.length > 8) raw.shift();
    localStorage.setItem("tm_history", JSON.stringify(raw));
    renderHistory(raw);
  }

  function renderHistory(list) {
    el.historyDots.innerHTML = list
      .map(v => {
        const tier = v >= 60 ? "high" : v >= 30 ? "mid" : "low";
        return `<span class="dot" data-tier="${tier}" title="${v} wpm"></span>`;
      })
      .join("");
  }

  /* ===== Reset / mode switching ===== */
  function resetTest() {
    stopTimer();
    state.startedAt = null;
    state.pos = 0;
    state.finished = false;
    state.totalKeystrokes = 0;
    state.incorrectKeystrokes = 0;
    state.timeLeft = state.duration;

    el.statWpm.textContent = "0";
    el.statAcc.textContent = "100%";
    el.statErr.textContent = "0";
    el.statTime.textContent = state.mode === "words" ? state.duration : 0;
    el.modal.classList.remove("show");
    el.focusHint.classList.remove("hidden");

    renderText();
    focusInput();
  }

  function focusInput() {
    el.hiddenInput.focus();
  }

  function setMode(mode) {
    state.mode = mode;
    el.modeBtns.forEach(b => b.classList.toggle("active", b.dataset.mode === mode));
    el.timeGroup.classList.toggle("hidden", mode !== "words");
    resetTest();
  }

  function setDuration(d) {
    state.duration = d;
    el.timeBtns.forEach(b => b.classList.toggle("active", Number(b.dataset.time) === d));
    resetTest();
  }

  /* ===== Wire up events ===== */
  el.modeBtns.forEach(btn => btn.addEventListener("click", () => setMode(btn.dataset.mode)));
  el.timeBtns.forEach(btn => btn.addEventListener("click", () => setDuration(Number(btn.dataset.time))));
  el.restartBtn.addEventListener("click", resetTest);
  el.modalRestart.addEventListener("click", resetTest);
  el.paperCard.addEventListener("click", focusInput);
  document.addEventListener("keydown", onKey);

  // keep the hidden input focused whenever the page regains focus
  window.addEventListener("click", (e) => {
    if (!el.modal.contains(e.target)) focusInput();
  });

  /* ===== Init ===== */
  (function init() {
    const best = Number(localStorage.getItem("tm_best_wpm") || 0);
    el.bestWpm.textContent = best;
    renderHistory(JSON.parse(localStorage.getItem("tm_history") || "[]"));
    resetTest();
  })();
})();