/**
 * 一键开关: turns the extension on and off (the setting 「启用」) without opening the settings, so pictures can be
 * stopped for a while. Off: no new picture (automatic or by hand, see enqueue) and nothing added to the main AI's
 * prompt; pictures already made still show. Where it is (quickTogglePlace): in the wand menu by the chat input (one
 * more tap, so it is not hit by accident), as a 🖼 button left of the chat input, or nowhere.
 *
 * 只写提示词，不出图 (the setting promptOnly), the wand menu's second switch: nothing is sent to ComfyUI, but with
 * 提示词和正文一起出 the main AI goes on writing its picture blocks, which can be drawn later (a floor's own button
 * draws from them once the switch is off). Without 提示词和正文一起出 nobody writes a prompt then: the same as 「启用」
 * off.
 */
import { promptsInReply } from './inReply.js';
import { cancelAllJobs, cancelUpscales, hasActiveJobs, resumeUpscales } from './pipeline.js';
import { updateRatingPrompt } from './rating.js';
import { updateStatusPrompt } from './statusBar.js';
import { drawingOn, getSettings, saveSettings } from './utils.js';

const BUTTON_ID = 'ctp_quick_toggle';
const MENU_ID = 'ctp_wand_toggle';
const HOLD_ID = 'ctp_wand_hold';

function toggle() {
    setEnabled(!getSettings().enabled);
}

/** The 🖼 button left of the chat input, next to the wand. */
function inputButton() {
    let button = $(`#${BUTTON_ID}`);
    if (button.length) return button;
    const form = $('#leftSendForm');
    if (!form.length) return button;
    button = $(`<div id="${BUTTON_ID}" class="fa-solid fa-image interactable" role="button" tabindex="0"></div>`);
    button.on('click', toggle);
    button.on('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        toggle();
    });
    form.append(button);
    return button;
}

/** The wand menu's 「ComfyUI 配图：开 / 关」, next to its 「为最新楼层生成配图」. */
function menuItem() {
    let item = $(`#${MENU_ID}`);
    if (item.length) return item;
    const menu = $('#extensionsMenu');
    if (!menu.length) return item;
    item = $(`<div id="${MENU_ID}" class="list-group-item flex-container flexGap5" role="button">
        <div class="fa-solid extensionsMenuExtensionButton"></div>
        <span></span>
    </div>`);
    item.on('click', toggle);
    const generate = $('#ctp_wand');
    if (generate.length) generate.before(item);
    else menu.append(item);
    return item;
}

/** The wand menu's 「只写提示词，不出图：开 / 关」, under 「ComfyUI 配图：开 / 关」 (above 「为最新楼层生成配图」). */
function holdItem() {
    let item = $(`#${HOLD_ID}`);
    if (item.length) return item;
    const menu = $('#extensionsMenu');
    if (!menu.length) return item;
    item = $(`<div id="${HOLD_ID}" class="list-group-item flex-container flexGap5" role="button">
        <div class="fa-solid extensionsMenuExtensionButton"></div>
        <span></span>
    </div>`);
    item.on('click', () => setPromptOnly(!getSettings().promptOnly));
    // What it does depends on who writes the prompts (提示词和正文一起出), which may have changed since it was shown.
    item.on('mouseenter focus', () => item.attr('title', holdTitle(getSettings())));
    const generate = $('#ctp_wand');
    if (generate.length) generate.before(item);
    else menu.append(item);
    return item;
}

/** What 只写提示词，不出图 does as things are set, for the switch's tooltip. */
function holdTitle(settings) {
    if (!settings.enabled) return '配图是关着的（上面的开关）：这一项现在不起作用';
    const inReply = promptsInReply(settings);
    if (settings.promptOnly) {
        return inReply
            ? '现在：正文 AI 照常写配图提示词，但不发给 ComfyUI 画图。点一下恢复出图'
            : '现在：不出图，也没有谁写提示词（「提示词和正文一起出」没开），和关闭配图一样。点一下恢复出图';
    }
    return inReply
        ? '点一下：正文 AI 照常写配图提示词，但不发给 ComfyUI 画图（以后想画哪一楼，关掉这一项再点那一楼的生成按钮）'
        : '点一下：不出图。现在没有打开「提示词和正文一起出」，没有谁写提示词，所以和关闭配图一样';
}

/** Puts the switch where the settings say, showing whether pictures are on. */
export function updateQuickToggle() {
    const settings = getSettings();
    const place = ['wand', 'input', 'none'].includes(settings.quickTogglePlace) ? settings.quickTogglePlace : 'wand';
    const on = !!settings.enabled;
    if (place === 'input') {
        inputButton()
            .toggleClass('ctp-on', on)
            .toggleClass('ctp-off', !on)
            .attr('aria-pressed', String(on))
            .attr('title', on ? 'ComfyUI 角色配图：开（点一下关闭配图）' : 'ComfyUI 角色配图：关（点一下打开）');
    } else {
        $(`#${BUTTON_ID}`).remove();
    }
    if (place === 'wand') {
        const item = menuItem();
        item.toggleClass('ctp-on', on).toggleClass('ctp-off', !on).attr('aria-pressed', String(on))
            .attr('title', on ? '现在会配图，点一下关闭（不再生成新图，已有的图照常显示）' : '现在不配图，点一下打开');
        item.children('.extensionsMenuExtensionButton').toggleClass('fa-toggle-on', on).toggleClass('fa-toggle-off', !on);
        item.children('span').text(on ? 'ComfyUI 配图：开' : 'ComfyUI 配图：关');
    } else {
        $(`#${MENU_ID}`).remove();
    }
    // The second switch is the wand menu's, unless no switch is wanted on the chat screen at all.
    if (place !== 'none') {
        const held = !!settings.promptOnly;
        const item = holdItem();
        // (After the first switch when that one is in the menu too.)
        const first = $(`#${MENU_ID}`);
        if (first.length && !first.next().is(item)) first.after(item);
        item.toggleClass('ctp-on', held && on).toggleClass('ctp-off', !held || !on).toggleClass('ctp-idle', !on).attr('aria-pressed', String(held))
            .attr('title', holdTitle(settings));
        item.children('.extensionsMenuExtensionButton').toggleClass('fa-toggle-on', held).toggleClass('fa-toggle-off', !held);
        item.children('span').text(held ? '只写提示词，不出图：开' : '只写提示词，不出图：关');
    } else {
        $(`#${HOLD_ID}`).remove();
    }
}

/**
 * What follows either switch wherever it was flipped: the main AI's instructions (status bar, picture rating), the
 * switches themselves, and pictures in the making, which stop when pictures go off or are held (pictures waiting
 * for the upscale model wait until they are on again). Returns whether any were cancelled.
 */
export function applyEnabled() {
    updateStatusPrompt();
    updateRatingPrompt();
    updateQuickToggle();
    // (只写提示词，不出图 keeps everything from ComfyUI as off does.)
    if (drawingOn()) {
        resumeUpscales();
        return false;
    }
    cancelUpscales();
    if (!hasActiveJobs()) return false;
    cancelAllJobs();
    return true;
}

/** Turns the extension on or off (the switch, /ctimg-enable); the 「启用」 box in the settings follows. */
export function setEnabled(on) {
    const settings = getSettings();
    settings.enabled = !!on;
    saveSettings();
    $('.ctp-settings [data-ctp="enabled"]').prop('checked', settings.enabled);
    const cancelled = applyEnabled();
    if (settings.enabled) {
        toastr.success('配图已打开', 'ComfyUI 角色配图', { timeOut: 2000 });
    } else {
        toastr.info(`配图已关闭：不再生成新图，已有的图照常显示${cancelled ? '；正在进行的配图已取消' : ''}`, 'ComfyUI 角色配图', { timeOut: 3000 });
    }
}

/** Turns 只写提示词，不出图 on or off (the wand menu, /ctimg-hold); its box in the settings follows. */
export function setPromptOnly(on) {
    const settings = getSettings();
    settings.promptOnly = !!on;
    saveSettings();
    $('.ctp-settings [data-ctp="promptOnly"]').prop('checked', settings.promptOnly);
    const cancelled = applyEnabled();
    const title = 'ComfyUI 角色配图';
    if (!settings.promptOnly) {
        toastr.success(settings.enabled ? '「只写提示词，不出图」已关闭：恢复出图。之前只写了提示词的楼层，点它的生成按钮就按写好的提示词画' : '「只写提示词，不出图」已关闭（配图总开关还关着）', title, { timeOut: 4000 });
    } else if (!settings.enabled) {
        toastr.info('「只写提示词，不出图」已打开；配图总开关现在是关着的，等它打开后才起作用', title, { timeOut: 4000 });
    } else if (promptsInReply(settings)) {
        toastr.info(`「只写提示词，不出图」已打开：正文 AI 照常写配图提示词，但不发给 ComfyUI${cancelled ? '；正在进行的配图已取消' : ''}`, title, { timeOut: 4000 });
    } else {
        toastr.info(`「只写提示词，不出图」已打开：现在没有打开「提示词和正文一起出」，没有谁写提示词，效果和关闭配图一样（不请求解析模型，不出图）${cancelled ? '；正在进行的配图已取消' : ''}`, title, { timeOut: 6000 });
    }
}
