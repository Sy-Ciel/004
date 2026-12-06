import { builtinWorkflowName, fetchModelLists, loadBuiltinWorkflow, parseWorkflow, prepareWorkflow, testConnection } from './comfy.js';
import {
    ANIMA_NEGATIVE,
    ANIMA_TURBO,
    EXTRA_KEY,
    FKEY_NEGATIVE,
    FKEY_PREFIX,
    FKEY_SETTINGS,
    FKEY_TRIGGER,
    MODEL_ANIMA,
    MODEL_KREA2,
    MODEL_MODES,
    MODEL_MOSS,
    MOSS_NEGATIVE,
    MOSS_QUALITY,
    OFFICIAL_ANIMA,
    OFFICIAL_KREA2_TURBO,
    OFFICIAL_MOSS,
    TARGET_AUTO,
    TARGET_CHAR,
    TARGET_USER,
    makeId,
    modeDefaults,
    normalizeMode,
    resolutionPresets,
} from './constants.js';
import { lastFloorId, showChatDebug, showDryRun, showParserPreview } from './debug.js';
import { downloadMossSkill, importMossSkill, mossSkillStatus } from './mossSkill.js';
import { injectMessageButtons } from './messageButtons.js';
import { applyEnabled, updateQuickToggle } from './quickToggle.js';
import { DISPLAY_KEYS, SHARED_COMFY_KEYS, SHARED_PARSER_KEYS, currentMode, modeLabel, adoptProfile, hasProfile, otherSlotKey, personaMode, releaseProfile, swapModeSettings, swapProfile } from './modes.js';
import { resetPanelForMode, resetPanelGeometry } from './panel.js';
import { bindPickers, getPath, readInput, registerPickerList, registerPickerOwner, renderPicker, renderPickers, setPath, writeInput } from './form.js';
import { openRouterWebsite, plugConnection, plugModel, plugModelList } from './plug.js';
import { MAX_PICTURES, sceneLimit } from './parserPresets.js';
import { initParserPresetUi, refreshParserPresetUi } from './ui-parser-presets.js';
import { applyCardParamPreset, initParamPresetUi, refreshParamPresetUi } from './ui-param-presets.js';
import { initRenderProfileUi, refreshRenderProfileUi, refreshRenderProfileUsage, resetRenderProfileSelection } from './ui-render-profiles.js';
import { initSnapshotUi, refreshSnapshotUi } from './ui-snapshots.js';
import { renderProfileFor, sanitizeRenderProfile } from './renderProfiles.js';
import { buildStatusInstruction, updateStatusPrompt } from './statusBar.js';
import { updateRatingPrompt } from './rating.js';
import { buildReplyInstruction, callParser, parseExtraBody, updateReplyPrompt } from './parser.js';
import { PROVIDERS, nativeProvider, providerOf, providerUrl, switchProvider, usesFlex } from './providers.js';
import { listVertexModels } from './vertex.js';
import { cancelAllJobs, enqueue, hasActiveJobs, planLoraLines, renderPlan } from './pipeline.js';
import { renderAll } from './render.js';
import { baseSize } from './resolution.js';
import { describeSlg, slgWarnings } from './slg.js';
import { cfgSchedule, cfgStageWarnings, describeCfgSchedule } from './cfgStages.js';
import { GEMINI_ROOM, describeThinking, formatHasEffort, thinkingFormat } from './thinking.js';
import { currentPersona, findPresetById, findUserPreset, personaList, presetForName, presetName, resolveUserPreset } from './targets.js';
import { ctx, errorMessage, escapeHtml, getSettings, isPlainObject, roundTo16, saveSettings, truncate } from './utils.js';

const SETTINGS_URL = new URL('../settings.html', import.meta.url);
const UI_WORKFLOW_URL = new URL('../workflows/krea2_turbo_t2i_lora_ui.json', import.meta.url);

/** Texts of the settings panel that depend on the image model mode. */
const MODE_TEXT = {
    [MODEL_KREA2]: {
        megapixels: 'Krea 2 Turbo 适合约 1–2 MP',
        maxMegapixels: 4.2,
        official: '恢复为官方 Krea 2 Turbo 模板的设置',
        negativePlaceholder: '内置 Krea 2 Turbo 工作流用 CFG 1，不使用反向提示词',
        negativeHint: 'Krea 2 的内置工作流（Turbo，CFG 1）不使用反向提示词；这里填的只对会用到反向提示词的自定义工作流有用。',
        triggerPlaceholder: '例：风格 LoRA 的触发词（留空 = 不加）',
    },
    [MODEL_ANIMA]: {
        megapixels: 'Anima 按约 1 MP 训练，太大容易重复人物、多出肢体',
        maxMegapixels: 1.6,
        official: '恢复为官方 Anima 模板的设置',
        negativePlaceholder: ANIMA_NEGATIVE,
        negativeHint: 'Anima 用真正的反向提示词（CFG 4）；默认是官方模板的那一段。用 Turbo LoRA（CFG 1）时反向提示词基本不起作用。',
        triggerPlaceholder: '例：LoRA 触发词、@画师名（留空 = 不加）',
    },
    [MODEL_MOSS]: {
        megapixels: 'MOSS-Image 推荐约 1、1.5 或 2 MP（最大约 4 MP）',
        maxMegapixels: 2.2,
        official: '恢复为官方 MOSS-Image 模板的设置',
        negativePlaceholder: MOSS_NEGATIVE,
        negativeHint: 'MOSS-Image 用真正的反向提示词（CFG 2.5）；默认是官方模板推荐的那一段。它以 nsfw 开头，会让模型避开成人内容，要画这类画面就把 nsfw 删掉。',
        triggerPlaceholder: '例：<|artist|>fkey<|/artist|> 或 LoRA 触发词（留空 = 不加）',
    },
};

function modeText() {
    return MODE_TEXT[currentMode()];
}

let selectedPresetId = null;

function listsSummary() {
    const lists = getSettings().comfy.lists || {};
    const count = key => (lists[key]?.length ? lists[key].length : '—');
    return `已缓存列表：扩散模型 ${count('unet')} · 文本编码器 ${count('clip')} · VAE ${count('vae')} · LoRA ${count('lora')} · 采样器 ${count('sampler')}`;
}

/** Fixed width × height, or the resolution selector (aspect ratio × pixel count). */
function updateSizeVisibility() {
    const selector = getSettings().comfy.sizeMode === 'selector';
    $('#ctp_size_fixed').toggle(!selector);
    $('#ctp_size_selector').toggle(selector);
}

function updateMegapixels() {
    const { comfy } = getSettings();
    const { width, height } = baseSize(comfy);
    const mp = (Number(width) * Number(height)) / 1e6;
    const element = $('#ctp_mp');
    const text = modeText();
    const selector = comfy.sizeMode === 'selector' ? `宽高比 ${baseSize(comfy).aspect} → ` : '';
    const base = `${selector}${width}×${height} ≈ ${mp.toFixed(2)} MP。会自动对齐到 16 的倍数，${text.megapixels}。`;
    const tooBig = mp > text.maxMegapixels;
    element.text(tooBig ? `${base} 当前远超推荐范围，容易出现重复人物、多余肢体，也更慢。` : base);
    element.toggleClass('ctp-warn', tooBig);
}

/** What the thinking settings will send, and whether the effort applies. */
function updateThinkingHint() {
    const { parser } = getSettings();
    const format = thinkingFormat(parser);
    const vertex = nativeProvider(parser) === 'vertex';
    // Only the thinking.type format of the OpenAI-compatible providers has no effort.
    const noEffort = parser.source === 'custom' && !vertex && !formatHasEffort(format);
    const effortUsed = parser.thinking === 'on' && !noEffort && parser.source !== 'main';
    $('#ctp_thinking_effort').prop('disabled', !effortUsed);
    // 酒馆 API 连接: what goes to SillyTavern, 默认 included (it is the plug's own setting, not nothing).
    const text = parser.source === 'plug' ? `${describeThinking(parser)}${plugThinkingNote(parser)}` : parser.thinking === 'default'
        ? `默认：不发送任何思考参数，模型按它自己的默认方式思考或不思考。${vertex ? `Gemini 3 及之后的模型默认会思考，思考也算在输出里：这时「最大输出」不到 ${GEMINI_ROOM} 的按 ${GEMINI_ROOM} 发送。` : ''}`
        : `${describeThinking(parser)}${noEffort && parser.thinking === 'on' ? '。这种格式只有开 / 关，没有强度' : ''}`;
    $('#ctp_thinking_hint').text(text);
}

/** 附加请求参数: what it is for (behind its ⓘ), and what is wrong with the JSON typed in, if anything. */
function validateExtraBody() {
    $('#ctp_extra_body_help').text(nativeProvider() === 'vertex'
        ? '会合并进 Gemini 的请求体（generateContent），例如 {"generationConfig": {"topP": 0.9}}。Key 保存在酒馆扩展设置里，由浏览器直接发给 Google。'
        : '会合并进请求体。思考模型（GLM、DeepSeek-R1 等）容易把输出额度用在思考上导致返回空内容，可以在这里关闭思考。Key 保存在酒馆扩展设置里，经酒馆后端转发。');
    let problem = '';
    try {
        parseExtraBody();
    } catch (error) {
        problem = error.message;
    }
    $('#ctp_extra_body_hint').text(problem);
}

/**
 * 跳层引导 (MOSS-Image): what the layers and the start / end do as they are set, and what is off about them. The
 * fields stay in view while it is switched off, dimmed.
 */
function updateSlgUi() {
    const { comfy } = getSettings();
    const warnings = comfy.slg ? slgWarnings(comfy) : [];
    const custom = comfy.workflowSource === 'custom' ? String(comfy.workflow ?? '').trim() : '';
    if (comfy.slg && custom && !custom.includes('%slg_layers%')) warnings.push('自定义工作流里没有 %slg_layers% 占位符，跳层引导不起作用');
    else if (comfy.slg && custom && !custom.includes('%slg_start%') && !custom.includes('%slg_end%')) warnings.push('自定义工作流里没有 %slg_start% / %slg_end%，开始和结束按工作流里写的');
    $('#ctp_slg_options').toggleClass('ctp-dim', !comfy.slg);
    $('#ctp_slg_state')
        .text(`${comfy.slg ? '' : '现在关着。打开后：'}${describeSlg(comfy)}${warnings.length ? `。${warnings.join('；')}` : ''}`)
        .toggleClass('ctp-warn', warnings.length > 0);
}

/**
 * 一楼画几张: one choice for two settings — 1 = 多张图 off, 2–8 = on with that many pictures at most. How many of
 * them (画多少) only matters with more than one.
 */
function updateSceneCountUi() {
    const { parser } = getSettings();
    $('#ctp_scene_count').val(String(sceneLimit(parser) || 1));
    $('#ctp_scene_density').toggleClass('ctp-dim', !parser.multiScene).prop('disabled', !parser.multiScene);
}

function initSceneCount() {
    $('#ctp_scene_count').on('change', function () {
        const count = Math.trunc(Number(this.value)) || 1;
        const { parser } = getSettings();
        parser.multiScene = count > 1;
        if (count > 1) parser.maxScenes = Math.min(MAX_PICTURES, count);
        saveSettings();
        updateSceneCountUi();
    });
    updateSceneCountUi();
}

/**
 * 分段 CFG: which steps get which CFG as things are set (the steps and CFG of 出图参数), and what is off about it. The
 * fields stay in view while it is switched off, dimmed.
 */
function updateCfgStagesUi() {
    const { comfy } = getSettings();
    const defaults = modeDefaults(currentMode()).comfy;
    const steps = Number(comfy.steps) || defaults.steps;
    const cfg = Number(comfy.cfg) || defaults.cfg;
    const warnings = comfy.cfgStaged ? cfgStageWarnings(comfy, steps, cfg) : [];
    const custom = comfy.workflowSource === 'custom' ? String(comfy.workflow ?? '').trim() : '';
    if (comfy.cfgStaged && custom && !/"class_type"\s*:\s*"KSampler"/.test(custom)) warnings.push('自定义工作流里没有 KSampler 节点，分段 CFG 加不上');
    $('#ctp_cfg_stage_options').toggleClass('ctp-dim', !comfy.cfgStaged);
    $('#ctp_cfg_stage_state')
        .text(`${comfy.cfgStaged ? '' : '现在关着。打开后：'}共 ${steps} 步，${describeCfgSchedule(cfgSchedule({ ...comfy, cfgStaged: true }, steps, cfg))}${warnings.length ? `。${warnings.join('；')}` : ''}`)
        .toggleClass('ctp-warn', warnings.length > 0);
}

function onSettingChanged(path) {
    if (['debug', 'imagePosition', 'imagePositionNarrow', 'sideWidth', 'sideTextWrap', 'imageMaxWidth', 'placeInStory', 'panelAlsoInMessage'].includes(path)) renderAll();
    if (path === 'imagePosition') {
        updateSideOptionsVisibility();
        // A remembered panel position belongs to the old side.
        resetPanelGeometry();
    }
    if (path === 'quickRegenButton') injectMessageButtons();
    if (path === 'quickTogglePlace') updateQuickToggle();
    // Off stops pictures in the making too, as the 🖼 switch by the chat input does.
    if (path === 'enabled' && applyEnabled()) toastr.info('配图已关闭，正在进行的配图已取消', 'ComfyUI 角色配图');
    // 只写提示词，不出图 stops them too; what it does depends on who writes the prompts.
    if (path === 'promptOnly' && applyEnabled()) toastr.info('现在不出图，正在进行的配图已取消', 'ComfyUI 角色配图');
    if (path === 'parser.inReply') updateQuickToggle();
    if (path === 'parser.mossLayout') applyModeChrome();
    if (path === 'parser.source') updateSourceVisibility();
    if (path.startsWith('parser.')) {
        updateThinkingHint();
        updateFlexUi();
    }
    if (path === 'perPersonaProfiles') {
        // Turning profiles on makes the current settings this persona's; off keeps them for everyone.
        if (getSettings().perPersonaProfiles) {
            if (currentPersona()) adoptProfile(currentPersona());
        } else {
            releaseProfile();
        }
        saveSettings();
        updateProfileLabel();
    }
    if (path === 'parser.extraBody') validateExtraBody();
    if (path === 'comfy.workflowSource') updateWorkflowVisibility();
    if (path.startsWith('comfy.slg') || path.startsWith('comfy.workflow')) updateSlgUi();
    if (path.startsWith('comfy.cfg') || path === 'comfy.steps' || path.startsWith('comfy.workflow')) updateCfgStagesUi();
    if (path === 'enabled' || path === 'autoModelByRating') updateRatingPrompt();
    if (path === 'autoModelByRating') updateProfileLabel();
    if (path === 'enabled' || path.startsWith('statusBar.')) {
        updateStatusPrompt();
        updateStatusVisibility();
    }
    if (path === 'enabled' || path === 'parser.inReply') {
        updateReplyPrompt();
        updateStatusVisibility();
    }
    if (path === 'statusBar.label') renderAll();
    if (path === 'comfy.width' || path === 'comfy.height') {
        syncResolutionSelect();
        updateMegapixels();
    }
    if (['comfy.sizeMode', 'comfy.aspectRatio', 'comfy.megapixels'].includes(path)) {
        updateSizeVisibility();
        updateMegapixels();
    }
}

function bindSettings(root) {
    const settings = getSettings();
    root.querySelectorAll('[data-ctp]').forEach(element => {
        const path = element.dataset.ctp;
        writeInput(element, getPath(settings, path));
        const handler = () => {
            setPath(getSettings(), path, readInput(element));
            saveSettings();
            onSettingChanged(path);
        };
        element.addEventListener(element.tagName === 'SELECT' || element.type === 'checkbox' ? 'change' : 'input', handler);
        // A number shown with fixed decimals (0.500) goes back to that form once it is typed in.
        if (element.dataset.digits) element.addEventListener('change', () => writeInput(element, getPath(getSettings(), path)));
    });

    root.querySelectorAll('[data-reset]').forEach(link => {
        link.addEventListener('click', event => {
            event.preventDefault();
            const path = link.dataset.reset;
            setPath(getSettings(), path, structuredClone(getPath(modeDefaults(currentMode()), path)));
            saveSettings();
            const input = root.querySelector(`[data-ctp="${path}"]`);
            if (input) writeInput(input, getPath(getSettings(), path));
            onSettingChanged(path);
            toastr.success('已恢复默认');
        });
    });

    for (const id of ['ctp_width', 'ctp_height']) {
        const input = document.getElementById(id);
        input.addEventListener('change', () => {
            const key = id === 'ctp_width' ? 'width' : 'height';
            const rounded = roundTo16(input.value, modeDefaults(currentMode()).comfy[key]);
            if (String(rounded) !== input.value) {
                input.value = String(rounded);
                toastr.info(`已对齐到 16 的倍数：${rounded}`);
            }
            getSettings().comfy[key] = rounded;
            saveSettings();
            syncResolutionSelect();
            updateMegapixels();
        });
    }
}

function updateStatusVisibility() {
    $('#ctp_status_name').toggle(getSettings().statusBar.target === 'custom');
    // 提示词和正文一起出: its own options, and the parser section says it is not used.
    const inReply = !!getSettings().parser.inReply;
    $('#ctp_inreply_opts').toggle(inReply);
    $('#ctp_parser_inreply_note').toggle(inReply);
}

/** 提示词和正文一起出: what the main AI is told with each reply (as it would be now). */
async function previewReplyInstruction() {
    const { callGenericPopup, POPUP_TYPE } = ctx();
    let text;
    try {
        text = await buildReplyInstruction();
    } catch (error) {
        text = `（生成说明失败：${errorMessage(error)}）`;
    }
    text = ctx().substituteParams?.(text) ?? text;
    const enabled = getSettings().parser.inReply ? '' : '<p class="ctp-muted">（「提示词和正文一起出」现在是关闭的，打开后才会发给正文 AI）</p>';
    const where = '<p class="ctp-muted">默认作为系统消息放在聊天记录最后；在预设里写 <code>{{comfyRules}}</code> 就放在那个位置（不再自动插入）。</p>';
    await callGenericPopup(`<h3>发给正文 AI 的配图说明</h3>${enabled}${where}<pre class="ctp-pre">${escapeHtml(text)}</pre>`, POPUP_TYPE.TEXT, '', { wide: true, allowVerticalScrolling: true, okButton: '关闭' });
}

async function previewStatusInstruction() {
    const { callGenericPopup, POPUP_TYPE } = ctx();
    const text = ctx().substituteParams?.(buildStatusInstruction()) ?? buildStatusInstruction();
    const enabled = getSettings().statusBar.enabled ? '' : '<p class="ctp-muted">（状态栏现在是关闭的，打开后才会发给正文 AI）</p>';
    await callGenericPopup(`<h3>发给正文 AI 的状态栏说明</h3>${enabled}<pre class="ctp-pre">${escapeHtml(text)}</pre>`, POPUP_TYPE.TEXT, '', { wide: true, allowVerticalScrolling: true, okButton: '关闭' });
}

function updateSourceVisibility() {
    const source = getSettings().parser.source;
    $('.ctp-settings .ctp-source').each(function () {
        $(this).toggle(String(this.dataset.source).split(' ').includes(source));
    });
    if (source === 'profile') refreshProfiles();
    if (source === 'plug') updatePlugUi();
    updateProviderUi();
}

/* ---------------- 酒馆 API 连接（插头） ---------------- */

/** A Gemini SillyTavern sends no thinking settings for (it knows 2.5 and 3): the model thinks as it does by itself. */
function plugThinkingNote(parser) {
    const connection = plugConnection();
    if (!connection || !['makersuite', 'vertexai'].includes(connection.source)) return '';
    const model = plugModel(parser, connection).toLowerCase();
    return /^gemini-/.test(model) && !/^gemini-(?:2\.5|3)/.test(model) ? `。酒馆只给 Gemini 2.5 和 3 系列发思考参数，${model} 按它自己的默认方式思考（这里的思考设置对它不起作用）` : '';
}

/** The parser's model of the plug's source (plugModels[source]); the picker's field follows the plug's source. */
registerPickerOwner('plugPicker', () => {
    const { parser } = getSettings();
    if (!isPlainObject(parser.plugModels)) parser.plugModels = {};
    return parser.plugModels;
});

registerPickerList('plugModels', {
    items() {
        const connection = plugConnection();
        return connection ? plugModelList(connection.source) : [];
    },
    empty() {
        const connection = plugConnection();
        if (openRouterWebsite(connection)) return '和正文一样（OpenRouter 网站上设的模型）';
        return connection?.chatModel ? `和正文一样（现在是 ${connection.chatModel}）` : '和正文一样';
    },
});

const PLUG_HELP = '用酒馆自己的 API 连接发请求（酒馆顶上插头图标里选的那个接口）：接口、Key、反向代理、Vertex AI 的区域和认证方式都用那里的，请求由酒馆后端发出，和正文一样，这里不用再填 Key；只有模型可以另外选。比如正文用 Vertex AI 的 gemini-4-argon，配图解析用同一个 Vertex（同一个反向代理）的 gemini-3.8-flash。「和正文一样」= 插头里现在选的模型。列表是插头里这个接口自己的模型列表：在插头里换了接口、或者那边读到了新的模型列表后，点「刷新」；列表里没有的选「✏️ 手动输入…」。每个接口各记各的选择：插头换成别的接口时，这里自动换成那个接口上次选的模型。下面的温度、最大输出和思考模式照常发送（思考由酒馆按接口换成它的参数）。只支持 Chat Completion（聊天补全）类的接口。';

/** 酒馆 API 连接: what the plug is connected to, and the parser's model on it. */
function updatePlugUi() {
    const connection = plugConnection();
    const select = document.getElementById('ctp_plug_model');
    $('#ctp_plug_help').text(PLUG_HELP);
    if (!connection) {
        $('#ctp_plug_state').addClass('ctp-warn').text('酒馆现在用的不是 Chat Completion（聊天补全）接口：在插头里换成聊天补全类的接口（OpenAI、Claude、Google AI Studio / Vertex AI、OpenRouter、自定义……），或者改用上面别的来源。');
        if (select) select.dataset.plugPicker = '';
        $(select).prop('disabled', true);
        if (select) renderPicker(select);
        return;
    }
    const website = openRouterWebsite(connection) ? 'OpenRouter 网站上设的模型' : '（没选）';
    const parts = [`接口：${connection.label}`, connection.proxy ? `反向代理：${connection.proxy}` : '', `正文模型：${connection.chatModel || website}`, `解析用：${plugModel(getSettings().parser, connection) || website}`];
    $('#ctp_plug_state').removeClass('ctp-warn').text(parts.filter(Boolean).join(' · '));
    $(select).prop('disabled', false);
    if (select) {
        select.dataset.plugPicker = connection.source;
        renderPicker(select);
    }
}

/** 供应商 of the independent API: the choice, what it says about itself, and the fields only some providers have. */
function updateProviderUi() {
    const provider = providerOf();
    const select = $('#ctp_parser_provider');
    if (!select.children().length) {
        select.html(Object.entries(PROVIDERS).map(([id, item]) => `<option value="${escapeHtml(id)}">${escapeHtml(item.label)}</option>`).join(''));
    }
    select.val(provider);
    $('#ctp_provider_hint').text(`${PROVIDERS[provider].hint} 每个供应商各自保存 Key、模型、模型列表、思考参数格式和附加请求参数，切换供应商时自动换成它自己的。`);
    $('#ctp_key_label').text(provider === 'vertex' ? 'Key（快速模式 API Key，或服务账号 JSON 的全部内容）' : 'API Key');
    $('#ctp_extra_body').attr('placeholder', provider === 'vertex' ? '例：{"generationConfig": {"topP": 0.9}}' : '例：GLM 关闭思考 {"thinking": {"type": "disabled"}}');
    $('.ctp-settings .ctp-provider').each(function () {
        const { provider: only, notProvider: not } = this.dataset;
        $(this).toggle(only ? only.split(' ').includes(provider) : !String(not ?? '').split(' ').includes(provider));
    });
    updateFlexUi();
}

/** What Flex 模式 does with each provider that has it (behind the switch's ⓘ). */
const FLEX_HELP = {
    vertex: 'Google 的 Flex PayGo：输入和输出大约半价，但请求排在后面，可能要等几十秒到几分钟，忙的时候会被拒绝（429 / 503，按下面的「失败自动重试次数」重试）。打开后请求带上 serviceTier: flex，并且发到 global 端点（Flex 只在 global 有，你填的区域这时不用）。Google 目前给 Gemini 3.8 Flash 及更早的型号提供 Flex，Gemini 4 系列还没有：遇到不提供的模型，这次自动按标准价发送，🐞 里会注明。实际按哪一档算的看 🐞 里的「这次解析实际的服务档」（ON_DEMAND_FLEX = Flex，ON_DEMAND = 标准）。每个供应商各记各的开关。',
    openrouter: 'OpenRouter 的 service_tier: flex：优先走这个模型的 flex 端点，价格大约一半，更慢，忙的时候可能排队或被拒绝（按下面的「失败自动重试次数」重试）。Google 的 Gemini（AI Studio 和 Vertex 的 flex 端点）和 OpenAI 的模型有 flex 端点；模型没有 flex 端点时照平常的线路和价格。实际走的哪一档看 🐞 里的「这次解析实际的服务档」。每个供应商各记各的开关。',
};

/** Flex 模式: its explanation for the provider in use, and what to mind while it is on. */
function updateFlexUi() {
    const { parser } = getSettings();
    const provider = providerOf(parser);
    $('#ctp_flex_help').text(FLEX_HELP[provider] ?? '');
    const notes = [];
    if (usesFlex(parser)) {
        const timeout = Number(parser.timeoutSec) || 0;
        if (timeout > 0 && timeout < 180) notes.push(`Flex 可能要等几分钟：下面的「超时」现在是 ${timeout} 秒，建议调到 300 以上`);
        if (provider === 'vertex') {
            const region = String(parser.vertexRegion ?? '').trim().toLowerCase() || 'global';
            if (region !== 'global') notes.push(`开着 Flex 时请求发到 global 端点，不用区域「${region}」`);
            if (/^gemini-4/.test(String(parser.customModel ?? '').trim().toLowerCase())) notes.push('Google 还没有给 Gemini 4 系列提供 Flex：被拒绝时这次自动按标准价发送');
        }
    }
    $('#ctp_flex_state').text(notes.join('；'));
}

/** Another provider: its own key, model and the rest are put in place (see switchProvider). */
function onProviderChange() {
    const next = String($('#ctp_parser_provider').val());
    if (!switchProvider(next)) return;
    saveSettings();
    syncSettingsUi();
    updateProviderUi();
    updateThinkingHint();
    validateExtraBody();
    const { parser } = getSettings();
    toastr.info(parser.customKey ? `已换成 ${PROVIDERS[next].label} 保存的 Key${parser.customModel ? `和模型（${parser.customModel}）` : ''}` : `${PROVIDERS[next].label} 还没有保存 Key，填上就会记住`, 'ComfyUI 角色配图', { timeOut: 3000 });
}

function updateSideOptionsVisibility() {
    const position = getSettings().imagePosition;
    $('#ctp_panel_options').toggle(position === 'left' || position === 'right');
    $('#ctp_side_options').toggle(position === 'inline-left' || position === 'inline-right');
    $('#ctp_narrow_options').toggle(!['above', 'below'].includes(position));
}

function updateWorkflowVisibility() {
    $('#ctp_workflow_custom').toggle(getSettings().comfy.workflowSource === 'custom');
}

/* ---------------- resolution ---------------- */

function syncResolutionSelect() {
    const { width, height } = getSettings().comfy;
    const match = resolutionPresets(currentMode()).findIndex(preset => preset.w === Number(width) && preset.h === Number(height));
    $('#ctp_resolution').val(match >= 0 ? String(match) : 'custom');
}

/** The size list of the active mode (Anima's are all about 1 MP). */
function renderResolutionOptions() {
    $('#ctp_resolution').html([
        '<option value="custom">自定义</option>',
        ...resolutionPresets(currentMode()).map((preset, index) => `<option value="${index}">${preset.label}</option>`),
    ].join(''));
    syncResolutionSelect();
}

function initResolution() {
    const select = $('#ctp_resolution');
    renderResolutionOptions();
    select.on('change', () => {
        const preset = resolutionPresets(currentMode())[Number(select.val())];
        if (!preset) return;
        getSettings().comfy.width = preset.w;
        getSettings().comfy.height = preset.h;
        $('#ctp_width').val(preset.w);
        $('#ctp_height').val(preset.h);
        saveSettings();
        updateMegapixels();
    });
}

/* ---------------- target & presets ---------------- */

function personaName(id) {
    return personaList().find(persona => persona.id === id)?.name ?? id;
}

function presetLabel(preset) {
    const resolved = presetName(preset);
    const base = resolved && resolved !== preset.name ? `${preset.name} → ${resolved}` : (preset.name || '（未命名）');
    const fallback = preset.id === getSettings().userFallbackPresetId ? '［{{user}} 没有同名预设时用］' : '';
    return base + fallback;
}

/** How a preset is named in messages: macro names like {{user}} are shown as written, not resolved. */
function displayName(preset) {
    const raw = String(preset?.name || '');
    return `预设「${raw.includes('{{') ? raw : (presetName(preset) || raw)}」`;
}

/** Name shown for the preset {{user}} currently resolves to. */
function userPresetName() {
    const { preset, via } = resolveUserPreset();
    if (!preset) return '无预设，默认模型和 LoRA';
    return via === 'fallback' ? `${displayName(preset)}（默认）` : displayName(preset);
}

export function refreshTargetSelect() {
    const settings = getSettings();
    const options = [
        `<option value="${TARGET_USER}">{{user}}（${escapeHtml(ctx().name1 || '用户')} → ${escapeHtml(userPresetName())}）</option>`,
        `<option value="${TARGET_CHAR}">{{char}}（当前发言角色）</option>`,
        `<option value="${TARGET_AUTO}">自动判断（解析模型挑选）</option>`,
        ...settings.presets.map(preset => `<option value="${escapeHtml(preset.id)}">预设：${escapeHtml(presetLabel(preset))}</option>`),
    ];
    const select = $('#ctp_target');
    select.html(options.join(''));
    if (!select.find(`option[value="${CSS.escape(settings.targetMode)}"]`).length) {
        settings.targetMode = TARGET_USER;
    }
    select.val(settings.targetMode);
    updateLoraSummary();
}

function refreshPresetSelect() {
    const settings = getSettings();
    if (!settings.presets.some(preset => preset.id === selectedPresetId)) {
        selectedPresetId = settings.presets[0]?.id ?? null;
    }
    $('#ctp_preset_select').html(settings.presets
        .map(preset => `<option value="${escapeHtml(preset.id)}">${escapeHtml(presetLabel(preset))}</option>`)
        .join(''))
        .val(selectedPresetId);
    const fallback = settings.presets.some(preset => preset.id === settings.userFallbackPresetId) ? settings.userFallbackPresetId : '';
    $('#ctp_user_fallback')
        .html([['', '不使用角色预设（默认模型 + 默认 LoRA）'], ...settings.presets.map(preset => [preset.id, displayName(preset)])]
            .map(([id, label]) => `<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`).join(''))
        .val(fallback);
    loadPresetEditor();
    refreshLoraEditor();
    refreshTargetSelect();
    renderExtraLoras();
    updateLoraSummary();
}

function currentPreset() {
    return getSettings().presets.find(preset => preset.id === selectedPresetId) ?? null;
}

/* ---------------- character LoRA (in 出图参数) ---------------- */

/** Preset whose LoRA is shown in the 出图参数 group; separate from the preset editor's selection. */
let loraPresetId = null;

function loraPreset() {
    return getSettings().presets.find(preset => preset.id === loraPresetId) ?? null;
}

registerPickerOwner('charloraPicker', loraPreset);

function refreshLoraEditor() {
    const presets = getSettings().presets;
    if (!presets.some(preset => preset.id === loraPresetId)) {
        loraPresetId = presets.some(preset => preset.id === selectedPresetId) ? selectedPresetId : presets[0]?.id ?? null;
    }
    $('#ctp_lora_preset')
        .html(presets.map(preset => `<option value="${escapeHtml(preset.id)}">${escapeHtml(displayName(preset))}</option>`).join(''))
        .val(loraPresetId);
    const preset = loraPreset();
    $('#ctp_lora_editor').toggle(!!preset);
    if (!preset) return;
    document.querySelectorAll('#ctp_lora_editor [data-charlora]').forEach(element => writeInput(element, preset[element.dataset.charlora]));
    document.querySelectorAll('#ctp_lora_editor [data-charlora-picker]').forEach(renderPicker);
}

/* ---------------- 更多 LoRA ---------------- */

function renderExtraLoras() {
    const settings = getSettings();
    if (!Array.isArray(settings.comfy.extraLoras)) settings.comfy.extraLoras = [];
    const presets = settings.presets;
    const container = document.getElementById('ctp_extra_loras');
    if (!container) return;
    container.innerHTML = settings.comfy.extraLoras.map((lora, index) => `
        <div class="ctp-row ctp-extra-lora" data-index="${index}">
            <input type="checkbox" data-extra="enabled" title="使用这个 LoRA" ${lora.enabled !== false ? 'checked' : ''}>
            <select class="text_pole" data-picker="comfy.extraLoras.${index}.name" data-list="lora"></select>
            <label class="ctp-inline">强度 <input type="number" class="text_pole" step="0.05" data-extra="strength" value="${escapeHtml(String(lora.strength ?? 1))}"></label>
            <label class="ctp-inline ctp-extra-for">用于 <select class="text_pole ctp-extra-preset" data-extra="presetId">
                ${[['', '所有图'], ...presets.map(preset => [preset.id, `只画${displayName(preset)}时`])]
                    .map(([id, label]) => `<option value="${escapeHtml(id)}" ${id === (lora.presetId || '') ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}
            </select></label>
            <div class="menu_button fa-solid fa-trash-can" data-extra-remove title="删除"></div>
        </div>`).join('');
    bindPickers(container);
}

function initExtraLoras() {
    const container = $('#ctp_extra_loras');
    const entry = element => getSettings().comfy.extraLoras[Number($(element).closest('.ctp-extra-lora').data('index'))];
    container.on('input change', '[data-extra]', function () {
        const lora = entry(this);
        if (!lora) return;
        const key = this.dataset.extra;
        lora[key] = key === 'enabled' ? this.checked : key === 'strength' ? Number(this.value) || 0 : String(this.value);
        saveSettings();
    });
    container.on('click', '[data-extra-remove]', function () {
        const index = Number($(this).closest('.ctp-extra-lora').data('index'));
        getSettings().comfy.extraLoras.splice(index, 1);
        saveSettings();
        renderExtraLoras();
        updateLoraSummary();
    });
    $('#ctp_extra_lora_add').on('click', () => {
        getSettings().comfy.extraLoras.push({ name: '', strength: 1, presetId: '', enabled: true });
        saveSettings();
        renderExtraLoras();
    });
    renderExtraLoras();
}

/* ---------------- summary of the LoRAs that will be used ---------------- */

/** The character "画谁" points at, when it is fixed (not "auto"). */
function targetPresetForSummary() {
    const { targetMode } = getSettings();
    if (targetMode === TARGET_AUTO) return { auto: true };
    if (targetMode === TARGET_USER) return { preset: resolveUserPreset().preset, name: ctx().name1 || '{{user}}' };
    if (targetMode === TARGET_CHAR) return { preset: presetForName(ctx().name2), name: ctx().name2 || '{{char}}' };
    const preset = findPresetById(targetMode);
    return { preset, name: preset ? presetName(preset) || preset.name : '' };
}

function summaryFor(preset, name) {
    const plan = renderPlan({ modelMode: currentMode(), presetId: preset?.id ?? null, target: name });
    const lines = planLoraLines(plan);
    const head = preset ? `画${displayName(preset)}` : `画「${name}」（没有角色预设）`;
    const profile = plan.profile ? `，渲染配置「${plan.profile.name}」` : '';
    return `${head}${profile}：\n${lines.length ? lines.map(line => `  · ${line}`).join('\n') : '  · 不加 LoRA'}`;
}

let summaryTimer = null;

/** "会使用的 LoRA" at the bottom of 出图参数: every LoRA and strength a picture of the current target would get. */
function updateLoraSummary() {
    clearTimeout(summaryTimer);
    summaryTimer = setTimeout(() => {
        const element = document.getElementById('ctp_lora_summary');
        if (!element) return;
        const { comfy } = getSettings();
        const blocks = [];
        const target = targetPresetForSummary();
        if (target.auto) blocks.push('画谁 = 自动：由解析模型挑出的角色决定，用那个角色的预设。');
        else blocks.push(summaryFor(target.preset, target.name));
        const editing = loraPreset();
        if (editing && editing.id !== target.preset?.id) blocks.push(summaryFor(editing, presetName(editing) || editing.name));
        const custom = comfy.workflowSource === 'custom' ? '\n自定义工作流：角色 / 风格 LoRA 要有 %char_lora% / %lora% 占位符才会生效，「更多 LoRA」会自动接上。' : '';
        blocks.push(`强度作用于：${comfy.loraClip ? '模型 + 文本编码器（加载 LoRA，模型和 CLIP 强度相同）' : '仅模型（LoRA 加载器（仅模型））'}${custom}`);
        element.textContent = blocks.join('\n\n');
    }, 50);
}

function initLoraEditor() {
    $('#ctp_lora_preset').on('change', function () {
        loraPresetId = String($(this).val());
        refreshLoraEditor();
    });
    document.querySelectorAll('#ctp_lora_editor [data-charlora]').forEach(element => {
        element.addEventListener('input', () => {
            const preset = loraPreset();
            if (!preset) return;
            preset[element.dataset.charlora] = readInput(element);
            saveSettings();
        });
    });
}

/** Options of the preset editor's render profile select (default + every profile). */
function renderPresetRenderOptions() {
    const preset = currentPreset();
    const options = [['', '默认（用「出图参数」里的设置）'], ...getSettings().renderProfiles.map(profile => [profile.id, profile.name])];
    $('#ctp_preset_render')
        .html(options.map(([id, name]) => `<option value="${escapeHtml(id)}">${escapeHtml(name)}</option>`).join(''))
        .val(renderProfileFor(preset)?.id ?? '');
}

function loadPresetEditor() {
    const preset = currentPreset();
    $('#ctp_preset_editor').toggle(!!preset);
    if (!preset) return;
    renderPresetRenderOptions();
    document.querySelectorAll('#ctp_preset_editor [data-preset]').forEach(element => {
        writeInput(element, preset[element.dataset.preset]);
    });
    // A deleted or unknown profile shows as the default.
    $('#ctp_preset_render').val(renderProfileFor(preset)?.id ?? '');
}

/** Persona + preset {{user}} used last time, to notice a switch. */
let lastUserKey;

function userSwitchText(preset, via) {
    const who = `{{user}}（${ctx().name1}）`;
    if (!preset) return `${who}没有预设 → 不加固定外貌，用默认模型和 LoRA`;
    const profile = renderProfileFor(preset);
    const render = `，渲染配置：${profile ? profile.name : '默认'}`;
    if (via === 'fallback') return `${who}没有自己的预设 → 默认的${displayName(preset)}${render}`;
    return `${who}→ ${displayName(preset)}${render}`;
}

/**
 * Per-persona profiles: when the user persona changed, put its own profile in place (everything except the API
 * settings). Returns true when the profile was switched.
 */
export function syncPersonaProfile() {
    const settings = getSettings();
    const persona = currentPersona() || '';
    if (!settings.perPersonaProfiles || !persona) return false;
    // Settings from before profiles (or just turned on) become the current persona's profile. The other mode's
    // copy may still be under the plain mode key (v1.16): it is this persona's too.
    if (!settings.profilePersona || MODEL_MODES.some(mode => settings.modeStore[mode])) {
        const owner = settings.profilePersona || persona;
        adoptProfile(owner);
        saveSettings();
        updateProfileLabel();
        if (owner === persona) return false;
    }
    if (settings.profilePersona === persona) return false;
    const busy = hasActiveJobs();
    cancelAllJobs();
    resetPanelForMode();
    const isNew = !hasProfile(persona);
    // The persona's own mode comes with it: a persona last used with Anima switches to Anima.
    const mode = personaMode(persona);
    swapProfile(mode, persona);
    saveSettings();
    refreshAllSettingsUi();
    const { preset, via } = resolveUserPreset();
    if (preset) {
        selectedPresetId = preset.id;
        refreshPresetSelect();
    }
    if (settings.enabled) {
        toastr.info(`已切换到人设「${personaName(persona)}」的配图档案 · ${modeLabel(mode)} 模式${isNew ? '（第一次使用，全部是默认设置）' : ''}${busy ? '，正在进行的配图已取消' : ''}\n${userSwitchText(preset, via)}`, 'ComfyUI 角色配图');
    }
    // A new profile starts from the defaults: the open card's 出图参数预设 puts its models and LoRAs back.
    applyCardParamPreset();
    return true;
}

/** Whose profile the settings are, in 模式与档案 — and in its header with the automatic switch, to see while it is folded. */
function updateProfileLabel() {
    const settings = getSettings();
    const profile = settings.perPersonaProfiles && settings.profilePersona ? `当前档案：人设「${personaName(settings.profilePersona)}」` : '所有人设共用一套设置';
    $('#ctp_profile_label').text(profile);
    $('#ctp_modes_state').text(`按画面自动切换模型：${settings.autoModelByRating ? '开' : '关'} · ${profile}`);
}

/** Called after a persona switch: show the new persona's preset and say what {{user}} now uses. */
export function onPersonaChanged() {
    if (syncPersonaProfile()) {
        lastUserKey = `${currentPersona()}|${findUserPreset()?.id ?? ''}`;
        return;
    }
    const { preset, via } = resolveUserPreset();
    const key = `${currentPersona()}|${preset?.id ?? ''}`;
    const switched = lastUserKey !== undefined && key !== lastUserKey;
    // The editor jumps to the preset the new persona uses, so its look / LoRA / render profile are at hand.
    if (switched && preset) selectedPresetId = preset.id;
    // Labels and the checklist show persona names / the active persona.
    refreshPresetSelect();
    if (switched && getSettings().enabled) toastr.info(userSwitchText(preset, via), 'ComfyUI 角色配图');
    lastUserKey = key;
}

function newPreset(base = {}) {
    return {
        id: makeId(),
        name: '新角色',
        aliases: '',
        appearance: '',
        outfits: '',
        trigger: '',
        lora: '',
        loraStrength: 0.8,
        negative: '',
        renderProfileId: '',
        ...base,
    };
}

function sanitizePreset(raw) {
    const preset = newPreset();
    for (const key of Object.keys(preset)) {
        if (key === 'id') continue;
        if (raw?.[key] === undefined) continue;
        if (key === 'loraStrength') preset[key] = Number(raw[key]) || 0;
        else preset[key] = String(raw[key]);
    }
    return preset;
}

function initPresets() {
    lastUserKey = `${currentPersona()}|${findUserPreset()?.id ?? ''}`;
    $('#ctp_user_fallback').on('change', function () {
        getSettings().userFallbackPresetId = String($(this).val());
        saveSettings();
        refreshPresetSelect();
    });

    $('#ctp_target').on('change', function () {
        getSettings().targetMode = String($(this).val());
        saveSettings();
    });

    $('#ctp_preset_select').on('change', function () {
        selectedPresetId = String($(this).val());
        loadPresetEditor();
    });

    document.querySelectorAll('#ctp_preset_editor [data-preset]').forEach(element => {
        element.addEventListener('input', () => {
            const preset = currentPreset();
            if (!preset) return;
            preset[element.dataset.preset] = readInput(element);
            saveSettings();
            if (element.dataset.preset === 'name') {
                $('#ctp_preset_select option:selected').text(presetLabel(preset));
                refreshTargetSelect();
                refreshLoraEditor();
            }
            if (element.dataset.preset === 'name' || element.dataset.preset === 'renderProfileId') refreshRenderProfileUsage();
        });
    });

    $('#ctp_preset_add').on('click', () => {
        const preset = newPreset();
        getSettings().presets.push(preset);
        selectedPresetId = preset.id;
        saveSettings();
        refreshPresetSelect();
    });

    $('#ctp_preset_clone').on('click', () => {
        const source = currentPreset();
        if (!source) return;
        const preset = newPreset({ ...structuredClone(source), id: makeId(), name: `${source.name} 副本` });
        getSettings().presets.push(preset);
        selectedPresetId = preset.id;
        saveSettings();
        refreshPresetSelect();
    });

    $('#ctp_preset_delete').on('click', async () => {
        const preset = currentPreset();
        if (!preset) return;
        const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = ctx();
        const confirmed = await callGenericPopup(`删除角色预设「${escapeHtml(preset.name)}」？`, POPUP_TYPE.CONFIRM);
        if (confirmed !== POPUP_RESULT.AFFIRMATIVE) return;
        const settings = getSettings();
        settings.presets = settings.presets.filter(item => item.id !== preset.id);
        if (settings.targetMode === preset.id) settings.targetMode = TARGET_USER;
        if (settings.userFallbackPresetId === preset.id) settings.userFallbackPresetId = '';
        saveSettings();
        refreshPresetSelect();
        refreshRenderProfileUsage();
    });

    $('#ctp_preset_export').on('click', () => {
        const { presets, renderProfiles } = getSettings();
        const modelMode = currentMode();
        // Render profiles go along so imported presets keep their models and LoRAs.
        const blob = new Blob([JSON.stringify({ type: 'comfy_portrait_presets', modelMode, presets, renderProfiles }, null, 2)], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `comfy_portrait_presets_${modelMode}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });

    $('#ctp_preset_import').on('click', () => $('#ctp_preset_file').trigger('click'));
    $('#ctp_preset_file').on('change', async function () {
        const file = this.files?.[0];
        this.value = '';
        if (!file) return;
        try {
            const json = JSON.parse(await file.text());
            const list = Array.isArray(json) ? json : Array.isArray(json?.presets) ? json.presets : [json];
            const imported = list.filter(item => item && typeof item === 'object').map(sanitizePreset);
            if (!imported.length) throw new Error('文件里没有角色预设');
            // The two modes are kept apart: say so when a file of the other mode's presets comes in.
            // Files exported before the Anima mode existed hold Krea 2 presets.
            const fileMode = typeof json?.modelMode === 'string' ? normalizeMode(json.modelMode)
                : json?.type === 'comfy_portrait_presets' ? MODEL_KREA2 : null;
            if (fileMode && fileMode !== currentMode()) {
                const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = ctx();
                const answer = await callGenericPopup(`这个文件是从 ${modeLabel(fileMode)} 模式导出的，当前是 ${modeLabel()} 模式。<br>里面的角色 LoRA、渲染配置（模型、工作流）是给 ${modeLabel(fileMode)} 用的，导入后请逐个检查。仍然导入到 ${modeLabel()} 模式？`, POPUP_TYPE.CONFIRM);
                if (answer !== POPUP_RESULT.AFFIRMATIVE) return;
            }
            const settings = getSettings();
            const known = new Set(settings.renderProfiles.map(profile => profile.id));
            const profiles = (Array.isArray(json?.renderProfiles) ? json.renderProfiles : [])
                .filter(item => item && typeof item === 'object' && item.id && !known.has(String(item.id)))
                .map(sanitizeRenderProfile);
            settings.renderProfiles.push(...profiles);
            settings.presets.push(...imported);
            selectedPresetId = imported[0].id;
            saveSettings();
            refreshRenderProfileUi();
            refreshPresetSelect();
            toastr.success(`已导入 ${imported.length} 个角色预设${profiles.length ? `、${profiles.length} 个渲染配置` : ''}`);
        } catch (error) {
            toastr.error(errorMessage(error), '导入失败');
        }
    });
}

/* ---------------- parser ---------------- */

function refreshProfiles() {
    const select = $('#ctp_profile');
    let profiles = [];
    try {
        const service = ctx().ConnectionManagerRequestService;
        profiles = service?.getSupportedProfiles?.() ?? ctx().extensionSettings?.connectionManager?.profiles ?? [];
    } catch (error) {
        select.html(`<option value="">${escapeHtml(errorMessage(error))}</option>`);
        return;
    }
    const current = getSettings().parser.profileId;
    select.html([
        '<option value="">— 选择连接配置 —</option>',
        ...profiles.map(profile => `<option value="${escapeHtml(profile.id)}">${escapeHtml(profile.name)}${profile.model ? ` (${escapeHtml(profile.model)})` : ''}</option>`),
    ].join(''));
    select.val(current);
}

/**
 * Where the Vertex AI settings here differ from SillyTavern's own Vertex AI connection (which works for the user):
 * a key bound to a project is refused without that project, and a region can matter. '' when they agree.
 */
function vertexDifference(parser) {
    const own = ctx().chatCompletionSettings ?? {};
    const project = String(own.vertexai_express_project_id ?? '').trim();
    const region = String(own.vertexai_region ?? '').trim();
    const notes = [];
    if (project && project !== String(parser.vertexProject ?? '').trim()) notes.push(`「项目 ID」填「${project}」`);
    if (region && region !== (String(parser.vertexRegion ?? '').trim() || 'global')) notes.push(`「区域」填「${region}」`);
    return notes.length ? `酒馆自带的 Vertex AI 连接用的设置和这里不一样：把上面的${notes.join('、')}再试。` : '';
}

async function fetchParserModels() {
    const { parser } = getSettings();
    const provider = PROVIDERS[providerOf(parser)];
    // Vertex AI: its own list of Gemini models; when Google refuses the list to this credential, the ones known here.
    if (provider.native === 'vertex') {
        toastr.info('正在向 Vertex AI 读取模型列表…', 'ComfyUI 角色配图', { timeOut: 2500 });
        try {
            // What an API key is tried with when Google gives it no list: the names known here, SillyTavern's own
            // Vertex AI list (it grows with SillyTavern), and the ones in the picker already.
            const known = [...document.querySelectorAll('#model_vertexai_select option')].map(option => option.value);
            const candidates = [...provider.models, ...known, ...(parser.models || []), parser.customModel];
            const { models, tried } = await listVertexModels(parser, AbortSignal.timeout(45000), candidates);
            if (!models.length) throw new Error(tried ? `试了 ${tried} 个 Gemini 模型，这个 Key 一个都用不了` : '列表里没有 Gemini 模型');
            parser.models = models;
            saveSettings();
            renderPickers();
            toastr.success(tried
                ? `这个 Key 能用的 Gemini 模型有 ${models.length} 个（快速模式的 Key 读不了模型列表，所以把已知的 ${tried} 个逐个试了一遍）。在「模型」下拉框里选择；更新的模型选「手动输入」填名字`
                : `读取到 ${models.length} 个 Gemini 模型，在「模型」下拉框里选择`, '', { timeOut: 8000 });
        } catch (error) {
            parser.models = [...new Set([...provider.models, ...(parser.models || [])])];
            saveSettings();
            renderPickers();
            toastr.warning(`Vertex AI 没有给出模型列表（${error?.name === 'TimeoutError' ? '45 秒没有回应' : errorMessage(error)}）。${vertexDifference(parser)}已列出内置的 ${provider.models.length} 个 Gemini 模型；别的模型在下拉框里选「手动输入」填名字`, '没有读取到模型列表', { timeOut: 15000 });
        }
        return;
    }
    const url = providerUrl(parser);
    if (!url) {
        toastr.warning('先填写 API 地址');
        return;
    }
    const toIds = json => {
        const list = Array.isArray(json) ? json : Array.isArray(json?.data) ? json.data : Array.isArray(json?.data?.data) ? json.data.data : [];
        return list.map(item => (typeof item === 'string' ? item : item?.id)).filter(Boolean);
    };
    const headers = parser.customKey ? { Authorization: `Bearer ${parser.customKey.trim()}` } : {};
    const direct = async query => {
        try {
            const response = await fetch(`${url}/models${query ? `?${query}` : ''}`, { headers, signal: AbortSignal.timeout(15000) });
            return response.ok ? toIds(await response.json()) : [];
        } catch {
            return [];
        }
    };
    // A provider that lists picture, voice and embedding models too is asked for its chat models first (the
    // SillyTavern server cannot pass the filter on).
    let ids = provider.chat ? await direct(provider.chat) : [];
    if (!ids.length) {
        try {
            const response = await fetch('/api/backends/chat-completions/status', {
                method: 'POST',
                headers: ctx().getRequestHeaders(),
                body: JSON.stringify({
                    chat_completion_source: 'custom',
                    custom_url: url,
                    custom_include_headers: parser.customKey ? JSON.stringify(headers) : '',
                }),
            });
            if (response.ok) ids = toIds(await response.json());
        } catch {
            // fall back to a direct request
        }
    }
    if (!ids.length) ids = await direct('');
    if (ids.length) {
        getSettings().parser.models = [...new Set(ids)].sort();
        saveSettings();
        renderPickers();
        toastr.success(`读取到 ${ids.length} 个模型，在「模型」下拉框里选择`);
    } else {
        toastr.warning('没有读取到模型列表，可以在下拉框里选「手动输入」');
    }
}

async function testParser() {
    toastr.info('正在请求解析模型…');
    const started = performance.now();
    try {
        const reply = await callParser('You are a JSON API. Reply with JSON only.', 'Reply exactly with {"ok": true}');
        const ms = Math.round(performance.now() - started);
        if (!reply.content.trim()) {
            toastr.warning(`${ms} ms：正文为空${reply.finish ? `（finish_reason=${reply.finish}）` : ''}${reply.reasoning ? '，只有思考内容' : ''}。思考模型请调大「最大输出」或在「附加请求参数」里关闭思考。`, '解析模型返回了空内容', { timeOut: 10000 });
        } else {
            toastr.success(`${ms} ms：${truncate(reply.content, 120)}`, '解析模型可用');
        }
    } catch (error) {
        toastr.error(errorMessage(error), '解析模型请求失败');
    }
}

/* ---------------- comfy ---------------- */

async function testComfy() {
    try {
        toastr.success(await testConnection());
    } catch (error) {
        toastr.error(errorMessage(error), '连接失败');
        return;
    }
    await loadComfyLists({ quiet: true });
}

async function loadComfyLists({ quiet = false } = {}) {
    if (!quiet) toastr.info('正在读取 ComfyUI 模型列表…');
    const status = $('#ctp_lists_status');
    status.removeClass('ctp-warn').text('读取中…');
    try {
        const { lists, notes } = await fetchModelLists();
        const settings = getSettings();
        // Keep previously cached entries for lists this attempt could not read.
        for (const [key, values] of Object.entries(lists)) {
            if (values.length) settings.comfy.lists[key] = values;
        }
        saveSettings();
        renderPickers();
        status.text([listsSummary(), ...notes].join('\n')).toggleClass('ctp-warn', notes.length > 0);
        if (!quiet) {
            if (notes.length) toastr.warning(notes.join('\n'), '部分列表没读到', { timeOut: 12000 });
            else toastr.success(listsSummary(), '已读取，在下拉框里选择');
        }
    } catch (error) {
        status.addClass('ctp-warn').text(errorMessage(error));
        if (!quiet) toastr.error(errorMessage(error), '读取失败');
    }
}

function validateWorkflow(text = getSettings().comfy.workflow) {
    try {
        parseWorkflow(text);
        const { notes } = prepareWorkflow(text, {
            prompt: 'test', negative_prompt: '', width: 1024, height: 1024, seed: 1, steps: 8, cfg: 1, scale: 1,
            sampler: 'euler', scheduler: 'simple', denoise: 1, unet: 'a', model: 'a', clip: 'b', vae: 'c',
            lora: '', lora_strength: 0, lora_clip_strength: 0, char_lora: '', char_lora_strength: 0, char_lora_clip_strength: 0, filename_prefix: 'x', batch_size: 1,
            slg_layers: '', slg_start: 0, slg_end: 0.5,
        });
        const placeholders = [...new Set(text.match(/%\w+%/g) || [])];
        toastr.success(`${placeholders.length ? `占位符：${placeholders.join(' ')}` : '无占位符，将使用自动注入'}${notes.length ? `\n${notes.join('\n')}` : ''}`, '工作流可用', { timeOut: 8000 });
    } catch (error) {
        toastr.error(errorMessage(error), '工作流有问题', { timeOut: 8000 });
    }
}

/** Shows the comfy settings, resolution and workflow controls again after they were changed in code. */
function refreshComfyUi() {
    syncSettingsUi();
    updateSizeVisibility();
    syncResolutionSelect();
    updateMegapixels();
    updateWorkflowVisibility();
    updateSlgUi();
    updateCfgStagesUi();
}

/** What "恢复为官方模板的设置" asks and sets in each mode. */
const OFFICIAL = {
    [MODEL_KREA2]: {
        question: '恢复为 ComfyUI 官方 Krea 2 Turbo 模板的设置？<br>内置工作流、官方模型文件、不用风格 LoRA、1024×1024、8 步、CFG 1、euler / simple、随机种子，关闭分段 CFG 和 ComfyUI 端提示词扩写（官方模板默认开着扩写，需要时自己勾选）。',
        comfy: OFFICIAL_KREA2_TURBO,
        done: '已恢复为官方 Krea 2 Turbo 模板的设置',
    },
    [MODEL_ANIMA]: {
        question: '恢复为 ComfyUI 官方 Anima Base v1 模板的设置？<br>内置工作流、官方模型文件（anima-base-v1.0、qwen_3_06b_base、qwen_image_vae）、不用风格 LoRA、1024×1024、30 步、CFG 4、euler / simple、关闭分段 CFG、随机种子，反向提示词换成官方模板的那一段。',
        comfy: OFFICIAL_ANIMA,
        negative: ANIMA_NEGATIVE,
        done: '已恢复为官方 Anima 模板的设置',
    },
    [MODEL_MOSS]: {
        question: '恢复为 ComfyUI 官方 MOSS-Image 模板的设置？<br>内置工作流、官方模型文件（moss_image_sft_int8_convrot、qwen3.5_9b_w4a8_gptq、flux2-vae_small）、不用风格 LoRA、1024×1024、25 步、CFG 2.5、er_sde / simple、关闭分段 CFG、关闭跳层引导（层号、开始、结束也换回默认的 22、0.000、0.500）、随机种子，反向提示词换成官方模板推荐的那一段（以 nsfw 开头）；用过 FKEY 漫画画风 LoRA 的话，它的触发词和画风前缀也去掉。',
        comfy: OFFICIAL_MOSS,
        negative: MOSS_NEGATIVE,
        done: '已恢复为官方 MOSS-Image 模板的设置',
    },
};

async function resetToOfficial() {
    const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = ctx();
    const mode = currentMode();
    const official = OFFICIAL[mode];
    const confirmed = await callGenericPopup(`${official.question}<br>ComfyUI 地址、连接方式、渲染配置、角色预设（角色 LoRA、触发词）不变。`, POPUP_TYPE.CONFIRM);
    if (confirmed !== POPUP_RESULT.AFFIRMATIVE) return;
    // The popup can stay open across a mode switch: these values are for the mode it was opened in.
    if (currentMode() !== mode) return;
    const settings = getSettings();
    Object.assign(settings.comfy, structuredClone(official.comfy));
    if (official.negative) settings.negativePrompt = official.negative;
    // Without its LoRA, FKEY's trigger tag and style phrase would only be noise.
    if (mode === MODEL_MOSS) {
        if (String(settings.triggerWords ?? '').includes(FKEY_TRIGGER)) settings.triggerWords = withoutFkeyTrigger(settings.triggerWords);
        if (String(settings.prefix ?? '').trim() === FKEY_PREFIX) settings.prefix = '';
    }
    saveSettings();
    refreshComfyUi();
    toastr.success(official.done);
}

/** The official Anima template's turbo switch: its turbo LoRA as the style LoRA, 8 steps, CFG 1. */
async function useAnimaTurbo() {
    const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = ctx();
    const confirmed = await callGenericPopup(
        '改用官方 Anima Turbo 设置？<br>风格 LoRA 换成 anima-turbo-lora-v0.2.safetensors（强度 1）、8 步、CFG 1、euler / simple，关闭分段 CFG。<br>要先把这个 LoRA 下载到 ComfyUI 的 models/loras；想换回来点「恢复为官方 Anima 模板的设置」。',
        POPUP_TYPE.CONFIRM);
    if (confirmed !== POPUP_RESULT.AFFIRMATIVE) return;
    Object.assign(getSettings().comfy, structuredClone(ANIMA_TURBO));
    saveSettings();
    refreshComfyUi();
    toastr.success('已改用 Anima Turbo LoRA：8 步、CFG 1');
}

/** Closer to OpenMOSS's own results: 50 steps, CFG 3, Euler / sgm_uniform and skip layer guidance on layer 22 (start and end at their defaults). */
async function useMossQuality() {
    const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = ctx();
    const confirmed = await callGenericPopup(
        '改用 OpenMOSS 官方推荐的采样？<br>50 步、CFG 3、euler / sgm_uniform，打开跳层引导（第 22 层，开始 0.000、结束 0.500 的默认值），关闭分段 CFG。ComfyUI 模板为了速度用的是 25 步、CFG 2.5；这一套更接近 OpenMOSS 官方效果，但每张图要多花一倍时间。跳层引导可能让动漫画风颜色过重，不喜欢可以单独关掉。想换回来点「恢复为官方 MOSS-Image 模板的设置」。',
        POPUP_TYPE.CONFIRM);
    if (confirmed !== POPUP_RESULT.AFFIRMATIVE || currentMode() !== MODEL_MOSS) return;
    Object.assign(getSettings().comfy, structuredClone(MOSS_QUALITY));
    saveSettings();
    refreshComfyUi();
    toastr.success('已改用 OpenMOSS 官方推荐：50 步、CFG 3、跳层引导（第 22 层）');
}

/** The trigger words without FKEY's tag (as the user wrote them otherwise). */
function withoutFkeyTrigger(text) {
    return String(text ?? '').split(/[,，\n]/).map(word => word.trim()).filter(word => word && word !== FKEY_TRIGGER).join(', ');
}

/**
 * MOSS-Image's FKEY comic style LoRA, as its card recommends: the LoRA (0.6), Euler / sgm_uniform, 25 steps, CFG 3,
 * its trigger tag (first line, see finishPrompt), its style phrase as the style prefix and its sectioned negative.
 */
/** MOSS-Image 提示词 skill: download it again, or take the file the user downloaded (see mossSkill.js). */
function initMossSkillUi() {
    const showState = () => {
        const state = mossSkillStatus();
        $('#ctp_moss_skill_state').text(state);
        $('#ctp_moss_skill_download').text(state.startsWith('已下载') ? '重新下载' : '下载');
    };
    $('#ctp_moss_skill_download').on('click', async () => {
        $('#ctp_moss_skill_state').text('下载中…');
        try {
            await downloadMossSkill();
            toastr.success('已下载 MOSS-Image 提示词 skill');
        } catch (error) {
            toastr.error(errorMessage(error), 'MOSS-Image 提示词 skill 下载失败');
        }
        showState();
    });
    $('#ctp_moss_skill_import').on('click', () => $('#ctp_moss_skill_file').trigger('click'));
    $('#ctp_moss_skill_file').on('change', async function () {
        const file = this.files?.[0];
        this.value = '';
        if (!file) return;
        try {
            await importMossSkill(file);
            toastr.success('已导入 MOSS-Image 提示词 skill');
        } catch (error) {
            toastr.error(errorMessage(error), 'MOSS-Image 提示词 skill');
        }
        showState();
    });
    // A parse may download it while the settings are open.
    $('#ctp_moss_skill_state').closest('.inline-drawer').on('click', '.inline-drawer-toggle', showState);
    showState();
}

async function useFkeyStyle() {
    const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = ctx();
    const confirmed = await callGenericPopup(
        `改用 FKEY 漫画画风 LoRA？<br>风格 LoRA 换成 ${escapeHtml(FKEY_SETTINGS.lora)}（强度 ${FKEY_SETTINGS.loraStrength}）、${FKEY_SETTINGS.steps} 步、CFG ${FKEY_SETTINGS.cfg}、euler / sgm_uniform、关闭跳层引导和分段 CFG；触发词加上 <code>${escapeHtml(FKEY_TRIGGER)}</code>（自动单独放在提示词第一行）；「画风 / 质量前缀」换成它推荐的画风描述（关键是 contrasted against … gouache brushwork 这一句）；反向提示词换成它推荐的分段写法（不含 nsfw）。<br>要先把这个 LoRA 下载到 ComfyUI 的 models/loras。配合「配图风格」里的「漫画模式」画多格漫画。想换回来点「恢复为官方 MOSS-Image 模板的设置」。`,
        POPUP_TYPE.CONFIRM);
    if (confirmed !== POPUP_RESULT.AFFIRMATIVE || currentMode() !== MODEL_MOSS) return;
    const settings = getSettings();
    Object.assign(settings.comfy, structuredClone(FKEY_SETTINGS));
    settings.triggerWords = [FKEY_TRIGGER, withoutFkeyTrigger(settings.triggerWords)].filter(Boolean).join(', ');
    settings.prefix = FKEY_PREFIX;
    settings.negativePrompt = FKEY_NEGATIVE;
    saveSettings();
    refreshComfyUi();
    toastr.success(`已改用 FKEY 漫画画风 LoRA：强度 ${FKEY_SETTINGS.loraStrength}、${FKEY_SETTINGS.steps} 步、CFG ${FKEY_SETTINGS.cfg}`);
}

async function loadBuiltinIntoEditor() {
    const mode = currentMode();
    try {
        const text = await loadBuiltinWorkflow(mode);
        // The first load is a fetch; a mode switch meanwhile must not put this mode's graph into the other's.
        if (currentMode() !== mode) return;
        getSettings().comfy.workflow = text;
        $('[data-ctp="comfy.workflow"]').val(text);
        saveSettings();
        toastr.success('已载入内置工作流，可以在此基础上修改');
    } catch (error) {
        toastr.error(errorMessage(error));
    }
}

/* ---------------- reset everything ---------------- */


/**
 * What "keep presets" keeps of a mode's settings: character presets (with persona bindings), render profiles,
 * the fallback preset and the user's own parser presets (built-in ones go back to their default text).
 */
function keptPresets(own, mode) {
    const builtins = modeDefaults(mode).parserPresets;
    const builtinIds = new Set(builtins.map(preset => preset.id));
    return {
        presets: own.presets,
        renderProfiles: own.renderProfiles,
        userFallbackPresetId: own.userFallbackPresetId,
        parserPresets: [...structuredClone(builtins), ...(own.parserPresets || []).filter(preset => !builtinIds.has(preset.id))],
    };
}

/**
 * Puts the active mode's settings back to their defaults, optionally keeping the user's presets and the shared
 * connection details; the other modes' settings stay unless they are reset too.
 */
async function resetAllSettings() {
    const mode = currentMode();
    const others = MODEL_MODES.filter(item => item !== mode);
    const root = document.createElement('div');
    root.innerHTML = `
        <h3>全部恢复默认值</h3>
        <p>把这个扩展在 <b>${modeLabel(mode)}</b> 模式下的所有设置恢复成刚安装时的样子。聊天里已经生成的图片和配图记录不受影响。</p>
        <label class="checkbox_label"><input type="checkbox" data-keep="presets" checked> 保留角色预设、人设绑定、渲染配置、出图参数预设和自己建的配图风格</label>
        <label class="checkbox_label"><input type="checkbox" data-keep="parser" checked> 保留「解析模型」的 API 设置：地址、Key、模型、连接配置、温度、最大输出、超时、重试（所有模式共用）</label>
        <label class="checkbox_label"><input type="checkbox" data-keep="comfy" checked> 保留 ComfyUI 地址、连接方式和已读取的模型列表（所有模式共用）</label>
        <label class="checkbox_label"><input type="checkbox" data-keep="reset-other"> ${others.map(item => modeLabel(item)).join('、')} 模式的设置也恢复默认（同样按第一项保留角色预设；「图片显示」只有勾了这一项才恢复，它是所有模式共用的）</label>
        <small class="ctp-hint">前三项都不勾 = 完全恢复成刚安装的样子，角色预设和 API Key 也会清掉；建议先在「角色预设」里导出备份。</small>`;
    const { callGenericPopup, POPUP_TYPE, POPUP_RESULT } = ctx();
    const result = await callGenericPopup(root, POPUP_TYPE.CONFIRM, '', { okButton: '恢复默认值', cancelButton: '取消' });
    if (result !== POPUP_RESULT.AFFIRMATIVE) return;
    const keep = name => root.querySelector(`[data-keep="${name}"]`).checked;
    // The popup can stay open across a mode switch (slash command); reset the mode it was opened for only.
    if (currentMode() !== mode) {
        toastr.warning('模型模式已经切换，没有恢复任何设置');
        return;
    }

    const settings = getSettings();
    const fresh = structuredClone(modeDefaults(mode));
    fresh.modelMode = mode;
    if (keep('presets')) Object.assign(fresh, keptPresets(settings, mode));
    // 出图参数预设 are shared by the profiles: kept with the presets, else this mode's go (every mode's when all reset).
    fresh.paramPresets = keep('presets') ? settings.paramPresets : keep('reset-other') ? {} : { ...settings.paramPresets, [mode]: [] };
    // The API settings are shared by all modes: kept as a whole, so resetting one mode does not change the others.
    if (keep('parser')) for (const key of SHARED_PARSER_KEYS) fresh.parser[key] = structuredClone(settings.parser[key]);
    if (keep('comfy')) for (const key of SHARED_COMFY_KEYS) fresh.comfy[key] = structuredClone(settings.comfy[key]);
    const store = settings.modeStore;
    // "Enabled", the automatic switch and the display settings are shared too; they go back to default only when
    // all modes are reset.
    if (!keep('reset-other')) {
        fresh.enabled = settings.enabled;
        fresh.promptOnly = settings.promptOnly;
        fresh.autoModelByRating = settings.autoModelByRating;
        fresh.placeInStory = settings.placeInStory;
        fresh.panelAlsoInMessage = settings.panelAlsoInMessage;
        fresh.absentFallback = settings.absentFallback;
        fresh.quickRegenButton = settings.quickRegenButton;
        fresh.quickTogglePlace = settings.quickTogglePlace;
        for (const key of DISPLAY_KEYS) fresh[key] = structuredClone(settings[key]);
    }
    if (keep('reset-other')) {
        for (const other of others) {
            const key = otherSlotKey(other);
            const saved = store[key];
            delete store[key];
            if (keep('presets') && saved && typeof saved === 'object') store[key] = keptPresets(saved, other);
        }
    }
    // 设置预设 are a library of their own: resetting the settings keeps them.
    fresh.snapshots = settings.snapshots;
    fresh.snapshotId = '';
    fresh.modeStore = store;
    // Profiles stay as they are: this resets the current persona's profile only.
    fresh.perPersonaProfiles = settings.perPersonaProfiles;
    fresh.profilePersona = settings.profilePersona;
    fresh.personaModes = settings.personaModes;
    // Same object, new contents: other modules read it through getSettings().
    for (const key of Object.keys(settings)) delete settings[key];
    Object.assign(settings, fresh);
    saveSettings();

    refreshAllSettingsUi();
    toastr.success(keep('reset-other') ? '所有模式都已恢复默认值' : `${modeLabel(mode)} 模式已恢复默认值`);
}

/* ---------------- image model mode ---------------- */

/** Labels, hints and controls that differ between the modes. */
function applyModeChrome() {
    const mode = currentMode();
    const text = MODE_TEXT[mode];
    const parser = getSettings().parser;
    // 提示词写法 of Krea 2 (official template) and MOSS-Image (prompt skill), shown in the title when switched on.
    const kreaRules = !!parser.kreaRules;
    const mossSkill = parser.mossSkill !== false;
    // 提示词语言: false (英文), true (中文) or 'mixed' (中英混写).
    const language = getSettings().chinesePrompt;
    // bbox 版面 (MOSS-Image): pictures laid out with a box for every person.
    const layout = ['others', 'always'].includes(parser.mossLayout);
    const writing = mode === MODEL_KREA2 && kreaRules ? ' · 官方模板写法'
        : mode === MODEL_MOSS ? [mossSkill ? ' · MOSS skill' : '', layout ? ' · bbox 版面' : '', language === 'mixed' ? ' · 中英混写' : language ? ' · 中文' : ''].join('') : '';
    $('#ctp_mode_title').text(`(${modeLabel(mode)}${writing})`);
    markSwitch('#ctp_krea_rules', kreaRules);
    markSwitch('#ctp_moss_skill_switch', mossSkill);
    markSwitch('#ctp_moss_chinese', language === 'mixed' ? 'mixed' : !!language);
    $('#ctp_krea_rules_hint').text(kreaRules
        ? '官方模板写法：解析 AI 照 ComfyUI 官方 Krea 2 Turbo 模板里改写提示词的规则来写（原文附在发给它的要求后面）：只画正文写到的人和物，每个人和自己的外貌、动作写在一起，姿势和位置写具体，没有依据的细节不编；提示词最后加上官方那句 Absolutely no text…，让画面里不出现文字。画风仍由画风前缀和 LoRA 决定。「AI 写完整提示词」时效果最明显，「固定外貌 + AI 补充」时只影响各个字段的写法。每次解析多发约 800 token；开了它就不用再开「ComfyUI 端提示词扩写」。'
        : '扩展默认：解析 AI 按扩展自己的规则写英文描述。切到「官方模板写法」，解析 AI 还会照 ComfyUI 官方 Krea 2 Turbo 模板里改写提示词的那套规则来写，提示词最后加上官方那句 Absolutely no text…（画面里不出现文字）。');
    $('#ctp_model_mode .ctp-mode-option').each(function () {
        const active = this.dataset.mode === mode;
        this.classList.toggle('active', active);
        this.setAttribute('aria-checked', String(active));
    });
    $('.ctp-settings .ctp-mode-only').each(function () {
        $(this).toggle(String(this.dataset.mode).split(' ').includes(mode));
    });
    // The skill's download state only matters while the parser is told to follow it.
    $('#ctp_moss_skill_tools').toggle(mossSkill);
    $('#ctp_workflow_builtin_option').text(builtinWorkflowName(mode).replace(/^内置\s*/, '内置：'));
    $('#ctp_reset_official').text(text.official);
    $('#ctp_negative').attr('placeholder', text.negativePlaceholder);
    $('#ctp_negative_hint').text(text.negativeHint);
    $('#ctp_trigger_words').attr('placeholder', text.triggerPlaceholder);
    // Anima's prompt style switch (tags / English sentences)
    const natural = !!getSettings().naturalLanguage;
    $('#ctp_prompt_style .ctp-mode-option').each(function () {
        const active = (this.dataset.style === 'natural') === natural;
        this.classList.toggle('active', active);
        this.setAttribute('aria-checked', String(active));
    });
    $('#ctp_style_hint').text(natural
        ? '解析模型用英文自然语言写完整的句子（服装、动作、表情、场景……以及「AI 写完整提示词」的整段 prompt），提示词按句子拼接。画质前缀、触发词照常加在最前面；AI 补充的反向提示词仍然是标签。'
        : '解析模型用 Danbooru 风格的英文标签写服装、动作、表情等（Anima 训练时主要用的写法），提示词用逗号连接。');
}

/** Marks the chosen side of an on / off switch (options with data-on="true" / "false", or more sides). */
function markSwitch(selector, on) {
    $(`${selector} .ctp-mode-option`).each(function () {
        // (A switch of more than two sides gets a string: the side whose data-on it is.)
        const active = this.dataset.on === String(on);
        this.classList.toggle('active', active);
        this.setAttribute('aria-checked', String(active));
    });
}

/**
 * Calls onPick(true / false) when a side of an on / off switch is clicked or chosen with the keyboard (and its
 * data-on as it is, for a switch of more than two).
 */
function bindSwitch(selector, onPick) {
    const options = $(`${selector} .ctp-mode-option`);
    options.on('click', function () {
        onPick(this.dataset.on === 'true', this.dataset.on);
    });
    options.on('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onPick(this.dataset.on === 'true', this.dataset.on);
    });
}

/** 提示词写法 of Krea 2 / MOSS-Image: a parser setting of the current mode (kreaRules, mossSkill). */
function setWriting(key, on, message) {
    const parser = getSettings().parser;
    if ((key === 'mossSkill' ? parser.mossSkill !== false : !!parser[key]) === on) return;
    parser[key] = on;
    saveSettings();
    applyModeChrome();
    toastr.success(message, 'ComfyUI 角色配图');
}

/** MOSS-Image 提示词语言: the picture written in English (false), in Chinese (true) or in both, mixed ('mixed'). */
function setChinesePrompt(on, side) {
    const value = side === 'mixed' ? 'mixed' : on;
    const now = getSettings().chinesePrompt;
    if ((now === 'mixed' ? 'mixed' : !!now) === value) return;
    getSettings().chinesePrompt = value;
    saveSettings();
    applyModeChrome();
    toastr.success(value === 'mixed' ? 'MOSS-Image 提示词改为中英混写' : value ? 'MOSS-Image 提示词改用中文' : 'MOSS-Image 提示词改回英文', 'ComfyUI 角色配图');
}

/** Anima: write prompts as Danbooru tags or as English sentences. */
function setPromptStyle(style) {
    const natural = style === 'natural';
    if (!!getSettings().naturalLanguage === natural) return;
    getSettings().naturalLanguage = natural;
    saveSettings();
    applyModeChrome();
    toastr.success(natural ? 'Anima 提示词改用英文自然语言' : 'Anima 提示词改用 Danbooru 标签', 'ComfyUI 角色配图');
}

/** Re-reads every control after the whole settings object changed (mode switch, reset to defaults). */
function refreshAllSettingsUi() {
    // Editors show the first item of the new lists, and pickers belong to them.
    selectedPresetId = null;
    loraPresetId = null;
    resetRenderProfileSelection();
    applyModeChrome();
    updateProfileLabel();
    syncSettingsUi();
    refreshPresetSelect();
    renderResolutionOptions();
    updateSizeVisibility();
    updateMegapixels();
    updateSourceVisibility();
    updateWorkflowVisibility();
    updateSideOptionsVisibility();
    validateExtraBody();
    updateThinkingHint();
    updateSlgUi();
    updateCfgStagesUi();
    $('#ctp_lists_status').text(listsSummary());
    // A persona switch is noticed against the new mode's {{user}} preset.
    lastUserKey = `${currentPersona()}|${findUserPreset()?.id ?? ''}`;
    updateStatusPrompt();
    updateLoraSummary();
    updateQuickToggle();
    refreshParamPresetUi();
    refreshSnapshotUi();
    renderAll();
}

/**
 * Switches the image model mode (Krea 2 / Anima): every setting except the API ones changes with it. Pictures
 * being made are cancelled first, so none is parsed with one mode and drawn with the other.
 */
export function switchModelMode(target) {
    const to = normalizeMode(target);
    if (to === currentMode()) return false;
    const busy = hasActiveJobs();
    cancelAllJobs();
    resetPanelForMode();
    swapModeSettings(to);
    saveSettings();
    refreshAllSettingsUi();
    toastr.success(`已切换到 ${modeLabel(to)} 模式${busy ? '，正在进行的配图已取消' : ''}`, 'ComfyUI 角色配图');
    // The open card's 出图参数预设 of this mode.
    applyCardParamPreset();
    return true;
}

/**
 * Switch made by 按画面自动切换模型 at the start of a job: same as the mode switch, but the job that asked for it
 * keeps running (it starts in the new mode; jobs run one at a time, so none is mid-way).
 */
export function autoSwitchModelMode(target) {
    const to = normalizeMode(target);
    if (to === currentMode()) return false;
    resetPanelForMode();
    swapModeSettings(to);
    saveSettings();
    refreshAllSettingsUi();
    toastr.info(`按画面分级自动切换到 ${modeLabel(to)} 模式`, 'ComfyUI 角色配图', { timeOut: 2500 });
    applyCardParamPreset();
    return true;
}

function initModeSwitch() {
    const options = $('#ctp_model_mode .ctp-mode-option');
    options.on('click', function () {
        switchModelMode(this.dataset.mode);
    });
    options.on('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        switchModelMode(this.dataset.mode);
    });
    const styles = $('#ctp_prompt_style .ctp-mode-option');
    styles.on('click', function () {
        setPromptStyle(this.dataset.style);
    });
    styles.on('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        setPromptStyle(this.dataset.style);
    });
    bindSwitch('#ctp_krea_rules', on => setWriting('kreaRules', on, on ? 'Krea 2 提示词改用官方模板写法' : 'Krea 2 提示词改回扩展默认的写法'));
    bindSwitch('#ctp_moss_skill_switch', on => setWriting('mossSkill', on, on ? 'MOSS-Image 解析 AI 改为参考 MOSS skill' : 'MOSS-Image 解析 AI 不再参考 MOSS skill'));
    bindSwitch('#ctp_moss_chinese', setChinesePrompt);
    applyModeChrome();
}

/* ---------------- collapsible groups ---------------- */

const OPEN_SECTIONS_KEY = 'ctp_open_sections';

function subIcon(sub) {
    return sub.querySelector(':scope > .inline-drawer-header .inline-drawer-icon');
}

function setSubOpen(sub, open) {
    const icon = subIcon(sub);
    icon?.classList.toggle('up', open);
    icon?.classList.toggle('fa-circle-chevron-up', open);
    icon?.classList.toggle('down', !open);
    icon?.classList.toggle('fa-circle-chevron-down', !open);
    const content = sub.querySelector(':scope > .inline-drawer-content');
    if (content) content.style.display = open ? 'block' : 'none';
    sub.classList.toggle('ctp-open', open);
}

/** Remembers which groups are open in this browser only (a viewing preference, not a setting). */
function saveOpenSections(root) {
    const open = [...root.querySelectorAll('.ctp-sub')]
        .filter(sub => subIcon(sub)?.classList.contains('up'))
        .map(sub => sub.dataset.sub);
    try {
        localStorage.setItem(OPEN_SECTIONS_KEY, JSON.stringify(open));
    } catch {
        // Storage unavailable (private window, blocked site data): groups just start closed next time.
    }
}

function initSubSections(root) {
    let open = [];
    try {
        open = JSON.parse(localStorage.getItem(OPEN_SECTIONS_KEY) || '[]');
    } catch {
        open = [];
    }
    const subs = [...root.querySelectorAll('.ctp-sub')];
    for (const sub of subs) {
        if (Array.isArray(open) && open.includes(sub.dataset.sub)) setSubOpen(sub, true);
        // SillyTavern's drawer handler flips the icon, then fires this (jQuery) event.
        $(sub).on('inline-drawer-toggle', event => {
            if (event.target !== sub) return;
            sub.classList.toggle('ctp-open', !!subIcon(sub)?.classList.contains('up'));
            saveOpenSections(root);
        });
    }
    const setAll = value => {
        subs.forEach(sub => setSubOpen(sub, value));
        saveOpenSections(root);
    };
    $('#ctp_expand_all').on('click', () => setAll(true));
    $('#ctp_collapse_all').on('click', () => setAll(false));
}

/* ---------------- 说明 (ⓘ) and folded parts ---------------- */

const HELP_ALL_KEY = 'ctp_help_all';
const FOLDS_KEY = 'ctp_folds';

/** The explanation a ⓘ opens: the .ctp-help block right after the control (label, row, heading) it sits in. */
function helpOf(button) {
    for (let node = button; node && !node.classList.contains('ctp-settings'); node = node.parentElement) {
        if (node.nextElementSibling?.classList.contains('ctp-help')) return node.nextElementSibling;
    }
    return null;
}

/**
 * Explanations stay out of the way until asked for: a ⓘ opens the one of its control, 「显示全部说明」 opens them
 * all (remembered in this browser, like the open sections).
 */
function initHelp(root) {
    const toggle = button => {
        const help = helpOf(button);
        if (!help) return;
        const open = help.classList.toggle('open');
        button.classList.toggle('open', open);
        button.setAttribute('aria-expanded', String(open));
    };
    root.querySelectorAll('.ctp-q').forEach(button => {
        button.setAttribute('role', 'button');
        button.setAttribute('tabindex', '0');
        button.setAttribute('aria-expanded', 'false');
        button.title = '说明';
    });
    // A ⓘ inside a label must not tick its checkbox or move the cursor into its field.
    $(root).on('click', '.ctp-q', event => {
        event.preventDefault();
        event.stopPropagation();
        toggle(event.currentTarget);
    });
    $(root).on('keydown', '.ctp-q', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        toggle(event.currentTarget);
    });

    const showAll = on => {
        root.classList.toggle('ctp-help-all', on);
        $('#ctp_help_all > span').text(on ? '隐藏说明' : '显示全部说明');
    };
    let all = false;
    try {
        all = localStorage.getItem(HELP_ALL_KEY) === '1';
    } catch {
        all = false;
    }
    showAll(all);
    $('#ctp_help_all').on('click', () => {
        all = !all;
        showAll(all);
        try {
            localStorage.setItem(HELP_ALL_KEY, all ? '1' : '0');
        } catch {
            // Not remembered (storage unavailable): explanations start hidden next time.
        }
    });
}

/** Folded parts inside a section (details[data-fold]): open or closed as they were left, in this browser. */
function initFolds(root) {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem(FOLDS_KEY) || 'null');
    } catch {
        saved = null;
    }
    const folds = [...root.querySelectorAll('details[data-fold]')];
    for (const fold of folds) {
        if (isPlainObject(saved) && typeof saved[fold.dataset.fold] === 'boolean') fold.open = saved[fold.dataset.fold];
        fold.addEventListener('toggle', () => {
            try {
                localStorage.setItem(FOLDS_KEY, JSON.stringify(Object.fromEntries(folds.map(item => [item.dataset.fold, item.open]))));
            } catch {
                // Not remembered.
            }
        });
    }
}

/* ---------------- debug / maintenance ---------------- */

async function clearChatData() {
    const { callGenericPopup, POPUP_TYPE, POPUP_RESULT, chat } = ctx();
    const confirmed = await callGenericPopup('清除本聊天所有楼层的配图数据？（服务器上的图片文件会保留）', POPUP_TYPE.CONFIRM);
    if (confirmed !== POPUP_RESULT.AFFIRMATIVE) return;
    let count = 0;
    for (const message of chat) {
        if (message.extra?.[EXTRA_KEY]) {
            delete message.extra[EXTRA_KEY];
            count++;
        }
        for (const info of message.swipe_info || []) {
            if (info?.extra?.[EXTRA_KEY]) delete info.extra[EXTRA_KEY];
        }
    }
    await ctx().saveChat();
    renderAll();
    toastr.success(`已清除 ${count} 层的配图数据`);
}

/** The version running (from the manifest), in the panel's header: after an update, it shows the page was reloaded. */
async function showVersion(root) {
    try {
        const response = await fetch(new URL('../manifest.json', import.meta.url), { cache: 'no-cache' });
        const { version } = await response.json();
        const label = root.querySelector('#ctp_version');
        if (label && version) label.textContent = `v${version}`;
    } catch {
        // no version shown
    }
}

export async function initSettingsUi() {
    const response = await fetch(SETTINGS_URL, { cache: 'no-cache' });
    const html = await response.text();
    const container = document.getElementById('extensions_settings2') ?? document.getElementById('extensions_settings');
    const wrapper = document.createElement('div');
    wrapper.innerHTML = html;
    const root = wrapper.firstElementChild;
    showVersion(root);
    container.appendChild(root);

    bindSettings(root);
    bindPickers(root);
    initModeSwitch();
    initSubSections(root);
    initHelp(root);
    initFolds(root);
    initParserPresetUi();
    initSceneCount();
    initResolution();
    updateSizeVisibility();
    updateMegapixels();
    validateExtraBody();
    updateThinkingHint();
    updateSlgUi();
    updateCfgStagesUi();
    $('#ctp_lists_status').text(listsSummary());
    initPresets();
    initLoraEditor();
    initExtraLoras();
    // Any change in the panel can change which LoRAs are used.
    $(root).on('input change', updateLoraSummary);
    // The model picker changes the guessed thinking format without going through onSettingChanged.
    $(root).on('change', '[data-picker="parser.customModel"]', () => {
        updateThinkingHint();
        updateFlexUi();
    });
    initRenderProfileUi({ onChange: renderPresetRenderOptions, validateWorkflow });
    initParamPresetUi({
        onApply() {
            refreshComfyUi();
            renderExtraLoras();
            updateLoraSummary();
        },
    });
    // 设置预设: a whole setup put in place, like a mode switch for everything.
    initSnapshotUi({
        beforeApply() {
            cancelAllJobs();
            resetPanelForMode();
        },
        afterApply() {
            refreshAllSettingsUi();
            applyEnabled();
            updateRatingPrompt();
        },
    });
    refreshPresetSelect();
    updateSourceVisibility();
    updateWorkflowVisibility();
    updateStatusVisibility();
    updateSideOptionsVisibility();
    $('#ctp_workflow_ui_link').attr('href', UI_WORKFLOW_URL.href);

    $('#ctp_profile').on('change', function () {
        getSettings().parser.profileId = String($(this).val());
        saveSettings();
    });
    $('#ctp_profile_refresh').on('click', refreshProfiles);
    $('#ctp_parser_models').on('click', fetchParserModels);
    // 酒馆 API 连接: the state line follows the model picked; 刷新 reads the plug again (its API and model list).
    $(root).on('ctp-picked', '#ctp_plug_model', updatePlugUi);
    $('#ctp_plug_refresh').on('click', () => {
        updatePlugUi();
        const connection = plugConnection();
        if (connection) toastr.info(`插头现在是 ${connection.label}，读到 ${plugModelList(connection.source).length} 个模型`, 'ComfyUI 角色配图', { timeOut: 3000 });
    });
    // The plug changed in SillyTavern's API panel (another API, model or connection profile): shown at once.
    const { eventSource, eventTypes } = ctx();
    for (const name of ['MAIN_API_CHANGED', 'CHATCOMPLETION_SOURCE_CHANGED', 'CHATCOMPLETION_MODEL_CHANGED', 'CONNECTION_PROFILE_LOADED', 'OAI_PRESET_CHANGED_AFTER', 'CUSTOM_CONNECTION_CHANGED']) {
        if (eventTypes?.[name] && eventSource?.on) {
            eventSource.on(eventTypes[name], () => {
                if (getSettings().parser.source === 'plug') updatePlugUi();
            });
        }
    }
    $('#ctp_parser_provider').on('change', onProviderChange);
    $('#ctp_parser_test').on('click', testParser);
    $('#ctp_comfy_test').on('click', testComfy);
    $('#ctp_comfy_models').on('click', () => loadComfyLists());
    $('#ctp_workflow_validate').on('click', () => validateWorkflow());
    $('#ctp_status_preview').on('click', previewStatusInstruction);
    $('#ctp_inreply_preview').on('click', previewReplyInstruction);
    $('#ctp_workflow_load_builtin').on('click', loadBuiltinIntoEditor);
    $('#ctp_reset_official').on('click', resetToOfficial);
    $('#ctp_anima_turbo').on('click', useAnimaTurbo);
    $('#ctp_moss_quality').on('click', useMossQuality);
    $('#ctp_moss_fkey').on('click', useFkeyStyle);
    initMossSkillUi();
    $('#ctp_reset_all').on('click', resetAllSettings);
    $('#ctp_debug_chat').on('click', showChatDebug);
    $('#ctp_debug_preview, #ctp_debug_preview_top').on('click', showParserPreview);
    $('#ctp_debug_dry').on('click', showDryRun);
    $('#ctp_generate_last').on('click', () => {
        const mesId = lastFloorId();
        if (mesId < 0) toastr.info('当前没有聊天');
        else enqueue(mesId, { mode: 'reparse', force: true });
    });
    $('#ctp_clear_chat').on('click', clearChatData);
    updateProfileLabel();
    // The persona may have changed while the extension was not loaded.
    syncPersonaProfile();
}

/** Re-reads values that can change outside the panel (slash commands, persona switch). */
export function syncSettingsUi() {
    const settings = getSettings();
    document.querySelectorAll('.ctp-settings [data-ctp]').forEach(element => {
        writeInput(element, getPath(settings, element.dataset.ctp));
    });
    updateSceneCountUi();
    renderPickers();
    refreshTargetSelect();
    refreshParserPresetUi();
    refreshRenderProfileUi();
    updateStatusVisibility();
}
