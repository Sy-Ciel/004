/**
 * Built-in parser presets (the instructions sent to the parser model). Pure data, no imports.
 *
 * A preset's system prompt contains {{output_rules}}; it is replaced by the output rules of the prompt mode
 * (buildOutputRules), so every preset works in both modes.
 *
 * Each image model mode has its own copy of the built-ins (same ids, so 'story' always exists): Krea 2 and
 * MOSS-Image read natural English, Anima (an anime model) reads Danbooru-style tags, so the language rules differ.
 */

/** Wording that depends on the image model. */
const MODEL_TEXT = {
    krea2: {
        name: 'Krea 2',
        model: '文生图模型（Krea 2，擅长理解英文自然语言描述）',
        language: '所有字段值使用英文，写成具体、可视化的短语或短句',
        camera: '如 "low-angle full body shot, the girl off-center on the right third, railing in the foreground"',
        others: '英文，自然语言',
    },
    anima: {
        name: 'Anima',
        model: '动漫文生图模型（Anima，用 Danbooru 风格的英文标签和英文描述训练）',
        language: '所有字段值使用英文 Danbooru 风格标签（小写，用空格代替下划线，例如 long hair、school uniform、looking at viewer；多个标签用英文逗号隔开，标签说不清的细节可以补一个很短的英文短语）',
        camera: '如 cowboy shot、from below、dutch angle、depth of field',
        others: '英文 Danbooru 风格标签，每人一组，每组开头写这个人自己的人数标签（1girl / 1boy / 1other，不要写 2girls 这类合计，程序会把所有人的人数合计好放到最前面）',
    },
    /** Anima with the "英文自然语言" switch: the same model, written to in plain English sentences. */
    'anima-natural': {
        name: 'Anima',
        model: '动漫文生图模型（Anima，能理解英文自然语言描述，也认识 Danbooru 标签）',
        language: '所有字段值使用英文自然语言，写成具体、可视化的短语或短句（不要写成逗号分隔的标签串）',
        camera: '如 "low-angle full body shot, the girl off-center on the right third, railing in the foreground"',
        others: '英文，自然语言',
    },
    /** MOSS-Image: a large text encoder (Qwen3.5 9B) that reads long English descriptions; anime or photo. */
    moss: {
        name: 'MOSS-Image',
        model: '文生图模型（MOSS-Image，动漫和写实都能画，擅长理解英文自然语言描述）',
        language: '所有字段值使用英文，写成具体、可视化的短语或短句',
        camera: '如 "low-angle full body shot, the girl off-center on the right third, railing in the foreground"',
        others: '英文，自然语言',
    },
};

/**
 * Appended to the system prompt in Anima's natural-language mode. Built-in and saved parser presets were written
 * for tags, so this overrides their wording for this request.
 */
export const NATURAL_STYLE_RULE = `写法（优先于上面所有关于 Danbooru 标签的要求）：这次所有画面字段和 prompt 都用英文自然语言来写——具体、可视化的短语或完整的句子，像描述一张插画那样连贯地写，不要写成逗号分隔的 Danbooru 标签串（例如写 "a red wool coat buttoned to the neck"，不要写 "red coat, buttons"）。人数可以在 prompt 开头用一句话说明，例如 "A solo illustration of one girl"。按 Anima 官方的建议，自然语言要写得具体：prompt 至少写两句，太短的描述出图不稳定。`;

/**
 * Appended to the system prompt with MOSS-Image's 中文提示词 switch. The presets ask for English, so this overrides
 * their wording for this request; character tags, trigger words and the JSON layout's fixed values stay as they are.
 */
export const CHINESE_PROMPT_RULE = `中文提示词（优先于上面和下面所有「用英文写」「翻译成英文」的要求）：这次画面描述全部用中文写——
- 画面字段（outfit、action、expression、demeanor、scene、camera、lighting、others、looks）、「AI 写完整提示词」时的 prompt、layout（漫画的版面、普通图的 bbox 版面）里的 summary.caption 和每一项的 caption，都写成具体、可视化的中文短语或句子；【角色设定】和正文状态栏里的内容也写成中文
- 原样保留、不要翻译：角色标签（Danbooru 风格的角色名、作品名，例如 salt_(maimai)）、LoRA 触发词、<|…|> 形式的标签
- JSON 的结构和固定值不变：键名、label（object / character / text）、summary.meta、canvas、bbox 照旧；文字框的 text 照旧是正文里的原话
- 示例里的英文只是格式示意，内容换成中文；negative（要求写的时候）照旧用英文`;

/**
 * Appended to the system prompt with MOSS-Image's 中英混写: Chinese and English, mixed as the writer likes. The presets
 * ask for English, so this lifts that for this request; character tags, trigger words and the JSON layout's fixed
 * values stay as they are.
 */
export const MIXED_PROMPT_RULE = `中英混写（优先于上面和下面所有「用英文写」「翻译成英文」的要求）：这次画面描述中文、英文都可以用，自由混搭——
- 画面字段（outfit、action、expression、demeanor、scene、camera、lighting、others、looks）、「AI 写完整提示词」时的 prompt、layout（漫画的版面、普通图的 bbox 版面）里的 summary.caption 和每一项的 caption：每一处都挑写得更准、更传神的那种语言，同一个字段、同一句话里也可以中英夹杂，例如 "high-angle medium close-up, she sits on the edge of the bed，低头盯着手机屏幕，眉头微微皱起，嘴唇抿紧, a thin beam of morning sunlight across the sheets"
- 中文擅长的：神态和表情的分寸、动作的细节、情绪和氛围、中式和东方的事物（汉服的形制、青石板路、红灯笼）、英文说不准的说法；英文擅长的：景别、机位和构图，光线，材质和颜色，服装部件和发型的通用叫法
- 不用刻意各占一半，哪种写得准就用哪种；写的都要是看得见的具体内容
- 原样保留、不要翻译：角色标签（Danbooru 风格的角色名、作品名，例如 salt_(maimai)）、LoRA 触发词、<|…|> 形式的标签
- JSON 的结构和固定值不变：键名、label（object / character / text）、summary.meta、canvas、bbox 照旧；文字框的 text 照旧是正文里的原话；negative（要求写的时候）照旧用英文`;

/**
 * The story presets' lengths for the sentence models (Krea 2, MOSS-Image): upper bounds, so the prompt stays short
 * and the action and outfit carry the weight — but for the face, which gets room to be told as it looks
 * (see expressionRules).
 */
const LIMITS = {
    outfit: { words: 20 },
    action: { words: 25 },
    expression: { words: 12 },
    demeanor: { words: 3 },
    scene: { words: 6 },
    camera: { words: 18 },
    others: { words: 30 },
    prompt: { words: 100 },
};

/**
 * Anima's lengths, in tags (and in words for its natural-language switch). Its model card's example is a full
 * Danbooru tag list of some 45 tags, and newer checkpoints (the 2.9B ones) draw a bland background and miss parts
 * of the scene when the prompt is short, so these are about a full tag list rather than a few key words.
 */
const ANIMA_LIMITS = {
    outfit: { tags: 10, words: 30 },
    action: { tags: 8, words: 40 },
    expression: { tags: 6, words: 16 },
    demeanor: { tags: 2, words: 6 },
    scene: { tags: 10, words: 30 },
    camera: { tags: 6, words: 20 },
    lighting: { tags: 3, words: 10 },
    others: { tags: 12, words: 36 },
    prompt: { tags: 50, words: 120 },
};

/** The people of 漫画模式's format example (made up, like the café they are in). */
const EXAMPLE_GIRL = 'a slender young woman with long straight black hair and amber eyes, wearing a white short-sleeved blouse with a navy ribbon and a grey pleated skirt';

function modelText(model) {
    return MODEL_TEXT[model] ?? MODEL_TEXT.krea2;
}

export const PARSER_USER_TEMPLATE = `【目标角色】{{target}}
{{appearance}}
{{candidates}}
{{world_info}}
{{fixed_fields}}
【上一次状态】
{{last_state}}

{{prev_outputs}}

【最近剧情】
{{history}}

【当前楼层 #{{floor}}】
{{latest}}

{{status_bar}}

{{user_hints}}

请按要求只输出 JSON。`;

/**
 * Shared by both output modes: plans and intentions are not events. Without this, models draw "she is about to
 * change and go to dinner" as already changed and eating.
 */
const TIMELINE_RULES = `时间线（最重要，先想清楚再写画面）：
- 画面时刻就是任务里说的那个时刻（通常是【当前楼层】结束的那一刻；需要挑瞬间的预设，也只能挑正文真正写到的瞬间）。只画到这一刻为止已经发生、或正在进行的事。
- 「准备、打算、想要、要去、正要、待会、等一下、马上、决定去、说要、起身去……」这类只是计划或意图。正文没有写到做完，就当作还没发生，画面保持之前的状态。
  例：正文写到「她说先去换件衣服，然后一起去吃饭」就结束了 → 她还穿着原来的衣服、还在原来的地方，不能画成已经换好衣服，也不能画成正在吃饭。
- 换装：只有正文明确写到已经换好（或画面时刻正在换）才算换了；否则服装和【上一次状态】/【之前的配图输出】里的穿着保持一致。
- 【之前的配图输出】里的 pending 是当时还没做的事：只有当前楼层的正文写到它做完了，才算完成。
- 【用户画图指令】优先级最高，不受这条限制。

JSON 里先写三个分析字段，再根据它们写画面字段。这三个字段是例外：用中文简短地写，只用来分析和检查，不会进提示词（画面字段照常用英文）：
- now_doing：画面时刻角色实际在做什么（只写已经发生或正在进行的）
- now_wearing：画面时刻角色身上实际穿着什么（还没换就写原来的衣服）
- pending：正文里提到、但到画面时刻还没做或还没做完的事（准备、打算、即将要做的）；没有就写「无」
画面字段必须和 now_doing、now_wearing 一致，pending 里的事一律不能画进画面。`;

const APPEARANCE_FIXED = '外貌：目标角色的固定外貌（发型、发色、瞳色、五官、肤色、体型等）已由用户预设，会自动加进提示词，你不要描写、也不要改动这些内容。';

const APPEARANCE_AI = '外貌：【角色设定】是这个角色的固定外貌，必须完整、准确地写进 prompt（翻译成英文），不能遗漏或改动；没有角色设定时根据剧情合理描写。';

/**
 * Only for presets that allow other people (the default); overrides the "only the target" rule of the preset's own
 * prompt. Whoever shares the moment with the target is drawn, a character without a preset (an NPC) too, with a look
 * that stays the same from picture to picture.
 */
function othersRules(model) {
    return `其他人物：这个预设默认把同场的人也画进来，没有角色预设的 NPC 也一样；前面「画面中只有目标角色一个人 / 其他人物不要入镜」的要求在这里不适用：
- 目标角色仍是画面主角；outfit、action、expression、demeanor 只写目标角色
- 画面时刻和目标角色在同一个场景、参与这一幕的人（正在和 ta 说话、接触、对峙、同行的人；有角色预设的角色、用户、没有预设的 NPC 和路人都算）默认都画进来，最多 3 人，人多时挑和这一幕关系最近的；不在场、已经离开、或只是远处背景里的人不画
- 把他们写进 others（${modelText(model).others}）：每人写外貌（性别、年龄感、发型发色、体型）、穿着、在画面中的位置、动作，以及 ta 此刻的表情（写具体，见下面「表情」那一条），不写人名；【可能同框的其他角色】里给了外貌的人，照着那个外貌写
- 没有预设的 NPC：外貌按正文里对 ta 的描写写，正文没写的部分合理补全；ta 在【之前的配图输出】的 others 里出现过的，照那一次的外貌和穿着写，前后几张图保持一致
- 这一刻只有目标角色一个人时，others 留空`;
}

/**
 * How faces are written, in every preset's output rules: what the face looks like at that moment (brows, eyes, where
 * they look, mouth, cheeks) from the feeling the text gives it, instead of one word — for the target and for
 * everyone else in the picture. The length is the story presets' own, said here too for presets that kept a
 * shorter one.
 */
function expressionRules(model, allowOthers, mode) {
    const head = '表情（要写活，和时间线一样重要）：人物的脸是一张图里最先被看到的地方，表情写平了，整张图就平了。';
    const read = '先想清楚这一刻每个人是什么情绪、冲着谁、有多强：看 ta 刚说的话、刚发生的事和正文里对神态的描写';
    const follow = '正文写了神态的，照正文写；没写的，按这一刻的情绪推出来，不要写成没有表情';
    const changes = '和【之前的配图输出】比，情绪变了表情就要跟着变，不要照抄上一张的 expression';
    const shorter = '（上面的要求里如果给了更短的上限，以这里为准）';
    // With several people in the picture: each face to its own person.
    const whose = '表情不要安错人：先分清正文里每一处神态描写说的是谁（「他坏笑着看她」是他的表情，不是她的；她被吓到、他在得意，就不能写反）';
    const check = '写完逐个人核对一遍：每个人的表情是不是正文里 ta 自己的，有没有把一个人的表情写到另一个人身上';
    if (model === 'anima') {
        return [
            head,
            `- ${read}。再用几个 Danbooru 表情标签把它拼出来：不要只写 smile 或 expressionless 一个标签，也不要每张图都一样；expression 最多 ${ANIMA_LIMITS.expression.tags} 个标签${shorter}`,
            '- 可以用的标签：眼睛 wide-eyed、half-closed eyes、narrowed eyes、closed eyes、tearing up、tears、crying；眉毛 furrowed brow、raised eyebrow、v-shaped eyebrows；嘴 open mouth、parted lips、pout、smirk、grin、clenched teeth、frown、wavy mouth；脸 blush、full-face blush、ear blush、sweat、nervous sweating；视线 looking at viewer、looking at another、looking away、looking down、looking to the side、averting eyes、glaring；情绪 embarrassed、surprised、angry、annoyed、scared、shy、smug、worried、nervous smile、sad smile、forced smile、light smile、jitome。情绪标签要和五官、视线的标签配着用',
            '- 例：又羞又气 "pout, blush, v-shaped eyebrows, looking to the side"；吓了一跳 "wide-eyed, open mouth, surprised, sweat"；强颜欢笑 "forced smile, tearing up, furrowed brow"；得意 "smug, smirk, raised eyebrow, half-closed eyes"',
            `- ${follow}。${changes}`,
            '- demeanor 写心情，和 expression 一致，不要重复 expression 里的标签',
            ...(allowOthers ? [
                '- 同框的其他人也要写活：others 里每个人那一组标签里，都要有 2–3 个 ta 自己的表情标签，按 ta 对这一幕的反应写（主角在发火，旁边的人可以是 "nervous sweating, averting eyes"，也可以是 "smirk, crossed arms"），不要所有人都是同一个表情',
                `- ${whose}。expression、demeanor 只写主角自己的；别人的只写在 others 里 ta 自己那一组里`,
                '- 画面里有其他人时，光有标签分不清表情是谁的，容易画到别人脸上：expression 的最后补一个很短的英文短语点明是主角的（例如 "the girl is pouting and blushing"），others 里每个人那一组的最后也补一个这样的短语（"the boy is smirking with his arms crossed"）；短语里的称呼要和 ta 的人数标签一致，不算在标签数量里。画面里只有主角一个人时不用补',
                `- ${check}`,
            ] : []),
            mode === 'ai' ? `- 写 prompt 时，主角${allowOthers ? '和 others 里每个人' : ''}的表情标签都要写上${allowOthers ? '，每个人的表情紧跟在 ta 自己的标签后面' : ''}` : '',
        ].filter(Boolean).join('\n');
    }
    const limit = model === 'anima-natural' ? ANIMA_LIMITS.expression.words : LIMITS.expression.words;
    return [
        head,
        `- ${read}。再把它写成脸上看得见的样子：眉毛（挑起、皱紧、垂成八字）、眼睛（睁大、眯起、笑得弯起来、含着泪、半阖）、视线（直视对方、躲开、垂下眼、斜着瞟、抬眼偷看）、嘴（咬住下唇、嘴角翘起、张着嘴、抿紧、撅起）、脸颊（泛红、红到耳根、鼓起）`,
        `- expression 不要用 smiling、calm、neutral、serious、gentle expression 这种一个词带过，也不要每张图都写同一个表情；最多 ${limit} 个英文单词${shorter}`,
        '- 例：又羞又气 "pouting with flushed cheeks, glaring sideways"；吓了一跳 "wide startled eyes, lips parted mid-gasp"；强颜欢笑 "a strained smile, eyes glistening with unshed tears"；得意 "a smug grin, one eyebrow raised"；平静时也写出样子，例如 "a soft absent-minded smile, eyes lowered"',
        `- ${follow}。${changes}`,
        '- demeanor 写心情和整体的神态，和 expression 一致，不要重复 expression 里的词',
        ...(allowOthers ? [
            '- 同框的其他人也要写活：others 里每个人都写出 ta 此刻的表情和对这一幕的反应，按 ta 自己的立场写（主角在发火，旁边的人可以是 "flinching back with a nervous grimace"，也可以是 "smirking with arms crossed"），不能只写站在哪里、穿什么，也不要所有人都是同一个表情',
            `- ${whose}。expression、demeanor 只写主角自己的；别人的只写在 others 里 ta 自己的那一段，紧跟 ta 的外貌和动作。不要把几个人的表情合在一起写（both smiling、they stare at each other in shock），表情一样也各写各的`,
            '- 画面里有其他人时，每个人的表情都用 ta 的称呼做主语、写成一句话，画的时候才分得清是谁的：expression 以主角的称呼开头（和 action、others 里用的称呼一致，如 the girl、the young man），例如 "the girl pouts with flushed cheeks, glaring sideways at him"；others 里同样，例如 "a tall man in a grey coat stands behind her, smirking with his arms crossed"。表情是冲着谁的也写出来（at him、toward the old woman）。画面里只有主角一个人时，expression 不用写主语',
            `- ${check}`,
        ] : []),
        '- 只写画得出来的五官和神态：不要比喻，也不要 "complex emotions"、"mysterious aura" 这类抽象的词',
        mode === 'ai' ? `- 写 prompt 时，主角${allowOthers ? '和 others 里每个人' : ''}的表情都要写进去，紧跟在${allowOthers ? ' ta 自己的外貌和动作后面、用 ta 的称呼做主语，不要把两个人的表情写进同一个分句' : '动作后面'}` : '',
    ].filter(Boolean).join('\n');
}

/**
 * bbox 版面 (MOSS-Image): a picture laid out in MOSS-Image's own JSON layout — a summary and an item with a box
 * (bbox) for every person — instead of the picture fields, so that everyone has a place of their own, and their
 * looks, clothes and face stay their own. The boxes are asked for as percentages of the picture; the extension turns
 * them into MOSS-Image's pixels around the centre (comic.js). The fields that keep one picture in line with the next
 * (outfit, scene) are still written.
 * @param {{ when: 'others' | 'always', width?: number, height?: number, aspect?: boolean, fixed?: boolean }} layout
 *   when: only with other people in the picture, or whenever someone is in it; width × height: the canvas, when
 *   known (aspect: the writer picks its shape); fixed: the preset has 固定内容, which goes into the layout too
 */
function layoutRules(layout, mode, allowOthers) {
    const when = layout.when === 'always'
        ? '画面里有人的图都用版面写。只画场景、一个人都没有的图照常写 scene、camera、lighting，不写 layout'
        : `这张图里除了主角还有别人同框时${allowOthers ? '（本来要写 others 的图）' : ''}，改用版面写。只有主角一个人、或者只画场景的图，照常写上面的字段，不写 layout`;
    const shape = layout.width > layout.height ? '横版' : layout.width < layout.height ? '竖版' : '方形';
    const canvas = layout.width && layout.height
        ? `这张图的画布是 ${layout.width}×${layout.height}（${shape}）`
        : layout.aspect ? '画布的形状就是你给这张图选的 aspect：先定 aspect，再按它排框' : '';
    const main = mode === 'ai'
        ? '主角那一项先照【角色设定】把外貌完整写上，再写此刻的穿着、动作姿势和表情'
        : '主角那一项只写此刻的穿着、动作姿势和表情——外貌不用写，程序会把固定外貌加在这一项最前面';
    const fields = layout.fields
        ? 'outfit 和 scene 照常写，而且写全：outfit 写主角此刻身上的每一件衣服、配饰和鞋（颜色、材质、款式），scene 写地点和环境里看得见的东西。程序会把 outfit、now_doing、now_wearing 加在主角那一项的 caption 后面，把 scene 加在 summary.caption 后面，一起放进提示词（分析字段平时不进提示词，用版面写的图是例外；pending 不放），也用来和前后几张图保持连贯'
        : 'outfit（主角此刻的穿着）和 scene 照常写，用来和前后几张图保持连贯';
    return `版面（bbox）：MOSS-Image 能按 JSON 版面出图——给画面里的每个人划一个框（bbox），各写各的描述，位置不会乱，长相、衣服和表情也不会串到别人身上。版面不是简写：不用版面时写进各个字段的东西（动作、表情、场景、镜头、光线、其他人）一样都不能少，全部写进 layout，而且要写得具体、丰富——画出来单调，多半是 caption 写得太短、背景和光线没写。
- 什么时候用：${when}
- 用版面写的图：action、expression、demeanor、camera、lighting、others${mode === 'ai' ? '、prompt' : ''} 都写 ""，这些内容全部写进 layout；${fields}
- layout.summary.caption：整张图的英文描述，写 100–150 个词，按这个顺序写：
  1. 镜头：景别、机位和构图（照上面「构图」那一条：主体在哪一侧、前景有什么、有没有纵深）
  2. 一句话交代画面里有几个人、谁在哪、在做什么、彼此是什么关系（每个人的细节写在 ta 自己那一项，这里不展开）
  3. 地点和背景，写出至少四五样看得见的具体东西：家具和器物、墙面地面的材质、窗外的景色、天气和季节、背景里正在发生的小事（路过的行人、飘落的叶子、冒着热气的锅）；前景、中景、远景各有东西
  4. 光线和氛围：光从哪里来（窗、灯、烛火、霓虹、夕阳）、什么颜色、落在人身上哪里（脸颊、发丝的轮廓光）、影子往哪边；整体的色调、冷暖对比和气氛
  不要写画风词（照片、动漫、油画这类由程序加在提示词开头），不要写人名
- layout.items：画面里看得见的每个人一项，"label": "character"，主角排在第一个，并加上 "main": true。每一项有 caption 和 bbox：
  - caption：英文，写 50–90 个词${mode === 'ai' ? '（主角那一项要写全外貌，可以到 130 个词）' : ''}。${main}；其他人写外貌（性别、年龄感、发型发色、体型）、穿着、动作姿势和表情，【可能同框的其他角色】里给了外貌的照着写，没有预设的 NPC 按上面「其他人物」的要求写
  - 写具体：衣服的颜色、材质、配饰和穿着状态（袖子挽起、领口松开、被雨打湿）；全身的姿势和重心、两只手在做什么；表情写到眉眼和嘴；视线看向哪里；光落在 ta 身上的样子
  - 每一项只写这一个人自己的事：ta 的表情、动作写在 ta 自己这一项里（写法照「表情」那一条，不用再加主语），不能写到别人那一项；提到别人时用 the girl、the tall man 这类称呼，不写人名
  - bbox：这个人在画面里占的范围，写 [上, 左, 下, 右]，是画面高度和宽度的百分比（0–100，左上角是 0, 0，右下角是 100, 100）。框住 ta 看得见的整个身体，大小要和 summary 里的景别一致（全身就从头到脚，半身、近景就框到画面下边，特写可以顶满画面）；几个人的框按正文里的站位排——谁在左、谁在右，靠前的人框大一些、低一些，靠后的人框小一些；紧挨着、搂抱、牵手的人，框可以重叠一部分，但不要整个叠在一起，也不要把两个人写进同一项
  - 景物也可以有自己的框："label": "object"，最多 3 项，caption 写 15–40 个词，加上 bbox：两人之间的桌子、骑着的马这类占地方的大件东西，前景里虚化的门框、栏杆、桌上的杯子，背景里显眼的东西（窗、壁炉、摊位、招牌）。手里拿的小东西写在拿着它的人的 caption 里。正文没有要求画面里出现文字时，不要写 "label": "text" 的项
${layout.fixed ? `- 【固定内容】照样要用：里面的 outfit、action、expression、demeanor 原样写进主角那一项的 caption，scene、camera、lighting 原样写进 summary.caption，不要改
` : ''}- ${canvas ? `${canvas}。` : ''}程序会把百分比换算成 MOSS-Image 的像素坐标（abs_centralized、yxyx）：bbox_coord_space、bbox_format、meta、canvas 都不用写
- ${layout.when === 'always'
        ? '每个人都要有 bbox。位置拿不准时按正文的站位和上面「构图」那一条排，不要因为拿不准就不写 layout'
        : '每个人都要有 bbox。位置拿不准时按正文的站位和上面「构图」那一条排，不要因为拿不准就改回字段'}`;
}

/**
 * The example of a picture laid out with boxes (made up, like the café it is set in): two people and a thing in the
 * foreground. Written out at full length: a writer copies the length of an example as much as its format.
 */
function layoutExample(mode) {
    const girl = mode === 'ai' ? `${EXAMPLE_GIRL[0].toUpperCase()}${EXAMPLE_GIRL.slice(1)}` : 'Wearing a white short-sleeved blouse with a navy ribbon and a grey pleated skirt';
    return {
        summary: { caption: 'Low-angle medium shot from inside a small café on a rainy afternoon, the camera at table height near the counter. A girl close to the camera on the right third holds the glass door open for a young man stepping in from the rain a few paces behind her on the left. In the blurred lower-left foreground, the edge of a wooden counter with a steaming cup. Around them, a chalkboard menu, warm Edison bulbs hanging on long cords, potted ferns on the windowsill and rain streaking down the glass; outside, the grey street glistens with puddles as a red umbrella passes. Warm amber bulb light falls on their faces and shoulders, cool blue daylight from the doorway rims their hair, faint steam rises from the cup: a cozy, quiet warm-cool contrast.' },
        // (Composed, not two people lined up: what the example shows is what gets written.)
        items: [
            { label: 'character', main: true, caption: `${girl} under a canvas apron, sleeves rolled to the elbow; turned three-quarters toward the door, one hand pushing the brass handle, the other hugging a folded towel to her chest, weight on her back foot; a bright welcoming smile with crinkled eyes and pink cheeks, looking at the young man; warm bulb light along her cheek.`, bbox: [8, 48, 100, 100] },
            { label: 'character', caption: 'A tall young man with short damp brown hair, in a soaked dark grey jacket over a white T-shirt and rain-darkened jeans, mid-step over the threshold while shaking out and closing a black umbrella, droplets flying off it; shoulders still hunched from the cold, a relieved half-smile with raised brows, looking at the girl; cool daylight from behind outlining his wet shoulders.', bbox: [20, 8, 90, 44] },
            { label: 'object', caption: 'The out-of-focus edge of a wooden café counter with a steaming white cup on it, in the lower-left foreground.', bbox: [84, 0, 100, 30] },
        ],
    };
}

/**
 * How pictures are composed, in every preset's output rules: the shot follows what the moment is about — its size,
 * the camera's angle and height, where the subject sits in the frame, something in front and depth behind, a body
 * caught moving — instead of the same frontal, centred, waist-up picture every time; people sharing a frame are
 * staggered, not lined up. The length is the story presets' own, said here too for presets that kept a shorter one.
 * @param {boolean} several the floor may get more than one picture (their shots should differ)
 * @param {boolean} layout bbox 版面: the boxes follow the composition
 */
function compositionRules(model, allowOthers, several, layout) {
    const tags = model === 'anima';
    const shorter = '（上面的要求里如果给了更短的上限，以这里为准）';
    const focus = '先定这一刻最该被看到的是什么：表情和眼神 → 近景或特写；动作和姿态 → 全身或七分身，机位放低或侧一些；人和环境的关系（独处、赶路、刚到一个地方）→ 远景，人在画面里小一些；两个人之间的张力 → 过肩镜头，或者一前一后';
    const place = '主体不必在正中间：放在左边或右边三分之一处，视线和动作的方向留出空间；身体、楼梯、桌沿、走廊形成的斜线比横平竖直更有动感。只有对峙、仪式感这类画面才用正中对称';
    const depth = '给画面层次：前景放一点东西（门框、窗格、栏杆、桌上的杯子、垂下的树枝、另一个人的肩膀），主体在中间，后面有纵深（走廊尽头、窗外的街道）';
    const motion = '姿态要有动势（写在 action 里）：抓动作进行到一半的瞬间——回头、探身、侧身倚着、重心落在一条腿上、伸手去够、头发和衣摆被带起来；不要写成面对镜头站直、双手垂在身侧';
    const others = '多人同框不要排排站：不要所有人一样大、并排、都面对镜头。让一个人靠前、大一些（可以被画面边缘裁掉一部分），另一个人靠后、小一些；或者一坐一站、一正一侧、互相看着；三个人排成三角';
    const change = `和【之前的配图输出】比：同一个地方连着几张图，景别或机位至少换一个（上一张是正面半身，这一张就换成近景、侧面或过肩）${several ? '；这一楼画几张时，几张图的景别要拉开（远景交代环境 → 中景画动作 → 近景画表情）' : ''}`;
    const faithful = '构图要和正文一致：正文写她坐在窗边，就不能为了好看改成站在街上；【固定内容】里的 camera 原样使用';
    const boxes = layout ? '用版面写的图：景别、机位和构图写进 summary.caption，bbox 照着它排——近景的人框大、可以顶到画面边缘，远景的人框小；靠前的人框比靠后的人大、位置低一些，可以互相重叠；主体放在三分线上，就把 ta 的框整体偏向一侧，不要把每个框都摆在正中间、几个人平分画面' : '';
    if (tags) {
        return [
            '构图（不要死板）：每张图都是「正面、居中、半身、平视」，看几张就腻了。按这一刻要让人看到什么来定镜头，写进 camera。',
            `- ${focus}`,
            `- 用 Danbooru 的构图标签写，最多 ${ANIMA_LIMITS.camera.tags} 个标签${shorter}：景别 close-up、portrait、upper body、cowboy shot、full body、wide shot；机位 from above、from below、from side、from behind、straight-on、dutch angle、pov；其他 profile、looking back、foreshortening、perspective、depth of field、blurry background、blurry foreground、fisheye、motion blur。标签说不清的位置和前景，补一个很短的英文短语（如 "the girl off-center on the right, railing in the foreground"）`,
            `- ${place}`,
            `- ${depth}`,
            `- ${motion}`,
            allowOthers ? `- ${others}` : '',
            `- ${change}`,
            '- 每张图选最合适的一两种手法，不要把上面的标签全堆上去。例：camera 写 "cowboy shot, from below, dutch angle, depth of field"',
            `- ${faithful}`,
        ].filter(Boolean).join('\n');
    }
    const limit = model === 'anima-natural' ? ANIMA_LIMITS.camera.words : LIMITS.camera.words;
    return [
        '构图（不要死板）：每张图都是「正面、居中、半身、平视」，看几张就腻了。按这一刻要让人看到什么来定镜头，写进 camera。',
        `- ${focus}`,
        `- camera 写景别、机位和构图，最多 ${limit} 个英文单词${shorter}。景别：extreme close-up、close-up、medium close-up、medium shot、cowboy shot、full body shot、wide shot——不用每次都把人画全，近景、特写该裁就裁。机位：eye level、low angle（仰拍，有气势或压迫感）、high angle（俯拍，显得弱小、亲近，也适合拍躺着、坐在地上的人）、top-down view、over-the-shoulder shot、from behind（背影、望向远处）、side view / profile、three-quarter view、dutch angle（倾斜，不安或动感）、POV（从对方眼里看过去）`,
        `- ${place}`,
        `- ${depth}；可以写 shallow depth of field、blurred foreground`,
        `- ${motion}`,
        allowOthers ? `- ${others}` : '',
        `- ${change}`,
        '- 每张图选最合适的一两种手法，写成具体的画面，不要把上面的词全堆上去。例：camera 写 "low-angle full body shot, the girl off-center on the right third, stair railing blurred in the foreground"',
        `- ${faithful}`,
        boxes ? `- ${boxes}` : '',
    ].filter(Boolean).join('\n');
}

function promptRule(allowOthers, model) {
    if (model === 'anima-natural') {
        const order = allowOthers
            ? '开头说明画面里有几个人、谁是主角；先完整写主角的外貌、服装、动作姿势、表情神态，再写 others 里每个人的样子、位置和表情，最后写镜头构图、场景环境、光线色彩'
            : '开头说明画面中只有一个人，然后依次写角色外貌、服装、动作姿势、表情神态、镜头构图、场景环境、光线色彩';
        return `除了上面的字段，还要写 prompt：一段完整、流畅、具体的英文画面描述（自然语言，适合 Anima 这样的动漫插画模型，至少两句）。${order}；【固定内容】里的字段必须原样体现。画质 / 评分 / 安全分级标签（masterpiece、best quality、score_7、safe 等）和触发词由程序加在最前面，不要写。不要写人名，不要要求画面里出现文字。`;
    }
    if (model === 'anima') {
        const order = allowOthers
            ? '先写人数标签（如 1girl, 1boy 或 2girls），然后先完整写主角的外貌、服装、表情、动作姿势，再写 others 里每个人的样子、位置和表情，最后写构图镜头、背景场景、光影'
            : '先写 1girl / 1boy 这样的人数标签和 solo，然后依次写角色外貌、服装、表情、动作姿势、构图镜头、背景场景、光影';
        return `除了上面的字段，还要写 prompt：Anima 官方推荐的完整标签列表（英文 Danbooru 风格标签，小写，用空格代替下划线，英文逗号隔开，最后可以补一两句简短的英文描述）。${order}，画面里看得见的服装、动作、背景都写具体；【固定内容】里的字段必须原样体现。画质 / 评分 / 安全分级标签（masterpiece、best quality、score_7、safe 等）和触发词由程序按官方顺序加，不要写。不要写人名，不要要求画面里出现文字。`;
    }
    const order = allowOthers
        ? '开头说明画面里有几个人、谁是主角；先完整写主角的外貌、服装、动作姿势、表情神态，再写 others 里每个人的样子、位置和表情，最后写镜头构图、场景环境、光线色彩'
        : '开头说明画面中只有一个人，然后依次写角色外貌、服装、动作姿势、表情神态、镜头构图、场景环境、光线色彩';
    return `除了上面的字段，还要写 prompt：一段完整、流畅的英文画面描述（自然语言，适合 ${modelText(model).name}）。${order}；【固定内容】里的字段必须原样体现。不要写人名，不要要求画面里出现文字。`;
}

/**
 * Only when the parser fills in the negative prompt (setting parserNegative, on in Anima): what the picture must
 * not show. The extension adds it after the global negative prompt and drops tags that are in the positive prompt.
 */
function negativeRules(model) {
    // Negative prompts stay tag lists in Anima, also when the positive one is written in sentences.
    const style = String(model).startsWith('anima')
        ? '英文 Danbooru 风格标签（小写，用空格代替下划线），逗号隔开'
        : '英文短语，逗号隔开';
    return `反向提示词：再写 negative，列出这张图里不该出现、模型容易画错的东西，${style}：
- 按这个画面写：画面只有一个人时写 multiple girls、multiple boys 这类多人标签；角色此刻没穿戴、但模型容易加上的衣物或配饰；和场景、时间不符的东西；pending 里还没发生的动作或道具
- 针对这张图实际可能出错的地方写，不要堆砌。人物画面常见的问题有 duplicate person、extra arms、extra legs、extra fingers、fused fingers、malformed hands、duplicated limbs、multiple faces、ghosting、afterimage、duplicated body、bad proportions、cropped head，按画面的实际风险挑着用（例如手部动作复杂写手部相关的，翘腿、交叉腿写 extra legs，动作幅度大写 ghosting、afterimage）
- 不要写画面本来就要画的内容（例如画面要画 smile，就不能写 smile），也不要写会和正向字段冲突的词
- 画质类的通用反向词（worst quality、low quality、score_1、blurry 等）程序会自动加，不要写
- 最多 15 个，没有需要补充的就写空字符串 ""（不要写「无」或 none）`;
}

/**
 * Only when the parser picks the picture's aspect ratio (resolution selector + parserAspect): the ratio list and
 * which compositions suit which. The pixel count stays as set.
 * @param {{ ratios: string[], fallback: string }} aspect
 */
function aspectRules(aspect) {
    return `宽高比：再写 aspect，为这张图选一个最合适的宽高比，只能从 ${aspect.ratios.join('、')} 里选一个，原样写（例如 "2:3"）：
- 全身、站姿 → 2:3 或 9:16；半身、上半身 → 3:4 或 2:3；脸部特写 → 1:1 或 3:4
- 环境占比大、横向展开的场景、几个人并排 → 3:2、16:9 或 21:9
- 拿不准就写 ${aspect.fallback}`;
}

/** What makes a moment worth a picture of its own (多张图 with 多 or 最多; the main AI's blocks too). */
export const PICTURE_MOMENTS = '换了时间或地点；有人进场或离开；关键的动作或互动（拥抱、递东西、打斗、摔倒、亮出某样东西）；情绪明显转折（从笑到哭、从僵持到和解）；换了衣服，或者姿势明显变了；出现了一样重要的东西或景象';

/**
 * Only with 多张图 (parser.multiScene): a floor gets pictures of its earlier parts as well, in `earlier_scenes`; the
 * main fields stay the end of the floor.
 * @param {number} scenes Pictures per floor at most, the end of the floor included
 * @param {'change' | 'moments' | 'full'} density how many of them: only when the text moves on to another time or
 *   place, one for every moment worth a picture, or as many as allowed (parser.sceneDensity)
 */
function scenesRules(scenes, mode = 'fixed', allowOthers = false, negative = false, place = false, absent = false, rating = false, layout = false, density = 'change') {
    const fields = ['outfit', 'action', 'expression', 'demeanor', 'scene', 'camera', 'lighting'];
    if (allowOthers) fields.push('others');
    if (rating) fields.push('rating');
    if (mode === 'ai') fields.push('prompt');
    if (negative) fields.push('negative');
    // bbox 版面: a part that is laid out carries its own layout.
    if (layout) fields.push('用版面写的那一段的 layout');
    // Where each part's picture goes: the sentence it fits after (图片插在正文中间), else the part's opening words.
    // Where each part's picture goes, as a paragraph number of 【当前楼层】 (shown numbered [1], [2] …): the
    // paragraph it goes after (图片插在正文中间), else the paragraph the part begins with.
    const anchor = place
        ? 'place（这一段的图插在【当前楼层】第几段后面：写那一段前面的编号数字，通常是这一段里画面那一刻所在的那一段）'
        : 'start（这一段从【当前楼层】第几段开始：写那一段前面的编号数字，第一段写 1）';
    const last = place
        ? '主字段永远写结束时刻（最后一段），不要再放进 earlier_scenes'
        : '主字段永远写结束时刻（最后一段），不要再放进 earlier_scenes；顶层再写一个 start：最后这一段从【当前楼层】第几段开始（编号数字）。earlier_scenes 是 [] 时，顶层 start 写 0';
    // How many: only when the time or place changes (as it always was), one for every moment worth a picture, or as
    // many as the floor is allowed.
    const different = '每张图都要和前后两张看得出不同（不同的动作、表情，镜头照「构图」那一条拉开），不要把同一个画面画两遍；只有对话或心理活动、画面没有变化的段落不单独画';
    const lead = density === 'full'
        ? `多张图（尽量画满）：这一楼尽量画满 ${scenes} 张——除了主字段写的结束时刻这一张，前面再画 ${scenes - 1} 张，按时间顺序放进 earlier_scenes：
- 把正文按内容顺序分成 ${scenes} 段（不需要换时间或地点，一段可以只有一两个自然段），每一段挑最有画面感的那个瞬间画一张（${PICTURE_MOMENTS}）
- 正文太短、实在分不出 ${scenes} 个不同的画面时可以少画，但只要正文不止一个画面，就不要只画一张
- ${different}`
        : density === 'moments'
            ? `多张图（多画，不要省）：这一楼不只画结束时刻的一张——正文里每个值得画的瞬间各画一张，按时间顺序放进 earlier_scenes（最多 ${scenes - 1} 个；主字段照旧写结束时刻）：
- 值得画的瞬间：${PICTURE_MOMENTS}
- 每个瞬间连同它前后的那几句正文算「一段」：不需要换时间或地点，一段可以只有一两个自然段
- 正文有四五段以上、发生了不止一件事时，通常要画 ${Math.min(3, scenes)} 张${scenes > 3 ? '或更多' : ''}；只有整楼很短、从头到尾只有一个画面时才只画一张（earlier_scenes 写 []）
- ${different}`
            : `多张图：这一楼的正文如果明显分成了前后几个时间段或场景（例如前半段是晚上，后半段跳到了第二天早上；或者从酒馆换到了森林），除了主字段写的结束时刻这一张，再为前面的每一段各写一张，按时间顺序放进 earlier_scenes（最多 ${scenes - 1} 个）：
- 只有时间、地点或画面明显变化才分开；整段都是同一个时间段、同一个场景时，earlier_scenes 写 []（只出一张图）`;
    return `${lead}
- 每一段是一个对象：label（中文，几个字说明是哪一段，例如${density === 'change' ? '「前半段·深夜」' : '「前半段·深夜」「门口·递信」'}）；${anchor}；再加上和主字段一样的画面字段（${fields.join('、')}），全部按那一段当时的情况写，规则和长度限制都一样；那一段的衣服、地点、光线和结束时刻不一样，就按那一段写，表情也按那一段当时的情绪写（几张图的表情通常不一样）
- ${last}${absent ? `
- 某一段里目标角色不在画面里时，那一段的对象里同样写 absent、target、looks（规则同「画谁不在画面里」）；那一段一个人都没有就 target 写 ""` : ''}
- 「画面时刻是当前楼层结束的那一刻」只管主字段；earlier_scenes 画的就是前面已经发生过的那几段`;
}

/**
 * Only with 画谁不在画面里 (absentFallback): when the target is not in the scene, the parser draws whoever is
 * (fields absent, target, looks) or only the scenery, instead of skipping the floor. Overrides a preset's "skip
 * when the target is absent".
 */
function absentRules(model, mode, auto) {
    const looks = model === 'anima' ? '英文 Danbooru 风格标签，先写 1girl / 1boy 这样的人数标签' : '英文短语';
    const who = auto ? '候选角色都不在当前楼层的画面里' : '【目标角色】不在当前楼层的画面里（例如已经离开，或者这一段只写了别的人物）';
    return `画谁不在画面里（这一条优先于上面「目标角色不在场就输出 skip」的要求）：
- ${who}时，不要输出 skip，改画这一楼画面里的主要人物："absent": true，target 写这个人的名字（【可能同框的其他角色】或候选角色里有的照原样写，没有就写正文里对 ta 的称呼）
- 再写 looks：这个人的外貌（性别、年龄感、发型发色、体型、明显特征），${looks}；上面给了这个人外貌的，照着写
- outfit、action、expression、demeanor 都写这个人${mode === 'ai' ? '；prompt 也画这个人，外貌照 looks 写' : ''}
- 画面里一个人都没有（只有风景、建筑、物品）时："absent": true，target 写 ""，只写 scene、camera、lighting（只画场景），outfit、action、expression、demeanor 写 ""
- ${auto ? '选中了候选角色' : '目标角色在画面里'}时 absent 写 false，照常画
- 只有当前楼层完全没有可以画面化的内容（例如系统提示、纯说明文字）才输出 skip`;
}

/**
 * Anima only: the tag order its model card recommends (the extension puts the final prompt in it, see
 * officialTagOrder in prompt.js) and the safety tag of each picture (field `rating`).
 */
function animaRules(model, mode) {
    const where = mode === 'ai' ? 'prompt' : '字段';
    const order = model === 'anima-natural'
        ? '画质 / 评分标签、安全分级（rating）、角色的 LoRA 触发词和画师由程序作为标签放在最前面，后面接你写的英文描述'
        : '画质 / 年份 / 安全分级（rating）→ 人数（1girl、1boy、2girls……）→ 角色 → 作品 → 画师（@画师名）→ 其他标签（外貌、服装、动作、表情、背景、镜头、光线）';
    return `Anima 官方推荐的写法：
- 顺序：最终提示词由程序按官方推荐的顺序拼好：${order}。你按要求写${where}就行，画质 / 评分标签、画师和触发词不要写
- rating：这张图的安全分级（Anima 官方的安全标签，放在画质标签后面），只能写下面四个之一：safe（没有任何性暗示或暴露）、sensitive（轻微性感：泳装、内衣、暴露的衣服、诱惑的姿势）、nsfw（明显的性暗示或部分裸露）、explicit（露骨的性内容或完全裸露）。按这张图实际画的内容写`;
}

/** Only with 图片插在正文中间: the sentence the (end of the floor) picture is put after, copied from the text. */
const PLACE_RULE = '图在正文里的位置：再写 place：这张图插在【当前楼层】第几段后面。【当前楼层】每一段前面有编号 [1]、[2]……，写那一段的编号数字（例如 3），通常就是画面时刻所在的那一段，一定要写一个编号，不能写 0 或留空。图会插在那一段后面。';

const COMIC_PLACE_RULE = '图在正文里的位置：再写 place：这一页漫画插在【当前楼层】第几段后面。【当前楼层】每一段前面有编号 [1]、[2]……，写那一段的编号数字（例如 3），通常是最后一格画的那一段，一定要写一个编号，不能写 0 或留空。';

const APPEARANCE_COMIC = '外貌：【角色设定】是目标角色的固定外貌：layout.items 里每个画 ta 的 character 项都要完整、准确地写上（翻译成英文），不能遗漏或改动；【可能同框的其他角色】里给了外貌的人也照着写。';

/** 画谁不在画面里 in 漫画模式: someone else (or nobody) leads the page instead. */
function comicAbsentRules(auto) {
    const who = auto ? '候选角色都不在当前楼层的画面里' : '【目标角色】不在当前楼层的画面里（例如已经离开，或者这一段只写了别的人物）';
    return `画谁不在画面里（这一条优先于上面「目标角色不在场就输出 skip」的要求）：
- ${who}时，不要输出 skip，改让这一楼画面里的主要人物当主角："absent": true，target 写这个人的名字（【可能同框的其他角色】或候选角色里有的照原样写，没有就写正文里对 ta 的称呼），looks 写 ta 的外貌（英文短语）
- 画面里一个人都没有（只有风景、建筑、物品）时："absent": true，target 写 ""，格子里只画场景和物品
- ${auto ? '选中了候选角色' : '目标角色在画面里'}时 absent 写 false，照常画
- 只有当前楼层完全没有可以画面化的内容（例如系统提示、纯说明文字）才输出 skip`;
}

/**
 * 漫画模式 (MOSS-Image): the floor as one comic page, written in MOSS-Image's own JSON layout format (`layout`: a
 * summary and items, as in OpenMOSS's examples and the FKEY LoRA card), the boxes as percentages of the page; the
 * extension turns them into MOSS-Image's pixels (comic.js).
 * @param {{ panels: number, pages?: number, dialogue: boolean, width?: number, height?: number }} comic panels: per
 *   page at most; pages: per floor at most (the parser decides how many; `pages` in the reply when more than one may
 *   be drawn); dialogue: speech bubbles or no text; width × height: the canvas, when known
 * @param {boolean} place 图片插在正文中间: each page's paragraph (else where each page's part of the story begins)
 */
function comicRules(comic, place = false) {
    const single = comic.panels <= 1;
    const panels = single ? '1 格（整页一个画面）' : `1–${comic.panels} 格`;
    const several = comic.pages > 1;
    const anchor = place
        ? 'place（这一页插在【当前楼层】第几段后面：写那一段前面的编号数字，通常是这一页最后一格画的那一段，一定要写）'
        : 'start（这一页从【当前楼层】第几段开始：写那一段前面的编号数字，第一页写 1）';
    const pages = several
        ? `- 页数：由你按这一楼的内容决定画几页，最多 ${comic.pages} 页。内容少（一个场景、一两个动作、几句对话）就画 1 页；发生了好几件事、换了地点或时间、对话来回很多，就按时间顺序分成几页，每页画其中连续的一段，不要重复。每一页都是完整的一页漫画，有自己的格子
- pages：按时间顺序每一页一项：label（中文，几个字说明这一页画的是哪一段，例如「前半段·门口」）、${anchor}、layout（这一页的版面，格式见下面）
`
        : '';
    const shape = comic.width > comic.height ? '横版' : comic.width < comic.height ? '竖版' : '方形';
    const canvas = comic.width && comic.height ? `整页画布是 ${comic.width}×${comic.height}（${shape}）。` : '';
    const texts = comic.dialogue
        ? `  - 文字："label": "text"，text 是要画出来的字，caption 用英文说明它是什么框、什么样、在哪（例如 "Clean horizontal Chinese dialogue text in a white speech bubble next to the girl's head."），bbox 放在说话的人旁边，不要盖住脸。对白用正文里人物说的原话（原文的语言，不要翻译），太长就删减，一个对话框最多 20 个字；需要旁白就写进方形的旁白框，也要短；可以有拟声词。文字横排，要换行时在 text 里写 \\n。每一格最多 3 个文字`
        : '  - 这一页不画任何文字：不要写 "label": "text" 的项，caption 里也不要要求画对话框、旁白或拟声词';
    const last = several ? '最后一页的最后一格' : '最后一格';
    return `漫画分镜（这一楼画成${several ? ` 1–${comic.pages} 页` : '一页'}${comic.dialogue ? '带对白的' : ''}彩色漫画，${several ? '每一页' : ''}用 MOSS-Image 的 JSON 版面格式写在${several ? ' pages 里那一页的' : ''} layout 里）：
${pages}- ${several ? '每一页的' : ''}格数：按剧情分 ${panels}。只有一个瞬间就少分几格；有几个连续的动作、几轮对话，就按时间顺序多分几格。每一格画一个瞬间，${last}是【当前楼层】结束时的那一刻；pending 里还没做的事不能画
- now_doing、now_wearing 写${last}那一刻；前面的格子按各自那一刻画（这一楼里换了衣服，换之前的格子还穿原来的）
- 排版：${canvas}从上到下、从左到右阅读。格子铺满整页，格子之间只留很窄的间隙；可以有横跨整行的大格，也可以一行并排两三格。镜头要有变化：远景交代地点，中景、近景表现动作和对话，特写表现情绪；机位也要变（俯拍、仰拍、过肩、侧面、背影），人物不要每一格都正面站在格子正中——可以偏在一侧、被格子边缘裁掉一部分，前景放一点东西拉开层次，姿态抓动作进行到一半的瞬间
- layout.summary：meta 写 ["comic", "multi_panel", "digital_painting"]，canvas 写 "multi_panel"（只有 1 格时这两处的 multi_panel 都换成 single）；caption 是整页的英文描述，最多 80 个词：几格、怎么排，这一页讲的事、出场的人、地点、时间、情绪、色调和光线${comic.dialogue ? '，以及文字的样子（例如 crisp Chinese dialogue text in clean white speech bubbles）' : ''}
- layout.items：按阅读顺序一格一格写：先写这一格本身，再写这一格里的人和文字。每一项都有 label、caption、bbox，文字还有 text：
  - 格子："label": "object"，caption 先写这一格在哪（例如 "Top horizontal panel: "、"Bottom-left vertical panel: "），再写这一格的英文描述，最多 40 个词：景别和机位、谁在做什么、背景、光线。只有 1 格时不写格子这一项，这一格的描述写进 summary.caption
  - 人物："label": "character"，这一格里看得见的每个人一项（每格最多 3 个），caption 是英文，最多 60 个词：外貌、此刻的穿着、动作姿势、表情。同一个人每次出现都要写外貌和穿着，而且前后一致
  - 表情要写活：每个人在每一格里的表情，按那一格那一刻的情绪写成脸上看得见的样子——眉毛、眼睛、视线、嘴、脸红、汗、泪（例如 "eyes wide, mouth open mid-shout, a bead of sweat on her cheek"），不要用 smiling、calm 这种一个词带过；同一个人前后几格情绪变了，表情就要变；同一格里几个人按各自的立场各有各的表情。表情不要安错人：先分清正文里每一处神态描写说的是谁，每个 character 项只写这一个人自己的表情
${texts}
- bbox：一律写 [上, 左, 下, 右]，是整页高度和宽度的百分比（0–100，左上角 0, 0，右下角 100, 100），例如上半页一整格是 [0, 0, 50, 100]，右下四分之一是 [50, 50, 100, 100]；人物和文字的 bbox 在它那一格里面。程序会换算成 MOSS-Image 的像素坐标（abs_centralized、yxyx），bbox_coord_space 和 bbox_format 不用写
- outfit：目标角色在${last}的穿着（英文），和 items 里写的一致
- 英文描述里不要写人名（用 the girl、the young man 这类称呼），也不要写画风词（画风由画风前缀和 LoRA 负责）
- ${several ? '一定要写 pages（至少一页），每一页都要有 layout' : '一定要写 layout'}，画面全部写在 layout 里：不要写自然语言的 prompt，也不要写 action、scene、camera 这些字段`;
}

/** A later page of 漫画模式's format example (several pages): one panel, the evening after. */
function comicLaterExample(dialogue) {
    const style = dialogue ? ', crisp Chinese dialogue text in a clean white speech bubble' : '';
    return {
        summary: { meta: ['comic', 'single', 'digital_painting'], canvas: 'single', caption: `A fully colored single-panel comic page later that evening in the same café: the girl wipes the wooden counter while the young man, now dry, smiles at her from a bar stool, warm lamp light, dark window behind them${style}.` },
        items: [
            { label: 'character', caption: 'The same young woman with long straight black hair and amber eyes, in the white blouse with a navy ribbon, wiping the counter with a cloth and glancing up with a shy smile.', bbox: [18, 50, 100, 96] },
            { label: 'character', caption: 'The same tall young man with short brown hair, now in a dry grey sweater, sitting on a bar stool with a teacup, smiling warmly.', bbox: [24, 4, 100, 48] },
            ...(dialogue ? [{ label: 'text', caption: 'Clean horizontal Chinese dialogue text in a white speech bubble above the young man.', text: '今天谢谢你了', bbox: [6, 6, 16, 44] }] : []),
        ],
    };
}

function layoutJson(example) {
    return `{"summary": ${JSON.stringify(example.summary)}, "items": [\n${example.items.map(item => JSON.stringify(item)).join(',\n')}\n]}`;
}


/** 漫画模式's format example: a page of 1, 2 or 3 panels, with or without words. */
function comicExample(panels, dialogue) {
    const words = (text, caption, bbox) => (dialogue ? [{ label: 'text', caption, text, bbox }] : []);
    const bubble = where => `Clean horizontal Chinese dialogue text in a white speech bubble ${where}.`;
    const style = dialogue ? ', crisp Chinese dialogue text in clean white speech bubbles' : '';
    if (panels <= 1) {
        return {
            summary: { meta: ['comic', 'single', 'digital_painting'], canvas: 'single', caption: `A fully colored single-panel comic illustration in a small café on a rainy afternoon: medium shot across the wooden counter as the girl holds out a steaming cup of tea toward the viewer with a gentle smile, rain streaking the window behind her, warm indoor light${style}.` },
            items: [
                { label: 'character', caption: `${EXAMPLE_GIRL[0].toUpperCase()}${EXAMPLE_GIRL.slice(1)}, leaning over the counter and holding out a cup of tea with both hands, smiling gently.`, bbox: [12, 14, 100, 88] },
                ...words('先喝杯热茶吧\n外面雨很大', bubble('at the upper right'), [4, 58, 16, 96]),
            ],
        };
    }
    const top = panels >= 3 ? 44 : 49;
    const items = [
        { label: 'object', caption: 'Top horizontal panel: medium-wide shot of the café entrance, the girl holding the glass door open as a young man steps in from the rain, grey wet street behind him.', bbox: [0, 0, top, 100] },
        { label: 'character', caption: `${EXAMPLE_GIRL[0].toUpperCase()}${EXAMPLE_GIRL.slice(1)}, holding the door open with a bright welcoming smile.`, bbox: [6, 52, top, 94] },
        { label: 'character', caption: 'A tall young man with short brown hair in a soaked dark grey jacket, closing a black umbrella, looking relieved.', bbox: [8, 6, top, 46] },
        ...words('欢迎光临！\n外面雨很大吧', bubble("above the girl's head"), [2, 56, 13, 96]),
    ];
    if (panels >= 3) {
        items.push(
            { label: 'object', caption: "Bottom-left vertical panel: close-up of the girl's worried face as she looks at his wet shoulders.", bbox: [46, 0, 100, 48] },
            { label: 'character', caption: 'The same young woman with long straight black hair and amber eyes, in the white blouse with a navy ribbon, frowning slightly with concern.', bbox: [54, 4, 100, 46] },
            ...words('你都淋湿了', bubble('at the top of the panel'), [48, 4, 57, 40]),
            { label: 'object', caption: 'Bottom-right vertical panel: medium shot across the wooden counter, the girl handing over a steaming cup of tea.', bbox: [46, 52, 100, 100] },
            { label: 'character', caption: 'The same young woman with long straight black hair and amber eyes, in the white blouse with a navy ribbon, holding out a cup of tea with both hands and a gentle smile.', bbox: [56, 56, 100, 98] },
            ...words('先喝杯热茶吧', bubble('at the top of the panel'), [48, 58, 57, 96]),
        );
    } else {
        items.push(
            { label: 'object', caption: 'Bottom horizontal panel: medium shot across the wooden counter, the girl handing a steaming cup of tea to the young man.', bbox: [51, 0, 100, 100] },
            { label: 'character', caption: 'The same young woman with long straight black hair and amber eyes, in the white blouse with a navy ribbon, holding out a cup of tea with both hands and a gentle smile.', bbox: [56, 34, 100, 94] },
            ...words('先喝杯热茶吧', bubble('on the left'), [54, 4, 64, 38]),
        );
    }
    const count = panels >= 3 ? 'three' : 'two';
    return {
        summary: { meta: ['comic', 'multi_panel', 'digital_painting'], canvas: 'multi_panel', caption: `A fully colored ${count}-panel vertical comic page set in a small café on a rainy afternoon: the girl welcomes a soaked young man at the door${panels >= 3 ? ', notices his wet shoulders' : ''} and hands him a cup of hot tea. Warm indoor light against the grey rain outside${style}.` },
        items,
    };
}

function comicFormat(comic, negative, aspect, place, absent) {
    const panels = Math.min(3, comic.panels);
    const example = comicExample(panels, comic.dialogue);
    const several = comic.pages > 1;
    const fields = [
        '"skip": false', '"target": "目标角色名"', ...(absent ? ['"absent": false', '"looks": ""'] : []),
        several ? '"now_doing": "擦着吧台，和他聊天"' : '"now_doing": "递给他一杯热茶"', '"now_wearing": "白色短袖衬衫、藏青色领结、灰色百褶裙"', '"pending": "无"',
        '"outfit": "a white short-sleeved blouse with a navy ribbon and a grey pleated skirt"',
    ];
    const tail = [];
    if (negative) tail.push('"negative": ""');
    if (aspect) tail.push(`"aspect": "${aspect.fallback}"`);
    if (several) {
        // The pages last, after everything they are drawn with: 边解析边出图 draws each page as soon as it is written.
        const anchor = (start, after) => (place ? `"place": ${after}` : `"start": ${start}`);
        const pages = `"pages": [\n{"label": "前半段·门口", ${anchor(1, 2)}, "layout": ${layoutJson(example)}},\n{"label": "后半段·晚上", ${anchor(3, 4)}, "layout": ${layoutJson(comicLaterExample(comic.dialogue))}}\n]`;
        return `输出格式（下面是一个 2 页的示例，第一页 ${panels} 格、第二页 1 格，内容是虚构的：只照它的格式写，页数、格数、内容、位置都按这一楼的剧情来，不要照抄；内容少就只写一页）：
{${[...fields, ...tail].join(', ')}, ${pages}}`;
    }
    if (place) tail.push('"place": 2');
    return `输出格式（下面是一个 ${panels} 格的示例，内容是虚构的：只照它的格式写，格数、内容、位置都按这一楼的剧情来，不要照抄）：
{${fields.join(', ')}, "layout": ${layoutJson(example)}${tail.length ? `, ${tail.join(', ')}` : ''}}`;
}

/**
 * For a custom system prompt without {{output_rules}} that keeps its own output format: only the rules of the
 * extra fields asked for (negative, aspect, earlier scenes), plus the fields to add to that format.
 */
export function extraOnlyRules(model, negative = false, aspect = null, scenes = 0, place = false, absent = null, density = 'change') {
    const fields = [
        absent ? '"absent"（true / false）、"target"（字符串）、"looks"（字符串）' : '',
        negative ? '"negative"（字符串，没有就写 ""）' : '',
        aspect ? '"aspect"（字符串，例如 "2:3"）' : '',
        place ? '"place"（段落编号数字）' : '',
        scenes > 1 && !place ? '"start"（段落编号数字，没有分段就写 0）' : '',
        scenes > 1 ? '"earlier_scenes"（数组，没有就写 []）' : '',
    ].filter(Boolean);
    return [
        absent ? absentRules(model, 'fixed', absent.auto) : '',
        negative ? negativeRules(model) : '',
        aspect ? aspectRules(aspect) : '',
        place ? PLACE_RULE : '',
        scenes > 1 ? scenesRules(scenes, 'fixed', false, negative, place, !!absent, false, false, density) : '',
        `在你输出的 JSON 里再加 ${fields.join('、')} 字段。`,
    ].filter(Boolean).join('\n\n');
}

function outputFormat(mode, allowOthers, negative = false, aspect = null, scenes = 0, place = false, absent = null, rating = false, layout = null) {
    const fields = [
        '"skip": false', '"target": "目标角色名"', ...(absent ? ['"absent": false', '"looks": ""'] : []), '"now_doing": ""', '"now_wearing": ""', '"pending": ""',
        ...(rating ? ['"rating": ""'] : []),
        '"outfit": ""', '"action": ""', '"expression": ""', '"demeanor": ""', '"scene": ""', '"camera": ""', '"lighting": ""',
    ];
    if (allowOthers) fields.push('"others": ""');
    if (negative) fields.push('"negative": ""');
    if (aspect) fields.push(`"aspect": "${aspect.fallback}"`);
    if (mode === 'ai') fields.push('"prompt": "完整的英文提示词"');
    // Not 0: a model may copy the example's number, and 0 is no paragraph.
    if (place) fields.push('"place": "段落编号"');
    if (scenes > 1 && !place) fields.push('"start": 0');
    if (scenes > 1) fields.push('"earlier_scenes": []');
    const format = `输出格式：\n{${fields.join(', ')}}`;
    if (!layout) return format;
    // The layout goes in front of earlier_scenes (边解析边出图 draws the end of the floor once that list begins).
    return `${format}

用版面写的图，在${scenes > 1 ? ' earlier_scenes 前面' : '上面的 JSON 里'}再加一个 layout 字段。下面是两个人同框的示例，内容是虚构的：只照它的格式写，人数、内容、位置都按这张图的剧情来，不要照抄：
"layout": ${layoutJson(layoutExample(mode))}`;
}

/**
 * The rules that replace {{output_rules}} in a preset's system prompt.
 * - mode "fixed": the preset's appearance is added to the prompt by the extension.
 * - mode "ai": the appearance is handed to the model, which must work it into `prompt`.
 * - allowOthers: other people in the scene may be drawn too (field `others`).
 * - model: the prompt style ('krea2' / 'moss' natural language, 'anima' Danbooru tags, 'anima-natural').
 * - negative: the parser also writes a negative prompt for this picture (field `negative`).
 * - aspect: { ratios, fallback } when the parser picks the aspect ratio (field `aspect`).
 * - scenes: with 多张图, pictures per floor at most (field `earlier_scenes`); 0 = one picture.
 * - place: with 图片插在正文中间, the sentence each picture goes after (field `place`).
 * - absent: with 画谁不在画面里, { auto } — who to draw when the target is not in the scene (fields absent, looks).
 * - comic: 漫画模式 (MOSS-Image), { panels, dialogue } — the floor as one comic page (field `page`) instead of the
 *   picture fields; no earlier scenes.
 * - layout: bbox 版面 (MOSS-Image), { when, width, height } — pictures with people in them laid out with a box for
 *   each (field `layout`, see layoutRules); not with comic.
 * - density: with scenes, how many pictures the floor gets ('change' | 'moments' | 'full', see scenesRules).
 * Anima (tags or sentences) also gets its official tag order and writes each picture's safety tag (field `rating`).
 */
export function buildOutputRules(mode, allowOthers = false, model = 'krea2', negative = false, aspect = null, scenes = 0, place = false, absent = null, comic = null, layout = null, density = 'change') {
    if (comic) {
        return [
            TIMELINE_RULES,
            APPEARANCE_COMIC,
            absent ? comicAbsentRules(absent.auto) : '',
            comicRules(comic, place),
            negative ? negativeRules(model) : '',
            aspect ? aspectRules(aspect) : '',
            place && !(comic.pages > 1) ? COMIC_PLACE_RULE : '',
            comicFormat(comic, negative, aspect, place, absent),
        ].filter(Boolean).join('\n\n');
    }
    const anima = String(model).startsWith('anima');
    return [
        TIMELINE_RULES,
        mode === 'ai' ? APPEARANCE_AI : APPEARANCE_FIXED,
        anima ? animaRules(model, mode) : '',
        allowOthers ? othersRules(model) : '',
        absent ? absentRules(model, mode, absent.auto) : '',
        expressionRules(model, allowOthers, mode),
        compositionRules(model, allowOthers, scenes > 1, !!layout),
        mode === 'ai' ? promptRule(allowOthers, model) : '',
        layout ? layoutRules({ ...layout, aspect: !!aspect }, mode, allowOthers) : '',
        negative ? negativeRules(model) : '',
        aspect ? aspectRules(aspect) : '',
        place ? PLACE_RULE : '',
        scenes > 1 ? scenesRules(scenes, mode, allowOthers, negative, place, !!absent, anima, !!layout, density) : '',
        outputFormat(mode, allowOthers, negative, aspect, scenes, place, absent, anima, layout),
    ].filter(Boolean).join('\n\n');
}

export const OUTPUT_RULES_FIXED = buildOutputRules('fixed');
export const OUTPUT_RULES_AI = buildOutputRules('ai');

/**
 * What the story prompt says for the sentence models (Krea 2, MOSS-Image): how to write, length limits (upper
 * bounds, so the prompt stays short and the action and outfit carry the weight) and setting examples. Anima has a
 * prompt of its own (animaStorySystem).
 */
const STORY_TEXT = {
    krea2: {
        style: '不要堆砌关键词，也不要写 beautiful、masterpiece、best quality、highly detailed 这类没有画面信息的词',
        limit: n => `最多 ${n.words} 个英文单词`,
        scene: '"a medieval tavern"、"a modern bedroom"、"a fantasy forest at night"',
    },
};

/**
 * The story prompt for Anima, written the way its model card recommends: a full Danbooru-style tag list for what
 * the picture shows (the extension puts the tags in the official order, see officialTagOrder).
 */
function animaStorySystem() {
    const text = modelText('anima');
    const limit = field => `最多 ${ANIMA_LIMITS[field].tags} 个标签（用自然语言写时最多 ${ANIMA_LIMITS[field].words} 个词）`;
    return `你是一名专业的 AI 绘图提示词工程师，为${text.model}写提示词。读懂剧情，把【目标角色】在【当前楼层】结束时刻的画面，按 Anima 官方推荐的写法整理成下面几项，输出一个 JSON 对象。

长度按官方推荐：像 Danbooru 图站上一张图的完整标签列表那样，把这一刻画面里看得见的东西都写成标签——每件衣物和颜色、配饰、姿势、手在做什么、表情和视线、背景里的主要东西、时间和天气。标签太少时，Anima（尤其是 2.9B 这类新版本）容易画出单调的背景，或者漏掉想要的内容。下面的数量是上限：按画面需要写够，但只写这一刻看得见的，不要为了凑数写画面里没有的东西。

只写这几项：
- 角色：就是【目标角色】，名字填在 target；外貌按下面「外貌」那一条处理，不用你另外描写
- 表情和心情：expression 写这一刻脸上看得见的样子，用几个标签拼出来：眼睛、眉毛、嘴、脸红、汗和泪、视线（如 "wide-eyed, open mouth, blush, looking away"），${limit('expression')}，要写活（见下面「表情」那一条）；demeanor 写心情，${limit('demeanor')}（如 embarrassed、smug）
- 衣服：outfit 写此刻穿着的每件衣物、颜色和配饰，看得见的袜子和鞋也写（如 white shirt、red neckerchief、pleated skirt、black thighhighs、loafers），${limit('outfit')}
- 在做什么、什么动作：action 写身体姿势（standing / sitting / kneeling / squatting / lying）、手在做什么、拿着什么、和周围东西的互动，${limit('action')}；不要只写 dynamic pose 这类笼统的词
- 和谁：和别人一起时，在 action 里写出和谁在做什么（不写名字）。输出格式里有 others 字段时，同框的人写进 others，每人${limit('others')}，其中要有 ta 此刻的表情；没有 others 字段时，画面里只有目标角色一个人，对方不入镜，action 只写角色自己的动作
- 环境：scene 写背景：indoors / outdoors、时代或风格、地点类型、看得见的主要背景物件、时间、天气，例如 "indoors, classroom, desk, chair, chalkboard, window, day"、"outdoors, fantasy, forest, tree, dirt road, night, moon"，${limit('scene')}；不要写楼层（第几楼、几层、xx 楼）、门牌号、地名、建筑名
- 镜头和构图：camera 写景别、机位和构图（${text.camera}），${limit('camera')}，不要每张图都一样（见下面「构图」那一条）；lighting 写看得见的光线（如 sunlight、backlighting、dim lighting），${limit('lighting')}，没有特别的光线就写 ""
- prompt（只在要求写 prompt 时）：不算画质标签和触发词，${limit('prompt')}；同样写上面这几项

要点：
- 目标角色是画面主角。同一个人、同一件衣服只描述一次，不要换个说法重复写（重复描写容易画出重影、多人）
- 字段之间、字段和【固定内容】之间不能矛盾；【固定内容】里的字段原样使用
- ${text.language}；按 Danbooru 标签的习惯写，一个标签只说一件事，常用标签优先
- 画质 / 评分标签（masterpiece、best quality、score_7 等）、画师和触发词由程序按官方顺序加在前面，不要写；outfit、action 这些字段里也不要写人数标签（1girl / 1boy），目标角色的人数由程序从外貌里取（写 prompt 时照 prompt 的要求先写人数）
- 不要比喻、不要人名、不要写剧情的楼层编号（#12、第 12 楼这类）、不要要求画面里出现文字或标志、不要写画风词（画风由画风前缀、画师和 LoRA 负责）
- 剧情没写明的部分，参考【上一次状态】和【之前的配图输出】保持连贯（尤其衣服：没有换装情节就不变）；之前的输出只用来保持连贯，不要照抄与当前剧情不符的内容
- 【用户画图指令】是用户直接指定的画面内容，优先级最高：必须体现在对应字段里（翻译成英文），不能被剧情覆盖或忽略
- 当前楼层里目标角色不在场，或者没有任何可以画面化的内容，输出 {"skip": true, "reason": "原因"}；有【用户画图指令】时不要输出 skip

只输出 JSON 本身，不要解释，不要 markdown 代码块。

{{output_rules}}`;
}

function storySystem(model) {
    if (model === 'anima') return animaStorySystem();
    const text = modelText(model);
    const story = STORY_TEXT[model] ?? STORY_TEXT.krea2;
    const limit = field => story.limit(LIMITS[field]);
    return `你是一名专业的 AI 绘图提示词工程师，为${text.model}写提示词。读懂剧情，把【目标角色】在【当前楼层】结束时刻的画面，用最简短的话整理成下面几项，输出一个 JSON 对象。

不要繁琐：每项只抓要点，长度是上限不是目标，能更短就更短。多写的词只会冲淡重点，让模型画错。只有表情和构图例外：表情要写具体，不要一个词带过；镜头要按这一刻来选，不要每张图一个样。

只写这几项：
- 角色：就是【目标角色】，名字填在 target；外貌按下面「外貌」那一条处理，不用你另外描写
- 表情和心情：expression 写这一刻脸上看得见的样子：眉眼、嘴、脸颊和视线（如 "wide startled eyes, lips parted, a deep blush"），${limit('expression')}，要写活（见下面「表情」那一条）；demeanor 写心情，${limit('demeanor')}（如 flustered、smug）
- 衣服：outfit 写此刻穿着的主要衣物和颜色，${limit('outfit')}
- 在做什么、什么动作：action 写此刻在做什么、身体姿势（站 / 坐 / 跪 / 蹲 / 躺）、手在做什么，${limit('action')}；不要只写 dynamic pose 这类笼统的词，也不要逐个肢体罗列
- 和谁：和别人一起时，在 action 里写出和谁在做什么（不写名字，写 a young man、an old woman 这类称呼）。输出格式里有 others 字段时，同框的人写进 others，每人${limit('others')}，其中要有 ta 此刻的表情；没有 others 字段时，画面里只有目标角色一个人，对方不入镜，action 只写角色自己的动作
- 大概的环境：scene 只写时代或风格 + 地点类型，例如 ${story.scene}，${limit('scene')}；不要写楼层（第几楼、几层、xx 楼）、门牌号、地名、建筑名，也不要罗列家具和摆设
- 镜头和构图：camera 写景别、机位和构图（${text.camera}），${limit('camera')}，不要每张图都一样（见下面「构图」那一条）；lighting 没有特别的光线就写 ""
- prompt（只在要求写 prompt 时）：不算角色设定的外貌，${limit('prompt')}；同样只写上面这几项

要点：
- 目标角色是画面主角。同一个人、同一件衣服只描述一次，不要换个说法重复写（重复描写容易画出重影、多人）
- 字段之间、字段和【固定内容】之间不能矛盾；【固定内容】里的字段原样使用
- ${text.language}；${story.style}
- 不要比喻、不要人名、不要写剧情的楼层编号（#12、第 12 楼这类）、不要要求画面里出现文字或标志、不要写画风词（画风由画风前缀和 LoRA 负责）
- 剧情没写明的部分，参考【上一次状态】和【之前的配图输出】保持连贯（尤其衣服：没有换装情节就不变）；之前的输出只用来保持连贯，不要照抄与当前剧情不符的内容
- 【用户画图指令】是用户直接指定的画面内容，优先级最高：必须体现在对应字段里（翻译成英文），不能被剧情覆盖或忽略
- 当前楼层里目标角色不在场，或者没有任何可以画面化的内容，输出 {"skip": true, "reason": "原因"}；有【用户画图指令】时不要输出 skip

只输出 JSON 本身，不要解释，不要 markdown 代码块。

{{output_rules}}`;
}

/** Fingerprint of a prompt text, to recognise earlier built-in prompts (or a known file) without keeping its text. */
export function fingerprint(text) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return `${text.length}:${hash.toString(16)}`;
}

/**
 * Earlier built-in story prompts: up to v1.23, v1.24, the ones up to v1.78 (Krea 2's short one of v1.25; Anima's
 * short one of v1.25 to v1.38 and its tag list of v1.39; MOSS-Image's), before the face got its room (v1.79), and
 * those of v1.79 to v1.83, before the shot did (v1.84).
 */
const PREVIOUS_STORY = {
    krea2: ['807:cda41aea', '1532:d6d556eb', '1447:f2798d64', '1569:e7add7c6'],
    anima: ['939:558892a3', '1641:584cb314', '1712:c9dcdba5', '2228:d8c2708c', '2308:f879a482'],
    moss: ['1460:9494c87e', '1582:8c578370'],
};

/** Whether a story preset still has an earlier built-in prompt nobody edited (it is upgraded, see migrateSettings). */
export function isPreviousStorySystem(text, model) {
    return typeof text === 'string' && (PREVIOUS_STORY[model] ?? []).includes(fingerprint(text));
}

/** 漫画模式 (MOSS-Image): the floor as one comic page; the page's rules come with {{output_rules}} (comicRules). */
function comicSystem() {
    return `你是一名专业的漫画分镜师，也是 AI 绘图提示词工程师，为文生图模型 MOSS-Image 设计漫画页。MOSS-Image 能按 JSON 版面画多格彩色漫画：每一格、每个人物、每个文字框都可以指定位置和英文描述，文字框里的字（中文也可以）会照原样画出来。

任务：读懂剧情，把【当前楼层】这一段画成一页漫画，以【目标角色】为主角，按下面「漫画分镜」的要求写好每一格，输出一个 JSON 对象。

要点：
- 只画正文真正写到的事，按时间顺序分格；挑最重要的动作、表情和对白，平淡的过场可以省略
- 目标角色是主角，大多数格子里都有 ta；和 ta 在同一幕里的人也可以画进格子
- 同一个人在每一格里的长相、发型、穿着都要一致；格子之间、字段之间不能矛盾
- 剧情没写明的部分，参考【上一次状态】和【之前的配图输出】保持连贯（尤其衣服：没有换装情节就不变）；之前的输出只用来保持连贯，不要照抄与当前剧情不符的内容
- 【用户画图指令】是用户直接指定的画面内容，优先级最高：必须画进格子里，不能被剧情覆盖或忽略
- 不要比喻；英文描述里不要写人名、不要写剧情的楼层编号（#12、第 12 楼这类）、不要写画风词（画风由画风前缀和 LoRA 负责）
- 当前楼层里目标角色不在场，或者没有任何可以画面化的内容，输出 {"skip": true, "reason": "原因"}；有【用户画图指令】时不要输出 skip

只输出 JSON 本身，不要解释，不要 markdown 代码块。

{{output_rules}}`;
}

/**
 * @typedef {Object} ParserPreset
 * @property {string} id
 * @property {string} name
 * @property {string} system System prompt; {{output_rules}} marks where the mode-specific rules go
 * @property {string} user User message template
 * @property {string} fixedFields "field: value" lines that stay the same on every image
 * @property {string} prefix Extra words placed after the global style prefix
 * @property {number} width Resolution override (0 = global setting)
 * @property {number} height
 * @property {boolean} [allowOthers] Other people in the scene may be drawn too (field `others`)
 * @property {boolean} [comic] 漫画模式 (MOSS-Image): the floor as one comic page (see comic.js)
 * @property {number} [panels] Comic: panels per page at most (1–6)
 * @property {number} [pages] Comic: pages per floor at most (1–8); the parser decides how many
 * @property {boolean} [dialogue] Comic: the story's lines in speech bubbles (off: no text in the picture)
 */

/** Built-in presets that were removed (v1.58): taken out of saved settings by migrateSettings. */
export const REMOVED_PARSER_PRESETS = ['sprite', 'novel'];

function makeBuiltins(model) {
    return [
        { id: 'story', name: '剧情状态（默认）', system: storySystem(model), user: PARSER_USER_TEMPLATE, fixedFields: '', prefix: '', width: 0, height: 0, allowOthers: true },
        // MOSS-Image draws JSON layouts (panels, speech bubbles with the words in them), at the 出图参数 size like the
        // other presets (0 × 0).
        ...(model === 'moss'
            ? [{ id: 'comic', name: '漫画模式', system: comicSystem(), user: PARSER_USER_TEMPLATE, fixedFields: '', prefix: '', width: 0, height: 0, allowOthers: true, comic: true, panels: 4, pages: 3, dialogue: true }]
            : []),
    ];
}

const BUILTINS = { krea2: makeBuiltins('krea2'), anima: makeBuiltins('anima'), moss: makeBuiltins('moss') };

/**
 * The built-in presets of an image model mode ('krea2', 'anima' or 'moss'). Shared objects: clone before changing them.
 * @returns {ParserPreset[]}
 */
export function builtinParserPresets(model = 'krea2') {
    return BUILTINS[model] ?? BUILTINS.krea2;
}

/** Krea 2's built-ins (also what settings from before the Anima mode were made with). */
export const BUILTIN_PARSER_PRESETS = BUILTINS.krea2;
export const ANIMA_PARSER_PRESETS = BUILTINS.anima;
export const MOSS_PARSER_PRESETS = BUILTINS.moss;
