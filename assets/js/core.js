/* ============================================================
   XUÂN HOÀ WEBSITE — CORE JS (TOÁN 7 · TẬP HAI 3D)
   - Lật trang sách 3D (rotateY) + âm thanh giấy sột soạt Web Audio API
   - Trình phát MP3 HTML5 chuẩn đa nền tảng (tự đổi track theo tab)
   - Lưu tiến độ học tập bằng localStorage (bọc try/catch)
   - Ẩn/hiện lời giải từng bước
   - Trò chơi lật thẻ ghép cặp 3D
   - Mô hình tương tác theo từng chương (VI, VII, VIII, IX, X)
   - Trợ lý Hỏi AI · Xuân Hoà chạy offline theo ngữ cảnh bài học
   ============================================================ */

(function () {
  "use strict";

  const STORAGE_KEY = "xh_toan7_tap2_progress_v1";
  const SFX_KEY = "xh_toan7_tap2_sfx_v1";

  /* ---------------- Safe localStorage ---------------- */
  function loadProgress() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveProgress(data) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      // Bỏ qua khi trình duyệt chặn localStorage
    }
  }

  function loadSfxEnabled() {
    try {
      const raw = window.localStorage.getItem(SFX_KEY);
      return raw === null ? true : raw === "1";
    } catch (e) {
      return true;
    }
  }

  function saveSfxEnabled(val) {
    try {
      window.localStorage.setItem(SFX_KEY, val ? "1" : "0");
    } catch (e) {
      // ignore
    }
  }

  /* ---------------- Âm thanh lật giấy Web Audio API ---------------- */
  let audioCtx = null;
  let sfxEnabled = loadSfxEnabled();

  function playPageFlipSound() {
    if (!sfxEnabled) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === "suspended") audioCtx.resume();

      const duration = 0.22;
      const bufferSize = Math.floor(audioCtx.sampleRate * duration);
      const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        const t = i / bufferSize;
        const env = Math.sin(t * Math.PI) * Math.pow(1 - t, 1.3);
        data[i] = (Math.random() * 2 - 1) * env * 0.22;
      }

      const noise = audioCtx.createBufferSource();
      noise.buffer = buffer;

      const filter = audioCtx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1100, audioCtx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(2400, audioCtx.currentTime + duration);
      filter.Q.value = 1.2;

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.45, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      noise.start();
    } catch (e) {
      // ignore Web Audio failures
    }
  }

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) return "00:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  /* ---------------- Trang chủ: cập nhật tiến độ ---------------- */
  function initHomeProgress() {
    const lessonCards = document.querySelectorAll("[data-home-lesson]");
    if (!lessonCards.length) return;

    const progress = loadProgress();
    const total = lessonCards.length;
    let doneCount = 0;

    lessonCards.forEach((card) => {
      const id = card.getAttribute("data-home-lesson");
      if (progress[id]) {
        doneCount += 1;
        card.classList.add("done");
        const status = card.querySelector(".js-home-status");
        if (status) {
          status.textContent = "✓ Đã hoàn thành";
          status.className = "status-pill done js-home-status";
        }
      }
    });

    const pct = total ? Math.round((doneCount / total) * 100) : 0;
    const countEl = document.getElementById("progressCount");
    const pctEl = document.getElementById("progressPercent");
    const barEl = document.getElementById("progressBarFill");

    if (countEl) countEl.textContent = doneCount + "/" + total + " bài";
    if (pctEl) pctEl.textContent = pct + "%";
    if (barEl) barEl.style.width = pct + "%";
  }

  /* ---------------- Lật tab 3D + Audio MP3 chuẩn ---------------- */
  function initBookAndAudio() {
    const tabs = Array.from(document.querySelectorAll(".pill-tab[data-tab]"));
    const panels = Array.from(document.querySelectorAll(".tab-panel[data-panel]"));
    const shell = document.getElementById("bookShell");
    const audioEl = document.getElementById("lessonAudio");
    const playBtn = document.getElementById("audioPlayBtn");
    const seekEl = document.getElementById("audioSeek");
    const timeEl = document.getElementById("audioTime");
    const trackTitleEl = document.getElementById("audioTrackTitle");
    const trackSubEl = document.getElementById("audioTrackSub");
    const speedBtns = Array.from(document.querySelectorAll(".speed-btn[data-speed]"));
    const sfxBtn = document.getElementById("sfxToggleBtn");
    const prevTabBtn = document.getElementById("prevTabBtn");
    const nextTabBtn = document.getElementById("nextTabBtn");

    let currentIdx = 0;
    let currentRate = 1.0;

    function updateSfxUI() {
      if (!sfxBtn) return;
      sfxBtn.classList.toggle("active", sfxEnabled);
      sfxBtn.textContent = sfxEnabled ? "🔊 Âm lật giấy: BẬT" : "🔇 Âm lật giấy: TẮT";
    }

    if (sfxBtn) {
      updateSfxUI();
      sfxBtn.addEventListener("click", function () {
        sfxEnabled = !sfxEnabled;
        saveSfxEnabled(sfxEnabled);
        updateSfxUI();
        if (sfxEnabled) playPageFlipSound();
      });
    }

    function setPlayButtonState(playing) {
      if (!playBtn) return;
      playBtn.textContent = playing ? "⏸ Tạm dừng" : "▶ Nghe giảng";
    }

    function switchAudioToTab(tabEl, autoPlay) {
      if (!audioEl || !tabEl) return;
      const src = tabEl.getAttribute("data-audio") || "";
      const title = tabEl.getAttribute("data-audio-title") || tabEl.textContent.trim();
      const wasPlaying = !audioEl.paused && !audioEl.ended;

      if (trackTitleEl) trackTitleEl.textContent = title;
      if (trackSubEl) trackSubEl.textContent = "Giọng đọc MP3 · Tiếng Việt";

      if (src && audioEl.getAttribute("data-current-src") !== src) {
        audioEl.setAttribute("data-current-src", src);
        audioEl.src = src;
        audioEl.playbackRate = currentRate;
        audioEl.load();
        if (seekEl) seekEl.value = 0;
        if (timeEl) timeEl.textContent = "00:00 / 00:00";
        if (autoPlay || wasPlaying) {
          audioEl.play().catch(function () {
            setPlayButtonState(false);
          });
        } else {
          setPlayButtonState(false);
        }
      }
    }

    function activateTab(idx, shouldFlipSound, autoPlayAudio) {
      if (!tabs.length || idx < 0 || idx >= tabs.length) return;
      const dir = idx > currentIdx ? "flipping-next" : "flipping-prev";
      currentIdx = idx;

      if (shell && shouldFlipSound) {
        shell.classList.remove("flipping-next", "flipping-prev");
        void shell.offsetWidth;
        shell.classList.add(dir);
        playPageFlipSound();
        window.setTimeout(function () {
          shell.classList.remove("flipping-next", "flipping-prev");
        }, 240);
      }

      const targetId = tabs[idx].getAttribute("data-tab");
      tabs.forEach(function (t, i) {
        t.classList.toggle("active", i === idx);
        t.setAttribute("aria-selected", i === idx ? "true" : "false");
      });
      panels.forEach(function (p) {
        p.classList.toggle("active", p.getAttribute("data-panel") === targetId);
      });

      if (prevTabBtn) prevTabBtn.disabled = idx === 0;
      if (nextTabBtn) nextTabBtn.disabled = idx === tabs.length - 1;

      switchAudioToTab(tabs[idx], Boolean(autoPlayAudio));
    }

    if (tabs.length) {
      tabs.forEach(function (tab, idx) {
        tab.addEventListener("click", function () {
          activateTab(idx, idx !== currentIdx, false);
        });
      });
      activateTab(0, false, false);
    }

    if (prevTabBtn) {
      prevTabBtn.addEventListener("click", function () {
        if (currentIdx > 0) activateTab(currentIdx - 1, true, false);
      });
    }
    if (nextTabBtn) {
      nextTabBtn.addEventListener("click", function () {
        if (currentIdx < tabs.length - 1) activateTab(currentIdx + 1, true, false);
      });
    }

    if (audioEl) {
      if (playBtn) {
        playBtn.addEventListener("click", function () {
          if (audioEl.paused || audioEl.ended) {
            audioEl.playbackRate = currentRate;
            audioEl.play().catch(function () {
              setPlayButtonState(false);
            });
          } else {
            audioEl.pause();
          }
        });
      }

      audioEl.addEventListener("play", function () { setPlayButtonState(true); });
      audioEl.addEventListener("pause", function () { setPlayButtonState(false); });
      audioEl.addEventListener("ended", function () { setPlayButtonState(false); });

      audioEl.addEventListener("loadedmetadata", function () {
        if (timeEl) timeEl.textContent = formatTime(audioEl.currentTime) + " / " + formatTime(audioEl.duration);
      });

      audioEl.addEventListener("timeupdate", function () {
        if (!isFinite(audioEl.duration) || audioEl.duration <= 0) return;
        const pct = (audioEl.currentTime / audioEl.duration) * 100;
        if (seekEl) seekEl.value = pct;
        if (timeEl) timeEl.textContent = formatTime(audioEl.currentTime) + " / " + formatTime(audioEl.duration);
      });

      if (seekEl) {
        seekEl.addEventListener("input", function () {
          if (!isFinite(audioEl.duration) || audioEl.duration <= 0) return;
          audioEl.currentTime = (Number(seekEl.value) / 100) * audioEl.duration;
        });
      }

      speedBtns.forEach(function (btn) {
        btn.addEventListener("click", function () {
          currentRate = Number(btn.getAttribute("data-speed")) || 1.0;
          audioEl.playbackRate = currentRate;
          speedBtns.forEach(function (b) { b.classList.toggle("active", b === btn); });
        });
      });
    }
  }

  /* ---------------- Đánh dấu hoàn thành bài học ---------------- */
  function initCompleteButton() {
    const btn = document.getElementById("markCompleteBtn");
    if (!btn) return;
    const lessonId = document.body.getAttribute("data-lesson-id");
    if (!lessonId) return;

    function render() {
      const progress = loadProgress();
      const isDone = Boolean(progress[lessonId]);
      btn.textContent = isDone ? "✅ Đã hoàn thành bài học (bấm để bỏ đánh dấu)" : "☆ Đánh dấu hoàn thành bài học";
      btn.classList.toggle("mint", isDone);
      btn.classList.toggle("sky", !isDone);
    }

    btn.addEventListener("click", function () {
      const progress = loadProgress();
      progress[lessonId] = !progress[lessonId];
      saveProgress(progress);
      render();
      playPageFlipSound();
    });
    render();
  }

  /* ---------------- Ẩn/hiện lời giải từng bước ---------------- */
  function initSolutionToggles() {
    document.querySelectorAll(".sol-toggle").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const body = btn.nextElementSibling;
        if (!body) return;
        const open = body.classList.toggle("open");
        btn.textContent = open ? "🙈 Ẩn lời giải" : "💡 Xem lời giải từng bước";
      });
    });
  }

  /* ---------------- Câu hỏi gợi mở & giải thích ngay ---------------- */
  function initGuidingQuiz() {
    document.querySelectorAll(".quiz-box").forEach(function (box) {
      const items = Array.from(box.querySelectorAll(".quiz-item"));
      const scoreEl = box.querySelector(".js-quiz-score");
      const solvedCorrect = new Set();

      function updateScore() {
        if (scoreEl) {
          scoreEl.textContent = "Đã hiểu đúng: " + solvedCorrect.size + "/" + items.length + " câu";
        }
      }

      items.forEach(function (item, idx) {
        const opts = Array.from(item.querySelectorAll(".quiz-opt"));
        const exp = item.querySelector(".quiz-explain");
        const correctExplain = item.getAttribute("data-explain") || "";

        opts.forEach(function (btn) {
          btn.addEventListener("click", function () {
            const isRight = btn.getAttribute("data-correct") === "1";
            opts.forEach(function (b) {
              if (!isRight && b === btn) b.classList.add("is-wrong");
              if (isRight) b.classList.remove("is-wrong");
            });
            playPageFlipSound();
            if (isRight) {
              btn.classList.add("is-correct");
              solvedCorrect.add(idx);
              if (exp) {
                exp.className = "quiz-explain show good";
                exp.innerHTML = "✅ <b>Chính xác!</b> " + correctExplain;
              }
            } else {
              if (exp) {
                exp.className = "quiz-explain show";
                exp.innerHTML = "💡 <b>Gợi ý nhẹ (em chọn lại nhé!):</b> " + correctExplain;
              }
            }
            updateScore();
          });
        });
      });
      updateScore();
    });
  }

  /* ---------------- Trò chơi lật thẻ ghép cặp 3D ---------------- */
  function initMemoryGame() {
    const container = document.getElementById("memoryGrid");
    if (!container) return;

    const pairsRaw = window.LESSON_PAIRS || [];
    const statusEl = document.getElementById("memoryStatus");
    const resetBtn = document.getElementById("memoryResetBtn");

    let firstCard = null;
    let lock = false;
    let matchedCount = 0;
    let moves = 0;

    function shuffle(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = a[i];
        a[i] = a[j];
        a[j] = tmp;
      }
      return a;
    }

    function buildBoard() {
      firstCard = null;
      lock = false;
      matchedCount = 0;
      moves = 0;
      if (statusEl) statusEl.textContent = "Đã ghép: 0/" + pairsRaw.length + " cặp · Số lượt: 0";

      const deck = [];
      pairsRaw.forEach(function (pair, idx) {
        deck.push({ pairId: idx, label: pair[0] });
        deck.push({ pairId: idx, label: pair[1] });
      });

      container.innerHTML = "";
      shuffle(deck).forEach(function (item) {
        const card = document.createElement("div");
        card.className = "mem-card";
        card.setAttribute("data-pair", String(item.pairId));
        card.innerHTML =
          '<div class="mem-inner">' +
          '<div class="mem-face mem-front">?</div>' +
          '<div class="mem-face mem-back"></div>' +
          "</div>";
        card.querySelector(".mem-back").textContent = item.label;

        card.addEventListener("click", function () {
          if (lock || card.classList.contains("flipped") || card.classList.contains("matched")) return;
          playPageFlipSound();
          card.classList.add("flipped");

          if (!firstCard) {
            firstCard = card;
            return;
          }

          moves += 1;
          const isMatch = firstCard.getAttribute("data-pair") === card.getAttribute("data-pair");
          if (isMatch) {
            firstCard.classList.add("matched");
            card.classList.add("matched");
            firstCard = null;
            matchedCount += 1;
            if (statusEl) {
              statusEl.textContent =
                matchedCount === pairsRaw.length
                  ? "🎉 Xuất sắc! Bạn đã ghép đủ " + pairsRaw.length + " cặp trong " + moves + " lượt!"
                  : "Đã ghép: " + matchedCount + "/" + pairsRaw.length + " cặp · Số lượt: " + moves;
            }
          } else {
            lock = true;
            const prev = firstCard;
            firstCard = null;
            window.setTimeout(function () {
              prev.classList.remove("flipped");
              card.classList.remove("flipped");
              lock = false;
            }, 720);
            if (statusEl) {
              statusEl.textContent = "Đã ghép: " + matchedCount + "/" + pairsRaw.length + " cặp · Số lượt: " + moves;
            }
          }
        });

        container.appendChild(card);
      });
    }

    if (resetBtn) resetBtn.addEventListener("click", buildBoard);
    if (pairsRaw.length) buildBoard();
  }

  /* ---------------- Mô hình tương tác theo chương ---------------- */
  function initInteractiveLabs() {
    // 1. Chương VI: Kiểm tra tỉ lệ thức & tìm x
    const propCheckBtn = document.getElementById("propCheckBtn");
    if (propCheckBtn) {
      propCheckBtn.addEventListener("click", function () {
        const a = parseFloat(document.getElementById("propA").value);
        const b = parseFloat(document.getElementById("propB").value);
        const c = parseFloat(document.getElementById("propC").value);
        const d = parseFloat(document.getElementById("propD").value);
        const out = document.getElementById("propResult");
        if ([a, b, c, d].some(isNaN) || b === 0 || d === 0) {
          out.className = "lab-result warn";
          out.textContent = "Hãy nhập đủ 4 số hợp lệ và mẫu số b, d phải khác 0.";
          return;
        }
        const ad = +(a * d).toFixed(4);
        const bc = +(b * c).toFixed(4);
        if (Math.abs(ad - bc) < 1e-6) {
          out.className = "lab-result";
          out.textContent = "✓ Lập thành TỈ LỆ THỨC! Vì tích chéo a·d = " + ad + " và b·c = " + bc + " (bằng nhau).";
        } else {
          out.className = "lab-result warn";
          out.textContent = "✗ KHÔNG lập thành tỉ lệ thức. Vì a·d = " + ad + " ≠ b·c = " + bc + ".";
        }
      });
    }

    const findXBtn = document.getElementById("findXBtn");
    if (findXBtn) {
      findXBtn.addEventListener("click", function () {
        const b = parseFloat(document.getElementById("fxB").value);
        const c = parseFloat(document.getElementById("fxC").value);
        const d = parseFloat(document.getElementById("fxD").value);
        const out = document.getElementById("findXResult");
        if ([b, c, d].some(isNaN) || d === 0) {
          out.className = "lab-result warn";
          out.textContent = "Hãy nhập số hợp lệ (d ≠ 0).";
          return;
        }
        const x = +((b * c) / d).toFixed(4);
        out.className = "lab-result";
        out.textContent = "Từ x / " + b + " = " + c + " / " + d + " ⇒ x = (" + b + " · " + c + ") / " + d + " = " + x;
      });
    }

    // 2. Chương VII: Máy tính giá trị đa thức bậc 2: ax² + bx + c
    const polyBtn = document.getElementById("polyCalcBtn");
    if (polyBtn) {
      polyBtn.addEventListener("click", function () {
        const a = parseFloat(document.getElementById("polyA").value);
        const b = parseFloat(document.getElementById("polyB").value);
        const c = parseFloat(document.getElementById("polyC").value);
        const x = parseFloat(document.getElementById("polyX").value);
        const out = document.getElementById("polyResult");
        if ([a, b, c, x].some(isNaN)) {
          out.className = "lab-result warn";
          out.textContent = "Hãy nhập đầy đủ hệ số a, b, c và giá trị x.";
          return;
        }
        const val = +(a * x * x + b * x + c).toFixed(4);
        const isRoot = Math.abs(val) < 1e-6 ? " → x = " + x + " là NGHIỆM của P(x)!" : "";
        out.className = "lab-result";
        out.textContent = "P(" + x + ") = " + a + "·(" + x + ")² + " + b + "·(" + x + ") + " + c + " = " + val + isRoot;
      });
    }

    // 3. Chương VIII: Vòng quay xác suất
    const spinBtn = document.getElementById("spinWheelBtn");
    if (spinBtn) {
      const disc = document.getElementById("wheelDisc");
      const out = document.getElementById("wheelResult");
      const statsEl = document.getElementById("wheelStats");
      let angle = 0;
      const counts = { "Xanh trời": 0, "Vàng nắng": 0, "Xanh mint": 0, "Hồng san hô": 0 };
      let totalSpins = 0;

      spinBtn.addEventListener("click", function () {
        const extra = 720 + Math.floor(Math.random() * 360);
        angle += extra;
        if (disc) disc.style.transform = "rotate(" + angle + "deg)";
        playPageFlipSound();
        const normalized = (360 - (angle % 360)) % 360;
        let color = "Xanh trời";
        if (normalized >= 90 && normalized < 180) color = "Vàng nắng";
        else if (normalized >= 180 && normalized < 270) color = "Xanh mint";
        else if (normalized >= 270) color = "Hồng san hô";
        counts[color] += 1;
        totalSpins += 1;

        window.setTimeout(function () {
          out.className = "lab-result";
          out.textContent = "Kết quả lần quay #" + totalSpins + ": Mũi tên dừng ở ô " + color + " (xác suất lý thuyết = 1/4 = 25%).";
          if (statsEl) {
            statsEl.textContent =
              "Thống kê: Xanh trời (" + counts["Xanh trời"] + ") · Vàng nắng (" + counts["Vàng nắng"] +
              ") · Xanh mint (" + counts["Xanh mint"] + ") · Hồng san hô (" + counts["Hồng san hô"] + ")";
          }
        }, 2400);
      });
    }

    // 4. Chương IX: Kiểm tra bất đẳng thức tam giác
    const triBtn = document.getElementById("triCheckBtn");
    if (triBtn) {
      triBtn.addEventListener("click", function () {
        const a = parseFloat(document.getElementById("triA").value);
        const b = parseFloat(document.getElementById("triB").value);
        const c = parseFloat(document.getElementById("triC").value);
        const out = document.getElementById("triResult");
        if ([a, b, c].some(isNaN) || a <= 0 || b <= 0 || c <= 0) {
          out.className = "lab-result warn";
          out.textContent = "Độ dài 3 cạnh phải là các số dương.";
          return;
        }
        const ok = a + b > c && a + c > b && b + c > a;
        if (ok) {
          out.className = "lab-result";
          let type = "tam giác thường";
          if (a === b && b === c) type = "tam giác đều";
          else if (a === b || b === c || a === c) type = "tam giác cân";
          out.textContent = "✓ Lập thành một " + type + "! (Tổng hai cạnh bất kì luôn lớn hơn cạnh còn lại).";
        } else {
          out.className = "lab-result warn";
          out.textContent = "✗ KHÔNG lập thành tam giác vì vi phạm bất đẳng thức tam giác (có tổng 2 cạnh ≤ cạnh còn lại).";
        }
      });
    }

    // 5. Chương X: Tính diện tích xung quanh & thể tích hình hộp chữ nhật
    const boxBtn = document.getElementById("boxCalcBtn");
    if (boxBtn) {
      boxBtn.addEventListener("click", function () {
        const l = parseFloat(document.getElementById("boxL").value);
        const w = parseFloat(document.getElementById("boxW").value);
        const h = parseFloat(document.getElementById("boxH").value);
        const out = document.getElementById("boxResult");
        if ([l, w, h].some(isNaN) || l <= 0 || w <= 0 || h <= 0) {
          out.className = "lab-result warn";
          out.textContent = "Hãy nhập kích thước chiều dài, rộng, cao là số dương.";
          return;
        }
        const sxq = +(2 * (l + w) * h).toFixed(3);
        const stp = +(sxq + 2 * l * w).toFixed(3);
        const vol = +(l * w * h).toFixed(3);
        out.className = "lab-result";
        out.textContent = "S xung quanh = " + sxq + " (đvdt) · S toàn phần = " + stp + " (đvdt) · Thể tích V = " + vol + " (đvtt).";
      });
    }
  }

  /* ---------------- Trợ lý Hỏi AI · Xuân Hoà (Offline) ---------------- */
  function initOfflineAI() {
    const fab = document.getElementById("aiFab");
    const drawer = document.getElementById("aiDrawer");
    const closeBtn = document.getElementById("aiClose");
    const msgs = document.getElementById("aiMessages");
    const form = document.getElementById("aiForm");
    const input = document.getElementById("aiInput");
    const quickWrap = document.getElementById("aiQuick");

    if (!fab || !drawer) return;

    const lessonTips = window.LESSON_AI_FAQ || [];
    const defaultAnswer =
      "Chào Hưng Phát! Mình là Trợ lý AI · Xuân Hoà chạy offline. Bạn có thể hỏi nhanh về định nghĩa, công thức trọng tâm, mẹo nhớ hoặc bấm các nút gợi ý phía dưới nhé!";

    function addMsg(text, who) {
      if (!msgs) return;
      const div = document.createElement("div");
      div.className = "ai-msg " + who;
      div.textContent = text;
      msgs.appendChild(div);
      msgs.scrollTop = msgs.scrollHeight;
    }

    function answerQuestion(q) {
      const lower = q.toLowerCase();
      for (let i = 0; i < lessonTips.length; i++) {
        const entry = lessonTips[i];
        const hit = entry.keys.some(function (k) { return lower.includes(k.toLowerCase()); });
        if (hit) return entry.ans;
      }
      if (lower.includes("mục lục") || lower.includes("trang chủ")) {
        return "Bạn bấm nút 'Trang chủ' trên thanh trên cùng để quay về Mục lục 3D toàn bộ sách Toán 7 Tập hai nhé!";
      }
      if (lower.includes("audio") || lower.includes("nghe")) {
        return "Thanh phát MP3 nằm ngay trên khung sách: bấm ▶ Nghe giảng, kéo thanh tua hoặc đổi tốc độ 0.85x / 1.0x / 1.15x đều được nhé.";
      }
      return lessonTips.length
        ? lessonTips[0].ans + " (Bạn thử hỏi rõ hơn như: công thức, ví dụ, mẹo nhớ...)"
        : defaultAnswer;
    }

    fab.addEventListener("click", function () {
      drawer.classList.toggle("open");
    });
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        drawer.classList.remove("open");
      });
    }

    if (quickWrap && lessonTips.length) {
      lessonTips.slice(0, 3).forEach(function (tip) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = tip.label;
        btn.addEventListener("click", function () {
          addMsg(tip.label, "user");
          addMsg(tip.ans, "bot");
        });
        quickWrap.appendChild(btn);
      });
    }

    if (form && input) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        const q = input.value.trim();
        if (!q) return;
        addMsg(q, "user");
        input.value = "";
        addMsg(answerQuestion(q), "bot");
      });
    }
  }

  /* ---------------- Khởi chạy ---------------- */
  document.addEventListener("DOMContentLoaded", function () {
    initHomeProgress();
    initBookAndAudio();
    initCompleteButton();
    initSolutionToggles();
    initGuidingQuiz();
    initMemoryGame();
    initInteractiveLabs();
    initOfflineAI();
  });
})();
