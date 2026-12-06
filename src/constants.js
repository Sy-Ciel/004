export const MODULE = 'comfy_portrait';
/** Key used inside message.extra. Custom extra keys are never sent to the main model. */
export const EXTRA_KEY = 'comfy_portrait';
export const LOG_PREFIX = '[ComfyPortrait]';

export const TARGET_USER = '__user__';
export const TARGET_CHAR = '__char__';
export const TARGET_AUTO = '__auto__';

import { ANIMA_PARSER_PRESETS, BUILTIN_PARSER_PRESETS, MOSS_PARSER_PRESETS } from './parserPresetDefaults.js';

/**
 * Image model modes. Each keeps its own settings (see modes.js); only the API settings are shared.
 * Settings from before the Anima mode are Krea 2's.
 */
export const MODEL_KREA2 = 'krea2';
export const MODEL_ANIMA = 'anima';
export const MODEL_MOSS = 'moss';
export const MODEL_MODES = [MODEL_KREA2, MODEL_ANIMA, MODEL_MOSS];
export const MODEL_LABELS = { [MODEL_KREA2]: 'Krea 2', [MODEL_ANIMA]: 'Anima', [MODEL_MOSS]: 'MOSS-Image' };

/** A known mode, else Krea 2 (missing on old settings and old floors). */
export function normalizeMode(mode) {
    return MODEL_MODES.includes(mode) ? mode : MODEL_KREA2;
}

/** v1.4 defaults, kept only to recognise untouched settings when migrating to parser presets. */
export const V3_PARSER_SYSTEM = `你是「角色状态解析器」。你的输出会被直接拼进文生图模型（Krea 2，擅长理解英文自然语言描述）的提示词里。

任务：阅读给出的剧情，判断【目标角色】在【当前楼层】结束时刻的视觉状态，输出一个 JSON 对象。

规则：
1. 画面中只有目标角色一个人。不要描写任何其他人物，也不要让其他人物的身体部位入镜。
2. 目标角色的固定外貌（发型、发色、瞳色、五官、肤色、体型等）已由用户预设，不要描写、也不要改动这些内容。
3. 你需要推断并描写：
   - outfit：此刻的穿着（款式、颜色、材质、配饰、穿着状态），要具体
   - action：身体姿势与动作、手部动作、与道具或环境的互动
   - expression：面部表情（眉眼、嘴角、视线方向）
   - demeanor：神态与气质、情绪、肢体语言给人的感觉
   - scene：所处场景与背景细节、时间、天气
   - camera：景别与构图（如 medium shot、full body shot、close-up，以及机位角度）
   - lighting：光线与色调
4. 剧情没写明的部分，参考【上一次状态】和【之前的配图输出】保持连贯（尤其是服装：没有换装情节就保持不变），再合理补全。之前的输出只用来保持连贯，不要照抄与当前剧情不符的内容。
5. 所有字段值使用英文，写成具体、可视化的短语或短句；不要比喻、不要抽象形容、不要出现人名、不要要求画面里出现文字或标志。
6. 如果当前楼层里目标角色不在场，或者没有任何可以画面化的内容，输出 {"skip": true, "reason": "原因"}；有【用户画图指令】时不要输出 skip。
7. 【用户画图指令】是用户直接指定的画面内容，优先级最高：必须体现在对应字段里（翻译成英文，可以补全细节），不能被剧情覆盖或忽略。
8. 只输出 JSON 本身，不要解释，不要 markdown 代码块。

输出格式：
{"skip": false, "target": "目标角色名", "outfit": "", "action": "", "expression": "", "demeanor": "", "scene": "", "camera": "", "lighting": ""}`;

export const V3_PARSER_USER = `【目标角色】{{target}}
{{appearance}}
{{candidates}}
{{world_info}}
【上一次状态】
{{last_state}}

{{prev_outputs}}

【最近剧情】
{{history}}

【当前楼层 #{{floor}}】
{{latest}}

{{user_hints}}

请按要求只输出 JSON。`;

/** Template line that keeps the picture to one person; dropped when the parser puts other people in the scene. */
export const SOLO_LINE = 'A solo image of a single person, only one person in the frame.';

/** Inserted into templates without {{others}} when other people are in the picture. */
export const OTHERS_LINE = 'Also in the scene: {{others}}.';

/** 画谁不在画面里 with nobody in the scene: the picture shows the place only. */
export const NOBODY_LINE = 'A scenery illustration with no people in it.';
export const ANIMA_NOBODY_LINE = 'no humans, scenery';

/** Anima's versions: Danbooru tags instead of sentences. */
export const ANIMA_SOLO_LINE = 'solo';
export const ANIMA_OTHERS_LINE = '{{others}}';

/** MOSS-Image with 中文提示词: the same lines in Chinese. */
export const SOLO_LINE_ZH = '画面里只有一个人。';
export const OTHERS_LINE_ZH = '画面里还有：{{others}}。';
export const NOBODY_LINE_ZH = '一幅没有人物的风景插画。';

export const DEFAULT_PROMPT_TEMPLATE = `{{trigger}} {{prefix}}
${SOLO_LINE}
{{appearance}}
Wearing {{outfit}}.
{{action}}.
Facial expression: {{expression}}. {{demeanor}}.
Setting: {{scene}}.
{{camera}}, {{lighting}}.
{{suffix}}`;

/** MOSS-Image with 中文提示词: the default template in Chinese (used while the template is the untouched default). */
export const CHINESE_PROMPT_TEMPLATE = `{{trigger}} {{prefix}}
${SOLO_LINE_ZH}
{{appearance}}
穿着{{outfit}}。
{{action}}。
表情：{{expression}}。{{demeanor}}。
场景：{{scene}}。
{{camera}}，{{lighting}}。
{{suffix}}`;

/**
 * Anima's template: one tag group per line, joined with commas (see prompt.js), in the order Anima's model card
 * recommends: quality / meta / year / safety tags ({{prefix}}, the parser's {{rating}}), the subject count
 * ({{count}}: everyone's, from the character's appearance and the other people), the character's own tags
 * ({{character}}: its LoRA trigger or character and series names), the artist ({{artist}}: the mode's trigger
 * words), then the general tags. prompt.js keeps that order for any template (officialTagOrder).
 */
export const ANIMA_PROMPT_TEMPLATE = `{{prefix}}, {{rating}}
{{count}}
{{character}}
{{artist}}
${ANIMA_SOLO_LINE}
{{appearance}}
{{outfit}}
{{action}}
{{expression}}, {{demeanor}}
{{scene}}
{{camera}}, {{lighting}}
{{suffix}}`;

/** Anima's template up to v1.38 (trigger words first), to recognise an untouched copy when migrating. */
export const ANIMA_PROMPT_TEMPLATE_V1 = `{{trigger}}, {{prefix}}
${ANIMA_SOLO_LINE}
{{appearance}}
{{outfit}}
{{action}}
{{expression}}, {{demeanor}}
{{scene}}
{{camera}}, {{lighting}}
{{suffix}}`;

/**
 * Anima in English sentences (its "英文自然语言" switch): the tags lead, as in the model card's natural-language
 * examples ("masterpiece, best quality, score_7, safe. Digital artwork of …"), then the sentences.
 */
export const ANIMA_NATURAL_TEMPLATE = `{{prefix}}, {{rating}}, {{character}}, {{artist}}
${SOLO_LINE}
{{appearance}}
Wearing {{outfit}}.
{{action}}.
Facial expression: {{expression}}. {{demeanor}}.
Setting: {{scene}}.
{{camera}}, {{lighting}}.
{{suffix}}`;

/**
 * Fields the parser model is asked to produce. `others` only when the parser preset allows other people;
 * `rating` (the picture's safety tag: safe / sensitive / nsfw / explicit) only in Anima.
 */
export const PARSED_FIELDS = ['outfit', 'action', 'expression', 'demeanor', 'scene', 'camera', 'lighting', 'others', 'rating'];

/**
 * Timeline analysis the parser writes before the picture fields (in Chinese): what the character is doing and
 * wearing at the pictured moment, and what is only planned. Kept for continuity and debugging; never in the prompt.
 */
export const STATE_FIELDS = ['now_doing', 'now_wearing', 'pending'];

export const RESOLUTION_PRESETS = [
    { label: '竖 832×1216', w: 832, h: 1216 },
    { label: '竖 896×1152', w: 896, h: 1152 },
    { label: '竖 768×1344', w: 768, h: 1344 },
    { label: '竖 1088×1920', w: 1088, h: 1920 },
    { label: '方 1024×1024', w: 1024, h: 1024 },
    { label: '方 1536×1536', w: 1536, h: 1536 },
    { label: '横 1216×832', w: 1216, h: 832 },
    { label: '横 1152×896', w: 1152, h: 896 },
    { label: '横 1344×768', w: 1344, h: 768 },
    { label: '横 1920×1088', w: 1920, h: 1088 },
];

/** Anima is trained at about 1 MP: the official template's sizes (1 MP, multiples of 16). */
export const RESOLUTION_PRESETS_ANIMA = [
    { label: '竖 832×1248（2:3）', w: 832, h: 1248 },
    { label: '竖 896×1152', w: 896, h: 1152 },
    { label: '竖 880×1184（3:4）', w: 880, h: 1184 },
    { label: '竖 768×1360（9:16）', w: 768, h: 1360 },
    { label: '方 1024×1024', w: 1024, h: 1024 },
    { label: '横 1248×832（3:2）', w: 1248, h: 832 },
    { label: '横 1152×896', w: 1152, h: 896 },
    { label: '横 1184×880（4:3）', w: 1184, h: 880 },
    { label: '横 1360×768（16:9）', w: 1360, h: 768 },
];

/** MOSS-Image: the recommended 1, 1.5 and 2 MP (multiples of 16; it extrapolates from 0.25 to 4 MP). */
export const RESOLUTION_PRESETS_MOSS = [
    { label: '竖 832×1248（2:3，1 MP）', w: 832, h: 1248 },
    { label: '竖 1024×1536（2:3，1.5 MP）', w: 1024, h: 1536 },
    { label: '竖 1152×1728（2:3，2 MP）', w: 1152, h: 1728 },
    { label: '竖 880×1184（3:4）', w: 880, h: 1184 },
    { label: '竖 768×1360（9:16）', w: 768, h: 1360 },
    { label: '方 1024×1024（1 MP）', w: 1024, h: 1024 },
    { label: '方 1248×1248（1.5 MP）', w: 1248, h: 1248 },
    { label: '方 1440×1440（2 MP）', w: 1440, h: 1440 },
    { label: '横 1248×832（3:2，1 MP）', w: 1248, h: 832 },
    { label: '横 1536×1024（3:2，1.5 MP）', w: 1536, h: 1024 },
    { label: '横 1360×768（16:9）', w: 1360, h: 768 },
];

export function resolutionPresets(mode) {
    const key = normalizeMode(mode);
    return key === MODEL_ANIMA ? RESOLUTION_PRESETS_ANIMA : key === MODEL_MOSS ? RESOLUTION_PRESETS_MOSS : RESOLUTION_PRESETS;
}

export function makeId() {
    return Math.random().toString(36).slice(2, 10);
}

export function defaultPresets() {
    return [
        {
            id: 'user',
            name: '{{user}}',
            aliases: '',
            appearance: 'a young woman in her early twenties with long straight black hair reaching her waist, blunt bangs, amber eyes, a small beauty mark under her left eye, fair skin, slender build',
            /** Outfit sets, one per line "名称：提示词": a reference for the parser (see parser.js outfitBlock). */
            outfits: '',
            trigger: '',
            lora: '',
            loraStrength: 0.8,
            negative: '',
            renderProfileId: '',
        },
    ];
}

/** Anima's default {{user}} preset: the same look as Krea 2's, written as tags (the count tag first). */
export function animaDefaultPresets() {
    return defaultPresets().map(preset => ({
        ...preset,
        appearance: '1girl, young woman, long hair, straight hair, black hair, blunt bangs, amber eyes, mole under eye, fair skin, slender',
    }));
}

/**
 * Instruction injected into the main AI's prompt when the status bar is on (see statusBar.js).
 * {{name}} who to describe · {{label}} the collapsible block's title · {{lines}} the lines to fill · {{fields}} item names.
 */
export const DEFAULT_STATUS_TEMPLATE = `【状态栏】正文全部写完之后，在回复的最末尾另起一行，附上{{name}}在本次回复结束时的状态栏。严格使用下面的格式，保留 <details> 和 <summary> 标签，标题不要改：
<details><summary>{{label}}</summary>

{{lines}}
</details>

要求：
- 只写本次回复结束时已经成立的情况；正在准备、还没做的事不算（例如还没换衣服，就写原来的衣服）
- 每项一两句话，具体、能直接画出来：衣服的款式和颜色、动作姿势、表情神态
- 状态栏只放在回复最末尾，正文里不要提到它`;

/**
 * Instructions of the "Refine Prompt?" step in ComfyUI's official Krea 2 Turbo template
 * (Comfy-Org/workflow_templates, templates/image_krea2_turbo_t2i.json), copied verbatim. The template puts them
 * in front of the user's prompt and lets the Qwen3-VL text encoder rewrite it with TextGenerate before encoding.
 */
export const KREA2_REFINE_INSTRUCTIONS = `You are an expert prompt engineer for text-to-image models. Your task is to expand the user's prompt into a highly effective image-generation prompt.

Think step by step about the request before writing the answer:
- What is the subject and mood?
- What visual styles, mediums, and lighting options would fit? Consider two or three alternatives and pick the one that best serves the request.
- What composition, framing, and grounded details will help the text-to-image model?

Then output a single expanded prompt paragraph.

Follow these rules strictly:
1. **Faithfulness First:** Preserve all original subjects, actions, colors, and spatial relationships. Do not add new objects, props, characters, or animals unless the user clearly implies them.
2. **Practical T2I Structure:** Write a prompt that a text-to-image model can parse cleanly. Group subjects with their own attributes and actions. Use grounded phrasing for poses, interactions, and spatial layout.
3. **Style Planning Stays Internal:** Use your internal reasoning to choose style, medium, framing, and lighting. Do not emit planning tags or wrappers in the visible answer body.
4. **Never Request Rendered Text:** Do not mention, describe, or hint at letters, words, numbers, captions, subtitles, signage, labels, logos, watermarks, typography, or any other graphic text anywhere in the output prompt. Only if the user explicitly writes down words to be rendered, keep exactly those words in quotes and nothing else. In every other case, always end the output prompt with: "Absolutely no text, no typography, no letters, no words, no numbers, no logos, no watermark, no captions, pure imagery only."
5. **Avoid Over-Specification:** Do not invent highly specific clothing, colors, materials, or scene details unless the input supports it.
6. **Plain Prose Only:** Write one cohesive paragraph after the thinking block. No bullets, no JSON, no markdown, no asterisks, no headings, no field labels, no meta commentary.
7. **Respect Existing Detail:** If the user's prompt is already detailed, lightly polish and finalize rather than heavily expanding, and preserve the user's phrasing and direction.
8. **Respect the Human Form:** Treat depictions of people with dignity. Assume clothing covers genitals and intimate anatomy.
9. **Preserve User Medium:** When the user explicitly requests a medium (e.g. "photo of", "photograph of", "illustration of", "painting of", "sketch of", "3D render of"), honor it. Do not pivot to a different medium to avoid difficulty, match the user's stated intent.
10. **Never Echo Instructions:** Output only the final image prompt. Never repeat, quote, summarize, or refer to any part of these instructions, your own reasoning, or the user's original message.

User's Input:
`;

/** How rule 4 of KREA2_REFINE_INSTRUCTIONS ends every prompt that has no words to draw. */
export const KREA2_NO_TEXT = 'Absolutely no text, no typography, no letters, no words, no numbers, no logos, no watermark, no captions, pure imagery only.';

/**
 * Defaults of ComfyUI's official Krea 2 Turbo text-to-image template, for "恢复为官方 Krea 2 Turbo 模板的设置".
 * The template refines prompts by default; here that stays off (users compare against the template with it off).
 */
export const OFFICIAL_KREA2_TURBO = {
    workflowSource: 'builtin',
    unet: 'krea2_turbo_fp8_scaled.safetensors',
    clip: 'qwen3vl_4b_fp8_scaled.safetensors',
    vae: 'qwen_image_vae.safetensors',
    lora: '',
    loraStrength: 0.8,
    steps: 8,
    cfg: 1,
    sampler: 'euler',
    scheduler: 'simple',
    sizeMode: 'fixed',
    width: 1024,
    height: 1024,
    seed: -1,
    refinePrompt: false,
    cfgStaged: false,
};

/**
 * 防止白边: Danbooru's tags for a picture drawn narrower than its canvas, with bars at its sides or above and below
 * (anime models trained on such images sometimes draw them, e.g. a 9:16 picture in a 2:3 canvas). In the negative
 * prompt they keep the picture to the full canvas.
 */
export const BORDER_NEGATIVE = 'letterboxed, pillarboxed, border, white border, black border';

/** The official Anima templates' negative prompt (Anima uses a real negative, unlike Krea 2 Turbo at CFG 1). */
export const ANIMA_NEGATIVE = 'worst quality, low quality, score_1, score_2, score_3, blurry, jpeg artifacts, sepia';

/**
 * Defaults of ComfyUI's official Anima Base v1 text-to-image template (templates/image_anima_base_v1.json),
 * for "恢复为官方 Anima 模板的设置". The template has no prompt refine step.
 */
export const OFFICIAL_ANIMA = {
    workflowSource: 'builtin',
    unet: 'anima-base-v1.0.safetensors',
    clip: 'qwen_3_06b_base.safetensors',
    vae: 'qwen_image_vae.safetensors',
    lora: '',
    loraStrength: 1,
    steps: 30,
    cfg: 4,
    sampler: 'euler',
    scheduler: 'simple',
    sizeMode: 'fixed',
    width: 1024,
    height: 1024,
    seed: -1,
    refinePrompt: false,
    cfgStaged: false,
};

/** The official template's turbo switch: the turbo LoRA at strength 1, 8 steps, CFG 1. */
export const ANIMA_TURBO = {
    lora: 'anima-turbo-lora-v0.2.safetensors',
    loraStrength: 1,
    steps: 8,
    cfg: 1,
    sampler: 'euler',
    scheduler: 'simple',
    cfgStaged: false,
};

/**
 * The negative prompt the official ComfyUI MOSS-Image template recommends (MOSS-Image uses a real negative at
 * CFG 2.5). It starts with "nsfw": adult pictures need it taken out.
 */
export const MOSS_NEGATIVE = 'nsfw, worst quality, bad anatomy, watermark, jpeg artifact';

/**
 * Defaults of ComfyUI's official MOSS-Image text-to-image template (templates/image_moss_image_t2i.json), for
 * "恢复为官方 MOSS-Image 模板的设置": the int8 SFT model, 25 steps, CFG 2.5, er_sde / simple, skip layer guidance
 * off (the template's SLG switch; its node skips layer 22 from 0 to 0.5), prompt upsampler off.
 */
export const OFFICIAL_MOSS = {
    workflowSource: 'builtin',
    unet: 'moss_image_sft_int8_convrot.safetensors',
    clip: 'qwen3.5_9b_w4a8_gptq.safetensors',
    vae: 'flux2-vae_small.safetensors',
    lora: '',
    loraStrength: 1,
    steps: 25,
    cfg: 2.5,
    sampler: 'er_sde',
    scheduler: 'simple',
    sizeMode: 'fixed',
    width: 1024,
    height: 1024,
    seed: -1,
    refinePrompt: false,
    cfgStaged: false,
    slg: false,
    slgLayers: '22',
    slgStart: 0,
    slgEnd: 0.5,
};

/**
 * Closer to OpenMOSS's own settings (the template's note: "for results closer to the official ones, try 50 steps
 * and CFG 3"): Euler / sgm_uniform like their ComfyUI workflow, and skip layer guidance on layer 22 with the
 * default start and end (0 and 0.5, as the ComfyUI template's node has them). Twice as slow.
 */
export const MOSS_QUALITY = {
    steps: 50,
    cfg: 3,
    sampler: 'euler',
    scheduler: 'sgm_uniform',
    cfgStaged: false,
    slg: true,
    slgLayers: '22',
    slgStart: 0,
    slgEnd: 0.5,
};

/**
 * FKEY, a community style LoRA for MOSS-Image (warm, muted, gouache-like comic painting), for "改用 FKEY 漫画画风
 * LoRA": the settings its card recommends (strength 0.6, Euler / sgm_uniform, 16–28 steps with 25 for complex
 * lighting, CFG 3–3.5), skip layer guidance off (it makes the colours heavier).
 */
export const FKEY_LORA = 'fkey-lora-r4-muon-step6840-comfy.safetensors';
export const FKEY_SETTINGS = {
    lora: FKEY_LORA,
    loraStrength: 0.6,
    steps: 25,
    cfg: 3,
    sampler: 'euler',
    scheduler: 'sgm_uniform',
    cfgStaged: false,
    slg: false,
};

/** Its trigger, a MOSS-Image structural tag: trained as the prompt's first line, written tight (see finishPrompt). */
export const FKEY_TRIGGER = '<|artist|>fkey<|/artist|>';

/** The style phrase of its card's examples: "contrasted against" is what brings out the painterly layer. */
export const FKEY_PREFIX = 'High-taste, fully colored 2D digital painting with selective focus: finely rendered, luminous facial features, glistening highlights and delicate hair strands contrasted against expressive, breathable painterly gouache brushwork on the clothing and background. Muted, sophisticated warm color palette with soft bright daylight, smooth creamy skin tones, zero rough sketch lines.';

/** Its card's negative prompt in MOSS-Image's sections (without the age and body section, written for one character). */
export const FKEY_NEGATIVE = `<|texture_and_style_neg|>photorealistic, real human, 3d render, cgi, photograph, monochrome, greyscale, black and white, screentones, draft, messy lines, manga draft, lineart only, sketch, rough sketch, messy construction lines, uncolored patches, unpolished, camera flash, microscopic pores, film grain, green skin, zombie skin, blotchy skin patches, harsh unblended skin blocks, over-sharpened hard edges, vector art, plastic skin, oversaturated neon colors, gaudy gold embroidery, wet long hair covering eyes, thick black outlines<|/texture_and_style_neg|>
<|universal_anatomy_neg|>blurry, out of focus, lowres, censored, mosaic censoring, bar censor, ugly face, distorted face, overly squished grotesque cheek, worst quality, bad anatomy, fused bodies, fused legs, extra limbs, extra arms, extra legs, extra hands, three hands, extra fingers, mutated hands, fused fingers, six fingers, floating hand, watermark, signature<|/universal_anatomy_neg|>`;

/** Bump when a stored setting needs a one-time migration (see migrateSettings in utils.js). */
export const SETTINGS_VERSION = 14;

/**
 * The Gemini text models on Vertex AI offered before 获取模型 has read or tried them (November 2026, from Google's
 * model pages and SillyTavern's own Vertex AI list), newest first; any other name can be typed in.
 */
export const VERTEX_MODELS = [
    'gemini-4-argon', 'gemini-4-carbon', 'gemini-4-hydrogen', 'gemini-4-neon',
    'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite',
    'gemini-3.1-pro-preview', 'gemini-3.1-flash-lite', 'gemini-3-flash-preview',
];

/** Models of the earlier list that Google has shut down since (Gemini 2.0 in June, 2.5 in October, 3.6 Flash in November 2026). */
export const VERTEX_RETIRED = ['gemini-3.6-flash', 'gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];

/** A render profile's LoRA set to this means "no style LoRA", as opposed to empty = use the default. */
export const LORA_NONE = '__none__';

export const EMPTY_LISTS = { unet: [], clip: [], vae: [], lora: [], sampler: [], scheduler: [], upscale: [] };

/**
 * Krea 2's defaults; Anima's and MOSS-Image's are these with ANIMA_DEFAULTS / MOSS_DEFAULTS on top (see
 * modeDefaults). Everything except the shared keys listed in modes.js is stored per mode.
 */
export const DEFAULT_SETTINGS = {
    settingsVersion: SETTINGS_VERSION,
    enabled: true,
    /** Active image model mode; the other modes' settings wait in modeStore (see modes.js). */
    modelMode: MODEL_KREA2,
    modeStore: {},
    /** Each user persona gets its own profile of all settings except the API ones (see modes.js). */
    perPersonaProfiles: true,
    /** Persona whose profile is in the flat settings ('' = not assigned yet / profiles off). */
    profilePersona: '',
    /** The model mode each persona used last: { [persona]: 'krea2' | 'anima' | 'moss' }. */
    personaModes: {},
    /** The main AI marks each reply NSFW / SFW and the floor is drawn with Anima / Krea 2 accordingly (see rating.js). */
    autoModelByRating: false,
    /** Debugging: every parser request is shown (editable) before it is sent (see debug.js reviewParserInput). */
    reviewParserInput: false,
    /** 图片插在正文中间: the parser picks the sentence each picture goes after, and it is put there in the text. */
    placeInStory: false,
    /** Side panel layouts: the message shows the pictures too, not only the compact bar. */
    panelAlsoInMessage: false,
    /** 画谁不在画面里: the parser draws who is in the scene (or the scenery) instead of skipping the floor. */
    absentFallback: true,
    /** The 🖼 「重新生成配图」 button right in each reply's button bar, not only in its 「…」 menu (see messageButtons.js). */
    quickRegenButton: true,
    /** 出图参数预设 of each mode: { [mode]: [{ id, name, values: { comfy, triggerWords }, cards }] }, shared by every profile (paramPresets.js). */
    paramPresets: {},
    /** The 出图参数预设 this profile last put in place ('' = none). */
    paramPresetId: '',
    /** 一键开关 for 「启用」: 'wand' (in the wand menu) | 'input' (a 🖼 button left of the chat input) | 'none'; see quickToggle.js. */
    quickTogglePlace: 'wand',
    /**
     * 只写提示词，不出图 (the wand menu's second switch): nothing is sent to ComfyUI. With 提示词和正文一起出 the main
     * AI goes on writing its picture blocks, to be drawn later; without it this is 「启用」 off (see drawingOn).
     */
    promptOnly: false,
    /** Words every prompt of this mode starts with (e.g. a style LoRA's trigger); the parser is told about them. */
    triggerWords: '',
    /** Anima only: prompts in English sentences instead of Danbooru tags (see modes.js promptStyle). */
    naturalLanguage: false,
    /**
     * MOSS-Image only, 提示词语言: false — English; true — 中文, the parser writes the picture in Chinese; 'mixed' —
     * 中英混写, in Chinese and English as it likes (see modes.js promptLanguage).
     */
    chinesePrompt: false,
    /** Escape ( ) in prompts so ComfyUI reads them as text, not as weights, e.g. "artoria pendragon \(fate\)". */
    escapeParens: false,
    autoGenerate: true,
    everyN: 1,
    /** 正文截断、安全检查、提示词过滤: no automatic picture for a reply that was cut off or blocked (see replyCheck.js). */
    skipBadReplies: true,
    includeFirstMessage: false,
    regenOnContinue: false,
    debug: false,
    hintsEnabled: true,
    /** 图片显示: stored per profile but the same in all its modes (carried over on a mode switch, see modes.js). */
    imagePosition: 'below',
    imagePositionNarrow: 'below',
    sideWidth: 40,
    sideTextWrap: false,
    panel: { follow: true, geometry: null },
    imageMaxWidth: 480,
    maxVersions: 10,

    parser: {
        source: 'custom',
        /**
         * 供应商 of the independent API: 'custom' (an address of one's own) | 'openrouter' | 'siliconflow' |
         * 'siliconflow-global' | 'vertex' (see providers.js). customUrl, customKey, customModel, models, thinkingFormat
         * and extraBody below are the chosen provider's; the others' are kept in providerStore until they are chosen.
         */
        provider: 'custom',
        providerStore: {},
        /**
         * Flex 模式 (OpenRouter, Google Vertex AI): the cheaper, slower service tier, when the model has one. Kept
         * per provider, like the key.
         */
        flex: false,
        /** Google Vertex AI: the location (global, or a region such as us-central1) and, when it is needed, the project. */
        vertexRegion: 'global',
        vertexProject: '',
        customUrl: 'https://api.deepseek.com/v1',
        customKey: '',
        customModel: 'deepseek-chat',
        profileId: '',
        /** 流式传输: replies read as they arrive (all sources but 酒馆当前 API); the timeout then counts time without data. */
        stream: true,
        /**
         * 边解析边出图: with 流式传输, each picture of the reply goes to ComfyUI as soon as it is written (多张图: the end of
         * the floor, then each earlier part; 漫画: each page), while the parser writes the others.
         */
        earlyDraw: true,
        /**
         * 提示词和正文一起出: the main AI writes each picture's prompt in a hidden block after the part it shows (where
         * the picture goes, its 横 / 竖 included), and no parser model is asked.
         */
        inReply: false,
        /** How many of the latest AI floors keep their picture blocks in what the main AI is sent (0 = none). */
        replyBlockDepth: 1,
        /**
         * 酒馆 API 连接（插头）: the model used through SillyTavern's own connection, per chat completion source
         * ({ vertexai: 'gemini-3.8-flash', … }); none = the model the chat uses.
         */
        plugModels: {},
        temperature: 0.6,
        maxTokens: 2048,
        extraBody: '',
        models: [],
        contextDepth: 4,
        /** Read only what is inside <storyTag>…</storyTag> of each message (not code pages / option panels); see storyText. */
        storyTagOnly: false,
        storyTag: 'game',
        /** 不算正文的标签: blocks never read as the story, e.g. <advice> where a preset copies the user's message in. */
        ignoreTags: 'advice',
        /** The character card's name is not shown to the parser (AI messages are labelled 正文); see speakerLabel. */
        hideCharName: false,
        /** 多张图: a floor gets pictures of its earlier parts too (how many of them: sceneDensity). */
        multiScene: false,
        /** Pictures per floor at most, the end of the floor included (2–8). */
        maxScenes: 3,
        /**
         * With 多张图, how many pictures a floor gets: 'change' (only when the text moves on to another time or
         * place, as up to v1.84) | 'moments' (one for every moment worth a picture) | 'full' (as many as allowed).
         */
        sceneDensity: 'moments',
        /** MOSS-Image: the parser also reads a few sections of Moeblack's MOSS-Image prompt skill (see mossSkill.js). */
        mossSkill: true,
        /**
         * MOSS-Image, bbox 版面: pictures laid out in MOSS-Image's JSON layout, a box (bbox) for every person —
         * 'always' (any picture with someone in it) | 'others' (only those with other people in them) | 'off'; see
         * layoutWhen. On from v1.83: ordinary pictures use it as comic pages always did.
         */
        mossLayout: 'always',
        /**
         * MOSS-Image, bbox 版面: what a laid-out picture's prompt holds — 'all' (the layout and what its block says beside
         * it: the outfit, the place and the timeline analysis, as if the block were pasted in; from v1.86) | 'layout'
         * (the official layout JSON only); see layoutFields.
         */
        mossLayoutFields: 'all',
        /** 最前面的内容: text that opens every parser request, before the parser preset's System prompt. */
        prelude: '',
        /** 用工具调用返回结果: the independent API's model calls the submit_picture tool (see parserTool.js). */
        toolCall: false,
        /** tool_choice for it: 'auto' (the model decides) or 'required'. */
        toolChoice: 'auto',
        /** Krea 2 「官方模板写法」: the parser follows the official template's prompt rules (KREA2_REFINE_INSTRUCTIONS). */
        kreaRules: false,
        historyFloors: 3,
        historyIncludePrompt: true,
        worldInfo: 'off',
        worldInfoMaxChars: 6000,
        maxCharsPerMessage: 3000,
        includePersona: false,
        includeCharDescription: false,
        timeoutSec: 90,
        // Automatic retries when the parser API errors or returns no usable JSON.
        retries: 2,
        /** Thinking mode of the parser model: 'default' (send nothing) | 'off' | 'on' (see thinking.js). */
        thinking: 'default',
        thinkingEffort: 'medium',
        /** Parameter format for the independent API: 'auto' or a key of THINKING_FORMATS. */
        thinkingFormat: 'auto',
    },

    /** 'fixed' = preset appearance + AI-written details; 'ai' = the parser writes the whole prompt. */
    promptMode: 'fixed',
    parserPresetId: 'story',
    parserPresets: BUILTIN_PARSER_PRESETS,

    targetMode: TARGET_USER,
    presets: defaultPresets(),
    /** Named model / LoRA / sampling overrides that character presets can use (see renderProfiles.js). */
    renderProfiles: [],
    /** Preset for {{user}} when no preset matches the persona's name ('' = none: default model / LoRA only). */
    userFallbackPresetId: 'user',

    /** Collapsible status block the main AI writes at the end of each reply; the parser reads it first. */
    statusBar: {
        enabled: false,
        target: 'follow', // follow (same as "画谁") | user | char | custom
        name: '',
        fields: '穿着、动作、状态、心情',
        label: '状态栏',
        depth: 0,
        template: DEFAULT_STATUS_TEMPLATE,
        parserFocus: true,
    },
    continuity: true,

    promptTemplate: DEFAULT_PROMPT_TEMPLATE,
    prefix: '',
    suffix: '',
    negativePrompt: '',
    /** The parser also writes a negative prompt for each picture, added after negativePrompt (on in Anima). */
    parserNegative: false,
    /** 防止白边: BORDER_NEGATIVE is added to the negative prompt (on in Anima). */
    noBorder: false,

    comfy: {
        url: 'http://127.0.0.1:8188',
        browserUrl: '',
        mode: 'proxy',
        workflowSource: 'builtin',
        workflow: '',
        width: 832,
        height: 1216,
        steps: 8,
        cfg: 1,
        sampler: 'euler',
        scheduler: 'simple',
        seed: -1,
        unet: 'krea2_turbo_fp8_scaled.safetensors',
        clip: 'qwen3vl_4b_fp8_scaled.safetensors',
        vae: 'qwen_image_vae.safetensors',
        lora: '',
        loraStrength: 0.8,
        /** 'fixed' = width × height; 'selector' = aspectRatio × megapixels (see resolution.js). */
        sizeMode: 'fixed',
        aspectRatio: '2:3',
        megapixels: 1,
        /** In selector mode, the parser model picks the aspect ratio of each picture. */
        parserAspect: false,
        /** LoRAs also patch the text encoder (ComfyUI's "Load LoRA" node) instead of only the model. */
        loraClip: false,
        /** 放大: after drawing, an upscale model (e.g. a 4x DAT) enlarges the picture; it is then resized to upscaleFactor × the drawn size. */
        upscale: false,
        upscaleModel: '',
        upscaleFactor: 2,
        /** 先画完所有图，再统一放大: pictures are shown as drawn and enlarged once no picture waits to be drawn. */
        upscaleLater: true,
        /** MOSS-Image only: skip layer guidance (the official template's SLG switch, off there). */
        slg: false,
        /** Its layers ("22", "22, 24, 26", "22-26"; counted from 0) and the part of the sampling it works in (see slg.js). */
        slgLayers: '22',
        slgStart: 0,
        slgEnd: 0.5,
        /**
         * 分段 CFG (see cfgStages.js): the first cfgLeadSteps steps at the CFG cfgLead, the next cfgMainSteps at the
         * CFG above, the rest at CFG 1.
         */
        cfgStaged: false,
        cfgLeadSteps: 1,
        cfgLead: 1,
        cfgMainSteps: 4,
        /** More LoRAs: [{ name, strength, presetId }] — presetId '' = every picture, else only that character's. */
        extraLoras: [],
        // Let ComfyUI rewrite the prompt first, like the official template's "Refine Prompt?" (built-in workflow only).
        refinePrompt: false,
        filenamePrefix: 'ST_portrait_{{user}}',
        timeoutSec: 300,
        lists: EMPTY_LISTS,
    },
};

/** Where Anima's defaults differ from Krea 2's. */
const ANIMA_DEFAULTS = {
    escapeParens: true,
    parserPresets: ANIMA_PARSER_PRESETS,
    presets: animaDefaultPresets(),
    promptTemplate: ANIMA_PROMPT_TEMPLATE,
    prefix: 'masterpiece, best quality, score_7',
    negativePrompt: ANIMA_NEGATIVE,
    parserNegative: true,
    noBorder: true,
    comfy: {
        ...OFFICIAL_ANIMA,
        // Portrait 2:3 at 1 MP, like Krea 2's portrait default.
        width: 832,
        height: 1248,
        filenamePrefix: 'ST_anima_{{user}}',
        // Like ComfyUI's usual "Load LoRA" node: Anima LoRAs often train the text encoder too.
        loraClip: true,
        // An anime illustration upscaler; used once 放大 is turned on.
        upscaleModel: '4x_IllustrationJaNai_V3detail_DAT2_28k_bf16.safetensors',
    },
};

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function mergeDefaults(base, extra) {
    const merged = structuredClone(base);
    for (const [key, value] of Object.entries(extra)) {
        merged[key] = isPlainObject(value) && isPlainObject(merged[key]) ? mergeDefaults(merged[key], value) : structuredClone(value);
    }
    return merged;
}

/** Where MOSS-Image's defaults differ from Krea 2's (it reads English sentences too). */
const MOSS_DEFAULTS = {
    parserPresets: MOSS_PARSER_PRESETS,
    negativePrompt: MOSS_NEGATIVE,
    // MOSS-Image uses its negative prompt (CFG 2.5 and up): the parser adds this picture's own, as in Anima.
    parserNegative: true,
    comfy: {
        ...OFFICIAL_MOSS,
        // Portrait 2:3 at 1 MP, like the other modes' portrait default.
        width: 832,
        height: 1248,
        filenamePrefix: 'ST_moss_{{user}}',
    },
};

const MODE_DEFAULTS = {
    [MODEL_KREA2]: DEFAULT_SETTINGS,
    [MODEL_ANIMA]: mergeDefaults(DEFAULT_SETTINGS, ANIMA_DEFAULTS),
    [MODEL_MOSS]: mergeDefaults(DEFAULT_SETTINGS, MOSS_DEFAULTS),
};

/** Default settings of a mode. Shared object: clone before changing it. */
export function modeDefaults(mode) {
    return MODE_DEFAULTS[normalizeMode(mode)];
}


/** Defaults up to v1.3, kept to recognise untouched templates when migrating. */
export const LEGACY_PARSER_SYSTEM = `你是「角色状态解析器」。你的输出会被直接拼进文生图模型（Krea 2，擅长理解英文自然语言描述）的提示词里。

任务：阅读给出的剧情，判断【目标角色】在【当前楼层】结束时刻的视觉状态，输出一个 JSON 对象。

规则：
1. 画面中只有目标角色一个人。不要描写任何其他人物，也不要让其他人物的身体部位入镜。
2. 目标角色的固定外貌（发型、发色、瞳色、五官、肤色、体型等）已由用户预设，不要描写、也不要改动这些内容。
3. 你需要推断并描写：
   - outfit：此刻的穿着（款式、颜色、材质、配饰、穿着状态），要具体
   - action：身体姿势与动作、手部动作、与道具或环境的互动
   - expression：面部表情（眉眼、嘴角、视线方向）
   - demeanor：神态与气质、情绪、肢体语言给人的感觉
   - scene：所处场景与背景细节、时间、天气
   - camera：景别与构图（如 medium shot、full body shot、close-up，以及机位角度）
   - lighting：光线与色调
4. 剧情没写明的部分，参考【上一次状态】保持连贯（尤其是服装：没有换装情节就保持不变），再合理补全。
5. 所有字段值使用英文，写成具体、可视化的短语或短句；不要比喻、不要抽象形容、不要出现人名、不要要求画面里出现文字或标志。
6. 如果当前楼层里目标角色不在场，或者没有任何可以画面化的内容，输出 {"skip": true, "reason": "原因"}。
7. 只输出 JSON 本身，不要解释，不要 markdown 代码块。

输出格式：
{"skip": false, "target": "目标角色名", "outfit": "", "action": "", "expression": "", "demeanor": "", "scene": "", "camera": "", "lighting": ""}`;

export const LEGACY_PARSER_USER = `【目标角色】{{target}}
{{appearance}}
{{candidates}}
【上一次状态】
{{last_state}}

【最近剧情】
{{history}}

【当前楼层 #{{floor}}】
{{latest}}

请按要求只输出 JSON。`;
