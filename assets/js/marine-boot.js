/* Sequential visual startup. Only existing OS readiness permits completion/entry. */
(() => {
  "use strict";
  const screen = document.getElementById("boot-screen");
  const layer = document.getElementById("boot-popup-layer");
  const mainBar = document.querySelector("#boot-main-progress i");
  const duty = document.getElementById("boot-duty-status");
  const status = document.getElementById("boot-status");
  const skip = document.getElementById("boot-skip");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const tasks = [
    ["RECORDS", "folder", "기록보관소 준비"],
    ["SYSTEM", "disk", "시스템 준비"],
    ["DOCUMENTS", "document", "문서 목록 준비"],
    ["NETWORK", "terminal", "본부 연결 준비"]
  ];
  const spots = [[.05,.08],[.92,.12],[.10,.89],[.94,.90]];
  let skipped = false, finishing, cancelSignal;
  const stop = new Promise(resolve => { cancelSignal = resolve; });
  const wait = ms => new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));
  const hasError = () => screen.classList.contains("boot-error");
  const stopped = () => skipped || hasError() || screen.hidden;
  function shuffle(values) {
    const copy = values.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  const element = (tag, cls, value) => {
    const node = document.createElement(tag);
    node.className = cls;
    if (value != null) node.textContent = value;
    return node;
  };
  function popup(task, spot) {
    const win = element("div", "retro-popup");
    const header = element("div", "retro-titlebar");
    header.append(element("span", "", task[0]), element("span", "retro-controls", "▪ ▪"));
    const body = element("div", "retro-popup-body");
    const text = element("div", "retro-popup-text", task[2]);
    const meter = element("div", "retro-meter");
    const bar = element("i", "");
    meter.append(bar);
    body.append(element("div", "retro-popup-icon " + task[1]), text, meter);
    win.append(header, body);
    const jitter = value => Math.max(.02, Math.min(.98, value + (Math.random() - .5) * .18)) * 100;
    const x = jitter(spot[0]), y = jitter(spot[1]);
    // Percent offset paired with identical translate keeps the entire window in bounds at any viewport size.
    win.style.left = x + "%"; win.style.top = y + "%";
    win.style.transform = "translate(-" + x + "%,-" + y + "%)";
    layer.append(win);
    return {bar, text};
  }
  async function animateBar(bar, from, to, duration, onProgress) {
    // Drive visible progress from time; next popup is created only after this promise resolves.
    const start = performance.now();
    while (!stopped()) {
      const progress = Math.min(1, (performance.now() - start) / duration);
      const value = from + (to - from) * progress;
      bar.style.width = value + "%";
      if (onProgress) onProgress(progress);
      if (progress >= 1) return true;
      await Promise.race([wait(25), stop]);
    }
    return false;
  }
  async function sequence() {
    if (reduced.matches) return;
    const order = shuffle(tasks), zones = shuffle(spots);
    await Promise.race([wait(120), stop]);
    for (let index = 0; index < order.length && !stopped(); index++) {
      const {bar, text} = popup(order[index], zones[index]);
      const completed = await animateBar(bar, 0, 100, 500, fraction => {
        // The background startup meter can get to 88%, not 100%, until actual OS readiness.
        mainBar.style.width = (88 * (index + fraction) / order.length) + "%";
      });
      if (!completed) return;
      text.textContent = "준비 완료";
      await Promise.race([wait(70), stop]);
    }
  }
  const sequenceDone = sequence();
  function requestSkip() {
    if (screen.hidden || hasError()) return;
    skipped = true;
    cancelSignal();
    layer.replaceChildren();
  }
  function onKey(event) { if (event.key === "Escape") requestSkip(); }
  skip.addEventListener("click", requestSkip);
  document.addEventListener("keydown", onKey);
  // If initialization fails, no further synthetic loading steps are displayed.
  const observer = new MutationObserver(() => { if (hasError()) cancelSignal(); });
  observer.observe(screen, {attributes:true, attributeFilter:["class"]});
  function finish() {
    if (finishing) return finishing;
    finishing = (async () => {
      await sequenceDone;
      if (hasError()) return;
      if (!skipped && !reduced.matches) await animateBar(mainBar, 88, 100, 220);
      if (hasError()) return;
      mainBar.style.width = "100%";
      screen.classList.add("boot-complete");
      duty.textContent = status.textContent = "출근 완료";
      await Promise.race([wait(reduced.matches ? 100 : 350), stop]);
      if (hasError()) return;
      if (!reduced.matches && !skipped) {
        screen.classList.add("boot-fade");
        await Promise.race([wait(280), stop]);
      }
      if (hasError()) return;
      screen.hidden = true;
      document.removeEventListener("keydown", onKey);
      observer.disconnect();
    })();
    return finishing;
  }
  window.MarineBoot = {finish};
})();
