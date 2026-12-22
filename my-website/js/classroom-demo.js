const questions = [
  { prompt: "2 + 3 = ?", answer: 5 },
  { prompt: "7 × 8 = ?", answer: 56 },
  { prompt: "45 ÷ 5 = ?", answer: 9 },
  { prompt: "What is 25% of 80?", answer: 20 },
  { prompt: "12² = ?", answer: 144 }
];

const notesKey = "starlight-classroom-notes-v1";
const timerKey = "starlight-classroom-timer-v1";

export function initializeClassroomDemo() {
  const preview = document.getElementById("tutor-preview");
  const backdrop = document.getElementById("tutor-backdrop");
  const camera = document.getElementById("camera-preview");
  const status = document.getElementById("classroom-status");
  const startCamera = document.getElementById("start-camera");
  const stopCamera = document.getElementById("stop-camera");
  const screenVideo = document.getElementById("student-screen-video");
  const notes = document.getElementById("lesson-notes-input");
  const canvas = document.getElementById("lesson-canvas");
  const context = canvas?.getContext("2d");
  const questionText = document.querySelector(".board-equation");
  const answerInput = document.getElementById("practice-answer");
  const answerFeedback = document.getElementById("answer-feedback");
  const timerDisplay = document.getElementById("timer-display");

  if (!preview) return;

  let cameraStream = null;
  let screenStream = null;
  let questionIndex = 0;
  let penColor = document.querySelector(".pen-color.is-selected")?.dataset.penColor || "#d9433a";
  let drawing = false;
  let remainingSeconds = 25 * 60;
  let timerEndAt = null;
  let timerInterval = null;

  const setStatus = (message) => {
    if (status) status.textContent = message;
  };

  const stopTracks = (stream) => stream?.getTracks().forEach((track) => track.stop());

  backdrop?.addEventListener("change", () => {
    preview.dataset.backdrop = backdrop.value;
    setStatus("Demo backdrop updated. This changes the illustration only; camera background replacement is not active.");
  });

  startCamera?.addEventListener("click", async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("Camera access requires a supported browser and a secure connection.");
      return;
    }
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      camera.srcObject = cameraStream;
      camera.hidden = false;
      preview.classList.add("is-camera-active");
      startCamera.hidden = true;
      if (stopCamera) stopCamera.hidden = false;
      setStatus("Local camera preview is on. Video is not sent to a tutor or recorded in demo mode.");
    } catch (error) {
      setStatus(`Camera unavailable: ${error.message || "permission was denied"}.`);
    }
  });

  stopCamera?.addEventListener("click", () => {
    stopTracks(cameraStream);
    cameraStream = null;
    if (camera) {
      camera.srcObject = null;
      camera.hidden = true;
    }
    preview.classList.remove("is-camera-active");
    stopCamera.hidden = true;
    if (startCamera) startCamera.hidden = false;
    setStatus("Camera preview stopped.");
  });

  document.getElementById("choose-screen")?.addEventListener("click", async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setStatus("Screen sharing is not available in this browser.");
      return;
    }
    try {
      screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenVideo.srcObject = screenStream;
      screenVideo.hidden = false;
      document.getElementById("choose-screen").hidden = true;
      document.getElementById("stop-screen-share").hidden = false;
      screenStream.getVideoTracks()[0]?.addEventListener("ended", stopSharing, { once: true });
      setStatus("Local screen preview started. Only this device can see it in demo mode.");
    } catch (error) {
      setStatus(`Screen sharing unavailable: ${error.message || "permission was denied"}.`);
    }
  });

  function stopSharing() {
    stopTracks(screenStream);
    screenStream = null;
    if (screenVideo) {
      screenVideo.srcObject = null;
      screenVideo.hidden = true;
    }
    const choose = document.getElementById("choose-screen");
    const stop = document.getElementById("stop-screen-share");
    if (choose) choose.hidden = false;
    if (stop) stop.hidden = true;
    setStatus("Screen preview stopped.");
  }

  document.getElementById("stop-screen-share")?.addEventListener("click", stopSharing);

  document.querySelectorAll("[data-classroom-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const panel = document.getElementById(button.getAttribute("aria-controls"));
      if (!panel) return;
      const open = panel.hidden;
      panel.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
    });
  });

  if (notes) {
    try {
      notes.value = localStorage.getItem(notesKey) || "";
    } catch {
      setStatus("Notes can be edited in this demo but this browser blocks local draft storage.");
    }
    notes.addEventListener("input", () => {
      try {
        localStorage.setItem(notesKey, notes.value);
      } catch {
        setStatus("Your browser couldn’t save this draft; keep this page open to avoid losing it.");
      }
    });
  }

  function renderTimer() {
    if (!timerDisplay) return;
    if (timerEndAt) remainingSeconds = Math.max(0, Math.ceil((timerEndAt - Date.now()) / 1000));
    const minutes = Math.floor(remainingSeconds / 60);
    const seconds = remainingSeconds % 60;
    timerDisplay.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    if (remainingSeconds === 0 && timerEndAt) {
      timerEndAt = null;
      window.clearInterval(timerInterval);
      timerInterval = null;
      setStatus("The demo session timer has finished.");
      saveTimer();
      return;
    }
    if (timerEndAt && !timerInterval) timerInterval = window.setInterval(renderTimer, 1000);
  }

  function saveTimer() {
    try {
      localStorage.setItem(timerKey, JSON.stringify({ remainingSeconds, timerEndAt }));
    } catch {
      setStatus("Timer works for this visit, but your browser blocked saving its state.");
    }
  }

  try {
    const savedTimer = JSON.parse(localStorage.getItem(timerKey) || "null");
    if (savedTimer && Number.isFinite(savedTimer.remainingSeconds)) {
      remainingSeconds = Math.max(0, savedTimer.remainingSeconds);
      timerEndAt = Number.isFinite(savedTimer.timerEndAt) ? savedTimer.timerEndAt : null;
    }
  } catch {
    setStatus("The saved timer could not be read; a fresh demo timer is ready.");
  }
  renderTimer();

  document.getElementById("timer-start")?.addEventListener("click", () => {
    if (timerEndAt || remainingSeconds <= 0) return;
    timerEndAt = Date.now() + remainingSeconds * 1000;
    saveTimer();
    renderTimer();
  });
  document.getElementById("timer-pause")?.addEventListener("click", () => {
    if (!timerEndAt) return;
    remainingSeconds = Math.max(0, Math.ceil((timerEndAt - Date.now()) / 1000));
    timerEndAt = null;
    window.clearInterval(timerInterval);
    timerInterval = null;
    saveTimer();
    renderTimer();
  });
  document.getElementById("timer-reset")?.addEventListener("click", () => {
    remainingSeconds = 25 * 60;
    timerEndAt = null;
    window.clearInterval(timerInterval);
    timerInterval = null;
    saveTimer();
    renderTimer();
  });

  function showQuestion() {
    const question = questions[questionIndex % questions.length];
    if (questionText) questionText.textContent = question.prompt;
    if (answerInput) answerInput.value = "";
    if (answerFeedback) answerFeedback.textContent = "";
  }

  document.getElementById("next-question")?.addEventListener("click", () => {
    questionIndex += 1;
    showQuestion();
  });
  document.getElementById("check-answer")?.addEventListener("click", () => {
    const expected = questions[questionIndex % questions.length].answer;
    const submitted = Number(answerInput?.value);
    if (!answerInput?.value.trim()) {
      if (answerFeedback) answerFeedback.textContent = "Enter an answer first.";
      answerInput?.focus();
      return;
    }
    if (answerFeedback) answerFeedback.textContent = submitted === expected
      ? "That’s right—well done!"
      : "Not quite. Try another step, or choose a new question.";
  });

  document.querySelectorAll(".pen-color").forEach((button) => {
    button.addEventListener("click", () => {
      penColor = button.dataset.penColor;
      document.querySelectorAll(".pen-color").forEach((choice) => {
        choice.classList.toggle("is-selected", choice === button);
        choice.setAttribute("aria-pressed", String(choice === button));
      });
    });
  });

  if (canvas && context) {
    const point = (event) => {
      const bounds = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - bounds.left) * canvas.width / bounds.width,
        y: (event.clientY - bounds.top) * canvas.height / bounds.height
      };
    };
    canvas.addEventListener("pointerdown", (event) => {
      drawing = true;
      canvas.setPointerCapture(event.pointerId);
      const location = point(event);
      context.beginPath();
      context.moveTo(location.x, location.y);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!drawing) return;
      const location = point(event);
      context.strokeStyle = penColor;
      context.lineWidth = Math.max(2, canvas.width / 250);
      context.lineCap = "round";
      context.lineTo(location.x, location.y);
      context.stroke();
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((eventName) => {
      canvas.addEventListener(eventName, () => { drawing = false; });
    });
    document.getElementById("clear-whiteboard")?.addEventListener("click", () => {
      context.clearRect(0, 0, canvas.width, canvas.height);
    });
  }

  window.addEventListener("pagehide", () => {
    stopTracks(cameraStream);
    stopTracks(screenStream);
    window.clearInterval(timerInterval);
  }, { once: true });
}
