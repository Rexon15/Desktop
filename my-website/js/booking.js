import { SUPABASE_FUNCTIONS_URL, supabaseHeaders } from "./config.js";

function createRequestId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const values = new Uint32Array(4);
  crypto.getRandomValues(values);
  return [...values].map((value) => value.toString(16)).join("-");
}

export function initializeBooking() {
  const form = document.getElementById("trial-form");
  if (!form) return;

  const countrySelect = form.querySelector("#country");
  const status = document.getElementById("form-status");
  const submitButton = form.querySelector("[type=submit]");
  const timezoneField = form.querySelector("#client-timezone");
  const countryOptions = form.querySelectorAll('input[name="countryOption"]');

  if (timezoneField) {
    timezoneField.value = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  }

  countryOptions.forEach((option) => {
    option.addEventListener("change", () => {
      if (option.checked && countrySelect) countrySelect.value = option.value;
    });
  });

  form.addEventListener("input", () => {
    delete form.dataset.idempotencyKey;
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (form.dataset.submitting === "true" || !form.reportValidity()) return;

    const data = new FormData(form);
    const country = data.get("countryOption") || data.get("country");
    if (!country) {
      status.textContent = "Choose a country before sending your request.";
      countryOptions[0]?.focus();
      return;
    }

    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    if (timezoneField) timezoneField.value = timezone;
    const idempotencyKey = form.dataset.idempotencyKey || createRequestId();
    form.dataset.idempotencyKey = idempotencyKey;
    form.dataset.submitting = "true";
    submitButton.disabled = true;
    status.textContent = "Sending your trial request securely…";
    status.classList.remove("is-confirmed");

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(`${SUPABASE_FUNCTIONS_URL}/create-booking`, {
        method: "POST",
        headers: {
          ...supabaseHeaders(),
          "Idempotency-Key": idempotencyKey
        },
        signal: controller.signal,
        body: JSON.stringify({
          contact_name: String(data.get("contactName") || "").trim(),
          email: String(data.get("email") || "").trim(),
          phone: String(data.get("phone") || "").trim(),
          country,
          student_name: String(data.get("studentName") || "").trim() || null,
          referral_code: String(data.get("referralCode") || "").trim() || null,
          subject: data.get("subject"),
          level: data.get("level"),
          exam_board: data.get("examBoard") || null,
          timezone,
          contact_consent: data.get("contactConsent") === "on",
          website: String(data.get("website") || "")
        })
      });

      const result = await response.json();
      if (!response.ok) {
        status.textContent = result.error || "We couldn’t send your request. Please try again.";
        return;
      }

      status.textContent = "Thank you. Your trial request has been received; our team will be in touch.";
      status.classList.add("is-confirmed");
      form.reset();
      delete form.dataset.idempotencyKey;
      if (timezoneField) timezoneField.value = timezone;
    } catch (error) {
      status.textContent = error.name === "AbortError"
        ? "The request timed out. Please check your connection and try again."
        : "We couldn’t reach the booking service. Please try again shortly.";
    } finally {
      window.clearTimeout(timeout);
      form.dataset.submitting = "false";
      submitButton.disabled = false;
    }
  });
}
