const SAVE_KEY = "hackerTycoonSaveV2";
const MONEY_FORMATTER = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

const UPGRADE_DEFS = {
  pc: { key: "pc", name: "PCs", baseCost: 15, clickBonus: 1, income: 0 },
  gpu: { key: "gpu", name: "GPUs", baseCost: 100, clickBonus: 0, income: 2 },
  net: { key: "net", name: "Internet", baseCost: 250, clickBonus: 0, income: 5 },
  cat: { key: "cat", name: "Cats", baseCost: 50, clickBonus: 0, income: 1 },
  skill: { key: "skill", name: "Skills", baseCost: 75, clickBonus: 2, income: 0 },
};

const ACHIEVEMENT_DEFS = {
  firstUpgrade: {
    name: "Buy first upgrade",
    test: (state) => Object.values(state.upgrades).some((upgrade) => upgrade.level >= 1),
  },
  money1000: {
    name: "Earn $1,000",
    test: (state) => state.money >= 1000,
  },
  fiveCats: {
    name: "Own 5 Cats",
    test: (state) => state.upgrades.cat.level >= 5,
  },
};

function createUpgrades() {
  const upgrades = {};
  for (const [key, def] of Object.entries(UPGRADE_DEFS)) {
    upgrades[key] = { ...def, level: 0 };
  }
  return upgrades;
}

function createAchievements() {
  const achievements = {};
  for (const [key, def] of Object.entries(ACHIEVEMENT_DEFS)) {
    achievements[key] = { key, name: def.name, earned: false };
  }
  return achievements;
}

function toSafeNumber(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function toSafeLevel(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

export function createInitialState() {
  return {
    money: 0,
    cashPerClick: 1,
    passivePerSecond: 0,
    prestige: 0,
    totalClicks: 0,
    upgrades: createUpgrades(),
    achievements: createAchievements(),
  };
}

function hydrateFromSaved(baseState, saved) {
  const state = createInitialState();
  state.money = Math.max(0, toSafeNumber(saved.money, baseState.money));
  state.cashPerClick = Math.max(1, toSafeNumber(saved.cashPerClick, baseState.cashPerClick));
  state.prestige = Math.max(0, toSafeLevel(saved.prestige));
  state.totalClicks = Math.max(0, toSafeLevel(saved.totalClicks));

  for (const key of Object.keys(state.upgrades)) {
    const savedLevel = saved.upgrades?.[key]?.level;
    state.upgrades[key].level = Math.max(
      baseState.upgrades[key].level,
      toSafeLevel(savedLevel),
    );
  }

  for (const key of Object.keys(state.achievements)) {
    state.achievements[key].earned = Boolean(saved.achievements?.[key]?.earned);
  }

  recalcPassive(state);
  checkAchievements(state);
  return state;
}

export function loadState() {
  const baseState = createInitialState();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return baseState;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return baseState;
    return hydrateFromSaved(baseState, saved);
  } catch {
    return baseState;
  }
}

export function saveState(state) {
  const payload = {
    money: state.money,
    cashPerClick: state.cashPerClick,
    prestige: state.prestige,
    totalClicks: state.totalClicks,
    upgrades: {},
    achievements: {},
  };

  for (const [key, upgrade] of Object.entries(state.upgrades)) {
    payload.upgrades[key] = { level: upgrade.level };
  }
  for (const [key, achievement] of Object.entries(state.achievements)) {
    payload.achievements[key] = { earned: achievement.earned };
  }

  localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
}

export function formatMoney(value) {
  return MONEY_FORMATTER.format(Math.max(0, value));
}

export function getUpgradeCost(upgrade) {
  return Math.floor(upgrade.baseCost * 1.15 ** upgrade.level);
}

export function recalcPassive(state) {
  let passive = 0;
  for (const upgrade of Object.values(state.upgrades)) {
    passive += upgrade.income * upgrade.level;
  }
  const prestigeMultiplier = 1 + state.prestige * 0.1;
  state.passivePerSecond = passive * prestigeMultiplier;
}

export function checkAchievements(state) {
  const unlocked = [];
  for (const [key, def] of Object.entries(ACHIEVEMENT_DEFS)) {
    const achievement = state.achievements[key];
    if (!achievement.earned && def.test(state)) {
      achievement.earned = true;
      unlocked.push(achievement.name);
    }
  }
  return unlocked;
}

export function applyHackClick(state) {
  const prestigeMultiplier = 1 + state.prestige * 0.1;
  const gain = state.cashPerClick * prestigeMultiplier;
  state.money += gain;
  state.totalClicks += 1;
  const unlocked = checkAchievements(state);
  return { gain, unlocked };
}

export function buyUpgrade(state, upgradeKey) {
  const upgrade = state.upgrades[upgradeKey];
  if (!upgrade) {
    return { ok: false, reason: "unknown-upgrade" };
  }
  const price = getUpgradeCost(upgrade);
  if (state.money < price) {
    return { ok: false, reason: "insufficient-money", price };
  }
  state.money -= price;
  upgrade.level += 1;
  state.cashPerClick += upgrade.clickBonus;
  recalcPassive(state);
  const unlocked = checkAchievements(state);
  return { ok: true, price, unlocked };
}

export function applyPrestigeReset(state) {
  state.prestige += 1;
  state.money = 0;
  state.cashPerClick = 1;
  for (const upgrade of Object.values(state.upgrades)) {
    upgrade.level = 0;
  }
  recalcPassive(state);
}

export function tick(state, deltaMs) {
  const safeDeltaMs = Math.max(0, toSafeNumber(deltaMs, 0));
  if (safeDeltaMs === 0) return [];
  state.money += state.passivePerSecond * (safeDeltaMs / 1000);
  return checkAchievements(state);
}

export function renderStateToText(state) {
  const payload = {
    mode: "play",
    note: "No world coordinates. This game is resource/menu based.",
    resources: {
      money: Number(state.money.toFixed(2)),
      cashPerClick: Number(state.cashPerClick.toFixed(2)),
      passivePerSecond: Number(state.passivePerSecond.toFixed(2)),
      prestige: state.prestige,
      totalClicks: state.totalClicks,
    },
    upgrades: Object.values(state.upgrades).map((upgrade) => ({
      key: upgrade.key,
      name: upgrade.name,
      level: upgrade.level,
      nextCost: getUpgradeCost(upgrade),
    })),
    achievements: Object.values(state.achievements).map((achievement) => ({
      key: achievement.key,
      earned: achievement.earned,
    })),
  };
  return JSON.stringify(payload);
}
