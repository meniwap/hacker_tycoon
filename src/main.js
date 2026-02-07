import {
  applyHackClick,
  applyPrestigeReset,
  buyUpgrade,
  formatMoney,
  getUpgradeCost,
  loadState,
  renderStateToText,
  saveState,
  tick,
} from "./game.js";

const state = loadState();

const ui = {
  moneyDisplay: document.getElementById("money-display"),
  incomeDisplay: document.getElementById("income-display"),
  upgradesList: document.getElementById("upgrades-list"),
  achievementsList: document.getElementById("achievements-list"),
  prestigeInfo: document.getElementById("prestige-info"),
  hackButton: document.getElementById("hack-btn"),
  prestigeButton: document.getElementById("prestige-btn"),
  toast: document.getElementById("toast"),
};

let toastTimeout = null;

function showToast(message) {
  if (!ui.toast) return;
  ui.toast.textContent = message;
  ui.toast.classList.add("show");
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    ui.toast.classList.remove("show");
  }, 2200);
}

function announceUnlocks(unlocked) {
  for (const achievementName of unlocked) {
    showToast(`Achievement unlocked: ${achievementName}`);
  }
}

function renderUpgrades() {
  ui.upgradesList.innerHTML = "";
  for (const [key, upgrade] of Object.entries(state.upgrades)) {
    const row = document.createElement("li");
    row.className = "row";
    row.innerHTML = `
      <div>
        <p class="row-title">${upgrade.name} Lv.${upgrade.level}</p>
        <p class="subtle">+${upgrade.clickBonus} click | +${upgrade.income}/sec each</p>
      </div>
      <button type="button" class="buy-btn" data-upgrade-key="${key}">
        Buy ($${formatMoney(getUpgradeCost(upgrade))})
      </button>
    `;
    ui.upgradesList.appendChild(row);
  }
}

function renderAchievements() {
  ui.achievementsList.innerHTML = "";
  for (const achievement of Object.values(state.achievements)) {
    const row = document.createElement("li");
    row.className = "row achievement-row";
    row.textContent = achievement.earned ? `${achievement.name}  [DONE]` : achievement.name;
    ui.achievementsList.appendChild(row);
  }
}

function render() {
  ui.moneyDisplay.textContent = `$${formatMoney(state.money)}`;
  ui.incomeDisplay.textContent = `Passive: $${formatMoney(state.passivePerSecond)} / sec`;
  ui.prestigeInfo.textContent = `Prestige: ${state.prestige} (+${state.prestige * 10}% passive + click)`;
  renderUpgrades();
  renderAchievements();
}

function initTelegramTheme() {
  const tg = window.Telegram?.WebApp;
  if (!tg) return;
  try {
    tg.ready();
    tg.expand();
    const bg = tg.themeParams?.bg_color;
    const text = tg.themeParams?.text_color;
    if (bg) document.documentElement.style.setProperty("--tg-bg", bg);
    if (text) document.documentElement.style.setProperty("--tg-text", text);
  } catch {
    // Ignore Telegram runtime errors during local browser development.
  }
}

function handleHackClick() {
  const result = applyHackClick(state);
  if (result.gain > 0) {
    showToast(`+$${formatMoney(result.gain)}`);
  }
  announceUnlocks(result.unlocked);
  render();
}

function handleBuyClick(event) {
  const button = event.target.closest("button[data-upgrade-key]");
  if (!button) return;
  const { upgradeKey } = button.dataset;
  const result = buyUpgrade(state, upgradeKey);
  if (!result.ok) {
    showToast("Not enough money");
    return;
  }
  announceUnlocks(result.unlocked);
  render();
}

function handlePrestigeClick() {
  const confirmed = window.confirm("Reset progress and gain +10% income/click?");
  if (!confirmed) return;
  applyPrestigeReset(state);
  render();

  const tg = window.Telegram?.WebApp;
  if (tg && typeof tg.sendData === "function") {
    try {
      tg.sendData(JSON.stringify({ event: "prestige", level: state.prestige }));
    } catch {
      // Best-effort bridge to Telegram bot.
    }
  }
}

function wireEvents() {
  ui.hackButton.addEventListener("click", handleHackClick);
  ui.hackButton.addEventListener("dblclick", (event) => event.preventDefault());
  ui.upgradesList.addEventListener("click", handleBuyClick);
  ui.prestigeButton.addEventListener("click", handlePrestigeClick);
}

let lastFrameTime = performance.now();

function frame(now) {
  const delta = Math.min(200, now - lastFrameTime);
  lastFrameTime = now;
  const unlocked = tick(state, delta);
  if (unlocked.length > 0) announceUnlocks(unlocked);
  render();
  window.requestAnimationFrame(frame);
}

function bootstrap() {
  initTelegramTheme();
  wireEvents();
  render();
  window.requestAnimationFrame(frame);
  window.setInterval(() => saveState(state), 5000);
}

window.render_game_to_text = () => renderStateToText(state);
window.advanceTime = async (ms) => {
  const unlocked = tick(state, ms);
  if (unlocked.length > 0) announceUnlocks(unlocked);
  render();
};

bootstrap();
