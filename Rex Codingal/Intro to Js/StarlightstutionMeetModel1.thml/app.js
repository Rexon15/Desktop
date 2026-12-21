const menuToggle = document.querySelector(".menu-toggle");
const primaryNav = document.querySelector("#primary-nav");
const trialForm = document.querySelector("#trial-form");
const formStatus = document.querySelector("#form-status");

if (menuToggle && primaryNav) {
  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    primaryNav.classList.toggle("is-open", !isOpen);
  });

  primaryNav.addEventListener("click", (event) => {
    if (event.target instanceof HTMLAnchorElement) {
      menuToggle.setAttribute("aria-expanded", "false");
      primaryNav.classList.remove("is-open");
    }
  });
}

if (trialForm && formStatus) {
  const countrySelect = trialForm.querySelector("#country");
  trialForm.querySelectorAll('input[name="countryOption"]').forEach((option) => {
    option.addEventListener("change", () => {
      if (countrySelect) {
        countrySelect.value = option.value;
      }
      trialForm.querySelectorAll(".country-option").forEach((label) => {
        label.classList.toggle("is-selected", label.contains(option) && option.checked);
      });
    });
  });

  trialForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(trialForm);
    const subject = "Free trial request - Starlight Online Tuition";
    const body = [
      `Name: ${formData.get("contactName")}`,
      `Email: ${formData.get("email")}`,
      `Phone: ${formData.get("phone")}`,
      `Country: ${formData.get("country")}`,
      `Referral code: ${formData.get("referralCode") || "Not provided"}`,
      `Student name: ${formData.get("studentName")}`
    ].join("\n");
    const emailLink = document.createElement("a");
    emailLink.href = `mailto:starlightstuition@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    emailLink.textContent = "Open email draft";
    formStatus.replaceChildren(
      emailLink,
      document.createTextNode(" to review and send your trial request. Your trial is not booked until Starlight confirms it.")
    );
  });
}

const tutorBackdrop = document.querySelector("#tutor-backdrop");
const tutorPreview = document.querySelector("#tutor-preview");
const cameraPreview = document.querySelector("#camera-preview");
const startCameraButton = document.querySelector("#start-camera");
const stopCameraButton = document.querySelector("#stop-camera");
const classroomStatus = document.querySelector("#classroom-status");
const lessonBoard = document.querySelector("#lesson-board");
const lessonNotes = document.querySelector("#lesson-notes");
const lessonTimer = document.querySelector("#lesson-timer");
const timerDisplay = document.querySelector("#timer-display");
const studentScreenPanel = document.querySelector("#student-screen-panel");
const chooseScreenButton = document.querySelector("#choose-screen");
const stopScreenShareButton = document.querySelector("#stop-screen-share");
const studentScreenVideo = document.querySelector("#student-screen-video");
const lessonCanvas = document.querySelector("#lesson-canvas");
const clearWhiteboardButton = document.querySelector("#clear-whiteboard");
const penColorButtons = document.querySelectorAll("[data-pen-color]");
const practiceAnswer = document.querySelector("#practice-answer");
const checkAnswerButton = document.querySelector("#check-answer");
const answerFeedback = document.querySelector("#answer-feedback");
const classroomActions = document.querySelectorAll("[data-classroom-action]");

if (tutorBackdrop && tutorPreview && classroomStatus) {
  tutorBackdrop.addEventListener("change", () => {
    const selectedBackdrop = tutorBackdrop.value;
    const backdropName = tutorBackdrop.options[tutorBackdrop.selectedIndex].textContent;
    tutorPreview.dataset.backdrop = selectedBackdrop;
    tutorPreview.setAttribute("aria-label", `Illustrated preview of a participant with a ${backdropName} background`);
    classroomStatus.textContent = `${backdropName} selected. Real background replacement requires a connected video service.`;
  });
}

let timerInterval = null;
let secondsRemaining = 25 * 60;

function updateTimerDisplay() {
  if (!timerDisplay) return;
  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  timerDisplay.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

if (checkAnswerButton && practiceAnswer && answerFeedback) {
  checkAnswerButton.addEventListener("click", () => {
    const rawAnswer = practiceAnswer.value.trim();
    if (!rawAnswer) {
      answerFeedback.textContent = "Enter an answer to check.";
      return;
    }

    answerFeedback.textContent = Number(rawAnswer) === 5
      ? "Correct! Great work."
      : "Not quite—try counting it out.";
  });
}

if (lessonCanvas) {
  const drawingContext = lessonCanvas.getContext("2d");
  if (drawingContext) {
    let activePenColor = "#d9433a";
    let isDrawing = false;
    drawingContext.lineWidth = 5;
    drawingContext.lineCap = "round";
    drawingContext.lineJoin = "round";

    function getCanvasPoint(event) {
      const bounds = lessonCanvas.getBoundingClientRect();
      return {
        x: (event.clientX - bounds.left) * lessonCanvas.width / bounds.width,
        y: (event.clientY - bounds.top) * lessonCanvas.height / bounds.height
      };
    }

    lessonCanvas.addEventListener("pointerdown", (event) => {
      isDrawing = true;
      lessonCanvas.setPointerCapture(event.pointerId);
      const point = getCanvasPoint(event);
      drawingContext.beginPath();
      drawingContext.moveTo(point.x, point.y);
    });

    lessonCanvas.addEventListener("pointermove", (event) => {
      if (!isDrawing) return;
      const point = getCanvasPoint(event);
      drawingContext.strokeStyle = activePenColor;
      drawingContext.lineTo(point.x, point.y);
      drawingContext.stroke();
    });

    function finishDrawing() {
      isDrawing = false;
      drawingContext.closePath();
    }

    lessonCanvas.addEventListener("pointerup", finishDrawing);
    lessonCanvas.addEventListener("pointercancel", finishDrawing);

    penColorButtons.forEach((button) => {
      button.addEventListener("click", () => {
        activePenColor = button.dataset.penColor;
        penColorButtons.forEach((penButton) => {
          const isSelected = penButton === button;
          penButton.classList.toggle("is-selected", isSelected);
          penButton.setAttribute("aria-pressed", String(isSelected));
        });
      });
    });

    if (clearWhiteboardButton) {
      clearWhiteboardButton.addEventListener("click", () => {
        drawingContext.clearRect(0, 0, lessonCanvas.width, lessonCanvas.height);
        if (classroomStatus) classroomStatus.textContent = "Whiteboard cleared in this preview.";
      });
    }
  }
}

let cameraStream = null;
let studentScreenStream = null;

function stopCamera(message) {
  if (cameraStream) {
    const stream = cameraStream;
    cameraStream = null;
    stream.getTracks().forEach((track) => track.stop());
  }

  if (cameraPreview) {
    cameraPreview.srcObject = null;
    cameraPreview.hidden = true;
  }
  if (tutorPreview) {
    tutorPreview.classList.remove("is-camera-active");
    const backdropName = tutorBackdrop && tutorBackdrop.selectedIndex >= 0
      ? tutorBackdrop.options[tutorBackdrop.selectedIndex].textContent
      : "studio";
    tutorPreview.setAttribute("aria-label", `Illustrated preview of a participant with a ${backdropName} background`);
  }
  if (startCameraButton) startCameraButton.hidden = false;
  if (stopCameraButton) stopCameraButton.hidden = true;
  if (classroomStatus && message) classroomStatus.textContent = message;
}

async function startCamera() {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    if (classroomStatus) classroomStatus.textContent = "Camera access needs a secure browser context (HTTPS or localhost).";
    return;
  }

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    cameraPreview.srcObject = cameraStream;
    cameraPreview.hidden = false;
    tutorPreview.classList.add("is-camera-active");
    startCameraButton.hidden = true;
    stopCameraButton.hidden = false;
    tutorPreview.setAttribute("aria-label", "Live camera preview");
    classroomStatus.textContent = "Your camera is active locally.";

    const [videoTrack] = cameraStream.getVideoTracks();
    if (videoTrack) {
      videoTrack.addEventListener("ended", () => {
        stopCamera("Camera stopped.");
      });
    }
  } catch (error) {
    if (error instanceof DOMException) {
      if (error.name === "NotAllowedError") {
        classroomStatus.textContent = "Camera access was blocked. Allow camera access in your browser and try again.";
        return;
      }
      if (error.name === "NotFoundError") {
        classroomStatus.textContent = "No camera was found on this device.";
        return;
      }
      if (error.name === "NotReadableError") {
        classroomStatus.textContent = "The camera is being used by another application.";
        return;
      }
      classroomStatus.textContent = `Unable to start the camera: ${error.message}`;
      return;
    }
    throw error;
  }
}

if (startCameraButton) startCameraButton.addEventListener("click", startCamera);
if (stopCameraButton) {
  stopCameraButton.addEventListener("click", () => {
    stopCamera("Camera stopped.");
  });
}

window.addEventListener("pagehide", () => stopCamera());

function stopStudentScreenShare(message) {
  if (studentScreenStream) {
    const stream = studentScreenStream;
    studentScreenStream = null;
    stream.getTracks().forEach((track) => track.stop());
  }

  if (studentScreenVideo) {
    studentScreenVideo.srcObject = null;
    studentScreenVideo.hidden = true;
  }
  if (chooseScreenButton) chooseScreenButton.hidden = false;
  if (stopScreenShareButton) stopScreenShareButton.hidden = true;
  if (classroomStatus && message) classroomStatus.textContent = message;
}

async function startStudentScreenShare() {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== "function") {
    classroomStatus.textContent = "Screen capture needs a secure browser context. Tutor viewing also requires a connected video service.";
    return;
  }

  try {
    studentScreenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    studentScreenVideo.srcObject = studentScreenStream;
    studentScreenVideo.hidden = false;
    chooseScreenButton.hidden = true;
    stopScreenShareButton.hidden = false;
    classroomStatus.textContent = "Your screen is previewing on this device only. A video service is needed to show it to the tutor.";

    const [screenTrack] = studentScreenStream.getVideoTracks();
    if (screenTrack) {
      screenTrack.addEventListener("ended", () => {
        stopStudentScreenShare("Screen sharing stopped. No screen is being previewed.");
      });
    }
  } catch (error) {
    if (error instanceof DOMException) {
      if (error.name === "NotAllowedError" || error.name === "AbortError") {
        classroomStatus.textContent = "Screen sharing was cancelled or blocked. Nothing is being shared.";
        return;
      }
      classroomStatus.textContent = `Unable to start screen sharing: ${error.message}`;
      return;
    }
    throw error;
  }
}

if (chooseScreenButton) {
  chooseScreenButton.addEventListener("click", startStudentScreenShare);
}

if (stopScreenShareButton) {
  stopScreenShareButton.addEventListener("click", () => {
    stopStudentScreenShare("Student screen sharing stopped.");
  });
}

classroomActions.forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.dataset.classroomAction;

    if (action === "whiteboard" && lessonBoard && classroomStatus) {
      lessonBoard.hidden = !lessonBoard.hidden;
      button.setAttribute("aria-expanded", String(!lessonBoard.hidden));
      classroomStatus.textContent = lessonBoard.hidden ? "Whiteboard hidden in this preview." : "Whiteboard opened in this preview.";
    }

    if (action === "notes" && lessonNotes && classroomStatus) {
      lessonNotes.hidden = !lessonNotes.hidden;
      button.setAttribute("aria-expanded", String(!lessonNotes.hidden));
      classroomStatus.textContent = lessonNotes.hidden ? "Lesson notes closed." : "Lesson notes opened. Saving notes requires a connected classroom.";
    }

    if (action === "timer" && lessonTimer && timerDisplay && classroomStatus) {
      lessonTimer.hidden = false;
      button.setAttribute("aria-expanded", "true");

      if (timerInterval) {
        window.clearInterval(timerInterval);
        timerInterval = null;
        button.setAttribute("aria-pressed", "false");
        button.textContent = "Resume timer";
        classroomStatus.textContent = "Session timer paused.";
      } else {
        if (secondsRemaining === 0) {
          secondsRemaining = 25 * 60;
          updateTimerDisplay();
        }
        button.setAttribute("aria-pressed", "true");
        button.textContent = "Pause timer";
        classroomStatus.textContent = "Session timer running in this preview.";
        timerInterval = window.setInterval(() => {
          secondsRemaining = Math.max(0, secondsRemaining - 1);
          updateTimerDisplay();

          if (secondsRemaining === 0) {
            window.clearInterval(timerInterval);
            timerInterval = null;
            button.setAttribute("aria-pressed", "false");
            button.textContent = "Restart timer";
            classroomStatus.textContent = "Session timer finished.";
          }
        }, 1000);
      }
    }

    if (action === "screen-share" && studentScreenPanel) {
      const isExpanded = button.getAttribute("aria-expanded") === "true";
      studentScreenPanel.hidden = isExpanded;
      button.setAttribute("aria-expanded", String(!isExpanded));

      if (isExpanded) {
        stopStudentScreenShare("Student screen share preview closed.");
      } else {
        classroomStatus.textContent = "Ask the student to choose a tab or screen. Close private windows before sharing.";
      }
    }
  });
});

const currentYear = document.querySelector("#current-year");
if (currentYear) {
  currentYear.textContent = String(new Date().getFullYear());
}

const luminaPanel = document.querySelector("#lumina-panel");
const luminaToggle = document.querySelector("#lumina-toggle");
const luminaClose = document.querySelector("#lumina-close");
const luminaRole = document.querySelector("#lumina-role");
const luminaCurriculum = document.querySelector("#lumina-curriculum");
const luminaMessages = document.querySelector("#lumina-messages");
const luminaSuggestions = document.querySelector("#lumina-suggestions");
const luminaForm = document.querySelector("#lumina-form");
const luminaInput = document.querySelector("#lumina-input");

function setLuminaOpen(isOpen) {
  if (!luminaPanel || !luminaToggle) return;
  luminaPanel.hidden = !isOpen;
  luminaToggle.setAttribute("aria-expanded", String(isOpen));
  if (isOpen && luminaInput) luminaInput.focus();
  if (!isOpen) luminaToggle.focus();
}

if (luminaToggle) {
  luminaToggle.addEventListener("click", () => {
    setLuminaOpen(luminaToggle.getAttribute("aria-expanded") !== "true");
  });
}

if (luminaClose) {
  luminaClose.addEventListener("click", () => setLuminaOpen(false));
}

if (luminaPanel) {
  luminaPanel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setLuminaOpen(false);
  });
}

function addLuminaMessage(text, sender, trialLink) {
  if (!luminaMessages) return;
  const message = document.createElement("p");
  message.className = `lumina-message lumina-${sender}`;
  message.textContent = text;
  luminaMessages.append(message);
  if (trialLink) {
    const link = document.createElement("a");
    link.className = "lumina-trial-link";
    link.href = "#trial";
    link.textContent = "Go to trial booking";
    message.append(document.createElement("br"), link);
  }
  luminaMessages.scrollTop = luminaMessages.scrollHeight;
}

const luminaPrompts = {
  STUDENT: ["Help me with a maths problem", "Explain photosynthesis", "Plan an English paragraph"],
  TUTOR: ["Create practice questions", "Make a lesson starter", "Draft a parent summary"],
  PARENT: ["Explore subjects", "How does tuition work?", "Book a trial lesson"]
};

function updateLuminaSuggestions() {
  if (!luminaRole || !luminaSuggestions) return;
  luminaSuggestions.replaceChildren();
  luminaPrompts[luminaRole.value].forEach((prompt) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = prompt;
    button.addEventListener("click", () => sendLuminaMessage(prompt));
    luminaSuggestions.append(button);
  });
}

function getTutorPractice(subject, curriculum) {
  const curriculumNote = `Illustrative ${curriculum} practice — adjust the level and specification to your learner.`;
  if (subject === "english") {
    return `${curriculumNote}\n\n1. Write a clear topic sentence arguing whether school uniforms should be compulsory.\n2. Add one piece of evidence or an example, then explain how it supports your view.\n3. Improve this sentence by choosing a more precise verb: “The character went into the room.”\n\nMarking focus: a clear argument, relevant evidence, explanation, and deliberate vocabulary.`;
  }
  if (subject === "science") {
    return `${curriculumNote}\n\n1. Explain how a change in light intensity could affect a plant’s rate of photosynthesis.\n2. Describe the path of energy through a simple food chain.\n3. Suggest one variable to control in an experiment comparing insulation materials.\n\nMarking focus: accurate scientific vocabulary, cause and effect, and a valid control variable.`;
  }
  return `${curriculumNote}\n\n1. Solve 5x − 7 = 18. (Answer: x = 5; award credit for adding 7, then dividing by 5.)\n2. Expand and simplify 3(x + 4) − 2x. (Answer: x + 12.)\n3. A £40 item is reduced by 15%. Find its sale price. (Answer: £34; show 15% = £6.)\n\nMarking focus: method, accurate working, and units where appropriate.`;
}

function getLuminaReply(text) {
  const role = luminaRole ? luminaRole.value : "STUDENT";
  const curriculum = luminaCurriculum ? luminaCurriculum.value : "International / not sure";
  const lower = text.toLowerCase();

  if (role === "PARENT") {
    if (/trial|book|contact|available|availability|price|pricing|cost|schedule|when/.test(lower)) {
      return {
        text: "Starlight offers personalised 1-to-1 Maths, English, and Science tuition with tutors who are all Bachelor's-degree-qualified. For current availability, pricing, or to enquire about a trial, please use the Contact and trial form.",
        trialLink: true
      };
    }
    return {
      text: "Starlight supports learners in Maths, English, and Science from Primary through Secondary/GCSE, A-Level, and international equivalents. Lessons are personalised 1-to-1 with tutors who are all Bachelor's-degree-qualified; the programme has supported 25,000+ students and delivered 100,000+ classes across 10+ countries. Tell me the learner’s stage and subject, or use the trial form to ask about a suitable pathway."
    };
  }

  if (role === "TUTOR") {
    if (/summary|parent|transcript|lesson notes|progress update/.test(lower)) {
      return {
        text: `Parent progress summary draft — ${curriculum}\n\nConcepts covered: ${text}\n\nMastered: Add an observed example of what the student can now do.\nAreas to review: Add the specific skill that needs more practice.\nHomework set: Include only work agreed with the student.\n\nPlease verify each detail against your lesson notes before sharing.`
      };
    }
    if (/starter|warm.?up|do now/.test(lower)) {
      return { text: `Lesson starter — ${curriculum}\n\nAsk the learner to write one thing they already know about today’s topic, one question they have, and a confidence rating from 1–5. Use their answers to choose the first worked example. Adapt the prompt to your lesson objective.` };
    }
    if (/practice|question|mark scheme|problem set|quiz/.test(lower)) {
      const subject = /english|writing|grammar|literature/.test(lower) ? "english"
        : /science|biology|chemistry|physics/.test(lower) ? "science"
          : "maths";
      return { text: getTutorPractice(subject, curriculum) };
    }
    return { text: `I can help you prepare Maths, English, or Science practice, a lesson starter, or a parent progress summary. Tell me the subject, learner level, curriculum (${curriculum}), and what you need.` };
  }

  if (/hurt|unsafe|scared|being bullied|bullying|someone is threatening|in danger/.test(lower)) {
    return { text: "I’m sorry you’re dealing with that. Please tell a trusted adult now, such as a parent, carer, teacher, or your Starlight tutor. If someone is in immediate danger, contact your local emergency services with an adult." };
  }
  if (
    /\b(?:do|complete|finish|write|solve|answer)\s+(?:(?:all|the whole|the entire|my|this|the)\s+)?(?:my\s+)?(?:maths?\s+|english\s+|science\s+)?(?:homework|assignment|worksheet|essay|test)\b/.test(lower)
    || /\b(?:give|tell|show)\s+me\s+(?:all\s+|the\s+)?(?:answers?|solutions?)\b|\b(?:answers?|solutions?)\s+only\b/.test(lower)
  ) {
    return {
      text: "I can’t complete your homework or give you a finished submission. I can help you understand it, work through one question at a time, and give hints. Share a question and what you’ve tried, and we’ll take the next step together."
    };
  }
  if (/^(?:please\s+)?(?:help|help me|please help(?: me)?|can you help(?: me)?|i need help)[.!?\s]*$/.test(lower)) {
    return {
      text: "Yes, I can help. Tell me the subject, the question, and what you’ve tried so far; we’ll work through it together."
    };
  }
  if (/math|algebra|equation|fraction|calculate|solve|[0-9]\s*[+\-*/×÷=]/.test(lower)) {
    return { text: `Let’s work it out together, one step at a time (${curriculum}). First, what is the question asking you to find, and what information are you given? Tell me your first step and I’ll give you a hint—rather than the final answer. If it’s still tricky, bring it to your next 1-to-1 Starlight tutor session.` };
  }
  if (/english|essay|paragraph|writing|story|literature|grammar/.test(lower)) {
    return { text: "Let’s shape your English response. First, underline the key instruction in the question. What main idea do you want your reader to understand? Then we can choose evidence and explain how it supports your point. If it’s still tricky, bring it to your next 1-to-1 Starlight tutor session." };
  }
  if (/science|photosynthesis|gravity|force|energy|cell|electric|ecosystem|atom/.test(lower)) {
    const analogy = /photosynth/.test(lower)
      ? "Think of a leaf as a tiny solar-powered kitchen: light provides energy, and the plant uses simple ingredients to make what it needs."
      : /gravity|force|motion/.test(lower)
        ? "Think of a force as a push or pull that can change how something moves—like a gentle push changing a rolling ball’s direction."
        : "Let’s connect the idea to something you can observe in everyday life, then use the science to explain why it happens.";
    return { text: `${analogy}\n\nWhat part of the example matches the topic you’re studying? Tell me your idea and we’ll build the explanation together. If it’s still tricky, bring it to your next 1-to-1 Starlight tutor session.` };
  }
  return { text: "I’m here to help you learn Maths, English, or Science. Share the subject and the question you’re working on, plus what you’ve tried so far. I’ll guide you with hints, not simply give away homework answers. If it’s still tricky, bring it to your next 1-to-1 Starlight tutor session." };
}

function sendLuminaMessage(text) {
  const trimmedText = text.trim();
  if (!trimmedText) return;
  addLuminaMessage(trimmedText, "user");
  const reply = getLuminaReply(trimmedText);
  addLuminaMessage(reply.text, "assistant", reply.trialLink);
  if (luminaInput) luminaInput.value = "";
}

if (luminaRole) {
  luminaRole.addEventListener("change", () => {
    if (luminaMessages) {
      luminaMessages.replaceChildren();
      addLuminaMessage("Role updated. I’ll tailor my guidance to your selected mode. What would you like help with?", "assistant");
    }
    updateLuminaSuggestions();
  });
}

if (luminaForm && luminaInput) {
  luminaForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendLuminaMessage(luminaInput.value);
  });
}

updateLuminaSuggestions();

const pointerSpotlights = document.querySelectorAll(
  ".subject-card, .portfolio-feature, .classroom-preview, .trial-form"
);

if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
  pointerSpotlights.forEach((element) => {
    element.addEventListener("pointermove", (event) => {
      const bounds = element.getBoundingClientRect();
      const x = ((event.clientX - bounds.left) / bounds.width) * 100;
      const y = ((event.clientY - bounds.top) / bounds.height) * 100;
      element.style.setProperty("--pointer-x", `${x}%`);
      element.style.setProperty("--pointer-y", `${y}%`);

      if (element.matches(".subject-card")) {
        element.style.setProperty("--tilt-x", `${(x - 50) / 18}deg`);
        element.style.setProperty("--tilt-y", `${(50 - y) / 18}deg`);
      }
    }, { passive: true });

    element.addEventListener("pointerleave", () => {
      element.style.removeProperty("--pointer-x");
      element.style.removeProperty("--pointer-y");
      element.style.removeProperty("--tilt-x");
      element.style.removeProperty("--tilt-y");
    });
  });
}

const authDialog = document.querySelector("#auth-dialog");
const authForm = document.querySelector("#auth-form");
const authTitle = document.querySelector("#auth-title");
const authDescription = document.querySelector("#auth-description");
const authNameField = document.querySelector("#auth-name-field");
const authName = document.querySelector("#auth-name");
const authPassword = document.querySelector("#auth-password");
const authSubmit = document.querySelector("#auth-submit");
const authSwitchCopy = document.querySelector("#auth-switch-copy");
const authModeButtons = document.querySelectorAll("[data-auth-mode]");

function setAuthMode(mode) {
  const isSignup = mode === "signup";
  if (!authDialog || !authTitle || !authDescription || !authNameField || !authName || !authPassword || !authSubmit || !authSwitchCopy) return;
  authTitle.textContent = isSignup ? "Create your account." : "Welcome back.";
  authDescription.textContent = isSignup
    ? "Create a Starlight account to continue."
    : "Sign in to continue to Starlight Online Tuition.";
  authNameField.hidden = !isSignup;
  authName.required = isSignup;
  authName.autocomplete = isSignup ? "name" : "off";
  authPassword.autocomplete = isSignup ? "new-password" : "current-password";
  authSubmit.textContent = isSignup ? "Create account" : "Sign in";
  authSwitchCopy.replaceChildren(
    document.createTextNode(isSignup ? "Already have an account? " : "New to Starlight? ")
  );
  const switchButton = document.createElement("button");
  switchButton.type = "button";
  switchButton.dataset.authMode = isSignup ? "signin" : "signup";
  switchButton.textContent = isSignup ? "Sign in" : "Create an account";
  switchButton.addEventListener("click", () => setAuthMode(switchButton.dataset.authMode));
  authSwitchCopy.append(switchButton);
  authModeButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.authMode === mode));
  });
}

document.querySelectorAll("[data-auth-open]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!authDialog) return;
    setAuthMode(button.dataset.authOpen);
    if (!authDialog.open) authDialog.showModal();
  });
});

document.querySelectorAll("[data-auth-close]").forEach((button) => {
  button.addEventListener("click", () => {
    if (authDialog && authDialog.open) authDialog.close();
  });
});

authModeButtons.forEach((button) => {
  button.addEventListener("click", () => setAuthMode(button.dataset.authMode));
});

if (authForm) {
  authForm.addEventListener("submit", (event) => {
    event.preventDefault();
  });
}
