(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let alreadyShown = false;
  try { alreadyShown = sessionStorage.getItem("kghIntroSeen") === "1"; } catch (_) {}
  if (alreadyShown || reduceMotion) return;

  const overlay = document.createElement("div");
  overlay.className = "kgh-intro";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", "Kishori Global Hospital introduction");
  overlay.innerHTML = `
    <div class="kgh-intro-inner">
      <img class="kgh-intro-mark" src="/assets/kgh-mark.svg" alt="" width="86" height="86">
      <div class="kgh-intro-kicker">Kishori Global Hospital</div>
      <h1 class="kgh-intro-title">Care begins with trust.</h1>
      <p class="kgh-intro-copy">A more reassuring healthcare experience for every family.</p>
      <div class="kgh-intro-rule" aria-hidden="true"><span></span></div>
    </div>
    <button class="kgh-intro-skip" type="button">Skip intro</button>`;
  document.body.appendChild(overlay);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    try { sessionStorage.setItem("kghIntroSeen", "1"); } catch (_) {}
    overlay.classList.add("is-leaving");
    window.setTimeout(() => overlay.remove(), 750);
  };
  overlay.querySelector(".kgh-intro-skip").addEventListener("click", close);
  window.setTimeout(close, 2350);
})();
