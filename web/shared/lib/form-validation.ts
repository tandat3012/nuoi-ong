function fieldLabel(el: HTMLElement): string {
  const aria = el.getAttribute("aria-label")?.trim();
  if (aria) return aria;
  const label = el.closest("label");
  if (label) {
    const clone = label.cloneNode(true) as HTMLElement;
    clone
      .querySelectorAll("input, textarea, select, [role='alert']")
      .forEach((n) => n.remove());
    const text = clone.textContent
      ?.replace(/\*/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (text) return text;
  }
  return "Trường này";
}

function vietnameseValidityMessage(
  el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
): string | null {
  if (el.disabled || el.validity.valid) return null;
  const label = fieldLabel(el);
  const v = el.validity;
  if (v.valueMissing) {
    return el.tagName === "SELECT"
      ? `Vui lòng chọn ${label.toLowerCase()}.`
      : `Vui lòng nhập ${label.toLowerCase()}.`;
  }
  if (v.tooShort && "minLength" in el && el.minLength > 0) {
    return `${label} phải có ít nhất ${el.minLength} ký tự.`;
  }
  if (v.tooLong && "maxLength" in el && el.maxLength > 0) {
    return `${label} không được quá ${el.maxLength} ký tự.`;
  }
  if (v.rangeUnderflow && "min" in el && el.min) {
    return `${label} phải lớn hơn hoặc bằng ${el.min}.`;
  }
  if (v.rangeOverflow && "max" in el && el.max) {
    return `${label} không được lớn hơn ${el.max}.`;
  }
  if (v.patternMismatch) {
    return el.title?.trim() || `${label} chưa đúng định dạng.`;
  }
  if (v.typeMismatch || v.badInput) {
    return `${label} chưa đúng định dạng hợp lệ.`;
  }
  return el.validationMessage || `${label} chưa hợp lệ.`;
}

/** Validates native HTML constraints on a form and returns readable Vietnamese messages. */
export function validateFormControls(formEl: HTMLFormElement): {
  firstInvalid: HTMLElement | null;
  messages: string[];
} {
  const controls = Array.from(formEl.elements).filter(
    (el): el is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement =>
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement,
  );
  let firstInvalid: HTMLElement | null = null;
  const messages: string[] = [];
  for (const control of controls) {
    const msg = vietnameseValidityMessage(control);
    if (msg) {
      if (!firstInvalid) firstInvalid = control;
      messages.push(msg);
    }
  }
  return { firstInvalid, messages };
}
