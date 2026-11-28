import { EMPTY_LISTS, KREA2_REFINE_INSTRUCTIONS, MODEL_ANIMA, MODEL_KREA2, MODEL_MOSS, makeId, normalizeMode } from './constants.js';
import { describeCfgSchedule } from './cfgStages.js';
import { currentMode } from './modes.js';
import { ctx, errorMessage, getSettings, sleep, truncate, withTimeout } from './utils.js';

/** Each image model mode has its own built-in workflow. */
const BUILTIN_WORKFLOWS = {
    [MODEL_KREA2]: { name: '内置 Krea 2 Turbo 文生图 + LoRA', url: new URL('../workflows/krea2_turbo_t2i_lora_api.json', import.meta.url) },
    [MODEL_ANIMA]: { name: '内置 Anima Base 文生图 + LoRA', url: new URL('../workflows/anima_base_t2i_lora_api.json', import.meta.url) },
    [MODEL_MOSS]: { name: '内置 MOSS-Image 文生图 + LoRA', url: new URL('../workflows/moss_image_t2i_lora_api.json', import.meta.url) },
};
const builtinWorkflowCache = new Map();

export function builtinWorkflowName(mode = currentMode()) {
    return BUILTIN_WORKFLOWS[normalizeMode(mode)].name;
}

/** The API-format JSON of a mode's built-in workflow (the active mode's by default). */
export async function loadBuiltinWorkflow(mode = currentMode()) {
    const key = normalizeMode(mode);
    if (!builtinWorkflowCache.has(key)) {
        const response = await fetch(BUILTIN_WORKFLOWS[key].url, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`无法读取内置工作流 (${response.status})`);
        builtinWorkflowCache.set(key, await response.text());
    }
    return builtinWorkflowCache.get(key);
}

/**
 * @param {object} [comfy] ComfyUI settings, possibly with a render profile's overrides (see effectiveComfy)
 * @param {object} [profile] The render profile those overrides came from
 * @param {string} [mode] Image model mode whose built-in workflow to use (the active one by default)
 */
export async function getWorkflowTemplate(comfy = getSettings().comfy, profile = null, mode = currentMode()) {
    if (comfy.workflowSource === 'custom' && comfy.workflow.trim()) {
        const own = profile && String(profile.workflow ?? '').trim();
        return { name: own ? `渲染配置「${profile.name}」的工作流` : '自定义工作流', text: comfy.workflow, refine: false };
    }
    const text = await loadBuiltinWorkflow(mode);
    const name = builtinWorkflowName(mode);
    // The refine step is Krea 2's (its Qwen3-VL text encoder writes the new prompt); the other built-ins have none.
    if (!comfy.refinePrompt || normalizeMode(mode) !== MODEL_KREA2) return { name, text, refine: false };
    const workflow = addPromptRefine(JSON.parse(text));
    return { name: `${name} + 提示词扩写`, text: JSON.stringify(workflow), refine: true };
}

/**
 * Adds the official Krea 2 Turbo template's "Refine Prompt?" step: the instructions plus the prompt go to
 * TextGenerate (the Qwen3-VL text encoder writing an expanded prompt, same sampling settings as the template),
 * and its output is what gets encoded. PreviewAny keeps the rewritten text in ComfyUI's history.
 */
export function addPromptRefine(workflow) {
    const found = Object.entries(workflow).find(([, node]) => node?.class_type === 'CLIPTextEncode' && node.inputs?.text === '%prompt%');
    if (!found) return workflow;
    const [, encode] = found;
    const used = new Set(Object.keys(workflow));
    const nextId = () => {
        let id = 100;
        while (used.has(String(id))) id++;
        used.add(String(id));
        return String(id);
    };
    const concat = nextId();
    const generate = nextId();
    const preview = nextId();
    workflow[concat] = {
        class_type: 'StringConcatenate',
        inputs: { string_a: KREA2_REFINE_INSTRUCTIONS, string_b: '%prompt%', delimiter: '' },
        _meta: { title: '扩写说明 + 提示词' },
    };
    workflow[generate] = {
        class_type: 'TextGenerate',
        inputs: {
            clip: encode.inputs.clip,
            prompt: [concat, 0],
            max_length: 512,
            sampling_mode: 'on',
            'sampling_mode.temperature': 0.7,
            'sampling_mode.top_k': 64,
            'sampling_mode.top_p': 0.95,
            'sampling_mode.min_p': 0.05,
            'sampling_mode.repetition_penalty': 1.05,
            'sampling_mode.seed': 0,
            thinking: false,
        },
        _meta: { title: '提示词扩写（Qwen3-VL）' },
    };
    workflow[preview] = { class_type: 'PreviewAny', inputs: { source: [generate, 0] }, _meta: { title: '扩写后的提示词' } };
    encode.inputs.text = [generate, 0];
    return workflow;
}

/** Parses a workflow in ComfyUI API format, rejecting the UI ("nodes"/"links") format with a helpful message. */
export function parseWorkflow(text) {
    let json;
    try {
        json = JSON.parse(text);
    } catch (error) {
        throw new Error(`工作流不是合法 JSON: ${error.message}`);
    }
    if (Array.isArray(json?.nodes) && Array.isArray(json?.links)) {
        throw new Error('这是 ComfyUI 的「UI 格式」工作流。请在 ComfyUI 中用 工作流 → 导出(API) 导出 API 格式后再粘贴');
    }
    if (json?.prompt && typeof json.prompt === 'object' && !json.class_type) {
        json = json.prompt;
    }
    const nodes = Object.entries(json || {});
    if (!nodes.length || !nodes.every(([, node]) => node && typeof node === 'object' && node.class_type)) {
        throw new Error('工作流格式不正确：应为 { "节点id": { "class_type": ..., "inputs": {...} } } 的 API 格式');
    }
    return json;
}

const isLink = value => Array.isArray(value) && value.length === 2 && typeof value[0] === 'string' && Number.isInteger(value[1]);

/** Replaces "%name%" placeholders. A string that is exactly one placeholder takes the raw (typed) value. */
function substitute(value, values) {
    if (typeof value === 'string') {
        const exact = value.match(/^%(\w+)%$/);
        if (exact && Object.hasOwn(values, exact[1])) return values[exact[1]];
        return value.replace(/%(\w+)%/g, (match, key) => Object.hasOwn(values, key) ? String(values[key]) : match);
    }
    if (Array.isArray(value)) return value.map(item => substitute(item, values));
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, substitute(item, values)]));
    }
    return value;
}

/** Removes LoRA loader nodes whose lora name is empty and reconnects their consumers to the loader's inputs. */
function bypassEmptyLoras(workflow, notes) {
    let changed = true;
    while (changed) {
        changed = false;
        for (const [id, node] of Object.entries(workflow)) {
            const inputs = node.inputs || {};
            if (!('lora_name' in inputs)) continue;
            const name = inputs.lora_name;
            if (typeof name === 'string' && name.trim() && name.trim().toLowerCase() !== 'none') continue;
            if (isLink(name)) continue;

            // Output slot -> upstream link that should replace it
            const passthrough = { 0: inputs.model, 1: inputs.clip };
            for (const other of Object.values(workflow)) {
                for (const [key, value] of Object.entries(other.inputs || {})) {
                    if (isLink(value) && value[0] === id) {
                        const replacement = passthrough[value[1]];
                        if (!isLink(replacement)) throw new Error(`无法旁路 LoRA 节点 ${id}：缺少输入`);
                        other.inputs[key] = replacement;
                    }
                }
            }
            delete workflow[id];
            notes.push(`LoRA 节点 #${id}${node._meta?.title ? ` (${node._meta.title})` : ''} 未设置 LoRA，已自动旁路`);
            changed = true;
        }
    }
}

const TEXT_KEYS = ['text', 'prompt', 't5xxl', 'clip_l', 'clip_g', 'value', 'string'];
const SAMPLER_TYPES = ['KSampler', 'KSamplerAdvanced', 'SamplerCustom'];
const GUIDER_INPUTS = ['positive', 'conditioning'];

/** Follows conditioning links upstream until a node that holds prompt text is found. */
function findTextNode(workflow, link, depth = 0) {
    if (!isLink(link) || depth > 12) return null;
    const node = workflow[link[0]];
    if (!node) return null;
    const inputs = node.inputs || {};
    const textKey = TEXT_KEYS.find(key => key in inputs);
    if (textKey) {
        const value = inputs[textKey];
        // Text supplied by a primitive/string node
        if (isLink(value)) return findTextNode(workflow, value, depth + 1);
        return { id: link[0], key: textKey };
    }
    const next = ['conditioning', 'conditioning_1', 'positive'].map(key => inputs[key]).find(isLink);
    return findTextNode(workflow, next, depth + 1);
}

/**
 * For workflows without placeholders: writes prompt, negative, seed and size into the usual nodes.
 */
function autoInject(workflow, values, notes) {
    const entries = Object.entries(workflow);
    let positive = null;
    let negative = null;

    for (const [, node] of entries) {
        const inputs = node.inputs || {};
        if (SAMPLER_TYPES.includes(node.class_type)) {
            positive ??= findTextNode(workflow, inputs.positive);
            negative ??= findTextNode(workflow, inputs.negative);
        } else if (/Guider$/.test(node.class_type)) {
            const link = GUIDER_INPUTS.map(key => inputs[key]).find(isLink);
            positive ??= findTextNode(workflow, link);
            negative ??= findTextNode(workflow, inputs.negative);
        }
    }

    if (positive) {
        workflow[positive.id].inputs[positive.key] = values.prompt;
        notes.push(`自动注入：正向提示词 → 节点 #${positive.id}.${positive.key}`);
    } else {
        throw new Error('工作流中没有 %prompt% 占位符，也没能自动找到正向提示词节点');
    }
    if (negative && !(negative.id === positive.id && negative.key === positive.key)) {
        workflow[negative.id].inputs[negative.key] = values.negative_prompt;
        notes.push(`自动注入：反向提示词 → 节点 #${negative.id}.${negative.key}`);
    }

    for (const [id, node] of entries) {
        const inputs = node.inputs || {};
        for (const key of ['seed', 'noise_seed']) {
            if (typeof inputs[key] === 'number') {
                inputs[key] = values.seed;
                notes.push(`自动注入：种子 → 节点 #${id}.${key}`);
            }
        }
        if (/^Empty.*Latent/i.test(node.class_type) && typeof inputs.width === 'number' && typeof inputs.height === 'number') {
            inputs.width = values.width;
            inputs.height = values.height;
            notes.push(`自动注入：分辨率 → 节点 #${id}`);
        }
    }
}

/**
 * Turns a workflow template into a ready-to-queue workflow.
 * @param {string} templateText Workflow in API format, optionally containing %placeholders%
 * @param {Record<string, any>} values Placeholder values
 */
export function prepareWorkflow(templateText, values) {
    const notes = [];
    const template = parseWorkflow(templateText);
    const usesPlaceholders = /%prompt%/.test(templateText);
    const workflow = substitute(template, values);
    if (!usesPlaceholders) {
        autoInject(workflow, values, notes);
    }
    bypassEmptyLoras(workflow, notes);

    const leftovers = [...new Set(JSON.stringify(workflow).match(/%\w+%/g) || [])];
    if (leftovers.length) {
        notes.push(`未识别的占位符（原样保留）：${leftovers.join(', ')}`);
    }
    return { workflow, notes };
}

function nextNodeId(workflow) {
    let id = Math.max(99, ...Object.keys(workflow).map(Number).filter(Number.isFinite)) + 1;
    while (String(id) in workflow) id++;
    return String(id);
}

/**
 * Adds LoRAs on top of a prepared workflow (the "更多 LoRA" list): a chain of loaders between the model that
 * feeds the sampler and the sampler, like stacking "Load LoRA" nodes in ComfyUI. With `withClip` they also patch
 * the text encoder (LoraLoader), otherwise only the model (LoraLoaderModelOnly).
 * @param {{ name: string, strength: number }[]} loras
 */
export function addExtraLoras(workflow, loras, withClip, notes = []) {
    const list = (loras || []).filter(lora => String(lora?.name || '').trim());
    if (!list.length) return workflow;
    const sampler = Object.values(workflow).find(node => SAMPLER_TYPES.includes(node.class_type) && isLink(node.inputs?.model));
    if (!sampler) {
        notes.push('没有找到 KSampler 的模型输入，「更多 LoRA」没有加上');
        return workflow;
    }
    let model = sampler.inputs.model;
    const encoders = Object.values(workflow).filter(node => node.class_type === 'CLIPTextEncode' && isLink(node.inputs?.clip));
    const clipSources = [...new Set(encoders.map(node => JSON.stringify(node.inputs.clip)))];
    // Text-encoder patching needs one clip that all prompts are encoded with.
    const clipOn = withClip && clipSources.length === 1;
    let clip = clipOn ? JSON.parse(clipSources[0]) : null;
    const originalModel = JSON.stringify(model);
    const originalClip = clip && JSON.stringify(clip);
    for (const lora of list) {
        const id = nextNodeId(workflow);
        const strength = Number(lora.strength) || 0;
        workflow[id] = clipOn
            ? { class_type: 'LoraLoader', inputs: { model, clip, lora_name: lora.name.trim(), strength_model: strength, strength_clip: strength }, _meta: { title: '更多 LoRA' } }
            : { class_type: 'LoraLoaderModelOnly', inputs: { model, lora_name: lora.name.trim(), strength_model: strength }, _meta: { title: '更多 LoRA' } };
        model = [id, 0];
        if (clipOn) clip = [id, 1];
    }
    const added = new Set(Object.keys(workflow).slice(-list.length));
    for (const [id, node] of Object.entries(workflow)) {
        if (added.has(id)) continue;
        for (const [key, value] of Object.entries(node.inputs || {})) {
            if (!isLink(value)) continue;
            if (JSON.stringify(value) === originalModel && key === 'model') node.inputs[key] = model;
            else if (clipOn && JSON.stringify(value) === originalClip && key === 'clip') node.inputs[key] = clip;
        }
    }
    notes.push(`更多 LoRA：${list.map(lora => `${lora.name} @ ${Number(lora.strength) || 0}`).join('、')}${clipOn ? '（模型 + 文本编码器）' : '（仅模型）'}`);
    return workflow;
}

/**
 * 分段 CFG: every KSampler that draws a picture from noise becomes a row of KSamplerAdvanced nodes, one for each part
 * of the sampling with a CFG of its own (see cfgStages.js). They share the model, the prompts, the seed, the
 * sampler and the scheduler; the first adds the noise, each stops where the next begins and hands on its latent
 * with the noise left in it, the last one — which keeps the KSampler's id, so whatever read its latent still does —
 * denoises to the end.
 * @param {(steps: number, cfg: number) => { from: number, to: number, cfg: number }[]} schedule the parts of a
 *   sampling of that many steps at that CFG
 */
export function addCfgStages(workflow, schedule, notes = []) {
    const samplers = Object.entries(workflow).filter(([, node]) => node.class_type === 'KSampler');
    if (!samplers.length) {
        notes.push('分段 CFG：工作流里没有 KSampler 节点，没有加上（自己分好段的工作流不用开这一项）');
        return workflow;
    }
    for (const [id, node] of samplers) {
        const inputs = node.inputs ?? {};
        const steps = Number(inputs.steps);
        const cfg = Number(inputs.cfg);
        if (isLink(inputs.steps) || isLink(inputs.cfg) || !Number.isInteger(steps) || steps < 1 || !Number.isFinite(cfg)) {
            notes.push(`分段 CFG：节点 #${id} 的步数、CFG 不是直接写在节点上的数字，这个节点没有分段`);
            continue;
        }
        if (inputs.denoise !== undefined && Number(inputs.denoise) !== 1) {
            notes.push(`分段 CFG：节点 #${id} 的 denoise 不是 1（在已有的图上重绘），这个节点没有分段`);
            continue;
        }
        const parts = schedule(steps, cfg);
        if (parts.length < 2) {
            inputs.cfg = parts[0].cfg;
            notes.push(`分段 CFG：${steps} 步都是 CFG ${parts[0].cfg}，没有分段`);
            continue;
        }
        const title = node._meta?.title ? `${node._meta.title} · ` : '';
        let latent = inputs.latent_image;
        parts.forEach((part, index) => {
            const last = index === parts.length - 1;
            const stage = last ? id : nextNodeId(workflow);
            workflow[stage] = {
                class_type: 'KSamplerAdvanced',
                inputs: {
                    model: inputs.model,
                    positive: inputs.positive,
                    negative: inputs.negative,
                    latent_image: latent,
                    add_noise: index === 0 ? 'enable' : 'disable',
                    noise_seed: inputs.seed,
                    steps,
                    cfg: part.cfg,
                    sampler_name: inputs.sampler_name,
                    scheduler: inputs.scheduler,
                    start_at_step: part.from,
                    // (10000 = to the last step, as ComfyUI's own node has it.)
                    end_at_step: last ? 10000 : part.to,
                    return_with_leftover_noise: last ? 'disable' : 'enable',
                },
                _meta: { title: `${title}分段 CFG ${index + 1}/${parts.length}（${describeCfgSchedule([part])}）` },
            };
            latent = [stage, 0];
        });
        notes.push(`分段 CFG：${describeCfgSchedule(parts)}`);
    }
    return workflow;
}

/**
 * 放大: an upscale model between the decoded picture and the nodes that save it (UpscaleModelLoader →
 * ImageUpscaleWithModel), then the result resized to `factor` × the drawn size (ImageScale), so a 4x model can
 * give 2x. Works on custom workflows too: every SaveImage / PreviewImage gets the enlarged picture.
 * @param {{ model: string, factor: number }} upscale
 */
export function addUpscale(workflow, { model, factor }, width, height, notes = []) {
    const outputs = Object.values(workflow).filter(node => ['SaveImage', 'PreviewImage'].includes(node.class_type) && isLink(node.inputs?.images));
    if (!outputs.length) {
        notes.push('没有找到 SaveImage 节点，放大没有加上');
        return workflow;
    }
    const target = { width: Math.round(width * factor), height: Math.round(height * factor) };
    const loader = nextNodeId(workflow);
    workflow[loader] = { class_type: 'UpscaleModelLoader', inputs: { model_name: model }, _meta: { title: '放大模型' } };
    // One enlarged picture per picture saved (usually just the decoded one).
    const enlarged = new Map();
    for (const node of outputs) {
        const source = JSON.stringify(node.inputs.images);
        if (!enlarged.has(source)) {
            const upscale = nextNodeId(workflow);
            workflow[upscale] = { class_type: 'ImageUpscaleWithModel', inputs: { upscale_model: [loader, 0], image: node.inputs.images }, _meta: { title: '用放大模型放大' } };
            const resize = nextNodeId(workflow);
            workflow[resize] = { class_type: 'ImageScale', inputs: { image: [upscale, 0], upscale_method: 'lanczos', ...target, crop: 'disabled' }, _meta: { title: `缩放到 ×${factor}` } };
            enlarged.set(source, [resize, 0]);
        }
        node.inputs.images = enlarged.get(source);
    }
    notes.push(`放大：${model}，再缩放到 ×${factor}（${target.width}×${target.height}）`);
    return workflow;
}

/** Where 先画完再放大 keeps the pictures it enlarges later, in ComfyUI's output folder. */
const LATER_FOLDER = 'comfy-portrait-base';

/**
 * 先画完所有图，再统一放大: the picture is saved as drawn, under a name of its own in ComfyUI's output folder, so a
 * later workflow can load it from there (upscaleWorkflow) — through SillyTavern's proxy too, which only hands back
 * the picture. Needs one SaveImage as the workflow's only output (SaveImage numbers a new name from _00001_).
 * @returns {{ file: string } | null} the file in ComfyUI's output folder, or null (enlarge in the workflow then)
 */
export function deferUpscale(workflow, { model, factor }, width, height, notes = []) {
    const outputs = Object.values(workflow).filter(node => ['SaveImage', 'PreviewImage'].includes(node.class_type));
    if (outputs.length !== 1 || outputs[0].class_type !== 'SaveImage' || !isLink(outputs[0].inputs?.images)) return null;
    const name = `${LATER_FOLDER}/${Date.now().toString(36)}_${makeId()}`;
    outputs[0].inputs.filename_prefix = name;
    notes.push(`放大：先出原图，排队的图都画完后再用 ${model} 放大，缩放到 ×${factor}（${Math.round(width * factor)}×${Math.round(height * factor)}）`);
    return { file: `${name}_00001_.png` };
}

/**
 * The workflow that enlarges a picture drawn earlier (deferUpscale): loaded from ComfyUI's output folder, through
 * the upscale model, resized to `factor` × its drawn size, saved under the user's 文件名前缀.
 */
export function upscaleWorkflow(file, { model, factor }, width, height, prefix) {
    const target = { width: Math.round(width * factor), height: Math.round(height * factor) };
    return {
        1: { class_type: 'LoadImage', inputs: { image: `${file} [output]` }, _meta: { title: '原图' } },
        2: { class_type: 'UpscaleModelLoader', inputs: { model_name: model }, _meta: { title: '放大模型' } },
        3: { class_type: 'ImageUpscaleWithModel', inputs: { upscale_model: ['2', 0], image: ['1', 0] }, _meta: { title: '用放大模型放大' } },
        4: { class_type: 'ImageScale', inputs: { image: ['3', 0], upscale_method: 'lanczos', ...target, crop: 'disabled' }, _meta: { title: `缩放到 ×${factor}` } },
        5: { class_type: 'SaveImage', inputs: { images: ['4', 0], filename_prefix: prefix || 'ComfyPortrait' }, _meta: { title: '保存' } },
    };
}

/** ComfyUI address as seen from the SillyTavern server (proxy mode). */
function comfyBase() {
    const url = getSettings().comfy.url.trim().replace(/\/+$/, '');
    if (!url) throw new Error('未填写 ComfyUI 地址');
    return url;
}

/** ComfyUI address as seen from this browser (direct mode, model lists). Defaults to the main address. */
function browserBase() {
    const url = getSettings().comfy.browserUrl.trim().replace(/\/+$/, '');
    return url || comfyBase();
}

function formatComfyError(text) {
    try {
        const json = JSON.parse(text);
        const lines = [];
        if (json.error) lines.push(json.error.message || JSON.stringify(json.error), json.error.details || '');
        for (const [id, info] of Object.entries(json.node_errors || {})) {
            for (const error of info.errors || []) {
                lines.push(`#${id} ${info.class_type}: ${error.message} ${error.details || ''}`);
            }
        }
        return lines.filter(Boolean).join('\n') || text;
    } catch {
        return truncate(text, 1000);
    }
}

function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

async function generateViaProxy(workflow, signal) {
    const response = await fetch('/api/sd/comfy/generate', {
        method: 'POST',
        headers: ctx().getRequestHeaders(),
        body: JSON.stringify({
            url: comfyBase(),
            prompt: JSON.stringify({ prompt: workflow, client_id: `st-comfy-portrait-${Date.now()}` }),
        }),
        signal,
    });
    if (!response.ok) {
        const text = await response.text();
        // SillyTavern's server could not reach ComfyUI at all (it only passes on "fetch failed" then).
        if (/fetch failed|ECONNREFUSED|ECONNRESET|ENOTFOUND|ETIMEDOUT|EHOSTUNREACH|socket hang up/i.test(text)) {
            throw new Error(`无法连接 ComfyUI（${comfyBase()}，${truncate(text, 200)}）：确认 ComfyUI 已经启动、「ComfyUI 地址」填得对（「酒馆后端代理」模式是酒馆服务器去连这个地址）`);
        }
        throw new Error(`ComfyUI 生成失败: ${truncate(text, 1500)}（想看节点级报错可切换为「浏览器直连」模式）`);
    }
    const body = await response.text();
    try {
        const { format, data } = JSON.parse(body);
        return { format: format || 'png', data };
    } catch {
        // Very old SillyTavern returned the bare base64 string
        return { format: 'png', data: body };
    }
}

async function generateDirect(workflow, signal, onStatus) {
    const base = browserBase();
    const response = await fetch(`${base}/prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: workflow, client_id: `st-comfy-portrait-${Date.now()}` }),
        signal,
    });
    if (!response.ok) {
        throw new Error(`ComfyUI 拒绝了工作流:\n${formatComfyError(await response.text())}`);
    }
    const { prompt_id: promptId } = await response.json();
    const interrupt = () => fetch(`${base}/interrupt`, { method: 'POST' }).catch(() => {});
    signal.addEventListener('abort', interrupt, { once: true });

    try {
        let item = null;
        let polls = 0;
        while (!item) {
            await sleep(polls++ < 5 ? 500 : 1000, signal);
            const history = await fetch(`${base}/history/${promptId}`, { signal });
            if (!history.ok) throw new Error(`读取 ComfyUI 历史失败 (${history.status})`);
            item = (await history.json())[promptId] ?? null;
            if (!item && polls % 5 === 0) {
                onStatus?.(`ComfyUI 生成中…（${Math.round(polls * 0.9)} 秒）`);
            }
        }
        if (item.status?.status_str === 'error') {
            const details = (item.status.messages || [])
                .filter(entry => entry[0] === 'execution_error')
                .map(entry => `${entry[1].node_type} [#${entry[1].node_id}] ${entry[1].exception_type}: ${entry[1].exception_message}`)
                .join('\n');
            throw new Error(`ComfyUI 执行出错\n${details}`.trim());
        }
        const images = Object.values(item.outputs || {}).flatMap(output => output.images || []);
        const image = images.find(img => img.type === 'output') ?? images[0];
        if (!image) throw new Error('ComfyUI 没有输出图片（工作流里需要 SaveImage 或 PreviewImage 节点）');

        const query = new URLSearchParams({ filename: image.filename, subfolder: image.subfolder || '', type: image.type || 'output' });
        const view = await fetch(`${base}/view?${query}`, { signal });
        if (!view.ok) throw new Error(`下载 ComfyUI 图片失败 (${view.status})`);
        const blob = await view.blob();
        const format = (image.filename.split('.').pop() || 'png').toLowerCase();
        // Text outputs, e.g. the prompt rewritten by the "refine" step (PreviewAny).
        const texts = Object.values(item.outputs || {}).flatMap(output => output.text || []).map(String);
        // Where ComfyUI saved it (先画完再放大 loads it from there).
        const file = image.type === 'output' ? [image.subfolder, image.filename].filter(Boolean).join('/') : '';
        return { format, data: await blobToBase64(blob), texts, file };
    } finally {
        signal.removeEventListener('abort', interrupt);
    }
}

/**
 * Queues a workflow and waits for the first output image.
 * @returns {Promise<{format: string, data: string, texts?: string[], file?: string}>} base64 image, plus text outputs
 *   and the saved file (in ComfyUI's output folder) in direct mode
 */
export async function runWorkflow(workflow, parentSignal, onStatus) {
    const { comfy } = getSettings();
    const { signal, dispose } = withTimeout(parentSignal, Number(comfy.timeoutSec) || 0);
    try {
        return comfy.mode === 'direct'
            ? await generateDirect(workflow, signal, onStatus)
            : await generateViaProxy(workflow, signal);
    } catch (error) {
        if (signal.aborted && signal.reason instanceof Error) throw signal.reason;
        if (error instanceof TypeError && comfy.mode === 'direct') {
            throw new Error(`浏览器无法连接 ComfyUI ${browserBase()}（${error.message}）。直连模式需要 ComfyUI 加 --listen --enable-cors-header 启动、地址能从浏览器访问到，或者改用「酒馆后端代理」模式`);
        }
        throw error;
    } finally {
        dispose();
    }
}

export async function testConnection() {
    const { comfy } = getSettings();
    if (comfy.mode === 'direct') {
        const response = await fetch(`${browserBase()}/system_stats`, { signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const stats = await response.json();
        return `ComfyUI ${stats?.system?.comfyui_version ?? ''}`.trim();
    }
    const response = await fetch('/api/sd/comfy/ping', {
        method: 'POST',
        headers: ctx().getRequestHeaders(),
        body: JSON.stringify({ url: comfyBase() }),
    });
    if (!response.ok) throw new Error(`酒馆后端无法连接 ComfyUI (${response.status})`);
    return 'ComfyUI 已连接（经酒馆后端）';
}

async function objectInfo(nodeType) {
    const response = await fetch(`${browserBase()}/object_info/${nodeType}`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const json = await response.json();
    return json?.[nodeType]?.input?.required ?? {};
}

async function proxyList(endpoint) {
    const response = await fetch(`/api/sd/comfy/${endpoint}`, {
        method: 'POST',
        headers: ctx().getRequestHeaders(),
        body: JSON.stringify({ url: comfyBase() }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
}

const strings = value => (Array.isArray(value) ? value.filter(item => typeof item === 'string') : []);

/**
 * The choices of a combo input in object_info: [[...], { ... }] for most nodes, ["COMBO", { options: [...] }] for
 * nodes on ComfyUI's newer node schema (UpscaleModelLoader, for one).
 */
function comboOptions(input) {
    if (!Array.isArray(input)) return [];
    return Array.isArray(input[0]) ? strings(input[0]) : strings(input[1]?.options);
}

/** Lists SillyTavern's server can read for us: diffusion models, VAEs, samplers, schedulers. */
async function listsViaProxy() {
    const [models, vae, sampler, scheduler] = await Promise.allSettled([
        proxyList('models'), proxyList('vaes'), proxyList('samplers'), proxyList('schedulers'),
    ]);
    const value = result => (result.status === 'fulfilled' ? result.value : null);
    const unet = (value(models) || [])
        .filter(model => /^(UNet|GGUF):/.test(String(model?.text)))
        .map(model => model.value);
    const failed = [models, vae, sampler, scheduler].find(result => result.status === 'rejected');
    return {
        lists: { unet: strings(unet), vae: strings(value(vae)), sampler: strings(value(sampler)), scheduler: strings(value(scheduler)) },
        error: failed ? failed.reason : null,
    };
}

/** Complete lists from ComfyUI's object_info. Needs CORS and an address reachable from the browser. */
async function listsDirect() {
    const [unet, clip, vae, lora, sampler, upscale] = await Promise.all([
        objectInfo('UNETLoader'), objectInfo('CLIPLoader'), objectInfo('VAELoader'), objectInfo('LoraLoaderModelOnly'), objectInfo('KSampler'),
        // Upscale models (models/upscale_models) are optional: a failure here leaves the rest.
        objectInfo('UpscaleModelLoader').catch(() => ({})),
    ]);
    return {
        unet: comboOptions(unet.unet_name),
        clip: comboOptions(clip.clip_name),
        vae: comboOptions(vae.vae_name),
        lora: comboOptions(lora.lora_name),
        sampler: comboOptions(sampler.sampler_name),
        scheduler: comboOptions(sampler.scheduler),
        upscale: comboOptions(upscale.model_name),
    };
}

/**
 * Reads model / sampler lists. The SillyTavern proxy works wherever generation works but has no route for
 * LoRAs, text encoders or upscale models; those come from a direct object_info request when the browser can reach
 * ComfyUI.
 * @returns {Promise<{ lists: typeof EMPTY_LISTS, notes: string[], direct: boolean }>}
 */
export async function fetchModelLists() {
    const lists = structuredClone(EMPTY_LISTS);
    const notes = [];
    const [proxy, direct] = await Promise.allSettled([listsViaProxy(), listsDirect()]);

    if (proxy.status === 'fulfilled') {
        Object.assign(lists, proxy.value.lists);
        if (proxy.value.error) notes.push(`经酒馆后端读取部分失败：${errorMessage(proxy.value.error)}`);
    } else {
        notes.push(`经酒馆后端读取失败：${errorMessage(proxy.reason)}`);
    }

    if (direct.status === 'fulfilled') {
        for (const [key, values] of Object.entries(direct.value)) {
            if (values.length) lists[key] = values;
        }
    } else {
        const reason = direct.reason?.name === 'TimeoutError' ? '超时' : errorMessage(direct.reason);
        notes.push(`LoRA、文本编码器和放大模型的列表要由浏览器直接访问 ComfyUI（${browserBase()}）才能读取，这次失败了：${reason}。可以填「浏览器直连地址」并给 ComfyUI 加 --listen --enable-cors-header，或者用下拉框里的「手动输入」。`);
    }
    return { lists, notes, direct: direct.status === 'fulfilled' };
}

/** Saves the image under SillyTavern's user/images so the chat file only keeps a short path. */
export async function saveImage(image, folder, fileName) {
    const response = await fetch('/api/images/upload', {
        method: 'POST',
        headers: ctx().getRequestHeaders(),
        body: JSON.stringify({
            image: image.data,
            format: image.format,
            ch_name: folder,
            filename: String(fileName).replace(/\./g, '_'),
        }),
    });
    if (!response.ok) {
        let reason = `HTTP ${response.status}`;
        try {
            reason = (await response.json()).error || reason;
        } catch {
            // keep status
        }
        throw new Error(`保存图片失败: ${reason}`);
    }
    return (await response.json()).path;
}
