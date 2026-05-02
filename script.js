/* =========================================================
   Bulls & Cows — game logic
   No deps. Persists settings & stats in localStorage.
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_KEY = "bulls-and-cows::v1";

  // ---------- State ----------
  const state = {
    length: 4,
    unique: true,
    secret: "",
    attempts: 0,
    history: [],   // [{ guess, bulls, cows }]
    finished: false,
    stats: {
      games: 0,
      wins: 0,
      best: null,  // best (lowest) attempts to win
    },
  };

  // ---------- DOM ----------
  const $ = (sel) => document.querySelector(sel);
  const el = {
    lengthSeg:    $("#length-seg"),
    uniqueToggle: $("#unique-toggle"),
    newGame:      $("#new-game"),
    status:       $("#status"),
    digitsWrap:   $("#digits"),
    submit:       $("#submit-btn"),
    form:         $("#guess-form"),
    history:      $("#history"),
    historyEmpty: $("#history-empty"),
    giveUp:       $("#give-up"),
    statAttempts: $("#stat-attempts"),
    statBest:     $("#stat-best"),
    statGames:    $("#stat-games"),
    toast:        $("#toast"),
    toastTitle:   $("#toast-title"),
    toastText:    $("#toast-text"),
    toastSecret:  $("#toast-secret"),
    toastAtt:     $("#toast-attempts"),
    toastReplay:  $("#toast-replay"),
    toastClose:   $("#toast-close"),
  };

  // ---------- Persistence ----------
  function loadSaved() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data.length === "number" && data.length >= 3 && data.length <= 7) state.length = data.length;
      if (typeof data.unique === "boolean") state.unique = data.unique;
      if (data.stats && typeof data.stats === "object") {
        state.stats.games = +data.stats.games || 0;
        state.stats.wins  = +data.stats.wins  || 0;
        state.stats.best  = (data.stats.best == null) ? null : +data.stats.best;
      }
    } catch { /* ignore */ }
  }
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        length: state.length,
        unique: state.unique,
        stats: state.stats,
      }));
    } catch { /* ignore */ }
  }

  // ---------- Game core ----------
  function shuffle(arr) {
    // Fisher–Yates with crypto if available
    const a = arr.slice();
    const rnd = (n) => (window.crypto && crypto.getRandomValues
      ? crypto.getRandomValues(new Uint32Array(1))[0] / 0x100000000 * n
      : Math.random() * n);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd(i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function generateSecret(len, unique) {
    if (unique) {
      return shuffle("0123456789".split("")).slice(0, len).join("");
    }
    let s = "";
    for (let i = 0; i < len; i++) s += String(Math.floor(Math.random() * 10));
    return s;
  }

  function evaluate(guess, secret) {
    let bulls = 0, cows = 0;
    const sCount = new Array(10).fill(0);
    const gCount = new Array(10).fill(0);
    for (let i = 0; i < guess.length; i++) {
      if (guess[i] === secret[i]) bulls++;
      else { sCount[+secret[i]]++; gCount[+guess[i]]++; }
    }
    for (let d = 0; d < 10; d++) cows += Math.min(sCount[d], gCount[d]);
    return { bulls, cows };
  }

  // ---------- Render: settings ----------
  function renderSettings() {
    el.lengthSeg.querySelectorAll("button").forEach((b) => {
      const active = +b.dataset.len === state.length;
      b.setAttribute("aria-checked", active ? "true" : "false");
    });
    el.uniqueToggle.checked = state.unique;
  }

  // ---------- Render: stats ----------
  function renderStats() {
    el.statAttempts.textContent = String(state.attempts);
    el.statGames.textContent    = String(state.stats.games);
    el.statBest.textContent     = state.stats.best == null ? "—" : String(state.stats.best);
  }

  // ---------- Render: digits input ----------
  function buildDigits() {
    el.digitsWrap.innerHTML = "";
    for (let i = 0; i < state.length; i++) {
      const input = document.createElement("input");
      input.type = "text";
      input.inputMode = "numeric";
      input.autocomplete = "off";
      input.spellcheck = false;
      input.maxLength = 1;
      input.className = "digit";
      input.setAttribute("aria-label", `Цифра ${i + 1}`);
      input.dataset.idx = String(i);
      el.digitsWrap.appendChild(input);
    }
    bindDigits();
    updateSubmitState();
  }

  function digits() { return Array.from(el.digitsWrap.querySelectorAll(".digit")); }
  function currentGuess() { return digits().map((d) => d.value).join(""); }
  function updateSubmitState() {
    const g = currentGuess();
    el.submit.disabled = state.finished || g.length !== state.length || !/^\d+$/.test(g);
  }

  function bindDigits() {
    const ds = digits();
    ds.forEach((d, i) => {
      d.addEventListener("input", (e) => {
        const v = e.target.value.replace(/\D/g, "").slice(-1);
        e.target.value = v;
        e.target.classList.toggle("filled", v !== "");
        if (v && i < ds.length - 1) ds[i + 1].focus();
        updateSubmitState();
      });
      d.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !d.value && i > 0) {
          ds[i - 1].focus();
          ds[i - 1].value = "";
          ds[i - 1].classList.remove("filled");
          updateSubmitState();
          e.preventDefault();
        }
        if (e.key === "ArrowLeft" && i > 0)  { ds[i - 1].focus(); e.preventDefault(); }
        if (e.key === "ArrowRight" && i < ds.length - 1) { ds[i + 1].focus(); e.preventDefault(); }
        if (e.key === "Enter") { /* handled by form */ }
      });
      d.addEventListener("paste", (e) => {
        const text = (e.clipboardData || window.clipboardData).getData("text");
        if (!text) return;
        e.preventDefault();
        const cleaned = text.replace(/\D/g, "").slice(0, ds.length);
        cleaned.split("").forEach((ch, k) => {
          if (ds[k]) {
            ds[k].value = ch;
            ds[k].classList.add("filled");
          }
        });
        const next = Math.min(cleaned.length, ds.length - 1);
        ds[next] && ds[next].focus();
        updateSubmitState();
      });
      d.addEventListener("focus", () => d.select());
    });
  }

  function clearDigits() {
    digits().forEach((d) => { d.value = ""; d.classList.remove("filled"); });
    digits()[0]?.focus();
    updateSubmitState();
  }

  function shakeDigits() {
    el.digitsWrap.classList.remove("shake");
    void el.digitsWrap.offsetWidth; // restart anim
    el.digitsWrap.classList.add("shake");
    setTimeout(() => el.digitsWrap.classList.remove("shake"), 400);
  }

  // ---------- Render: status ----------
  function setStatus(text, kind = "") {
    el.status.textContent = text;
    el.status.classList.remove("error", "success");
    if (kind) el.status.classList.add(kind);
  }

  // ---------- Render: history ----------
  function renderHistory() {
    el.history.innerHTML = "";
    state.history.forEach((row, i) => {
      const li = document.createElement("li");
      li.className = "row" + (row.bulls === state.length ? " win" : "");

      const idx = document.createElement("span");
      idx.className = "idx";
      idx.textContent = `#${i + 1}`;
      li.appendChild(idx);

      const num = document.createElement("span");
      num.className = "num";
      row.guess.split("").forEach((ch) => {
        const cell = document.createElement("span");
        cell.textContent = ch;
        num.appendChild(cell);
      });
      li.appendChild(num);

      const marks = document.createElement("span");
      marks.className = "marks";
      const bull = document.createElement("span");
      bull.className = "chip chip-bull" + (row.bulls === 0 ? " zero" : "");
      bull.textContent = `${row.bulls} ${plural(row.bulls, "бык", "быка", "быков")}`;
      const cow = document.createElement("span");
      cow.className = "chip chip-cow" + (row.cows === 0 ? " zero" : "");
      cow.textContent = `${row.cows} ${plural(row.cows, "корова", "коровы", "коров")}`;
      marks.append(bull, cow);
      li.appendChild(marks);

      el.history.appendChild(li);
    });

    el.historyEmpty.hidden = state.history.length > 0;
    el.giveUp.hidden = state.history.length === 0 || state.finished;
  }

  function plural(n, one, few, many) {
    const mod10 = n % 10, mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
    return many;
  }

  // ---------- New game ----------
  function newGame() {
    state.secret   = generateSecret(state.length, state.unique);
    state.attempts = 0;
    state.history  = [];
    state.finished = false;

    buildDigits();
    renderHistory();
    renderStats();
    setStatus(`Введите число из ${state.length} ${state.unique ? "уникальных " : ""}${plural(state.length, "цифры", "цифр", "цифр")}.`);
    el.submit.disabled = false;
    digits()[0]?.focus();
    updateSubmitState();
  }

  // ---------- Submit ----------
  function onSubmit(e) {
    e.preventDefault();
    if (state.finished) return;

    const guess = currentGuess();
    if (guess.length !== state.length || !/^\d+$/.test(guess)) {
      setStatus("Заполните все цифры — только 0–9.", "error");
      shakeDigits();
      return;
    }
    if (state.unique && new Set(guess).size !== guess.length) {
      setStatus("В режиме уникальных цифр в догадке тоже не должно быть повторов.", "error");
      shakeDigits();
      return;
    }
    if (state.history.some((r) => r.guess === guess)) {
      setStatus("Это число вы уже пробовали — попробуйте другое.", "error");
      shakeDigits();
      return;
    }

    const { bulls, cows } = evaluate(guess, state.secret);
    state.attempts++;
    state.history.unshift({ guess, bulls, cows });
    renderHistory();
    renderStats();

    if (bulls === state.length) {
      finishWin();
    } else {
      setStatus(`Попытка ${state.attempts}: ${bulls} ${plural(bulls, "бык", "быка", "быков")}, ${cows} ${plural(cows, "корова", "коровы", "коров")}. Продолжайте!`);
      clearDigits();
    }
  }

  function finishWin() {
    state.finished = true;
    state.stats.games++;
    state.stats.wins++;
    state.stats.best = state.stats.best == null ? state.attempts : Math.min(state.stats.best, state.attempts);
    save();
    renderStats();
    setStatus(`Победа за ${state.attempts} ${plural(state.attempts, "попытку", "попытки", "попыток")}!`, "success");
    el.submit.disabled = true;
    el.giveUp.hidden = true;
    showToast({
      title: "Победа!",
      secret: state.secret,
      attempts: state.attempts,
      win: true,
    });
  }

  function giveUp() {
    if (state.finished) return;
    state.finished = true;
    state.stats.games++;
    save();
    renderStats();
    setStatus(`Загадано было ${state.secret}. В следующий раз получится — нажмите «Новая игра».`, "error");
    el.submit.disabled = true;
    el.giveUp.hidden = true;
    showToast({
      title: "Не в этот раз",
      secret: state.secret,
      attempts: state.attempts,
      win: false,
    });
  }

  // ---------- Toast ----------
  function showToast({ title, secret, attempts, win }) {
    el.toastTitle.textContent = title;
    el.toastSecret.textContent = secret;
    el.toastAtt.textContent = String(attempts);
    el.toastText.firstChild.nodeValue = win ? "Загадано " : "Было загадано ";
    el.toast.hidden = false;
    setTimeout(() => el.toastReplay.focus(), 50);
  }
  function hideToast() { el.toast.hidden = true; }

  // ---------- Wire UI ----------
  function bind() {
    el.lengthSeg.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-len]");
      if (!btn) return;
      const len = +btn.dataset.len;
      if (len === state.length) return;
      state.length = len;
      save();
      renderSettings();
      newGame();
    });

    el.uniqueToggle.addEventListener("change", (e) => {
      state.unique = !!e.target.checked;
      save();
      newGame();
    });

    el.newGame.addEventListener("click", newGame);
    el.giveUp.addEventListener("click", giveUp);
    el.form.addEventListener("submit", onSubmit);

    el.toastReplay.addEventListener("click", () => { hideToast(); newGame(); });
    el.toastClose.addEventListener("click", hideToast);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !el.toast.hidden) hideToast();
    });
  }

  // ---------- Init ----------
  loadSaved();
  renderSettings();
  bind();
  newGame();
})();
