/**
 * 分段 CFG: the sampling in three parts, each with a CFG of its own — the first step (or steps) at a low CFG or
 * CFG 1, then a few steps at the CFG of 出图参数 to settle the picture, and the rest at CFG 1. Made for few-step
 * setups (a distilled / DMD speed-up LoRA): a few steps with a real CFG and the negative prompt keep the picture in
 * shape, the others run at CFG 1, where the negative prompt is not computed at all (half the time for the step).
 *
 * In ComfyUI these are KSamplerAdvanced nodes handing the latent on: the first adds the noise, each stops where the
 * next begins (end_at_step = the next one's start_at_step) and passes on its leftover noise, the last one denoises to
 * the end (see addCfgStages in comfy.js).
 */

/** One step at CFG 1, four at the CFG of 出图参数, the rest at CFG 1. */
export const CFG_STAGE_DEFAULTS = { leadSteps: 1, lead: 1, mainSteps: 4 };

/** The CFG every part falls back to at the end. */
const END_CFG = 1;

/** A number of steps: whole, not below 0; `fallback` for something that is not a number. */
function count(value, fallback) {
    const number = Math.trunc(Number(value));
    return Number.isFinite(number) && String(value ?? '').trim() !== '' ? Math.max(0, number) : fallback;
}

/**
 * The fields as they are used: how many steps the sampling opens with and at which CFG, and how many steps then
 * run at the CFG of 出图参数. A CFG left empty (or 0) is 1.
 * @returns {{ leadSteps: number, lead: number, mainSteps: number }}
 */
export function cfgStageSettings(comfy) {
    const lead = Number(comfy?.cfgLead);
    return {
        leadSteps: count(comfy?.cfgLeadSteps, CFG_STAGE_DEFAULTS.leadSteps),
        lead: Number.isFinite(lead) && lead > 0 ? lead : CFG_STAGE_DEFAULTS.lead,
        mainSteps: count(comfy?.cfgMainSteps, CFG_STAGE_DEFAULTS.mainSteps),
    };
}

/**
 * The parts of a sampling of `steps` steps drawn at `cfg`: which steps each takes (from, counted from 0, up to but
 * not including `to`) and its CFG. Parts without a step are left out, neighbours with the same CFG are one part —
 * so one part means the whole sampling at one CFG.
 * @returns {{ from: number, to: number, cfg: number }[] | null} null when 分段 CFG is off
 */
export function cfgSchedule(comfy, steps, cfg) {
    if (!comfy?.cfgStaged) return null;
    const total = Math.max(1, Math.trunc(Number(steps)) || 1);
    const { leadSteps, lead, mainSteps } = cfgStageSettings(comfy);
    const leadEnd = Math.min(leadSteps, total);
    const mainEnd = Math.min(leadEnd + mainSteps, total);
    const parts = [
        { from: 0, to: leadEnd, cfg: lead },
        { from: leadEnd, to: mainEnd, cfg: Number(cfg) },
        { from: mainEnd, to: total, cfg: END_CFG },
    ].filter(part => part.to > part.from);
    const merged = [];
    for (const part of parts) {
        const before = merged.at(-1);
        if (before && before.cfg === part.cfg) before.to = part.to;
        else merged.push({ ...part });
    }
    return merged;
}

/** 「第 1 步 CFG 1 → 第 2–5 步 CFG 2 → 第 6–10 步 CFG 1」 (steps counted from 1, as they are read). */
export function describeCfgSchedule(schedule) {
    return schedule.map(part => `第 ${part.to - part.from > 1 ? `${part.from + 1}–${part.to}` : part.from + 1} 步 CFG ${part.cfg}`).join(' → ');
}

/** Whether a negative prompt does anything in a sampling of these parts (at CFG 1 it is not computed). */
export function scheduleUsesNegative(schedule) {
    return schedule.some(part => part.cfg !== 1);
}

/** What is off about these settings for a sampling of `steps` steps at `cfg` (nothing when they are fine). */
export function cfgStageWarnings(comfy, steps, cfg) {
    const schedule = cfgSchedule({ ...comfy, cfgStaged: true }, steps, cfg);
    const { leadSteps, mainSteps } = cfgStageSettings(comfy);
    const notes = [];
    if (schedule.length === 1) notes.push(`每一步都是 CFG ${schedule[0].cfg}，和不分段一样${Number(cfg) === 1 ? '（上面的「CFG」是 1：中间那几步用的就是它，改成 2 左右才有分段的效果）' : ''}`);
    else if (leadSteps + mainSteps >= Math.trunc(Number(steps))) notes.push(`步数只有 ${Math.trunc(Number(steps))}，开头和中间已经用完，没有留给 CFG 1 收尾的步数`);
    return notes;
}
