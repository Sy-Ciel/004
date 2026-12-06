import { MODEL_MOSS, PARSED_FIELDS } from './constants.js';
import { currentMode, promptStyle } from './modes.js';
import { buildOutputRules, builtinParserPresets, extraOnlyRules } from './parserPresetDefaults.js';
import { getSettings, resolveMacros } from './utils.js';

/** Chinese names accepted in a preset's "fixed content" lines. */
const FIELD_ALIASES = {
    服装: 'outfit', 衣服: 'outfit', 穿着: 'outfit',
    动作: 'action', 姿势: 'action',
    表情: 'expression',
    神态: 'demeanor', 情绪: 'demeanor',
    场景: 'scene', 背景: 'scene',
    镜头: 'camera', 构图: 'camera',
    光线: 'lighting', 灯光: 'lighting',
    其他人物: 'others', 其他人: 'others',
    安全分级: 'rating', 分级: 'rating',
};

/**
 * Whether a preset lets the people who share the scene with the target into the picture (NPCs too): the default —
 * only a preset that switched it off keeps to the target. (A preset saved before the switch existed has none.)
 */
export function allowsOthers(preset) {
    return !!preset && preset.allowOthers !== false;
}

export function promptMode() {
    return getSettings().promptMode === 'ai' ? 'ai' : 'fixed';
}

export function outputRules(mode, allowOthers = false, negative = false, aspect = null, scenes = 0, place = false, absent = null, comic = null, layout = null) {
    return buildOutputRules(mode === 'ai' ? 'ai' : 'fixed', allowOthers, promptStyle(), negative, aspect, scenes, place, absent, comic, layout, sceneDensity());
}

/**
 * bbox 版面 (MOSS-Image, the setting parser.mossLayout): which pictures a picture preset has laid out with a box for
 * every person — 'always' (any with someone in it, the default) or 'others' (those with other people in them) — or
 * '' for none: switched off, another image model mode, a comic preset (which has a layout of its own), or 'others'
 * with a preset that keeps to the target.
 */
export function layoutWhen(preset = activeParserPreset()) {
    const when = getSettings().parser.mossLayout;
    if (currentMode() !== MODEL_MOSS || !['others', 'always'].includes(when)) return '';
    if (!preset || preset.comic === true) return '';
    return when === 'others' && !allowsOthers(preset) ? '' : when;
}

/**
 * bbox 版面 + 其他字段 (the setting parser.mossLayoutFields): a laid-out picture's prompt holds what its block says
 * beside the layout — the outfit, the place and the timeline analysis — not only the layout (see buildLayoutPrompt).
 */
export function layoutFields() {
    return getSettings().parser.mossLayoutFields !== 'layout';
}

/** Just the extra fields' rules (negative, aspect, earlier scenes, place, absent target), for custom system prompts that keep their own format. */
export function extraFieldRules(negative, aspect, scenes = 0, place = false, absent = null) {
    return extraOnlyRules(promptStyle(), negative, aspect, scenes, place, absent, sceneDensity());
}

/**
 * With 多张图, how many pictures a floor gets (the setting parser.sceneDensity): 'change' — only when the text moves
 * on to another time or place; 'moments' — one for every moment worth a picture; 'full' — as many as allowed.
 */
export function sceneDensity(parser = getSettings().parser) {
    return ['change', 'moments', 'full'].includes(parser.sceneDensity) ? parser.sceneDensity : 'moments';
}

/** What each choice is called in the settings. */
export const DENSITY_LABELS = { change: '换了时间或地点才多画', moments: '每个看点画一张', full: '尽量画满' };

/** The most pictures a floor can get: 多张图's pictures, or a comic's pages. */
export const MAX_PICTURES = 8;

/** Pictures per floor with 多张图 (2–8), or 0 when it is off. */
export function sceneLimit(parser = getSettings().parser) {
    if (!parser.multiScene) return 0;
    return Math.min(MAX_PICTURES, Math.max(2, Math.trunc(Number(parser.maxScenes)) || 3));
}

/** The active image model mode's built-in preset with this id (each mode has its own wording). */
export function builtinParserPreset(id) {
    return builtinParserPresets(currentMode()).find(preset => preset.id === id) ?? null;
}

export function findParserPreset(idOrName) {
    const presets = getSettings().parserPresets;
    const wanted = String(idOrName ?? '').trim().toLowerCase();
    if (!wanted) return null;
    return presets.find(preset => preset.id === idOrName)
        ?? presets.find(preset => String(preset.name).toLowerCase() === wanted)
        ?? presets.find(preset => String(preset.name).toLowerCase().includes(wanted))
        ?? null;
}

/** The selected preset, falling back to the built-in story preset. */
export function activeParserPreset() {
    const settings = getSettings();
    return settings.parserPresets.find(preset => preset.id === settings.parserPresetId)
        ?? settings.parserPresets.find(preset => preset.id === 'story')
        ?? structuredClone(builtinParserPresets(currentMode())[0]);
}

/**
 * Reads "field: value" lines (outfit/action/… or 服装/动作/…). Unknown names are ignored.
 * @returns {Record<string, string>}
 */
export function parseFixedFields(text) {
    const fields = {};
    for (const line of String(text ?? '').split('\n')) {
        const match = line.match(/^\s*([A-Za-z一-龥]+)\s*[:：]\s*(.+?)\s*$/);
        if (!match) continue;
        const name = match[1];
        const field = PARSED_FIELDS.includes(name.toLowerCase()) ? name.toLowerCase() : FIELD_ALIASES[name];
        if (field) fields[field] = resolveMacros(match[2]);
    }
    return fields;
}

/** Resolution override of a preset, or null to use the global ComfyUI resolution. */
export function presetResolution(preset) {
    const width = Number(preset?.width) || 0;
    const height = Number(preset?.height) || 0;
    return width >= 256 && height >= 256 ? { width, height } : null;
}
