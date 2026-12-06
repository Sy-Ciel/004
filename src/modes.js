/**
 * Image model modes (Krea 2 / Anima / MOSS-Image). Each mode has its own complete set of settings: character
 * presets, render profiles, parser presets, prompt assembly, workflow, models, sampling, rules, status bar and so on.
 *
 * The active mode's settings are the flat settings object every module reads through getSettings(); the other
 * modes' wait in settings.modeStore[mode] until they are switched to. Shared by all: the switch itself, "enabled"
 * and the API settings (the parser model's connection and the ComfyUI server's address). The display settings
 * belong to the profile: kept per profile, but the same in all of its modes (DISPLAY_KEYS).
 */
import { MODEL_ANIMA, MODEL_LABELS, MODEL_MODES, MODEL_MOSS, modeDefaults, normalizeMode } from './constants.js';
import { fillDefaults, getSettings, isPlainObject } from './utils.js';

/** Top-level keys all modes (and all profiles) share. */
const SHARED_KEYS = ['settingsVersion', 'enabled', 'promptOnly', 'modelMode', 'modeStore', 'perPersonaProfiles', 'profilePersona', 'personaModes', 'autoModelByRating', 'reviewParserInput', 'placeInStory', 'panelAlsoInMessage', 'absentFallback', 'quickRegenButton', 'quickTogglePlace', 'paramPresets', 'snapshots', 'snapshotId'];

/**
 * Keys of parser / comfy all modes share: the API settings, and which part of a message is the story (that
 * depends on the chat, not the image model). The rest of those objects (how much the parser reads, the workflow,
 * models, sampling …) is per mode, like every key not listed here.
 */
export const SHARED_PARSER_KEYS = ['source', 'provider', 'providerStore', 'flex', 'vertexRegion', 'vertexProject', 'customUrl', 'customKey', 'customModel', 'profileId', 'plugModels', 'stream', 'earlyDraw', 'inReply', 'replyBlockDepth', 'temperature', 'maxTokens', 'extraBody', 'models', 'timeoutSec', 'retries', 'thinking', 'thinkingEffort', 'thinkingFormat', 'storyTagOnly', 'storyTag', 'ignoreTags', 'hideCharName', 'multiScene', 'maxScenes', 'sceneDensity', 'prelude', 'toolCall', 'toolChoice'];
export const SHARED_COMFY_KEYS = ['url', 'browserUrl', 'mode', 'lists'];
const SHARED_NESTED = { parser: SHARED_PARSER_KEYS, comfy: SHARED_COMFY_KEYS };

/**
 * 图片显示 (position, side layout, size, versions kept, the side panel's place): stored with each profile, but a
 * mode switch within a profile keeps them, so the pictures stay where they are whichever model draws them.
 */
export const DISPLAY_KEYS = ['imagePosition', 'imagePositionNarrow', 'sideWidth', 'sideTextWrap', 'imageMaxWidth', 'maxVersions', 'panel'];

export function currentMode() {
    return normalizeMode(getSettings().modelMode);
}

export function modeLabel(mode = currentMode()) {
    return MODEL_LABELS[normalizeMode(mode)];
}

export function isAnimaMode() {
    return currentMode() === MODEL_ANIMA;
}

/**
 * How prompts are written: 'krea2' (English sentences), 'anima' (Danbooru tags) or 'anima-natural' (Anima with
 * the "英文自然语言" switch: English sentences for the anime model).
 */
export function promptStyle() {
    const mode = currentMode();
    return mode === MODEL_ANIMA && getSettings().naturalLanguage ? 'anima-natural' : mode;
}

/**
 * MOSS-Image's 提示词语言 (the setting chinesePrompt): 'zh' — 中文, the picture is written in Chinese (character tags
 * and trigger words as they are); 'mixed' — 中英混写, in Chinese and English as the writer likes; 'en' — English, the
 * default, and always in the other modes.
 */
export function promptLanguage() {
    if (currentMode() !== MODEL_MOSS) return 'en';
    const value = getSettings().chinesePrompt;
    return value === 'mixed' ? 'mixed' : value ? 'zh' : 'en';
}

/** MOSS-Image with 中文提示词: the picture is written in Chinese (the extension's own lines are Chinese too). */
export function chinesePrompt() {
    return promptLanguage() === 'zh';
}

/** The mode a floor was last drawn in (floors from before the Anima mode were drawn with Krea 2). */
export function floorMode(data) {
    return normalizeMode(data?.modelMode);
}

/** The mode one picture version was drawn in (pictures from before the Anima mode are Krea 2's). */
export function imageMode(image) {
    return normalizeMode(image?.mode);
}

/** A copy of one mode's own settings: everything except the shared keys. */
export function extractModeSettings(settings) {
    const own = {};
    for (const [key, value] of Object.entries(settings)) {
        if (SHARED_KEYS.includes(key)) continue;
        if (SHARED_NESTED[key] && isPlainObject(value)) {
            own[key] = {};
            for (const [inner, innerValue] of Object.entries(value)) {
                if (!SHARED_NESTED[key].includes(inner)) own[key][inner] = structuredClone(innerValue);
            }
        } else {
            own[key] = structuredClone(value);
        }
    }
    return own;
}

/** Removes the active mode's own settings from the flat object, keeping the shared ones. */
export function clearModeSettings(settings) {
    for (const key of Object.keys(settings)) {
        if (SHARED_KEYS.includes(key)) continue;
        if (SHARED_NESTED[key] && isPlainObject(settings[key])) {
            for (const inner of Object.keys(settings[key])) {
                if (!SHARED_NESTED[key].includes(inner)) delete settings[key][inner];
            }
        } else {
            delete settings[key];
        }
    }
}

/** Copies a stored mode's own settings into the flat object (shared keys in the copy are ignored). */
export function applyModeSettings(settings, own) {
    for (const [key, value] of Object.entries(own ?? {})) {
        if (SHARED_KEYS.includes(key)) continue;
        if (SHARED_NESTED[key] && isPlainObject(value)) {
            if (!isPlainObject(settings[key])) settings[key] = {};
            for (const [inner, innerValue] of Object.entries(value)) {
                if (!SHARED_NESTED[key].includes(inner)) settings[key][inner] = structuredClone(innerValue);
            }
        } else {
            settings[key] = structuredClone(value);
        }
    }
}

/**
 * Where a profile is kept in modeStore. Each user persona has its own profile (when "每个用户人设使用独立档案" is
 * on), and each profile has a side per mode (Krea 2, Anima, MOSS-Image): key "mode@persona". Without per-persona
 * profiles the key is just the mode (also what versions before profiles stored).
 */
export function slotKey(mode, persona) {
    return persona ? `${normalizeMode(mode)}@${persona}` : normalizeMode(mode);
}

/**
 * Makes (mode, persona) the active profile: the current one goes into modeStore, the target comes out of it.
 * A profile used for the first time (a new persona, or a mode a persona never used) starts from that mode's
 * defaults, except for the display settings: a mode switch within the same profile keeps them (DISPLAY_KEYS).
 * Each persona's mode is remembered, so switching to it switches the mode too.
 * Synchronous and done on the settings object itself. Returns false when nothing changes.
 */
export function swapProfile(mode, persona) {
    const settings = getSettings();
    const fromMode = normalizeMode(settings.modelMode);
    const toMode = normalizeMode(mode);
    const fromPersona = String(settings.profilePersona || '');
    const toPersona = String(persona || '');
    const from = slotKey(fromMode, fromPersona);
    const to = slotKey(toMode, toPersona);
    if (toPersona) settings.personaModes[toPersona] = toMode;
    if (from === to) return false;
    const store = settings.modeStore;
    const saved = isPlainObject(store[to]) ? store[to] : {};
    // Same profile, another model: the pictures stay where they are.
    const display = fromPersona === toPersona
        ? Object.fromEntries(DISPLAY_KEYS.filter(key => settings[key] !== undefined).map(key => [key, structuredClone(settings[key])]))
        : {};
    store[from] = extractModeSettings(settings);
    delete store[to];
    clearModeSettings(settings);
    applyModeSettings(settings, saved);
    Object.assign(settings, display);
    settings.modelMode = toMode;
    settings.profilePersona = toPersona;
    fillDefaults(settings, modeDefaults(toMode));
    // Adds the mode's built-in parser presets if the stored copy lacks any.
    getSettings();
    return true;
}

/** Switches the image model mode within the current profile (and remembers it for the persona). */
export function swapModeSettings(target) {
    return swapProfile(target, getSettings().profilePersona);
}

/** The mode a persona used last; a persona never seen starts in the default mode (Krea 2). */
export function personaMode(persona) {
    const settings = getSettings();
    const remembered = settings.personaModes[persona];
    if (MODEL_MODES.includes(remembered)) return remembered;
    // Profiles from before modes were remembered: the mode that has a stored copy.
    const stored = MODEL_MODES.filter(mode => isPlainObject(settings.modeStore[slotKey(mode, persona)]));
    return stored.length === 1 ? stored[0] : normalizeMode(modeDefaults(MODEL_MODES[0]).modelMode);
}

/** Whether a persona has a profile yet (in any mode). */
export function hasProfile(persona) {
    const settings = getSettings();
    return settings.profilePersona === persona || MODEL_MODES.some(mode => isPlainObject(settings.modeStore[slotKey(mode, persona)]));
}

/**
 * Profiles turned on (or settings from before profiles): the current settings become `persona`'s profile,
 * including the other modes' copies kept under the plain mode keys.
 */
export function adoptProfile(persona) {
    const settings = getSettings();
    const store = settings.modeStore;
    for (const mode of MODEL_MODES) {
        if (isPlainObject(store[mode]) && !isPlainObject(store[slotKey(mode, persona)])) store[slotKey(mode, persona)] = store[mode];
        delete store[mode];
    }
    settings.profilePersona = persona;
    settings.personaModes[persona] = normalizeMode(settings.modelMode);
}

/** Profiles turned off: the current persona's settings become everyone's, its other-mode copies included. */
export function releaseProfile() {
    const settings = getSettings();
    const persona = settings.profilePersona;
    if (!persona) return;
    for (const mode of MODEL_MODES) {
        const own = settings.modeStore[slotKey(mode, persona)];
        if (isPlainObject(own)) settings.modeStore[mode] = structuredClone(own);
    }
    settings.profilePersona = '';
}

/** Key of another mode's copy within the current profile (for reset-all). */
export function otherSlotKey(mode) {
    return slotKey(mode, getSettings().profilePersona);
}
