import { SUPABASE_FUNCTIONS_URL, supabaseHeaders } from "./config.js";

function calculate(prompt) {
  const expression = prompt
    .replace(/^(?:what is|calculate|solve|evaluate)\s+/i, "")
    .replace(/[×x]/gi, "*")
    .replace(/[÷]/g, "/")
    .replace(/[−–]/g, "-")
    .replace(/[?=]$/, "")
    .trim();
  const compact = expression.replace(/\s+/g, "");
  const tokens = compact.match(/\d+(?:\.\d+)?|[()+\-*/]/g);
  if (!tokens || tokens.join("") !== compact || !/[+\-*/]/.test(compact)) return null;

  let position = 0;
  function primary() {
    const token = tokens[position];
    if (token === "+" || token === "-") {
      position += 1;
      const value = primary();
      return value === null ? null : token === "-" ? -value : value;
    }
    if (token === "(") {
      position += 1;
      const value = expressionValue();
      if (tokens[position] !== ")") return null;
      position += 1;
      return value;
    }
    if (!token || !/^\d/.test(token)) return null;
    position += 1;
    return Number(token);
  }
  function term() {
    let value = primary();
    while (value !== null && (tokens[position] === "*" || tokens[position] === "/")) {
      const operator = tokens[position++];
      const next = primary();
      if (next === null || (operator === "/" && next === 0)) return null;
      value = operator === "*" ? value * next : value / next;
    }
    return value;
  }
  function expressionValue() {
    let value = term();
    while (value !== null && (tokens[position] === "+" || tokens[position] === "-")) {
      const operator = tokens[position++];
      const next = term();
      if (next === null) return null;
      value = operator === "+" ? value + next : value - next;
    }
    return value;
  }
  const result = expressionValue();
  return position === tokens.length && Number.isFinite(result)
    ? `${expression} = ${Number(result.toPrecision(10))}.`
    : null;
}

function localReply(prompt, role, curriculum) {
  const question = prompt.toLowerCase();
  const arithmetic = calculate(prompt);
  if (arithmetic) return `${arithmetic}\n\nWork through brackets first, then multiplication and division, then addition and subtraction.`;
  if (/photosynthesis/.test(question)) {
    return "Photosynthesis is how green plants use light energy to make glucose. In the leaves, chlorophyll captures light; carbon dioxide and water are used to make glucose and oxygen. What part would you like to unpack?";
  }
  if (/fraction/.test(question)) {
    return "To add or subtract fractions, first make the denominators the same. For example, 3/4 + 1/2 = 3/4 + 2/4 = 5/4, or 1 1/4. What fraction problem shall we try together?";
  }
  if (/algebra|equation|solve for|unknown|variable/.test(question)) {
    return "Keep an equation balanced by doing the same operation to both sides. For example, x + 5 = 12 becomes x = 12 − 5. What would you do next?";
  }
  if (/study|revise|revision|exam|remember|memorise|memorize/.test(question)) {
    return "Try active recall: study one small topic, hide your notes, write down what you remember, then check the gaps. Repeat tomorrow for spaced practice. Which subject are you revising?";
  }
  if (role === "PARENT") {
    return `I can help you support learning in ${curriculum}. Ask your learner what they already know, then work through one small example together. What subject should we focus on?`;
  }
  if (role === "TUTOR") {
    return `For ${curriculum}, start with one clear learning goal, model an example, practise one together, then check understanding. Tell me the topic and learner level for a more useful plan.`;
  }
  return `Let’s take this one step at a time. Tell me the subject and the exact part that feels confusing for ${curriculum}, and I’ll offer a hint or a worked example.`;
}

export function initializeLumina() {
  const panel = document.getElementById("lumina-panel");
  const toggle = document.getElementById("lumina-toggle");
  const form = document.getElementById("lumina-form");
  const input = document.getElementById("lumina-input");
  const messages = document.getElementById("lumina-messages");
  const role = document.getElementById("lumina-role");
  const curriculum = document.getElementById("lumina-curriculum");
  const suggestions = document.getElementById("lumina-suggestions");
  const disclosure = document.querySelector(".lumina-disclosure");
  if (!panel || !toggle || !form || !input || !messages) return;

  function setOpen(open, focus = false) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("lumina-open", open);
    if (open && focus) input.focus();
    if (!open) toggle.focus();
  }

  function addMessage(text, sender) {
    const bubble = document.createElement("p");
    bubble.className = `lumina-message lumina-${sender}`;
    bubble.textContent = text;
    messages.append(bubble);
    messages.scrollTop = messages.scrollHeight;
  }

  toggle.addEventListener("click", () => setOpen(panel.hidden, panel.hidden));
  document.getElementById("lumina-minimize")?.addEventListener("click", () => setOpen(false));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const prompt = input.value.trim();
    if (!prompt || form.dataset.busy === "true") return;
    form.dataset.busy = "true";
    form.querySelector("button[type=submit]").disabled = true;
    addMessage(prompt, "user");
    input.value = "";
    disclosure.textContent = "Lumina is preparing a learning hint. Please don’t share private information.";

    let reply;
    try {
      const response = await fetch(`${SUPABASE_FUNCTIONS_URL}/lumina`, {
        method: "POST",
        headers: supabaseHeaders(),
        body: JSON.stringify({
          prompt,
          role: role?.value || "STUDENT",
          curriculum: curriculum?.value || "International / not sure"
        })
      });
      const result = await response.json();
      if (!response.ok || typeof result.reply !== "string") {
        throw new Error(result.error || "AI service unavailable.");
      }
      reply = result.reply;
      const sourceTitles = Array.isArray(result.sources)
        ? result.sources
          .map((source) => typeof source?.title === "string" ? source.title.trim().slice(0, 120) : "")
          .filter(Boolean)
          .slice(0, 5)
        : [];
      if (sourceTitles.length) reply += `\n\nRelated lesson resources: ${sourceTitles.join("; ")}`;
      disclosure.textContent = "Lumina offers learning guidance. AI prompts are sent to our configured provider. Please don’t share private information.";
    } catch {
      reply = localReply(prompt, role?.value || "STUDENT", curriculum?.value || "International / not sure");
      disclosure.textContent = "AI service unavailable; using Lumina’s built-in local helper. No AI response was received.";
    } finally {
      form.dataset.busy = "false";
      form.querySelector("button[type=submit]").disabled = false;
    }
    addMessage(reply, "assistant");
    input.focus();
  });

  [
    "What is 18 × 7?",
    "Explain photosynthesis",
    "How do I add fractions?",
    "Give me an exam revision hint"
  ].forEach((prompt) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = prompt;
    button.addEventListener("click", () => {
      input.value = prompt;
      form.requestSubmit();
    });
    suggestions?.append(button);
  });
}
