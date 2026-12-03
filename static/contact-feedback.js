(() => {
  const form = document.querySelector(".sp-contact");
  const button = form.querySelector("button");
  const status = form.querySelector('[role="status"]');
  button.disabled = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const body = new URLSearchParams(new FormData(form));
    if (!body.get("cf-turnstile-response")) {
      status.textContent = form.dataset.error;
      return;
    }
    button.disabled = true;
    status.textContent = "…";
    try {
      const response = await fetch(form.action, {method:"POST", body, redirect:"error"});
      if (response.status === 429) status.textContent = form.dataset.limited;
      else {
        const {id} = await response.json();
        if (response.status !== 201 || !id) throw new Error();
        status.textContent = form.dataset.success + " (" + id + ")";
        form.reset();
      }
    } catch {
      status.textContent = form.dataset.error;
    } finally {
      button.disabled = false;
      window.turnstile?.reset();
    }
  });
})();
