/**
 * PRISMA SLICE — Save Manager & JSON Backup System
 * Persists all progress under localStorage key: TURGUT_PRISMA_SAVE_V1
 * @module saveManager
 */

import {
  ONE_SLICE_MASTER_DUST,
  SAVE_STORAGE_KEY,
  TOTAL_LEVELS,
} from './config.js';

export function createDefaultSave() {
  return {
    version: 1,
    studio: 'TURGUT_GAMES',
    highestUnlockedLevel: 1,
    prismDust: 35,
    levels: {
      // [levelId]: { stars: number, bestScore: number, completed: boolean, oneSliceMaster?: boolean }
    },
    powerups: {
      quake: 2,
      chroma: 2,
      blade: 2,
    },
    workshop: {
      unlockedTrails: ['gold_standard'],
      equippedTrail: 'gold_standard',
      unlockedFinishes: ['quartz'],
      equippedFinish: 'quartz',
      unlockedBlockThemes: ['crystal'],
      equippedBlockTheme: 'crystal',
    },
    stats: {
      totalSlices: 0,
      crystalsShattered: 0,
      highestCombo: 1,
      totalScore: 0,
      iceBroken: 0,
      portalWarps: 0,
      powerupsUsed: 0,
      playTimeSec: 0,
      oneSliceClears: 0,
    },
    achievements: [],
    settings: {
      language: 'tr',
      masterVolume: 0.75,
      sfxVolume: 0.85,
      muted: false,
      ambientEnabled: true,
      screenShake: true,
      reduceMotion: false,
    },
  };
}

function mergeSaveWithDefaults(raw) {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object') return def;

  const merged = {
    ...def,
    version: 1,
    studio: 'TURGUT_GAMES',
    highestUnlockedLevel: Math.max(1, Math.min(TOTAL_LEVELS, Number(raw.highestUnlockedLevel) || 1)),
    prismDust: Math.max(0, Math.floor(Number(raw.prismDust) || 0)),
    levels: {},
    powerups: {
      quake: Math.max(0, Math.floor(Number(raw.powerups?.quake ?? def.powerups.quake))),
      chroma: Math.max(0, Math.floor(Number(raw.powerups?.chroma ?? def.powerups.chroma))),
      blade: Math.max(0, Math.floor(Number(raw.powerups?.blade ?? def.powerups.blade))),
    },
    workshop: {
      unlockedTrails: Array.isArray(raw.workshop?.unlockedTrails)
        ? Array.from(new Set(['gold_standard', ...raw.workshop.unlockedTrails]))
        : def.workshop.unlockedTrails,
      equippedTrail: typeof raw.workshop?.equippedTrail === 'string'
        ? raw.workshop.equippedTrail
        : 'gold_standard',
      unlockedFinishes: Array.isArray(raw.workshop?.unlockedFinishes)
        ? Array.from(new Set(['quartz', ...raw.workshop.unlockedFinishes]))
        : def.workshop.unlockedFinishes,
      equippedFinish: typeof raw.workshop?.equippedFinish === 'string'
        ? raw.workshop.equippedFinish
        : 'quartz',
      unlockedBlockThemes: Array.isArray(raw.workshop?.unlockedBlockThemes)
        ? Array.from(new Set(['crystal', ...raw.workshop.unlockedBlockThemes.filter((id) => typeof id === 'string')]))
        : def.workshop.unlockedBlockThemes,
      equippedBlockTheme: typeof raw.workshop?.equippedBlockTheme === 'string'
        ? raw.workshop.equippedBlockTheme
        : 'crystal',
    },
    stats: {
      totalSlices: Math.max(0, Math.floor(Number(raw.stats?.totalSlices) || 0)),
      crystalsShattered: Math.max(0, Math.floor(Number(raw.stats?.crystalsShattered) || 0)),
      highestCombo: Math.max(1, Math.floor(Number(raw.stats?.highestCombo) || 1)),
      totalScore: Math.max(0, Math.floor(Number(raw.stats?.totalScore) || 0)),
      iceBroken: Math.max(0, Math.floor(Number(raw.stats?.iceBroken) || 0)),
      portalWarps: Math.max(0, Math.floor(Number(raw.stats?.portalWarps) || 0)),
      powerupsUsed: Math.max(0, Math.floor(Number(raw.stats?.powerupsUsed) || 0)),
      playTimeSec: Math.max(0, Math.floor(Number(raw.stats?.playTimeSec) || 0)),
      oneSliceClears: Math.max(0, Math.floor(Number(raw.stats?.oneSliceClears) || 0)),
    },
    achievements: Array.isArray(raw.achievements)
      ? Array.from(new Set(raw.achievements.filter((a) => typeof a === 'string')))
      : [],
    settings: {
      language: raw.settings?.language === 'en' ? 'en' : 'tr',
      masterVolume: clamp01(raw.settings?.masterVolume, def.settings.masterVolume),
      sfxVolume: clamp01(raw.settings?.sfxVolume, def.settings.sfxVolume),
      muted: Boolean(raw.settings?.muted),
      ambientEnabled: raw.settings?.ambientEnabled !== false,
      screenShake: raw.settings?.screenShake !== false,
      reduceMotion: Boolean(raw.settings?.reduceMotion),
    },
  };

  let oneSliceCountFromLevels = 0;
  if (raw.levels && typeof raw.levels === 'object') {
    for (const [lvlKey, data] of Object.entries(raw.levels)) {
      const id = Number(lvlKey);
      if (id >= 1 && id <= TOTAL_LEVELS && data && typeof data === 'object') {
        const oneSliceMaster = Boolean(data.oneSliceMaster);
        if (oneSliceMaster) oneSliceCountFromLevels += 1;
        merged.levels[id] = {
          stars: Math.max(0, Math.min(3, Math.floor(Number(data.stars) || 0))),
          bestScore: Math.max(0, Math.floor(Number(data.bestScore) || 0)),
          completed: Boolean(data.completed),
          oneSliceMaster,
        };
      }
    }
  }

  if (merged.levels[25]?.completed && merged.highestUnlockedLevel < 26) {
    merged.highestUnlockedLevel = Math.min(TOTAL_LEVELS, 26);
  }
  if (merged.stats.oneSliceClears < oneSliceCountFromLevels) {
    merged.stats.oneSliceClears = oneSliceCountFromLevels;
  }

  return merged;
}

function clamp01(val, fallback) {
  const num = Number(val);
  if (Number.isNaN(num)) return fallback;
  return Math.max(0, Math.min(1, num));
}

export class SaveManager {
  constructor(storage = null) {
    this.storage = storage || (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);
    this.data = this.load();
  }

  load() {
    if (!this.storage) return createDefaultSave();
    try {
      const rawStr = this.storage.getItem(SAVE_STORAGE_KEY);
      if (!rawStr) return createDefaultSave();
      const parsed = JSON.parse(rawStr);
      return mergeSaveWithDefaults(parsed);
    } catch {
      return createDefaultSave();
    }
  }

  save() {
    if (!this.storage) return;
    try {
      this.storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota restrictions gracefully
    }
  }

  getTotalStars() {
    let total = 0;
    for (const lvl of Object.values(this.data.levels)) {
      total += lvl.stars || 0;
    }
    return total;
  }

  getCompletedLevelsCount() {
    let count = 0;
    for (const lvl of Object.values(this.data.levels)) {
      if (lvl.completed) count++;
    }
    return count;
  }

  recordLevelClear(levelId, score, stars, options = {}) {
    const { isOneSliceMaster = false, comboBonusDust = 0 } = options;
    const prev = this.data.levels[levelId] || {
      stars: 0,
      bestScore: 0,
      completed: false,
      oneSliceMaster: false,
    };
    const newStars = Math.max(prev.stars, stars);
    const starDelta = Math.max(0, newStars - prev.stars);
    const firstClearBonus = prev.completed ? 0 : 12;
    const isNewOneSliceMaster = Boolean(isOneSliceMaster && !prev.oneSliceMaster);
    const oneSliceDust = isNewOneSliceMaster
      ? ONE_SLICE_MASTER_DUST
      : isOneSliceMaster
      ? 8
      : 0;
    const chainDust = Math.max(0, Math.floor(Number(comboBonusDust) || 0));
    const dustEarned =
      firstClearBonus +
      starDelta * 10 +
      Math.max(4, Math.floor(score / 180)) +
      oneSliceDust +
      chainDust;

    this.data.levels[levelId] = {
      stars: newStars,
      bestScore: Math.max(prev.bestScore, score),
      completed: true,
      oneSliceMaster: Boolean(prev.oneSliceMaster || isOneSliceMaster),
    };

    if (isNewOneSliceMaster) {
      this.data.stats.oneSliceClears = (this.data.stats.oneSliceClears || 0) + 1;
    }

    if (levelId >= this.data.highestUnlockedLevel && levelId < TOTAL_LEVELS) {
      this.data.highestUnlockedLevel = levelId + 1;
    }

    this.data.prismDust += dustEarned;
    this.data.stats.totalScore += score;
    this.save();

    return {
      dustEarned,
      starDelta,
      isFirstClear: !prev.completed,
      isNewOneSliceMaster,
      oneSliceDust,
      chainDust,
    };
  }

  exportBackupJSON() {
    const payload = {
      signature: SAVE_STORAGE_KEY,
      exportedAt: new Date().toISOString(),
      payload: this.data,
    };
    return JSON.stringify(payload, null, 2);
  }

  importBackupJSON(jsonString) {
    try {
      const parsed = JSON.parse(jsonString);
      const source = parsed && parsed.signature === SAVE_STORAGE_KEY && parsed.payload
        ? parsed.payload
        : parsed;

      if (!source || typeof source !== 'object' || source.studio !== 'TURGUT_GAMES') {
        return false;
      }

      this.data = mergeSaveWithDefaults(source);
      this.save();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Consumes 1 stored power-up if available, or directly spends `cost` Prism Dust
   * when inventory is 0 so buttons stay actionable in-game.
   */
  buyAndConsumePowerup(key, cost = 50) {
    if (!this.data.powerups || !(key in this.data.powerups)) {
      return { ok: false, usedDust: false, cost: 0 };
    }
    if (this.data.powerups[key] > 0) {
      this.data.powerups[key] -= 1;
      this.data.stats.powerupsUsed += 1;
      this.save();
      return { ok: true, usedDust: false, cost: 0 };
    }
    if (this.data.prismDust >= cost) {
      this.data.prismDust -= cost;
      this.data.stats.powerupsUsed += 1;
      this.save();
      return { ok: true, usedDust: true, cost };
    }
    return { ok: false, usedDust: false, cost };
  }

  resetAll() {
    const lang = this.data.settings.language;
    this.data = createDefaultSave();
    this.data.settings.language = lang;
    this.save();
  }
}
