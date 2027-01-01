// The grammar map's content (shared/grammar.ts says how it's used): the
// families, then each family's points in the order the family shows them.
// Drafted by Claude on 1 Jan 2027 and checked by a second agent, as any
// drafted Japanese is in Shiori. Levels follow the common JLPT lists, which
// differ, so a point can be a level off. Examples write readings in brackets
// after the kanji they read, as test sentences do.

import type { GrammarFamily, GrammarPoint } from './grammar.ts';

export const GRAMMAR_FAMILIES: GrammarFamily[] = [
  {
    id: 'verbs',
    layer: 'blocks',
    title: 'Verb forms',
    intro: 'How a verb changes. Most grammar is one of these forms plus something after it.',
  },
  {
    id: 'i-adj',
    layer: 'blocks',
    title: 'い-adjective forms',
    intro: 'The forms of 高い, 寒い, いい: negative, past, joined, as an adverb.',
  },
  {
    id: 'na-adj',
    layer: 'blocks',
    title: 'な-adjective forms',
    intro: 'The forms of 静か, きれい, 好き. Mostly the same as a noun with だ.',
  },
  {
    id: 'nouns',
    layer: 'blocks',
    title: 'Noun forms',
    intro: 'A noun with だ and its forms: negative, past, joined.',
  },
  {
    id: 'plain-polite',
    layer: 'blocks',
    title: 'Plain and polite',
    intro: 'The two styles of every form, and the plain form inside longer sentences.',
  },
  {
    id: 'particles',
    layer: 'blocks',
    title: 'Particles',
    intro: 'The small words after a noun that say what it does in the sentence.',
  },

  {
    id: 'time',
    layer: 'meaning',
    title: 'Time and order',
    intro: 'Before, after, while, when: saying when things happen.',
  },
  {
    id: 'reasons',
    layer: 'meaning',
    title: 'Reasons',
    intro: 'Saying why. Which one fits depends on how formal you are and what comes after it.',
  },
  {
    id: 'purpose',
    layer: 'meaning',
    title: 'Purpose',
    intro: 'Saying what something is for: in order to, so that.',
  },
  {
    id: 'conditions',
    layer: 'meaning',
    title: 'If and when',
    intro: 'Four ways to say "if", and "even if". They overlap; each has its own home ground.',
  },
  {
    id: 'rules',
    layer: 'meaning',
    title: 'Must, may, mustn’t',
    intro: 'Permission, prohibition, obligation and its absence, all built on the て-form or ない-form.',
  },
  {
    id: 'requests',
    layer: 'meaning',
    title: 'Asking for things',
    intro: 'Please, please don’t, and the politer ways to ask.',
  },
  {
    id: 'wanting',
    layer: 'meaning',
    title: 'Wanting and planning',
    intro: 'What you want, intend, plan and decide.',
  },
  {
    id: 'change',
    layer: 'meaning',
    title: 'Change',
    intro: 'Becoming, making something so, and things that change over time.',
  },
  {
    id: 'state',
    layer: 'meaning',
    title: 'State and result',
    intro: 'Going on, done and staying so, done ahead, done for good: the て-form helpers.',
  },
  {
    id: 'giving',
    layer: 'meaning',
    title: 'Giving and receiving',
    intro: 'Who gives to whom, for things and for favours. The direction decides the verb.',
  },
  {
    id: 'seeming',
    layer: 'meaning',
    title: 'Looks like, I hear',
    intro: 'Guessing and passing on: how sure you are, and where you got it from.',
  },
  {
    id: 'comparing',
    layer: 'meaning',
    title: 'Comparing',
    intro: 'More than, the most, not as much as.',
  },
  {
    id: 'advice',
    layer: 'meaning',
    title: 'Advice and offers',
    intro: 'Let’s, shall I, won’t you, you’d better.',
  },
  {
    id: 'addons',
    layer: 'meaning',
    title: 'Verb add-ons',
    intro: 'Pieces after a verb’s stem or て-form: can, have done, easy to, too much, try.',
  },
  {
    id: 'contrast',
    layer: 'meaning',
    title: 'But and although',
    intro: 'Joining two things that don’t go the way you’d expect.',
  },
  {
    id: 'listing',
    layer: 'meaning',
    title: 'Listing examples',
    intro: 'Naming some of the things or actions, not all of them.',
  },
  {
    id: 'clauses',
    layer: 'meaning',
    title: 'Clauses inside sentences',
    intro: 'Making a whole clause into a noun, a question or a quote inside a longer sentence.',
  },
  {
    id: 'keigo',
    layer: 'meaning',
    title: 'Honorific and humble',
    intro: 'Raising the person you speak about, or lowering yourself.',
  },
];

const V = 'Verb';
const I = 'い-adj.';
const NA = 'な-adj.';
const N = 'Noun';

export const GRAMMAR_POINTS: GrammarPoint[] = [
  // ── Verb forms ─────────────────────────────────────────────
  {
    id: 'v-groups',
    family: 'verbs',
    pattern: 'Verb groups',
    level: 'N5',
    meaning: 'which group a verb is in: it decides every form',
    gist: 'る-verbs drop る; う-verbs change their last kana; する and 来る are their own.',
    forms: [
      {
        with: 'る-verbs',
        how: 'end in -iru or -eru and drop る',
        eg: '食べる → 食べ-, 見る → 見-',
      },
      {
        with: 'う-verbs',
        how: 'change the last kana along its row',
        eg: '書く → 書か-, 書き-, 書け-, 書こ-',
      },
      {
        with: 'Irregular',
        how: 'する and 来る (くる)',
        eg: 'する → し-, 来る → 来 (き, こ)',
      },
      {
        with: 'Look-alikes',
        how: 'some う-verbs end in -iru or -eru too',
        eg: '帰る, 入る, 走る, 知る, 切る',
      },
    ],
    examples: [
      {
        ja: '毎日[まいにち]六時[ろくじ]に家[いえ]に帰[かえ]ります。',
        en: 'I get home at six every day. (帰る is an う-verb: 帰ります)',
      },
    ],
    keys: ['る-verb', 'う-verb', 'ichidan', 'godan'],
  },
  {
    id: 'v-dict',
    family: 'verbs',
    pattern: 'Dictionary form',
    level: 'N5',
    meaning: 'the plain present: do, will do',
    gist: 'The form in the dictionary; the plain way to say "do" and the base of many patterns.',
    forms: [
      {
        with: V,
        how: 'as the dictionary gives it',
        eg: '行く, 食べる, する',
        block: 'v-groups',
      },
    ],
    examples: [
      {
        ja: '明日[あした]、図書館[としょかん]に行[い]く。',
        en: 'I’m going to the library tomorrow. (casual)',
      },
    ],
    keys: ['辞書形', 'plain form'],
  },
  {
    id: 'v-masu',
    family: 'verbs',
    pattern: 'ます form and stem',
    level: 'N5',
    meaning: 'the polite present, and the stem before ます',
    gist: 'The stem (書き-) is what たい, ながら, やすい and 方 attach to.',
    forms: [
      {
        with: 'る-verbs',
        how: 'drop る, add ます',
        eg: '食べる → 食べます',
        block: 'v-groups',
      },
      {
        with: 'う-verbs',
        how: 'u → i, add ます',
        eg: '書く → 書きます, 飲む → 飲みます',
        block: 'v-groups',
      },
      { with: 'Irregular', how: 'する → します, 来る → 来ます (きます)' },
      { with: 'Stem', how: 'the form before ます', eg: '書き-, 食べ-, し-' },
    ],
    examples: [
      {
        ja: '毎朝[まいあさ]コーヒーを飲[の]みます。',
        en: 'I drink coffee every morning.',
      },
    ],
    keys: ['ます', 'ますform', 'stem', '連用形'],
  },
  {
    id: 'v-te',
    family: 'verbs',
    pattern: 'て-form',
    level: 'N5',
    meaning: 'joins a verb to what follows: and, and then',
    gist: 'No meaning of its own: ている, てから, てもいい and many more are built on it.',
    forms: [
      {
        with: 'う つ る (う-verbs)',
        how: '→ って',
        eg: '買う → 買って, 待つ → 待って',
        block: 'v-groups',
      },
      { with: 'む ぶ ぬ', how: '→ んで', eg: '読む → 読んで, 遊ぶ → 遊んで' },
      {
        with: 'く / ぐ',
        how: '→ いて / いで',
        eg: '書く → 書いて, 泳ぐ → 泳いで',
      },
      { with: 'す', how: '→ して', eg: '話す → 話して' },
      { with: 'る-verbs', how: '→ て', eg: '食べる → 食べて' },
      {
        with: 'Odd ones',
        how: '行く → 行って, する → して, 来る → 来て (きて)',
      },
      {
        with: I,
        how: 'い → くて',
        eg: '暑い → 暑くて, いい → よくて',
        block: 'i-te',
      },
      { with: `${NA}, ${N}`, how: '→ で', eg: '静かで, 雨で', block: 'na-de' },
    ],
    examples: [
      {
        ja: '窓[まど]を開[あ]けて、外[そと]を見[み]ました。',
        en: 'I opened the window and looked outside.',
      },
    ],
    keys: ['て', 'てform', 'て形'],
  },
  {
    id: 'v-ta',
    family: 'verbs',
    pattern: 'た-form',
    level: 'N5',
    meaning: 'the plain past: did',
    gist: 'Made like the て-form with た for て and だ for で.',
    forms: [
      {
        with: 'う つ る (う-verbs)',
        how: '→ った',
        eg: '買った, 待った',
        block: 'v-te',
      },
      { with: 'む ぶ ぬ', how: '→ んだ', eg: '読んだ, 遊んだ' },
      { with: 'く / ぐ', how: '→ いた / いだ', eg: '書いた, 泳いだ' },
      { with: 'す', how: '→ した', eg: '話した' },
      { with: 'る-verbs', how: '→ た', eg: '食べた' },
      { with: 'Odd ones', how: '行った, した, 来た (きた)' },
    ],
    examples: [
      {
        ja: '昨日[きのう]、映画[えいが]を見[み]た。',
        en: 'I saw a film yesterday. (casual)',
      },
    ],
    keys: ['た', 'た形', 'past'],
  },
  {
    id: 'v-nai',
    family: 'verbs',
    pattern: 'ない-form',
    level: 'N5',
    meaning: 'the plain negative: don’t; なかった: didn’t',
    gist: 'Its ない changes like an い-adjective: なかった, なくて, なければ.',
    forms: [
      {
        with: 'る-verbs',
        how: 'drop る, add ない',
        eg: '食べる → 食べない',
        block: 'v-groups',
      },
      {
        with: 'う-verbs',
        how: 'u → a, add ない (う → わ)',
        eg: '書く → 書かない, 買う → 買わない',
        block: 'v-groups',
      },
      {
        with: 'Irregular',
        how: 'する → しない, 来る → 来ない (こない), ある → ない',
      },
      {
        with: 'Past',
        how: 'ない → なかった',
        eg: '書かなかった',
        block: 'i-plain',
      },
    ],
    examples: [
      {
        ja: '今日[きょう]は肉[にく]を食[た]べない。',
        en: 'I’m not eating meat today.',
      },
    ],
    keys: ['ない', 'なかった', 'negative', 'ない形'],
  },
  {
    id: 'v-naide',
    family: 'verbs',
    pattern: 'ないで and なくて',
    level: 'N4',
    meaning: 'the two て-forms of ない: without doing; not …, so',
    gist: 'ないで: without doing, please don’t. なくて: not … and so, and the base of なくてもいい.',
    forms: [
      {
        with: 'ないで',
        how: 'ない-form + で',
        eg: '食べないで',
        block: 'v-nai',
      },
      {
        with: 'なくて',
        how: 'ない → なくて',
        eg: '食べなくて',
        block: 'v-nai',
      },
    ],
    examples: [
      {
        ja: '朝[あさ]ご飯[はん]を食[た]べないで、学校[がっこう]に行[い]きました。',
        en: 'I went to school without eating breakfast.',
      },
    ],
    keys: ['ないで', 'なくて'],
  },
  {
    id: 'v-ba',
    family: 'verbs',
    pattern: 'ば-form',
    level: 'N4',
    meaning: 'the conditional form: if (you) do',
    gist: 'Its own form of the verb; ば as a way to say "if" is in If and when.',
    forms: [
      {
        with: 'う-verbs',
        how: 'u → e, add ば',
        eg: '書く → 書けば, 行く → 行けば',
        block: 'v-groups',
      },
      { with: 'る-verbs', how: 'る → れば', eg: '食べる → 食べれば' },
      { with: 'Irregular', how: 'する → すれば, 来る → 来れば (くれば)' },
      {
        with: 'Negative',
        how: 'ない → なければ',
        eg: '書かなければ',
        block: 'v-nai',
      },
    ],
    examples: [
      {
        ja: '急[いそ]げば、間[ま]に合[あ]います。',
        en: 'If you hurry, you’ll make it.',
      },
    ],
    keys: ['ば形', 'えば'],
  },
  {
    id: 'v-vol',
    family: 'verbs',
    pattern: 'Volitional form (う/よう)',
    level: 'N4',
    meaning: 'let’s … (casual), I’ll …',
    gist: 'The plain form of ましょう; with と思う it says what you intend.',
    forms: [
      {
        with: 'う-verbs',
        how: 'u → o, add う',
        eg: '行く → 行こう, 待つ → 待とう',
        block: 'v-groups',
      },
      { with: 'る-verbs', how: 'る → よう', eg: '食べる → 食べよう' },
      { with: 'Irregular', how: 'する → しよう, 来る → 来よう (こよう)' },
    ],
    examples: [{ ja: '一緒[いっしょ]に帰[かえ]ろう。', en: 'Let’s go home together.' }],
    keys: ['よう', 'おう', '意向形', 'volitional'],
  },
  {
    id: 'v-pot',
    family: 'verbs',
    pattern: 'Potential form',
    level: 'N4',
    meaning: 'can do',
    gist: 'A verb of its own (書ける), its object usually with が; a shorter ことができる.',
    forms: [
      {
        with: 'う-verbs',
        how: 'u → e, add る',
        eg: '書く → 書ける, 話す → 話せる',
        block: 'v-groups',
      },
      {
        with: 'る-verbs',
        how: 'る → られる (spoken: れる)',
        eg: '食べる → 食べられる',
      },
      { with: 'Irregular', how: 'する → できる, 来る → 来られる (こられる)' },
    ],
    examples: [
      {
        ja: '私[わたし]は漢字[かんじ]が少[すこ]し書[か]ける。',
        en: 'I can write a few kanji.',
      },
    ],
    compare: [
      {
        id: 'koto-ga-dekiru',
        note: 'ことができる says the same, a little more formally.',
      },
      {
        id: 'v-pass',
        note: 'for る-verbs the two look the same (食べられる): the sentence tells them apart.',
      },
    ],
    keys: ['可能形', 'potential', 'られる'],
  },
  {
    id: 'v-pass',
    family: 'verbs',
    pattern: 'Passive form',
    level: 'N4',
    meaning: 'is done (to someone), by に',
    gist: 'The one it happens to is the subject; the doer takes に. Often said of something unwelcome.',
    forms: [
      {
        with: 'う-verbs',
        how: 'u → a, add れる (う → わ)',
        eg: '書く → 書かれる, 言う → 言われる',
        block: 'v-groups',
      },
      { with: 'る-verbs', how: 'る → られる', eg: '食べる → 食べられる' },
      { with: 'Irregular', how: 'する → される, 来る → 来られる (こられる)' },
    ],
    examples: [
      {
        ja: '先生[せんせい]に名前[なまえ]を呼[よ]ばれました。',
        en: 'My name was called by the teacher.',
      },
      {
        ja: '雨[あめ]に降[ふ]られて、服[ふく]が濡[ぬ]れた。',
        en: 'I got caught in the rain and my clothes got wet.',
      },
    ],
    keys: ['受身形', 'passive', 'れる'],
  },
  {
    id: 'v-caus',
    family: 'verbs',
    pattern: 'Causative form',
    level: 'N4',
    meaning: 'make or let someone do',
    gist: 'The one who makes it happen is the subject; the one who does it takes に (or を).',
    forms: [
      {
        with: 'う-verbs',
        how: 'u → a, add せる (う → わ)',
        eg: '書く → 書かせる, 言う → 言わせる',
        block: 'v-groups',
      },
      { with: 'る-verbs', how: 'る → させる', eg: '食べる → 食べさせる' },
      { with: 'Irregular', how: 'する → させる, 来る → 来させる (こさせる)' },
    ],
    examples: [
      {
        ja: '母[はは]は弟[おとうと]に野菜[やさい]を食[た]べさせました。',
        en: 'My mother made my little brother eat his vegetables.',
      },
    ],
    keys: ['使役形', 'causative', 'させる'],
  },
  {
    id: 'v-caus-pass',
    family: 'verbs',
    pattern: 'Causative-passive form',
    level: 'N4',
    meaning: 'be made to do',
    gist: 'Causative + passive: you had to, because someone made you.',
    forms: [
      {
        with: 'う-verbs',
        how: 'u → a, add される (す-verbs: させられる)',
        eg: '書く → 書かされる, 話す → 話させられる',
        block: 'v-caus',
      },
      {
        with: 'る-verbs',
        how: 'る → させられる',
        eg: '食べる → 食べさせられる',
        block: 'v-pass',
      },
      {
        with: 'Irregular',
        how: 'する → させられる, 来る → 来させられる (こさせられる)',
      },
    ],
    examples: [
      {
        ja: '子供[こども]の時[とき]、毎日[まいにち]ピアノを練習[れんしゅう]させられた。',
        en: 'As a child I was made to practise the piano every day.',
      },
    ],
    keys: ['使役受身', 'させられる', 'される'],
  },
  {
    id: 'v-imp',
    family: 'verbs',
    pattern: 'Command form and な',
    level: 'N4',
    meaning: 'do it! and don’t!',
    gist: 'Blunt: on signs, in sport, in manga. Dictionary form + な forbids.',
    forms: [
      {
        with: 'う-verbs',
        how: 'u → e',
        eg: '行く → 行け, 止まる → 止まれ',
        block: 'v-groups',
      },
      { with: 'る-verbs', how: 'る → ろ', eg: '食べる → 食べろ' },
      { with: 'Irregular', how: 'する → しろ, 来る → 来い (こい)' },
      {
        with: 'Don’t',
        how: 'dictionary form + な',
        eg: '行くな',
        block: 'v-dict',
      },
    ],
    examples: [{ ja: '危[あぶ]ない！止[と]まれ！', en: 'Look out! Stop!' }],
    keys: ['命令形', 'command', 'imperative'],
  },

  // ── い-adjective forms ─────────────────────────────────────
  {
    id: 'i-plain',
    family: 'i-adj',
    pattern: 'い, くない, かった, くなかった',
    level: 'N5',
    meaning: 'an い-adjective’s plain forms: is, isn’t, was, wasn’t',
    gist: 'As it is for “is”; the い changes for the rest. Add です to be polite. いい changes as よい.',
    forms: [
      { with: 'Is', how: 'as it is', eg: '高い, いい' },
      {
        with: 'Negative',
        how: 'い → くない',
        eg: '高い → 高くない, いい → よくない',
      },
      { with: 'Past', how: 'い → かった', eg: '高かった, いい → よかった' },
      { with: 'Past negative', how: 'い → くなかった', eg: '高くなかった' },
      {
        with: 'Polite',
        how: '+ です',
        eg: '高くないです, 高かったです',
        block: 'polite',
      },
    ],
    examples: [
      {
        ja: '昨日[きのう]は寒[さむ]くなかった。',
        en: 'It wasn’t cold yesterday.',
      },
    ],
    keys: ['くない', 'かった', 'くなかった'],
  },
  {
    id: 'i-te',
    family: 'i-adj',
    pattern: 'くて',
    level: 'N5',
    meaning: 'an い-adjective’s て-form: … and …',
    gist: 'Joins it to what follows; the base of くてもいい and a cause (暑くて眠れない).',
    forms: [{ with: I, how: 'い → くて', eg: '安い → 安くて, いい → よくて' }],
    examples: [
      {
        ja: 'この店[みせ]は安[やす]くて、おいしいです。',
        en: 'This place is cheap and good.',
      },
    ],
    keys: ['くて'],
  },
  {
    id: 'i-ku',
    family: 'i-adj',
    pattern: 'く (adverb)',
    level: 'N5',
    meaning: 'an い-adjective as an adverb: …ly',
    gist: 'Before a verb, and before なる and する.',
    forms: [{ with: I, how: 'い → く', eg: '早い → 早く, いい → よく' }],
    examples: [
      {
        ja: '毎朝[まいあさ]早[はや]く起[お]きます。',
        en: 'I get up early every morning.',
      },
    ],
    keys: ['く'],
  },
  {
    id: 'i-kereba',
    family: 'i-adj',
    pattern: 'ければ',
    level: 'N4',
    meaning: 'an い-adjective’s ば-form: if it’s …',
    gist: 'The い-adjective side of the ば conditional.',
    forms: [{ with: I, how: 'い → ければ', eg: '安い → 安ければ, いい → よければ' }],
    examples: [
      {
        ja: '安[やす]ければ、買[か]います。',
        en: 'If it’s cheap, I’ll buy it.',
      },
    ],
    keys: ['ければ'],
  },

  // ── な-adjective forms ─────────────────────────────────────
  {
    id: 'na-plain',
    family: 'na-adj',
    pattern: 'だ, じゃない, だった, じゃなかった',
    level: 'N5',
    meaning: 'a な-adjective’s or a noun’s plain forms: is, isn’t, was, wasn’t',
    gist: 'The same for nouns: 学生だ, 学生じゃなかった. じゃ is では in writing; です, じゃありません, でした are polite.',
    forms: [
      { with: 'Is', how: '+ だ', eg: '静かだ, 学生だ' },
      { with: 'Isn’t', how: '+ じゃない (ではない)', eg: '静かじゃない' },
      {
        with: 'Was / wasn’t',
        how: '+ だった / じゃなかった',
        eg: '静かだった, 静かじゃなかった',
      },
      {
        with: 'Polite',
        how: 'です, じゃありません, でした',
        eg: '静かです',
        block: 'polite',
      },
    ],
    examples: [
      {
        ja: 'あの町[まち]は静[しず]かじゃなかった。',
        en: 'That town wasn’t quiet.',
      },
      { ja: '兄[あに]は去年[きょねん]まで学生[がくせい]だった。', en: 'My brother was a student until last year.' },
    ],
    also: ['nouns'],
    keys: ['じゃない', 'ではない', 'だった', 'じゃなかった', 'だ', 'です', 'Noun + だ'],
  },
  {
    id: 'na-noun',
    family: 'na-adj',
    pattern: 'な before a noun',
    level: 'N5',
    meaning: 'a な-adjective describing a noun',
    gist: 'The な that gives these adjectives their name: 静かな町.',
    forms: [{ with: NA, how: '+ な + noun', eg: '静かな町, 好きな食べ物' }],
    examples: [
      {
        ja: '静[しず]かな部屋[へや]で勉強[べんきょう]したいです。',
        en: 'I want to study in a quiet room.',
      },
    ],
    keys: ['な'],
  },
  {
    id: 'na-de',
    family: 'na-adj',
    pattern: 'で (て-form of だ)',
    level: 'N5',
    meaning: 'the て-form of だ: … and …',
    gist: 'Joins a な-adjective or a noun to what follows; a cause too (病気で休んだ).',
    forms: [
      { with: NA, how: '+ で', eg: '静かで, きれいで' },
      { with: N, how: '+ で', eg: '学生で, 雨で' },
    ],
    examples: [
      {
        ja: 'この公園[こうえん]は静[しず]かで、きれいです。',
        en: 'This park is quiet and pretty.',
      },
      {
        ja: '姉[あね]は医者[いしゃ]で、兄[あに]は先生[せんせい]です。',
        en: 'My sister is a doctor and my brother is a teacher.',
      },
    ],
    also: ['nouns'],
    keys: ['で'],
  },
  {
    id: 'na-ni',
    family: 'na-adj',
    pattern: 'に (adverb)',
    level: 'N5',
    meaning: 'a な-adjective as an adverb: …ly',
    gist: 'Before a verb, and before なる and する.',
    forms: [{ with: NA, how: '+ に', eg: '静かに, きれいに' }],
    examples: [
      {
        ja: '図書館[としょかん]では静[しず]かに話[はな]してください。',
        en: 'Please talk quietly in the library.',
      },
    ],
  },
  {
    id: 'na-link',
    family: 'na-adj',
    pattern: 'な before ので, のに, んです',
    level: 'N4',
    meaning: 'the な a な-adjective or a noun takes before の',
    gist: 'Where a verb would be plain, these take な: 雨なので, 静かなのに, 休みなんです.',
    forms: [
      { with: NA, how: '+ な + ので / のに / んです', eg: '静かなので' },
      {
        with: N,
        how: '+ な + ので / のに / んです',
        eg: '雨なので, 休みなんです',
      },
    ],
    examples: [
      {
        ja: '明日[あした]は休[やす]みなので、ゆっくり寝[ね]ます。',
        en: 'Tomorrow is my day off, so I’ll sleep in.',
      },
    ],
    also: ['nouns'],
    keys: ['なので', 'なのに', 'なんです'],
  },

  // ── Noun forms (だ and its forms are the な-adjective's: na-plain) ──
  {
    id: 'aru-iru',
    family: 'nouns',
    pattern: 'ある and いる',
    level: 'N5',
    meaning: 'there is; (it) is (somewhere)',
    gist: 'ある for things and plants, いる for people and animals; the place takes に.',
    forms: [
      {
        with: 'Things',
        how: 'place + に + N + が + ある',
        eg: '机の上に本がある',
        block: 'p-ni',
      },
      {
        with: 'People, animals',
        how: 'place + に + N + が + いる',
        eg: '庭に猫がいる',
      },
      { with: 'Negative', how: 'ある → ない, いる → いない' },
    ],
    examples: [
      {
        ja: '公園[こうえん]に子供[こども]がたくさんいます。',
        en: 'There are lots of children in the park.',
      },
    ],
    keys: ['ある', 'いる', 'あります', 'います'],
  },
  {
    id: 'kosoado',
    family: 'nouns',
    pattern: 'こ・そ・あ・ど',
    level: 'N5',
    meaning: 'this, that, that over there, which',
    gist: 'こ near me, そ near you, あ away from both of us, ど the question.',
    forms: [
      { with: 'Things', how: 'これ, それ, あれ, どれ', eg: 'これは何ですか' },
      { with: 'Before a noun', how: 'この, その, あの, どの', eg: 'この本' },
      {
        with: 'Places',
        how: 'ここ, そこ, あそこ, どこ',
        eg: 'トイレはどこですか',
      },
      {
        with: 'Ways, directions',
        how: 'こう, そう, ああ, どう; こちら, そちら, あちら, どちら',
      },
    ],
    examples: [{ ja: 'その傘[かさ]は誰[だれ]のですか。', en: 'Whose umbrella is that?' }],
    keys: ['これ', 'それ', 'あれ', 'どれ', 'この', 'その', 'あの', 'どの', 'ここ', 'そこ', 'あそこ', 'どこ'],
  },

  // ── Plain and polite ───────────────────────────────────────
  {
    id: 'polite',
    family: 'plain-polite',
    pattern: 'Plain and polite',
    level: 'N5',
    meaning: 'the two styles of every form',
    gist: 'Polite with people you don’t know well; plain with friends, and inside most patterns.',
    forms: [
      {
        with: V,
        how: '行く ↔ 行きます, 行かない ↔ 行きません',
        block: 'v-masu',
      },
      {
        with: `${V}, past`,
        how: '行った ↔ 行きました, 行かなかった ↔ 行きませんでした',
        block: 'v-ta',
      },
      {
        with: I,
        how: '高い ↔ 高いです, 高くない ↔ 高くないです (高くありません)',
        block: 'i-plain',
      },
      {
        with: `${NA}, ${N}`,
        how: '静かだ ↔ 静かです, じゃない ↔ じゃありません, だった ↔ でした',
        block: 'na-plain',
      },
    ],
    examples: [
      {
        ja: '昨日[きのう]は忙[いそが]しかったです。',
        en: 'I was busy yesterday.',
      },
    ],
    keys: ['丁寧形', 'polite', 'plain', 'です・ます'],
  },
  {
    id: 'rel-clause',
    family: 'plain-polite',
    pattern: 'Plain form + noun',
    level: 'N5',
    meaning: 'a clause describing a noun: the book I bought',
    gist: 'The clause comes before the noun, in the plain form; its が can become の.',
    forms: [
      {
        with: V,
        how: 'plain form + noun',
        eg: '昨日買った本, 私が住んでいる町',
        block: 'v-ta',
      },
      { with: I, how: 'as it is + noun', eg: '高いかばん' },
      { with: NA, how: '+ な + noun', eg: '静かな町', block: 'na-noun' },
      { with: N, how: '+ の + noun', eg: '日本の車', block: 'p-no' },
    ],
    examples: [
      {
        ja: 'これは昨日[きのう]買[か]った本[ほん]です。',
        en: 'This is the book I bought yesterday.',
      },
    ],
    keys: ['relative clause', '連体修飾'],
  },

  // ── Particles ──────────────────────────────────────────────
  {
    id: 'p-wa-ga',
    family: 'particles',
    pattern: 'は and が',
    level: 'N5',
    meaning: 'は: as for (the topic); が: the subject',
    gist: 'は sets the topic or a contrast; が marks who or what, new information, and the object of 好き, 分かる, ある.',
    forms: [
      { with: 'は', how: 'noun + は (read わ)', eg: '私は学生です' },
      { with: 'が', how: 'noun + が', eg: '猫がいます, 日本語が分かる' },
    ],
    examples: [{ ja: '私[わたし]は猫[ねこ]が好[す]きです。', en: 'I like cats.' }],
    keys: ['は', 'が'],
  },
  {
    id: 'p-wo',
    family: 'particles',
    pattern: 'を',
    level: 'N5',
    meaning: 'the object: what you eat, read, open',
    gist: 'Also the place you move through or leave: 公園を歩く, 家を出る.',
    forms: [{ with: N, how: '+ を', eg: '本を読む, 道を渡る' }],
    examples: [
      {
        ja: '毎晩[まいばん]本[ほん]を読[よ]みます。',
        en: 'I read a book every evening.',
      },
    ],
  },
  {
    id: 'p-ni',
    family: 'particles',
    pattern: 'に',
    level: 'N5',
    meaning: 'at (a time), in (where it is), to (where you go, whom you give to)',
    gist: 'A point: of time, of existence, of arrival. Where you do something takes で instead.',
    forms: [
      {
        with: N,
        how: '+ に',
        eg: '七時に, 部屋にいる, 駅に着く, 友達にあげる',
      },
    ],
    examples: [
      {
        ja: '七時[しちじ]に駅[えき]に着[つ]きました。',
        en: 'I arrived at the station at seven.',
      },
    ],
    compare: [
      {
        id: 'p-de',
        note: 'に: where something is or arrives; で: where an action happens.',
      },
    ],
  },
  {
    id: 'p-de',
    family: 'particles',
    pattern: 'で',
    level: 'N5',
    meaning: 'at (where you do it), by (means), with',
    gist: 'The place of an action, or the tool or way: バスで, 日本語で.',
    forms: [{ with: N, how: '+ で', eg: '図書館で読む, バスで行く, 箸で食べる' }],
    examples: [
      {
        ja: '図書館[としょかん]で本[ほん]を読[よ]みます。',
        en: 'I read in the library.',
      },
    ],
  },
  {
    id: 'p-e',
    family: 'particles',
    pattern: 'へ',
    level: 'N5',
    meaning: 'towards: the direction you go',
    gist: 'Read え. Close to に for where you go; へ looks at the way there.',
    forms: [{ with: N, how: '+ へ', eg: '京都へ行く' }],
    examples: [
      {
        ja: '来週[らいしゅう]、京都[きょうと]へ行[い]きます。',
        en: 'I’m going to Kyoto next week.',
      },
    ],
    compare: [{ id: 'p-ni', note: 'に: the point you reach; へ: the direction.' }],
  },
  {
    id: 'p-to',
    family: 'particles',
    pattern: 'と (with, and)',
    level: 'N5',
    meaning: 'with (someone); and (a whole list)',
    gist: 'A と B is the whole list; A や B is some of it.',
    forms: [{ with: N, how: '+ と', eg: '友達と行く, パンと牛乳' }],
    examples: [
      {
        ja: '友達[ともだち]と映画[えいが]を見[み]ました。',
        en: 'I saw a film with a friend.',
      },
    ],
    compare: [
      { id: 'ya', note: 'と names everything; や names some of it.' },
      { id: 'to-omou', note: 'after a sentence, と quotes (と思う, と言う).' },
    ],
  },
  {
    id: 'p-mo',
    family: 'particles',
    pattern: 'も',
    level: 'N5',
    meaning: 'too, also; with a negative, not … either',
    gist: 'Takes the place of は, が or を; after a question word with a negative: 何も, 誰も.',
    forms: [{ with: N, how: '+ も', eg: '私も, 何も食べない' }],
    examples: [{ ja: '私[わたし]も行[い]きます。', en: 'I’m going too.' }],
  },
  {
    id: 'q-ka-mo',
    family: 'particles',
    pattern: '何か, 何も, 何でも',
    level: 'N5',
    meaning: 'something, nothing, anything (and so on for who, where, when)',
    gist: 'A question word + か: some; + も with a negative: none; + でも: any at all.',
    forms: [
      {
        with: 'か',
        how: 'question word + か',
        eg: '何か, 誰か, どこか, いつか',
      },
      {
        with: 'も + negative',
        how: 'question word + も',
        eg: '何も, 誰も, どこにも',
      },
      {
        with: 'でも',
        how: 'question word + でも',
        eg: '何でも, 誰でも, いつでも',
      },
    ],
    examples: [
      {
        ja: '冷蔵庫[れいぞうこ]に何[なに]もありません。',
        en: 'There’s nothing in the fridge.',
      },
    ],
    keys: ['何か', '何も', '何でも', '誰か', '誰も', 'いつでも', 'どこか'],
  },
  {
    id: 'p-no',
    family: 'particles',
    pattern: 'の (noun の noun)',
    level: 'N5',
    meaning: 'of, ’s: joins two nouns',
    gist: 'The first noun describes the second: 私の本, 日本語の先生.',
    forms: [{ with: N, how: '+ の + noun', eg: '私の傘, 日本の車' }],
    examples: [{ ja: 'これは私[わたし]の傘[かさ]です。', en: 'This is my umbrella.' }],
    keys: ['の'],
  },
  {
    id: 'p-ka',
    family: 'particles',
    pattern: 'か',
    level: 'N5',
    meaning: 'a question; A か B: A or B',
    gist: 'At the end it asks; between nouns it gives a choice.',
    forms: [
      { with: 'Question', how: 'sentence + か', eg: '行きますか' },
      { with: 'Or', how: 'noun + か + noun', eg: '明日か明後日' },
    ],
    examples: [
      {
        ja: '明日[あした]か明後日[あさって]に行[い]きます。',
        en: 'I’ll go tomorrow or the day after.',
      },
    ],
    keys: ['か'],
  },
  {
    id: 'p-kara-made',
    family: 'particles',
    pattern: 'から and まで',
    level: 'N5',
    meaning: 'from, until; までに: by',
    gist: 'まで is until (the whole time); までに is by (at some point before).',
    forms: [
      {
        with: N,
        how: '+ から, + まで, + までに',
        eg: '九時から五時まで, 金曜日までに',
      },
    ],
    examples: [
      {
        ja: '九時[くじ]から五時[ごじ]まで働[はたら]きます。',
        en: 'I work from nine to five.',
      },
    ],
    compare: [
      {
        id: 'kara',
        note: 'after a noun, から is "from"; after a sentence, it is "because".',
      },
    ],
    keys: ['まで', 'までに'],
  },
  {
    id: 'p-dake-shika',
    family: 'particles',
    pattern: 'だけ and しか',
    level: 'N5',
    meaning: 'only; しか + negative: nothing but',
    gist: 'だけ is neutral; しか … ない stresses how little.',
    forms: [
      { with: 'だけ', how: 'noun + だけ', eg: '一つだけ' },
      { with: 'しか', how: 'noun + しか + negative', eg: '百円しかない' },
    ],
    examples: [
      {
        ja: '財布[さいふ]に百円[ひゃくえん]しかありません。',
        en: 'I only have a hundred yen in my wallet.',
      },
    ],
    keys: ['だけ', 'しか'],
  },
  {
    id: 'p-ne-yo',
    family: 'particles',
    pattern: 'ね and よ',
    level: 'N5',
    meaning: 'ね: isn’t it (we agree); よ: I’m telling you',
    gist: 'ね looks for agreement; よ gives news the listener doesn’t have.',
    forms: [{ with: 'Sentence end', how: '+ ね, + よ, + よね' }],
    examples: [
      { ja: 'いい天気[てんき]ですね。', en: 'Lovely weather, isn’t it?' },
      {
        ja: 'この店[みせ]、安[やす]いよ。',
        en: 'This shop is cheap, you know.',
      },
    ],
    keys: ['ね', 'よ', 'よね'],
  },

  // ── Time and order ─────────────────────────────────────────
  {
    id: 'te-seq',
    family: 'time',
    pattern: '～て (and then)',
    level: 'N5',
    meaning: 'does A, then B',
    gist: 'Actions in the order they happen; the last verb gives the tense.',
    forms: [{ with: V, how: 'て-form + next', eg: '起きて、食べる', block: 'v-te' }],
    examples: [
      {
        ja: '朝[あさ]起[お]きて、シャワーを浴[あ]びます。',
        en: 'I get up in the morning and take a shower.',
      },
    ],
    keys: ['て'],
  },
  {
    id: 'te-kara',
    family: 'time',
    pattern: '～てから',
    level: 'N5',
    meaning: 'after doing …; since …',
    gist: 'After A, then B, with the order stressed; also "since" (来てから三年).',
    forms: [
      {
        with: V,
        how: 'て-form + から',
        eg: '食べる → 食べてから',
        block: 'v-te',
      },
    ],
    examples: [
      {
        ja: '宿題[しゅくだい]をしてから、テレビを見[み]ます。',
        en: 'I’ll watch TV after I do my homework.',
      },
      {
        ja: '日本[にほん]に来[き]てから、三年[さんねん]になります。',
        en: 'It’s been three years since I came to Japan.',
      },
    ],
    compare: [
      {
        id: 'ato-de',
        note: '後で takes the た-form (食べた後で) and stresses the order less.',
      },
    ],
  },
  {
    id: 'mae-ni',
    family: 'time',
    pattern: '～前に',
    level: 'N5',
    meaning: 'before …',
    gist: 'Always the dictionary form, even about the past: 寝る前に.',
    forms: [
      {
        with: V,
        how: 'dictionary form + 前に',
        eg: '寝る前に',
        block: 'v-dict',
      },
      { with: N, how: '+ の + 前に', eg: '食事の前に', block: 'p-no' },
    ],
    examples: [
      {
        ja: '寝[ね]る前[まえ]に、歯[は]を磨[みが]きます。',
        en: 'I brush my teeth before I go to bed.',
      },
    ],
    keys: ['前に', 'まえに'],
  },
  {
    id: 'ato-de',
    family: 'time',
    pattern: '～後で',
    level: 'N5',
    meaning: 'after …',
    gist: 'Always the た-form, even about the future: 食べた後で.',
    forms: [
      { with: V, how: 'た-form + 後で', eg: '食べた後で', block: 'v-ta' },
      { with: N, how: '+ の + 後で', eg: '授業の後で', block: 'p-no' },
    ],
    examples: [
      {
        ja: '授業[じゅぎょう]の後[あと]で、図書館[としょかん]に行[い]きます。',
        en: 'I’ll go to the library after class.',
      },
    ],
    compare: [
      {
        id: 'te-kara',
        note: 'てから takes the て-form and stresses that B comes only after A.',
      },
    ],
    keys: ['後で', 'あとで', 'の後', 'た後'],
  },
  {
    id: 'nagara',
    family: 'time',
    pattern: '～ながら',
    level: 'N4',
    meaning: 'while doing …',
    gist: 'One person doing two things at once; the main action comes last.',
    forms: [
      {
        with: V,
        how: 'stem + ながら',
        eg: '聞く → 聞きながら',
        block: 'v-masu',
      },
    ],
    examples: [
      {
        ja: '音楽[おんがく]を聞[き]きながら、勉強[べんきょう]します。',
        en: 'I study while listening to music.',
      },
    ],
    compare: [
      {
        id: 'aida',
        note: '間 can be two people (母が寝ている間に私が…); ながら is one.',
      },
    ],
  },
  {
    id: 'toki',
    family: 'time',
    pattern: '～時',
    level: 'N4',
    meaning: 'when …, at the time …',
    gist: 'The verb’s tense says which came first: 行く時 (on the way), 行った時 (once there).',
    forms: [
      {
        with: V,
        how: 'plain form + 時',
        eg: '行く時, 行った時',
        block: 'v-dict',
      },
      { with: I, how: '+ 時', eg: '寒い時', block: 'i-plain' },
      { with: NA, how: '+ な + 時', eg: '暇な時', block: 'na-noun' },
      { with: N, how: '+ の + 時', eg: '子供の時', block: 'p-no' },
    ],
    examples: [
      {
        ja: '子供[こども]の時[とき]、よく川[かわ]で泳[およ]ぎました。',
        en: 'When I was a child, I often swam in the river.',
      },
    ],
    compare: [
      {
        id: 'tara',
        note: 'たら is "once …, then"; 時 is just "at the time when".',
      },
    ],
    keys: ['時', 'とき'],
  },
  {
    id: 'aida',
    family: 'time',
    pattern: '～間 / ～間に',
    level: 'N4',
    meaning: 'while (the whole time); 間に: while (at some point in it)',
    gist: '間 fills the whole time; 間に is something done once inside it.',
    forms: [
      { with: V, how: 'ている + 間(に)', eg: '寝ている間に', block: 'te-iru' },
      { with: N, how: '+ の + 間(に)', eg: '夏休みの間', block: 'p-no' },
    ],
    examples: [
      {
        ja: '母[はは]が寝[ね]ている間[あいだ]に、掃除[そうじ]をしました。',
        en: 'I cleaned while my mother was asleep.',
      },
    ],
    keys: ['間', '間に', 'あいだ', 'あいだに'],
  },

  // ── Reasons ────────────────────────────────────────────────
  {
    id: 'kara',
    family: 'reasons',
    pattern: '～から',
    level: 'N5',
    meaning: 'because …, so …',
    gist: 'Your own reason, said plainly; fine before a request or an order.',
    forms: [
      {
        with: V,
        how: 'plain or polite form + から',
        eg: '行くから, 行きますから',
        block: 'polite',
      },
      { with: I, how: '+ から', eg: '暑いから', block: 'i-plain' },
      {
        with: `${NA}, ${N}`,
        how: '+ だ + から',
        eg: '静かだから, 雨だから',
        block: 'na-plain',
      },
    ],
    examples: [
      {
        ja: '雨[あめ]が降[ふ]っているから、タクシーで帰[かえ]ろう。',
        en: 'It’s raining, so let’s take a taxi home.',
      },
    ],
    compare: [
      {
        id: 'node',
        note: 'with nouns and な-adjectives から takes だ (雨だから), ので takes な (雨なので).',
      },
    ],
    keys: ['からだ', 'だから', 'からです'],
  },
  {
    id: 'node',
    family: 'reasons',
    pattern: '～ので',
    level: 'N5',
    meaning: 'because …, so … (softer than から)',
    gist: 'Sounds objective and soft; good for polite excuses and requests.',
    forms: [
      {
        with: V,
        how: 'plain form + ので',
        eg: '行くので, 行ったので',
        block: 'v-dict',
      },
      { with: I, how: '+ ので', eg: '痛いので', block: 'i-plain' },
      { with: NA, how: '+ な + ので', eg: '静かなので', block: 'na-link' },
      { with: N, how: '+ な + ので', eg: '雨なので', block: 'na-link' },
    ],
    examples: [
      {
        ja: '雨[あめ]なので、電車[でんしゃ]が遅[おく]れています。',
        en: 'The train is late because of the rain.',
      },
      {
        ja: '頭[あたま]が痛[いた]いので、早[はや]く帰[かえ]ります。',
        en: 'I have a headache, so I’m going home early.',
      },
    ],
    keys: ['なので'],
  },
  {
    id: 'te-reason',
    family: 'reasons',
    pattern: '～て (because)',
    level: 'N4',
    meaning: '…, and so …',
    gist: 'A cause, then a result you didn’t choose (a feeling, can’t); no request or plan after it.',
    forms: [
      { with: V, how: 'て-form', eg: '風邪をひいて', block: 'v-te' },
      { with: I, how: 'くて', eg: '暑くて', block: 'i-te' },
      {
        with: `${NA}, ${N}`,
        how: '+ で',
        eg: '心配で, 病気で',
        block: 'na-de',
      },
    ],
    examples: [
      {
        ja: '風邪[かぜ]をひいて、学校[がっこう]を休[やす]みました。',
        en: 'I caught a cold and stayed home from school.',
      },
    ],
    compare: [
      {
        id: 'te-seq',
        note: 'the same form: "and then" when the two just follow each other, "so" when the first causes the second.',
      },
    ],
    keys: ['くて', 'で (because)'],
  },
  {
    id: 'tame-reason',
    family: 'reasons',
    pattern: '～ため (because)',
    level: 'N4',
    meaning: 'due to …',
    gist: 'Formal, as in news and notices: 大雪のため; no request after it.',
    forms: [
      {
        with: V,
        how: 'plain form + ため',
        eg: '事故があったため',
        block: 'v-ta',
      },
      { with: N, how: '+ の + ため', eg: '大雪のため', block: 'p-no' },
    ],
    examples: [
      {
        ja: '大雪[おおゆき]のため、電車[でんしゃ]が止[と]まりました。',
        en: 'The trains stopped because of the heavy snow.',
      },
    ],
    compare: [
      {
        id: 'tameni',
        note: 'the same ため is "in order to" when what comes after is something you do on purpose.',
      },
    ],
    keys: ['ため', 'のため'],
  },
  {
    id: 'shi',
    family: 'reasons',
    pattern: '～し',
    level: 'N4',
    meaning: '… and also …, (so)',
    gist: 'Stacks up reasons: one or two given, more implied.',
    forms: [
      {
        with: `${V}, ${I}`,
        how: 'plain form + し',
        eg: '近いし, 安いし',
        block: 'polite',
      },
      {
        with: `${NA}, ${N}`,
        how: '+ だ + し',
        eg: '静かだし',
        block: 'na-plain',
      },
    ],
    examples: [
      {
        ja: 'この部屋[へや]は広[ひろ]いし、駅[えき]にも近[ちか]い。',
        en: 'This flat is roomy, and it’s close to the station too.',
      },
    ],
    also: ['listing'],
    compare: [{ id: 'kara', note: 'から gives the one reason; し stacks several.' }],
  },
  {
    id: 'n-desu',
    family: 'reasons',
    pattern: '～んです',
    level: 'N4',
    meaning: 'it’s that …: explaining, or asking for the story',
    gist: 'Gives or asks for the background: どうしたんですか。 頭が痛いんです。',
    forms: [
      {
        with: `${V}, ${I}`,
        how: 'plain form + んです (のです)',
        eg: '行くんです, 痛いんです',
        block: 'v-dict',
      },
      {
        with: `${NA}, ${N}`,
        how: '+ な + んです',
        eg: '好きなんです, 休みなんです',
        block: 'na-link',
      },
    ],
    examples: [
      {
        ja: 'どうしたんですか。— 頭[あたま]が痛[いた]いんです。',
        en: 'What’s wrong? — I have a headache.',
      },
    ],
    keys: ['んです', 'のです', 'んだ', 'のだ'],
    compare: [{ id: 'kara', note: 'から states a reason; んです gives the background, softly.' }],
  },

  // ── Purpose ────────────────────────────────────────────────
  {
    id: 'tameni',
    family: 'purpose',
    pattern: '～ために',
    level: 'N4',
    meaning: 'in order to …, for …',
    gist: 'A goal you act for yourself, with a verb you control.',
    forms: [
      {
        with: V,
        how: 'dictionary form + ために',
        eg: '働くために',
        block: 'v-dict',
      },
      { with: N, how: '+ の + ために', eg: '家族のために', block: 'p-no' },
    ],
    examples: [
      {
        ja: '日本[にほん]で働[はたら]くために、日本語[にほんご]を勉強[べんきょう]しています。',
        en: 'I’m studying Japanese in order to work in Japan.',
      },
    ],
    compare: [
      {
        id: 'youni',
        note: 'ように is for what you can’t just do (忘れない, 読める); ために for what you can. For a negative goal, ないように is more natural.',
      },
    ],
    keys: ['ためには', 'ないために', 'のために'],
  },
  {
    id: 'youni',
    family: 'purpose',
    pattern: '～ように',
    level: 'N4',
    meaning: 'so that …',
    gist: 'With a result you hope for but don’t control: can, not forget, become.',
    forms: [
      {
        with: V,
        how: 'dictionary or ない-form + ように',
        eg: '聞こえるように, 忘れないように',
        block: 'v-nai',
      },
      {
        with: V,
        how: 'potential + ように',
        eg: '読めるように',
        block: 'v-pot',
      },
    ],
    examples: [
      {
        ja: '忘[わす]れないように、メモを書[か]きます。',
        en: 'I’ll write a note so I don’t forget.',
      },
    ],
    keys: ['ないように'],
  },
  {
    id: 'ni-iku',
    family: 'purpose',
    pattern: '～に行く',
    level: 'N5',
    meaning: 'go (come, go back) to do …',
    gist: 'Only with a verb of moving: 行く, 来る, 帰る.',
    forms: [
      { with: V, how: 'stem + に + 行く', eg: '買いに行く', block: 'v-masu' },
      { with: N, how: 'an action noun + に + 行く', eg: '買い物に行く' },
    ],
    examples: [
      {
        ja: 'デパートへ靴[くつ]を買[か]いに行[い]きます。',
        en: 'I’m going to the department store to buy shoes.',
      },
    ],
    keys: ['に行く', 'に来る', 'に帰る'],
  },
  {
    id: 'noni-use',
    family: 'purpose',
    pattern: '～のに使う',
    level: 'N4',
    meaning: 'for …ing, used for …',
    gist: 'The purpose something serves: 切るのに使う, 行くのに便利.',
    forms: [
      {
        with: V,
        how: 'dictionary form + のに',
        eg: '切るのに使う',
        block: 'v-dict',
      },
    ],
    examples: [
      {
        ja: 'この包丁[ほうちょう]は野菜[やさい]を切[き]るのに使[つか]います。',
        en: 'I use this knife for cutting vegetables.',
      },
    ],
    compare: [
      {
        id: 'noni',
        note: 'the same のに after a whole sentence is "although".',
      },
    ],
    keys: ['のに便利'],
  },

  // ── If and when ────────────────────────────────────────────
  {
    id: 'tara',
    family: 'conditions',
    pattern: '～たら',
    level: 'N4',
    meaning: 'if …; when (once) …',
    gist: 'The widest: once A has happened, then B; a request or a plan can follow.',
    forms: [
      { with: V, how: 'た-form + ら', eg: '着いたら', block: 'v-ta' },
      { with: I, how: 'かった + ら', eg: '安かったら', block: 'i-plain' },
      {
        with: `${NA}, ${N}`,
        how: 'だった + ら',
        eg: '暇だったら, 雨だったら',
        block: 'na-plain',
      },
      {
        with: 'Negative',
        how: 'ない → なかったら',
        eg: '来なかったら',
        block: 'v-nai',
      },
    ],
    examples: [
      {
        ja: '駅[えき]に着[つ]いたら、電話[でんわ]してください。',
        en: 'Please call me when you get to the station.',
      },
    ],
    compare: [
      {
        id: 'to-cond',
        note: 'と is for what always follows; たら also takes requests and plans.',
      },
    ],
    keys: ['たら', 'だったら', 'かったら'],
  },
  {
    id: 'to-cond',
    family: 'conditions',
    pattern: '～と (when, if)',
    level: 'N4',
    meaning: 'whenever …, if …, then (naturally)',
    gist: 'A always brings B: how things work, directions. No request, wish or plan after it.',
    forms: [
      {
        with: V,
        how: 'dictionary or ない-form + と',
        eg: '押すと, 行かないと',
        block: 'v-dict',
      },
      { with: I, how: '+ と', eg: '寒いと', block: 'i-plain' },
      {
        with: `${NA}, ${N}`,
        how: '+ だ + と',
        eg: '静かだと',
        block: 'na-plain',
      },
    ],
    examples: [
      {
        ja: 'このボタンを押[お]すと、お茶[ちゃ]が出[で]ます。',
        en: 'Press this button and tea comes out.',
      },
    ],
    keys: ['と'],
  },
  {
    id: 'ba',
    family: 'conditions',
    pattern: '～ば',
    level: 'N4',
    meaning: 'if …',
    gist: 'A is what B needs, or a general rule. When A is an action, a request or plan after it sounds odd: use たら.',
    forms: [
      { with: V, how: 'ば-form', eg: '飲めば', block: 'v-ba' },
      { with: I, how: 'ければ', eg: '安ければ', block: 'i-kereba' },
      { with: `${NA}, ${N}`, how: '+ なら(ば)', eg: '静かなら', block: 'nara' },
    ],
    examples: [
      {
        ja: '薬[くすり]を飲[の]めば、よくなりますよ。',
        en: 'If you take the medicine, you’ll get better.',
      },
    ],
    keys: ['ば', 'えば', 'ければ'],
    compare: [{ id: 'tara', note: 'たら takes a request or a plan after it; ば mostly a result.' }],
  },
  {
    id: 'nara',
    family: 'conditions',
    pattern: '～なら',
    level: 'N4',
    meaning: 'if (that’s so) …; as for …',
    gist: 'Takes up what someone just said and gives advice on it: 京都に行くなら….',
    forms: [
      {
        with: `${V}, ${I}`,
        how: 'plain form + なら',
        eg: '行くなら',
        block: 'v-dict',
      },
      { with: `${NA}, ${N}`, how: '+ なら', eg: '暇なら, 京都なら' },
    ],
    examples: [
      {
        ja: '京都[きょうと]に行[い]くなら、秋[あき]がいいですよ。',
        en: 'If you’re going to Kyoto, autumn is the time.',
      },
    ],
    keys: ['なら'],
    compare: [{ id: 'tara', note: 'なら takes up what was said and advises; たら is once it has happened.' }],
  },
  {
    id: 'baai',
    family: 'conditions',
    pattern: '～場合は',
    level: 'N4',
    meaning: 'in case of …, if …',
    gist: 'For a situation that may come up, as rules and notices say.',
    forms: [
      {
        with: V,
        how: 'plain form + 場合は',
        eg: '遅れる場合は',
        block: 'v-dict',
      },
      { with: N, how: '+ の + 場合は', eg: '雨の場合は', block: 'p-no' },
    ],
    examples: [
      {
        ja: '雨[あめ]の場合[ばあい]は、試合[しあい]は中止[ちゅうし]です。',
        en: 'If it rains, the match is off.',
      },
    ],
    keys: ['場合', 'ばあい'],
    compare: [{ id: 'tara', note: '場合は is for rules and notices; たら for everyday talk.' }],
  },
  {
    id: 'temo',
    family: 'conditions',
    pattern: '～ても',
    level: 'N4',
    meaning: 'even if …, even though …',
    gist: 'B happens whatever A is: the opposite of a condition.',
    forms: [
      { with: V, how: 'て-form + も', eg: '降っても', block: 'v-te' },
      { with: I, how: 'くても', eg: '高くても', block: 'i-te' },
      {
        with: `${NA}, ${N}`,
        how: 'でも',
        eg: '暇でも, 雨でも',
        block: 'na-de',
      },
    ],
    examples: [
      {
        ja: '雨[あめ]が降[ふ]っても、行[い]きます。',
        en: 'I’ll go even if it rains.',
      },
    ],
    also: ['contrast'],
    keys: ['ても', 'くても'],
    compare: [{ id: 'noni', note: 'ても: whatever happens (even if); のに: it happened, and that’s a shame (although).' }],
  },

  // ── Must, may, mustn't ─────────────────────────────────────
  {
    id: 'temo-ii',
    family: 'rules',
    pattern: '～てもいい',
    level: 'N5',
    meaning: 'may …, it’s all right to …',
    gist: 'Asking or giving permission: ～てもいいですか。',
    forms: [
      { with: V, how: 'て-form + もいい', eg: '撮ってもいい', block: 'v-te' },
      { with: I, how: 'くてもいい', eg: '高くてもいい', block: 'i-te' },
      {
        with: `${NA}, ${N}`,
        how: 'でもいい',
        eg: '明日でもいい',
        block: 'na-de',
      },
    ],
    examples: [
      {
        ja: 'ここで写真[しゃしん]を撮[と]ってもいいですか。',
        en: 'May I take photos here?',
      },
    ],
    compare: [{ id: 'tewa-ikenai', note: 'the "no" answer: ～てはいけません.' }],
    keys: ['ていい', 'てもいいです', 'てもかまわない'],
  },
  {
    id: 'tewa-ikenai',
    family: 'rules',
    pattern: '～てはいけない',
    level: 'N5',
    meaning: 'must not …',
    gist: 'A rule: you’re not allowed. Spoken: ちゃいけない, ちゃだめ.',
    forms: [
      {
        with: V,
        how: 'て-form + はいけない',
        eg: '撮ってはいけない',
        block: 'v-te',
      },
    ],
    examples: [
      {
        ja: '美術館[びじゅつかん]で写真[しゃしん]を撮[と]ってはいけません。',
        en: 'You mustn’t take photos in the museum.',
      },
    ],
    keys: ['てはいけません', 'ちゃいけない', 'てはだめ', 'ちゃだめ'],
  },
  {
    id: 'nakereba',
    family: 'rules',
    pattern: '～なければならない',
    level: 'N4',
    meaning: 'must …, have to …',
    gist: 'Literally "if not, it won’t do". Spoken: なきゃ, なくちゃ.',
    forms: [
      {
        with: V,
        how: 'ない → なければならない (いけない)',
        eg: '出さなければならない',
        block: 'v-ba',
      },
      {
        with: V,
        how: 'ない → なくてはいけない',
        eg: '出さなくてはいけない',
        block: 'v-naide',
      },
      {
        with: I,
        how: 'くなければ',
        eg: '新しくなければならない',
        block: 'i-kereba',
      },
      { with: `${NA}, ${N}`, how: 'でなければ', eg: '静かでなければならない' },
    ],
    examples: [
      {
        ja: '明日[あした]までにレポートを出[だ]さなければなりません。',
        en: 'I have to hand in the report by tomorrow.',
      },
    ],
    keys: ['なければいけない', 'なければなりません', 'なきゃ', 'なくてはいけない', 'なくてはならない', 'なくちゃ'],
    compare: [{ id: 'tewa-ikenai', note: 'なければならない: must do; てはいけない: must not do.' }],
  },
  {
    id: 'nakute-mo-ii',
    family: 'rules',
    pattern: '～なくてもいい',
    level: 'N4',
    meaning: 'don’t have to …',
    gist: 'The opposite of must: it isn’t needed.',
    forms: [
      {
        with: V,
        how: 'ない → なくてもいい',
        eg: '来なくてもいい',
        block: 'v-naide',
      },
    ],
    examples: [
      {
        ja: '明日[あした]は来[こ]なくてもいいです。',
        en: 'You don’t have to come tomorrow.',
      },
    ],
    compare: [{ id: 'nakereba', note: 'its opposite: must.' }],
    keys: ['なくてもいいです', 'なくてもかまわない'],
  },

  // ── Asking for things ──────────────────────────────────────
  {
    id: 'kudasai',
    family: 'requests',
    pattern: '～てください',
    level: 'N5',
    meaning: 'please (do) …; を ください: please give me …',
    gist: 'The everyday polite request.',
    forms: [
      {
        with: V,
        how: 'て-form + ください',
        eg: '待ってください',
        block: 'v-te',
      },
      { with: N, how: '+ を + ください', eg: '水をください', block: 'p-wo' },
    ],
    examples: [
      { ja: 'ちょっと待[ま]ってください。', en: 'Please wait a moment.' },
      { ja: '水[みず]をください。', en: 'Water, please.' },
    ],
    keys: ['ください', 'をください'],
  },
  {
    id: 'naide-kudasai',
    family: 'requests',
    pattern: '～ないでください',
    level: 'N5',
    meaning: 'please don’t …',
    gist: 'A polite "don’t"; softer than てはいけない.',
    forms: [
      {
        with: V,
        how: 'ない-form + でください',
        eg: '吸わないでください',
        block: 'v-naide',
      },
    ],
    examples: [
      {
        ja: 'ここでたばこを吸[す]わないでください。',
        en: 'Please don’t smoke here.',
      },
    ],
    compare: [
      {
        id: 'tewa-ikenai',
        note: 'てはいけない states a rule; ないでください asks.',
      },
    ],
  },
  {
    id: 'te-kuremasenka',
    family: 'requests',
    pattern: '～てくれませんか',
    level: 'N4',
    meaning: 'would you …?',
    gist: 'Asking as a question is politer; てくださいませんか and てもらえませんか more so.',
    forms: [
      {
        with: V,
        how: 'て-form + くれませんか (くださいませんか, もらえませんか)',
        eg: '閉めてくれませんか',
        block: 'v-te',
      },
    ],
    examples: [
      {
        ja: 'すみません、窓[まど]を閉[し]めてくれませんか。',
        en: 'Excuse me, would you close the window?',
      },
    ],
    also: ['giving'],
    keys: ['てくださいませんか', 'てもらえませんか', 'てくれない'],
  },
  {
    id: 'nasai',
    family: 'requests',
    pattern: '～なさい',
    level: 'N4',
    meaning: 'do …! (to a child, or in instructions)',
    gist: 'From parents and teachers, and on exam papers; softer than the command form.',
    forms: [
      {
        with: V,
        how: 'stem + なさい',
        eg: '早く寝なさい, 選びなさい',
        block: 'v-masu',
      },
    ],
    examples: [{ ja: '早[はや]く寝[ね]なさい。', en: 'Go to bed now.' }],
    compare: [{ id: 'v-imp', note: 'the command form is blunter: 寝ろ.' }],
    keys: ['なさい'],
  },
  {
    id: 'sasete-kudasai',
    family: 'requests',
    pattern: '～させてください',
    level: 'N4',
    meaning: 'please let me …',
    gist: 'Asking to be allowed to do it yourself: causative + てください.',
    forms: [
      {
        with: V,
        how: 'causative て-form + ください',
        eg: '言わせてください, 休ませてください',
        block: 'v-caus',
      },
    ],
    examples: [
      {
        ja: '今日[きょう]は早[はや]く帰[かえ]らせてください。',
        en: 'Please let me go home early today.',
      },
    ],
    keys: ['させてください', 'せてください'],
  },

  // ── Wanting and planning ───────────────────────────────────
  {
    id: 'tai',
    family: 'wanting',
    pattern: '～たい',
    level: 'N5',
    meaning: 'want to …',
    gist: 'Your own wish (or a question about the listener’s); たい changes like an い-adjective.',
    forms: [{ with: V, how: 'stem + たい', eg: '見る → 見たい', block: 'v-masu' }],
    examples: [
      {
        ja: '日本[にほん]の映画[えいが]が見[み]たいです。',
        en: 'I want to see a Japanese film.',
      },
    ],
    compare: [{ id: 'tagaru', note: 'for someone else’s wish, use たがる.' }],
    keys: ['たい', 'たいです', 'たくない'],
  },
  {
    id: 'hoshii',
    family: 'wanting',
    pattern: '～が欲しい',
    level: 'N5',
    meaning: 'want (a thing)',
    gist: 'For things; for actions use たい. ～てほしい: want someone to do.',
    forms: [
      {
        with: N,
        how: '+ が + 欲しい',
        eg: 'パソコンが欲しい',
        block: 'p-wa-ga',
      },
      { with: V, how: 'て-form + ほしい', eg: '来てほしい', block: 'v-te' },
    ],
    examples: [
      {
        ja: '新[あたら]しいパソコンが欲[ほ]しいです。',
        en: 'I want a new computer.',
      },
    ],
    keys: ['欲しい', 'ほしい', 'てほしい'],
    compare: [{ id: 'tai', note: 'たい for actions, 欲しい for things.' }],
  },
  {
    id: 'tagaru',
    family: 'wanting',
    pattern: '～たがる',
    level: 'N4',
    meaning: '(someone else) wants to …',
    gist: 'たい said of another person, as you see it: usually たがっている.',
    forms: [{ with: V, how: 'stem + たがる', eg: '買いたがる', block: 'v-masu' }],
    examples: [
      {
        ja: '弟[おとうと]は新[あたら]しいゲームを買[か]いたがっています。',
        en: 'My little brother wants to buy a new game.',
      },
    ],
    keys: ['たがっている'],
  },
  {
    id: 'tsumori',
    family: 'wanting',
    pattern: '～つもり',
    level: 'N4',
    meaning: 'intend to …',
    gist: 'A plan you have made up your mind about.',
    forms: [
      {
        with: V,
        how: 'dictionary or ない-form + つもり',
        eg: '行くつもり, 行かないつもり',
        block: 'v-dict',
      },
    ],
    examples: [
      {
        ja: '夏休[なつやす]みに北海道[ほっかいどう]へ行[い]くつもりです。',
        en: 'I plan to go to Hokkaido in the summer holidays.',
      },
    ],
    compare: [
      {
        id: 'you-to-omou',
        note: 'ようと思う is a plan still forming; つもり is settled.',
      },
    ],
    keys: ['つもりです'],
  },
  {
    id: 'you-to-omou',
    family: 'wanting',
    pattern: '～ようと思う',
    level: 'N4',
    meaning: 'I’m thinking of …ing',
    gist: 'An intention as it takes shape; ようと思っている: have been thinking of.',
    forms: [
      {
        with: V,
        how: 'volitional + と思う',
        eg: '留学しようと思う',
        block: 'v-vol',
      },
    ],
    examples: [
      {
        ja: '来年[らいねん]、日本[にほん]に留学[りゅうがく]しようと思[おも]っています。',
        en: 'I’m thinking of studying in Japan next year.',
      },
    ],
    keys: ['おうと思う', 'ようと思っている'],
  },
  {
    id: 'yotei',
    family: 'wanting',
    pattern: '～予定',
    level: 'N4',
    meaning: 'be scheduled to …',
    gist: 'A fixed plan, often with others: on the calendar.',
    forms: [
      {
        with: V,
        how: 'dictionary form + 予定',
        eg: '引っ越す予定',
        block: 'v-dict',
      },
      { with: N, how: '+ の + 予定', eg: '旅行の予定', block: 'p-no' },
    ],
    examples: [
      {
        ja: '来月[らいげつ]、引[ひ]っ越[こ]す予定[よてい]です。',
        en: 'I’m due to move house next month.',
      },
    ],
    keys: ['予定', 'よてい'],
  },
  {
    id: 'koto-ni-suru',
    family: 'wanting',
    pattern: '～ことにする',
    level: 'N4',
    meaning: 'decide to …',
    gist: 'Your own decision; ことにしている: a rule you keep.',
    forms: [
      {
        with: V,
        how: 'dictionary or ない-form + ことにする',
        eg: '歩くことにした',
        block: 'v-dict',
      },
    ],
    examples: [
      {
        ja: '毎日[まいにち]三十分[さんじゅっぷん]歩[ある]くことにしました。',
        en: 'I’ve decided to walk for thirty minutes every day.',
      },
    ],
    compare: [{ id: 'koto-ni-naru', note: 'ことになる: it was decided, not by you.' }],
    keys: ['ことにした', 'ことにしている'],
  },

  // ── Change ─────────────────────────────────────────────────
  {
    id: 'naru',
    family: 'change',
    pattern: '～くなる / ～になる',
    level: 'N5',
    meaning: 'become …, get …',
    gist: 'A change of state: 暖かくなる, 元気になる, 二十歳になる.',
    forms: [
      { with: I, how: 'く + なる', eg: '暖かくなる', block: 'i-ku' },
      { with: NA, how: 'に + なる', eg: '元気になる', block: 'na-ni' },
      { with: N, how: '+ に + なる', eg: '二十歳になる', block: 'p-ni' },
      {
        with: 'Not any more',
        how: 'ない → なくなる; じゃなくなる',
        eg: '食べなくなる',
        block: 'v-nai',
      },
    ],
    examples: [
      { ja: '暖[あたた]かくなりましたね。', en: 'It’s got warmer, hasn’t it?' },
      {
        ja: '来年[らいねん]、二十歳[はたち]になります。',
        en: 'I’ll turn twenty next year.',
      },
    ],
    keys: ['くなる', 'になる', 'なくなる', 'じゃなくなる'],
  },
  {
    id: 'suru-change',
    family: 'change',
    pattern: '～くする / ～にする',
    level: 'N4',
    meaning: 'make it …; choose …',
    gist: 'You cause the change (なる just happens); N にする also means "I’ll have N".',
    forms: [
      { with: I, how: 'く + する', eg: '短くする', block: 'i-ku' },
      { with: NA, how: 'に + する', eg: 'きれいにする', block: 'na-ni' },
      { with: N, how: '+ に + する', eg: 'コーヒーにする', block: 'p-ni' },
    ],
    examples: [
      { ja: '部屋[へや]をきれいにしました。', en: 'I tidied the room.' },
      { ja: '私[わたし]はコーヒーにします。', en: 'I’ll have coffee.' },
    ],
    compare: [{ id: 'naru', note: 'なる: it becomes; する: you make it so.' }],
    keys: ['くする', 'にする'],
  },
  {
    id: 'you-ni-naru',
    family: 'change',
    pattern: '～ようになる',
    level: 'N4',
    meaning: 'come to …; now can …',
    gist: 'A change in what you do or can do, over time.',
    forms: [
      {
        with: V,
        how: 'dictionary form + ようになる (not any more: ない → なくなる)',
        eg: '食べるようになる',
        block: 'v-dict',
      },
      {
        with: V,
        how: 'potential + ようになる',
        eg: '読めるようになる',
        block: 'v-pot',
      },
    ],
    examples: [
      {
        ja: '日本語[にほんご]の新聞[しんぶん]が読[よ]めるようになりました。',
        en: 'I can read Japanese newspapers now.',
      },
    ],
    compare: [
      {
        id: 'you-ni-suru',
        note: 'ようにする is the effort; ようになる the change that came.',
      },
    ],
    keys: ['ようになった'],
  },
  {
    id: 'you-ni-suru',
    family: 'change',
    pattern: '～ようにする',
    level: 'N4',
    meaning: 'make a point of …, try to …',
    gist: 'An effort you keep up: ようにしている.',
    forms: [
      {
        with: V,
        how: 'dictionary or ない-form + ようにする',
        eg: '食べるようにしている',
        block: 'v-dict',
      },
    ],
    examples: [
      {
        ja: '毎日[まいにち]野菜[やさい]を食[た]べるようにしています。',
        en: 'I make a point of eating vegetables every day.',
      },
    ],
    also: ['wanting'],
    keys: ['ようにしている', 'ないようにする'],
  },
  {
    id: 'koto-ni-naru',
    family: 'change',
    pattern: '～ことになる',
    level: 'N4',
    meaning: 'it’s been decided that …',
    gist: 'A decision made for you, or by circumstances: ことになりました.',
    forms: [
      {
        with: V,
        how: 'dictionary or ない-form + ことになる',
        eg: '働くことになった',
        block: 'v-dict',
      },
    ],
    examples: [
      {
        ja: '来月[らいげつ]から大阪[おおさか]で働[はたら]くことになりました。',
        en: 'It’s been decided that I’ll work in Osaka from next month.',
      },
    ],
    also: ['wanting'],
    keys: ['ことになった', 'ことになっている'],
  },
  {
    id: 'te-kuru',
    family: 'change',
    pattern: '～てくる',
    level: 'N4',
    meaning: 'has been …ing (up to now); go and do, then come back',
    gist: 'A change that has come up to now: だんだん寒くなってきた.',
    forms: [
      {
        with: V,
        how: 'て-form + くる',
        eg: 'なってきた, 買ってくる',
        block: 'v-te',
      },
    ],
    examples: [
      {
        ja: 'だんだん寒[さむ]くなってきました。',
        en: 'It’s been getting colder and colder.',
      },
    ],
    compare: [{ id: 'te-iku', note: 'てくる: up to now; ていく: from now on.' }],
    keys: ['てきた', 'てきます'],
  },
  {
    id: 'te-iku',
    family: 'change',
    pattern: '～ていく',
    level: 'N4',
    meaning: 'will go on …ing (from now); go doing',
    gist: 'A change that goes on from now: これから増えていく.',
    forms: [{ with: V, how: 'て-form + いく', eg: 'なっていく', block: 'v-te' }],
    examples: [
      {
        ja: 'これから、もっと暑[あつ]くなっていくでしょう。',
        en: 'It will probably keep getting hotter from now on.',
      },
    ],
    keys: ['ていった'],
  },

  // ── State and result ───────────────────────────────────────
  {
    id: 'te-iru',
    family: 'state',
    pattern: '～ている',
    level: 'N5',
    meaning: 'is …ing; has …ed (and is so now)',
    gist: 'Going on (降っている), or the state a change left (結婚している, 開いている).',
    forms: [
      {
        with: V,
        how: 'て-form + いる (spoken: てる)',
        eg: '降っている, 知っている',
        block: 'v-te',
      },
    ],
    examples: [
      { ja: '今[いま]、雨[あめ]が降[ふ]っています。', en: 'It’s raining now.' },
      {
        ja: '姉[あね]は結婚[けっこん]しています。',
        en: 'My sister is married.',
      },
    ],
    compare: [
      {
        id: 'te-aru',
        note: '窓が開いている just says it’s open; 窓が開けてある says someone opened it on purpose.',
      },
    ],
    keys: ['ている', 'ています', 'てる', 'ていた'],
  },
  {
    id: 'mou-mada',
    family: 'state',
    pattern: 'もう and まだ',
    level: 'N5',
    meaning: 'already; still, not yet',
    gist: 'もう ～た: done already. まだ ～ていない: not yet (not まだ ～なかった).',
    forms: [
      {
        with: 'Already',
        how: 'もう + た-form',
        eg: 'もう食べた',
        block: 'v-ta',
      },
      {
        with: 'Not yet',
        how: 'まだ + ていない',
        eg: 'まだ食べていない',
        block: 'te-iru',
      },
    ],
    examples: [
      {
        ja: '宿題[しゅくだい]はもう終[お]わりましたか。— いいえ、まだ終[お]わっていません。',
        en: 'Have you finished your homework yet? — No, not yet.',
      },
    ],
    keys: ['もう', 'まだ', 'ていない'],
  },
  {
    id: 'te-aru',
    family: 'state',
    pattern: '～てある',
    level: 'N4',
    meaning: 'has been …ed (and left so, on purpose)',
    gist: 'With a transitive verb and が: someone did it, and it stays done.',
    forms: [
      {
        with: V,
        how: 'transitive verb’s て-form + ある',
        eg: '開けてある, 書いてある',
        block: 'v-te',
      },
    ],
    examples: [
      {
        ja: '窓[まど]が開[あ]けてあります。',
        en: 'The window has been opened (and left open).',
      },
    ],
    keys: ['てあります'],
  },
  {
    id: 'te-shimau',
    family: 'state',
    pattern: '～てしまう',
    level: 'N4',
    meaning: 'end up …ing; do completely',
    gist: 'Done for good, often with regret. Spoken: ちゃう, じゃう.',
    forms: [{ with: V, how: 'て-form + しまう', eg: '忘れてしまった', block: 'v-te' }],
    examples: [
      {
        ja: '電車[でんしゃ]に傘[かさ]を忘[わす]れてしまいました。',
        en: 'I left my umbrella on the train.',
      },
    ],
    keys: ['てしまった', 'ちゃう', 'ちゃった', 'じゃう', 'じゃった'],
  },
  {
    id: 'te-oku',
    family: 'state',
    pattern: '～ておく',
    level: 'N4',
    meaning: 'do … in advance; leave as it is',
    gist: 'Done now for later. Spoken: とく.',
    forms: [{ with: V, how: 'て-form + おく', eg: '予約しておく', block: 'v-te' }],
    examples: [
      {
        ja: '旅行[りょこう]の前[まえ]に、ホテルを予約[よやく]しておきます。',
        en: 'I’ll book the hotel before the trip.',
      },
    ],
    keys: ['ておきます', 'とく', 'といた'],
  },
  {
    id: 'tokoro',
    family: 'state',
    pattern: '～ところ',
    level: 'N4',
    meaning: 'about to; in the middle of; have just',
    gist: 'The verb’s form picks the moment: 出るところ, 出ているところ, 出たところ.',
    forms: [
      {
        with: 'About to',
        how: 'dictionary form + ところ',
        eg: '出るところ',
        block: 'v-dict',
      },
      {
        with: 'Doing now',
        how: 'ている + ところ',
        eg: '食べているところ',
        block: 'te-iru',
      },
      {
        with: 'Just did',
        how: 'た-form + ところ',
        eg: '着いたところ',
        block: 'v-ta',
      },
    ],
    examples: [
      {
        ja: '今[いま]、家[いえ]を出[で]るところです。',
        en: 'I’m just about to leave the house.',
      },
    ],
    compare: [
      {
        id: 'ta-bakari',
        note: 'たところ is the very moment after; たばかり can be longer ago but feels recent.',
      },
    ],
    keys: ['たところ', 'ているところ', 'るところ'],
  },
  {
    id: 'ta-bakari',
    family: 'state',
    pattern: '～たばかり',
    level: 'N4',
    meaning: 'have only just …',
    gist: 'It feels recent to you, even a month ago: 来たばかり.',
    forms: [{ with: V, how: 'た-form + ばかり', eg: '来たばかり', block: 'v-ta' }],
    examples: [
      {
        ja: '日本[にほん]に来[き]たばかりです。',
        en: 'I’ve only just come to Japan.',
      },
    ],
    keys: ['ばかり'],
  },

  // ── Giving and receiving ───────────────────────────────────
  {
    id: 'ageru',
    family: 'giving',
    pattern: 'あげる',
    level: 'N4',
    meaning: 'give (away from me)',
    gist: 'I or someone gives to someone else, not to me. To someone above you: さしあげる.',
    forms: [
      {
        with: N,
        how: 'person + に + thing + を + あげる',
        eg: '友達に花をあげる',
        block: 'p-ni',
      },
    ],
    examples: [
      {
        ja: '友達[ともだち]に花[はな]をあげました。',
        en: 'I gave my friend some flowers.',
      },
    ],
    keys: ['さしあげる', 'やる'],
  },
  {
    id: 'kureru',
    family: 'giving',
    pattern: 'くれる',
    level: 'N4',
    meaning: 'give (to me, to us)',
    gist: 'Someone gives towards me or my side. From someone above you: くださる.',
    forms: [
      {
        with: N,
        how: 'person + が + (私に) + thing + を + くれる',
        eg: '母がくれた',
        block: 'p-wa-ga',
      },
    ],
    examples: [
      {
        ja: '母[はは]がセーターをくれました。',
        en: 'My mother gave me a sweater.',
      },
    ],
    compare: [
      {
        id: 'ageru',
        note: 'the same act seen from the other side: away from me is あげる, towards me is くれる.',
      },
    ],
    keys: ['くださる'],
  },
  {
    id: 'morau',
    family: 'giving',
    pattern: 'もらう',
    level: 'N4',
    meaning: 'receive, get (from someone)',
    gist: 'The receiver is the subject; the giver takes に or から. From someone above you: いただく.',
    forms: [
      {
        with: N,
        how: 'person + に / から + thing + を + もらう',
        eg: '先生にもらった',
        block: 'p-ni',
      },
    ],
    examples: [
      {
        ja: '先生[せんせい]に辞書[じしょ]をもらいました。',
        en: 'I got a dictionary from my teacher.',
      },
    ],
    keys: ['いただく'],
  },
  {
    id: 'te-ageru',
    family: 'giving',
    pattern: '～てあげる',
    level: 'N4',
    meaning: 'do … for someone',
    gist: 'A favour done for others; to people above you it can sound pushy.',
    forms: [{ with: V, how: 'て-form + あげる', eg: '読んであげる', block: 'v-te' }],
    examples: [
      {
        ja: '妹[いもうと]に本[ほん]を読[よ]んであげました。',
        en: 'I read a book to my little sister.',
      },
    ],
    keys: ['てあげる'],
  },
  {
    id: 'te-kureru',
    family: 'giving',
    pattern: '～てくれる',
    level: 'N4',
    meaning: '(someone) does … for me',
    gist: 'A favour towards me, with thanks in it.',
    forms: [{ with: V, how: 'て-form + くれる', eg: '送ってくれた', block: 'v-te' }],
    examples: [
      {
        ja: '友達[ともだち]が駅[えき]まで送[おく]ってくれました。',
        en: 'My friend took me to the station.',
      },
    ],
    keys: ['てくれた', 'てくださる'],
  },
  {
    id: 'te-morau',
    family: 'giving',
    pattern: '～てもらう',
    level: 'N4',
    meaning: 'have someone do … (for me)',
    gist: 'I get a favour done: the helper takes に.',
    forms: [{ with: V, how: 'て-form + もらう', eg: '手伝ってもらう', block: 'v-te' }],
    examples: [
      {
        ja: '兄[あに]に宿題[しゅくだい]を手伝[てつだ]ってもらいました。',
        en: 'I had my brother help me with my homework.',
      },
    ],
    keys: ['てもらった', 'ていただく'],
  },

  // ── Looks like, I hear ─────────────────────────────────────
  {
    id: 'sou-look',
    family: 'seeming',
    pattern: '～そう (looks like)',
    level: 'N4',
    meaning: 'looks …; looks about to …',
    gist: 'From what you see: おいしそう, 降りそう. Not for what is plain to see (きれい).',
    forms: [
      { with: V, how: 'stem + そう', eg: '降りそう', block: 'v-masu' },
      {
        with: I,
        how: 'drop い + そう (いい → よさそう, ない → なさそう)',
        eg: 'おいしそう',
      },
      { with: NA, how: '+ そう', eg: '元気そう' },
    ],
    examples: [
      { ja: 'このケーキはおいしそうですね。', en: 'This cake looks good.' },
      {
        ja: '雨[あめ]が降[ふ]りそうです。',
        en: 'It looks like it’s going to rain.',
      },
    ],
    compare: [
      {
        id: 'sou-hear',
        note: 'the same そう after a plain form (降るそうだ) means "I hear".',
      },
    ],
    keys: ['そう', 'そうな', 'そうに', 'そうです (looks)'],
  },
  {
    id: 'sou-hear',
    family: 'seeming',
    pattern: '～そうだ (I hear)',
    level: 'N4',
    meaning: 'I hear that …, they say …',
    gist: 'Passing on what you heard or read, as it was said; often with によると.',
    forms: [
      {
        with: `${V}, ${I}`,
        how: 'plain form + そうだ',
        eg: '降るそうだ, 寒いそうだ',
        block: 'v-dict',
      },
      {
        with: `${NA}, ${N}`,
        how: '+ だ + そうだ',
        eg: '雨だそうだ',
        block: 'na-plain',
      },
    ],
    examples: [
      {
        ja: '天気予報[てんきよほう]によると、明日[あした]は雪[ゆき]が降[ふ]るそうです。',
        en: 'The forecast says it will snow tomorrow.',
      },
    ],
    keys: ['そうです (hearsay)', 'によると'],
  },
  {
    id: 'you-da',
    family: 'seeming',
    pattern: '～ようだ / ～みたいだ',
    level: 'N4',
    meaning: 'it seems …; like …',
    gist: 'Your own conclusion from what you notice; みたい is the spoken one. Also "like a …".',
    forms: [
      {
        with: `${V}, ${I}`,
        how: 'plain form + ようだ (みたいだ)',
        eg: 'いないようだ',
        block: 'v-dict',
      },
      {
        with: NA,
        how: '+ な + ようだ (+ みたいだ)',
        eg: '暇なようだ, 暇みたいだ',
        block: 'na-noun',
      },
      {
        with: N,
        how: '+ の + ようだ (+ みたいだ)',
        eg: '夢のようだ, 夢みたいだ',
        block: 'p-no',
      },
    ],
    examples: [
      {
        ja: '部屋[へや]の電気[でんき]が消[き]えています。誰[だれ]もいないようです。',
        en: 'The light in the room is off. It seems nobody is in.',
      },
    ],
    compare: [
      {
        id: 'rashii',
        note: 'ようだ is what you judge yourself; らしい what you gather from others.',
      },
    ],
    keys: ['ようだ', 'ようです', 'みたい', 'みたいだ', 'のようだ', 'のような'],
  },
  {
    id: 'rashii',
    family: 'seeming',
    pattern: '～らしい',
    level: 'N4',
    meaning: 'apparently …; typical of …',
    gist: 'What you gathered from others; after a noun also "like a real …" (男らしい).',
    forms: [
      {
        with: `${V}, ${I}`,
        how: 'plain form + らしい',
        eg: '結婚するらしい',
        block: 'v-dict',
      },
      { with: `${NA}, ${N}`, how: '+ らしい', eg: '暇らしい, 雨らしい' },
    ],
    examples: [
      {
        ja: '田中[たなか]さんは来月[らいげつ]結婚[けっこん]するらしいです。',
        en: 'Apparently Tanaka is getting married next month.',
      },
    ],
    keys: ['らしい'],
  },
  {
    id: 'deshou',
    family: 'seeming',
    pattern: '～でしょう',
    level: 'N5',
    meaning: 'probably …; …, right?',
    gist: 'A fairly sure guess, as forecasts say; だろう is its plain form.',
    forms: [
      {
        with: `${V}, ${I}`,
        how: 'plain form + でしょう',
        eg: '晴れるでしょう',
        block: 'v-dict',
      },
      { with: `${NA}, ${N}`, how: '+ でしょう', eg: '雨でしょう' },
    ],
    examples: [
      {
        ja: '明日[あした]は晴[は]れるでしょう。',
        en: 'It will probably be sunny tomorrow.',
      },
    ],
    compare: [
      {
        id: 'kamoshirenai',
        note: 'でしょう is fairly sure; かもしれない only might.',
      },
    ],
    keys: ['でしょう', 'だろう', 'でしょうか'],
  },
  {
    id: 'kamoshirenai',
    family: 'seeming',
    pattern: '～かもしれない',
    level: 'N4',
    meaning: 'might …, maybe …',
    gist: 'About fifty-fifty, or less.',
    forms: [
      {
        with: `${V}, ${I}`,
        how: 'plain form + かもしれない',
        eg: '降るかもしれない',
        block: 'v-dict',
      },
      { with: `${NA}, ${N}`, how: '+ かもしれない', eg: '雨かもしれない' },
    ],
    examples: [
      {
        ja: '午後[ごご]は雨[あめ]が降[ふ]るかもしれません。',
        en: 'It might rain this afternoon.',
      },
    ],
    keys: ['かもしれません', 'かも'],
  },
  {
    id: 'hazu',
    family: 'seeming',
    pattern: '～はず',
    level: 'N4',
    meaning: 'should be …, is expected to …',
    gist: 'Sure on good grounds: it ought to be so. はずがない: can’t be.',
    forms: [
      {
        with: `${V}, ${I}`,
        how: 'plain form + はず',
        eg: '着いたはず',
        block: 'v-ta',
      },
      { with: NA, how: '+ な + はず', eg: '暇なはず', block: 'na-noun' },
      { with: N, how: '+ の + はず', eg: '休みのはず', block: 'p-no' },
    ],
    examples: [
      {
        ja: '山田[やまだ]さんはもう家[いえ]に着[つ]いたはずです。',
        en: 'Yamada should be home by now.',
      },
    ],
    keys: ['はずです', 'はずだ', 'はずがない'],
  },

  // ── Comparing ──────────────────────────────────────────────
  {
    id: 'yori',
    family: 'comparing',
    pattern: '～より',
    level: 'N5',
    meaning: 'more … than …',
    gist: 'A は B より …: the one after より is the one it is measured against.',
    forms: [
      {
        with: N,
        how: 'A は B より + adjective',
        eg: '東京は大阪より大きい',
        block: 'p-wa-ga',
      },
    ],
    examples: [
      {
        ja: '東京[とうきょう]は大阪[おおさか]より大[おお]きいです。',
        en: 'Tokyo is bigger than Osaka.',
      },
    ],
    keys: ['より'],
  },
  {
    id: 'hou-ga',
    family: 'comparing',
    pattern: '～のほうが',
    level: 'N5',
    meaning: '… is more …; which of the two?',
    gist: 'Answers どちらが: A のほうが (B より) ….',
    forms: [
      { with: N, how: '+ の + ほうが', eg: '電車のほうが速い', block: 'p-no' },
      {
        with: 'Asking',
        how: 'A と B と どちらが …か',
        eg: '電車とバスとどちらが速いですか',
      },
    ],
    examples: [
      {
        ja: '電車[でんしゃ]とバスとどちらが速[はや]いですか。— 電車[でんしゃ]のほうが速[はや]いです。',
        en: 'Which is faster, the train or the bus? — The train is faster.',
      },
    ],
    keys: ['ほうが', 'どちら', 'どっち'],
  },
  {
    id: 'ichiban',
    family: 'comparing',
    pattern: '～の中で一番',
    level: 'N5',
    meaning: 'the most … of all',
    gist: 'Among a group: X の中で Y が一番 ….',
    forms: [
      {
        with: N,
        how: 'group + の中で + X + が一番',
        eg: '果物の中でりんごが一番',
        block: 'p-no',
      },
    ],
    examples: [
      {
        ja: '果物[くだもの]の中[なか]で、りんごが一番[いちばん]好[す]きです。',
        en: 'Of all fruit, I like apples best.',
      },
    ],
    keys: ['一番', 'いちばん', 'の中で'],
  },
  {
    id: 'hodo-nai',
    family: 'comparing',
    pattern: '～ほど～ない',
    level: 'N4',
    meaning: 'not as … as …',
    gist: 'A は B ほど … ない: A falls short of B.',
    forms: [
      {
        with: N,
        how: 'A は B ほど + negative',
        eg: '去年ほど暑くない',
        block: 'i-plain',
      },
    ],
    examples: [
      {
        ja: '今年[ことし]の夏[なつ]は去年[きょねん]ほど暑[あつ]くない。',
        en: 'This summer isn’t as hot as last year.',
      },
    ],
    keys: ['ほどない'],
  },
  {
    id: 'amari',
    family: 'comparing',
    pattern: 'あまり / 全然 + negative',
    level: 'N5',
    meaning: 'not very …; not at all …',
    gist: 'あまり softens a negative; 全然 makes it total.',
    forms: [
      {
        with: 'Not very',
        how: 'あまり + negative',
        eg: 'あまり高くない',
        block: 'i-plain',
      },
      {
        with: 'Not at all',
        how: '全然 + negative',
        eg: '全然分からない',
        block: 'v-nai',
      },
    ],
    examples: [
      {
        ja: 'この映画[えいが]はあまり面白[おもしろ]くなかった。',
        en: 'This film wasn’t very interesting.',
      },
    ],
    keys: ['あまり', '全然', 'ぜんぜん'],
  },

  // ── Advice and offers ──────────────────────────────────────
  {
    id: 'ta-hou-ga-ii',
    family: 'advice',
    pattern: '～たほうがいい',
    level: 'N4',
    meaning: 'you’d better …, you should …',
    gist: 'Firm advice; the negative is ないほうがいい.',
    forms: [
      {
        with: V,
        how: 'た-form + ほうがいい',
        eg: '寝たほうがいい',
        block: 'v-ta',
      },
      {
        with: V,
        how: 'ない-form + ほうがいい',
        eg: '行かないほうがいい',
        block: 'v-nai',
      },
    ],
    examples: [
      {
        ja: '熱[ねつ]があるなら、早[はや]く寝[ね]たほうがいいですよ。',
        en: 'If you have a fever, you’d better go to bed early.',
      },
    ],
    compare: [
      {
        id: 'tara-dou',
        note: 'たらどうですか only suggests; たほうがいい advises.',
      },
    ],
    keys: ['ほうがいい', 'ないほうがいい'],
  },
  {
    id: 'mashou',
    family: 'advice',
    pattern: '～ましょう',
    level: 'N5',
    meaning: 'let’s …; ましょうか: shall I (we) …?',
    gist: 'Inviting someone to do it with you, or offering to do it.',
    forms: [
      {
        with: V,
        how: 'stem + ましょう',
        eg: '帰りましょう, 持ちましょうか',
        block: 'v-masu',
      },
    ],
    examples: [
      { ja: 'そろそろ帰[かえ]りましょう。', en: 'Let’s head home soon.' },
      {
        ja: '荷物[にもつ]を持[も]ちましょうか。',
        en: 'Shall I carry your bags?',
      },
    ],
    keys: ['ましょうか'],
  },
  {
    id: 'masenka',
    family: 'advice',
    pattern: '～ませんか',
    level: 'N5',
    meaning: 'won’t you …?, would you like to …?',
    gist: 'An invitation that leaves room to say no: softer than ましょう.',
    forms: [{ with: V, how: 'stem + ませんか', eg: '食べませんか', block: 'v-masu' }],
    examples: [
      {
        ja: '一緒[いっしょ]に昼[ひる]ご飯[はん]を食[た]べませんか。',
        en: 'Would you like to have lunch together?',
      },
    ],
  },
  {
    id: 'tara-dou',
    family: 'advice',
    pattern: '～たらどうですか',
    level: 'N4',
    meaning: 'why don’t you …?',
    gist: 'A suggestion; casual: たら？',
    forms: [
      {
        with: V,
        how: 'た-form + らどうですか',
        eg: '聞いたらどうですか',
        block: 'v-ta',
      },
    ],
    examples: [
      {
        ja: '先生[せんせい]に聞[き]いたらどうですか。',
        en: 'Why don’t you ask the teacher?',
      },
    ],
    keys: ['たらどう'],
  },

  // ── Verb add-ons ───────────────────────────────────────────
  {
    id: 'ta-koto-ga-aru',
    family: 'addons',
    pattern: '～たことがある',
    level: 'N4',
    meaning: 'have (ever) …ed',
    gist: 'Experience, at least once in your life.',
    forms: [
      {
        with: V,
        how: 'た-form + ことがある',
        eg: '登ったことがある',
        block: 'v-ta',
      },
    ],
    examples: [
      {
        ja: '富士山[ふじさん]に登[のぼ]ったことがあります。',
        en: 'I’ve climbed Mount Fuji.',
      },
    ],
    keys: ['ことがある', 'たことがない'],
  },
  {
    id: 'koto-ga-dekiru',
    family: 'addons',
    pattern: '～ことができる',
    level: 'N4',
    meaning: 'can …',
    gist: 'Ability or possibility, a little more formal than the potential form.',
    forms: [
      {
        with: V,
        how: 'dictionary form + ことができる',
        eg: '弾くことができる',
        block: 'v-dict',
      },
      { with: N, how: '+ が + できる', eg: 'テニスができる', block: 'p-wa-ga' },
    ],
    examples: [
      {
        ja: '私[わたし]はピアノを弾[ひ]くことができます。',
        en: 'I can play the piano.',
      },
    ],
    keys: ['ことができます', 'できる'],
  },
  {
    id: 'yasui',
    family: 'addons',
    pattern: '～やすい / ～にくい',
    level: 'N4',
    meaning: 'easy to …; hard to …',
    gist: 'Stem + やすい, にくい: they change like い-adjectives.',
    forms: [
      {
        with: V,
        how: 'stem + やすい / にくい',
        eg: '書きやすい, 読みにくい',
        block: 'v-masu',
      },
    ],
    examples: [
      {
        ja: 'このペンは書[か]きやすいです。',
        en: 'This pen is easy to write with.',
      },
    ],
    keys: ['やすい', 'にくい'],
  },
  {
    id: 'kata',
    family: 'addons',
    pattern: '～方',
    level: 'N4',
    meaning: 'how to …, the way of …ing',
    gist: 'Stem + 方 makes a noun: 読み方, 使い方.',
    forms: [{ with: V, how: 'stem + 方 (かた)', eg: '読み方', block: 'v-masu' }],
    examples: [
      {
        ja: '漢字[かんじ]の読[よ]み方[かた]を教[おし]えてください。',
        en: 'Please tell me how to read the kanji.',
      },
    ],
    keys: ['方', 'かた'],
  },
  {
    id: 'sugiru',
    family: 'addons',
    pattern: '～すぎる',
    level: 'N4',
    meaning: 'too …, … too much',
    gist: 'More than is good; すぎる is a る-verb itself.',
    forms: [
      { with: V, how: 'stem + すぎる', eg: '食べすぎる', block: 'v-masu' },
      { with: I, how: 'drop い + すぎる', eg: '高すぎる' },
      { with: NA, how: '+ すぎる', eg: '静かすぎる' },
    ],
    examples: [
      {
        ja: '昨日[きのう]は食[た]べすぎました。',
        en: 'I ate too much yesterday.',
      },
    ],
    keys: ['すぎ', 'すぎます'],
  },
  {
    id: 'hajimeru',
    family: 'addons',
    pattern: '～始める / ～終わる',
    level: 'N4',
    meaning: 'start …ing; finish …ing',
    gist: 'Stem + 始める, 終わる, 続ける: the start, end or going on of an action.',
    forms: [
      {
        with: V,
        how: 'stem + 始める / 終わる / 続ける',
        eg: '降り始める, 読み終わる',
        block: 'v-masu',
      },
    ],
    examples: [{ ja: '雨[あめ]が降[ふ]り始[はじ]めました。', en: 'It started to rain.' }],
    keys: ['始める', 'はじめる', '終わる', 'おわる', '続ける', 'つづける'],
  },
  {
    id: 'te-miru',
    family: 'addons',
    pattern: '～てみる',
    level: 'N4',
    meaning: 'try …ing (and see)',
    gist: 'Do it to find out how it is.',
    forms: [{ with: V, how: 'て-form + みる', eg: '着てみる', block: 'v-te' }],
    examples: [
      {
        ja: 'この服[ふく]を着[き]てみてもいいですか。',
        en: 'May I try this on?',
      },
    ],
    keys: ['てみます', 'てみたい'],
  },

  // ── But and although ───────────────────────────────────────
  {
    id: 'kedo',
    family: 'contrast',
    pattern: '～けど',
    level: 'N4',
    meaning: '…, but …',
    gist: 'Spoken "but"; also a soft lead-in (すみませんけど…). けれども is fuller.',
    forms: [
      {
        with: `${V}, ${I}`,
        how: 'plain or polite form + けど',
        eg: '難しいけど',
        block: 'polite',
      },
      {
        with: `${NA}, ${N}`,
        how: '+ だ + けど',
        eg: '静かだけど',
        block: 'na-plain',
      },
    ],
    examples: [
      {
        ja: '日本語[にほんご]は難[むずか]しいけど、面白[おもしろ]いです。',
        en: 'Japanese is hard, but it’s interesting.',
      },
    ],
    keys: ['けれど', 'けれども', 'けど'],
  },
  {
    id: 'ga-but',
    family: 'contrast',
    pattern: '～が (but)',
    level: 'N5',
    meaning: '…, but …',
    gist: 'A little more formal than けど; usually after です and ます.',
    forms: [
      {
        with: 'Sentence',
        how: 'polite form + が',
        eg: '行きたいですが',
        block: 'polite',
      },
    ],
    examples: [
      {
        ja: '行[い]きたいですが、時間[じかん]がありません。',
        en: 'I’d like to go, but I don’t have time.',
      },
    ],
  },
  {
    id: 'demo',
    family: 'contrast',
    pattern: 'でも',
    level: 'N5',
    meaning: 'but (at the start of a sentence)',
    gist: 'Starts the next sentence; しかし is the written one.',
    forms: [{ with: 'Sentence', how: 'でも + sentence', eg: '…でした。でも、…' }],
    examples: [
      {
        ja: '昨日[きのう]は雨[あめ]でした。でも、出[で]かけました。',
        en: 'It rained yesterday. But I went out.',
      },
    ],
    keys: ['しかし'],
  },
  {
    id: 'noni',
    family: 'contrast',
    pattern: '～のに',
    level: 'N4',
    meaning: 'although …, even though …',
    gist: 'With surprise, regret or complaint: it didn’t go as it should have.',
    forms: [
      {
        with: `${V}, ${I}`,
        how: 'plain form + のに',
        eg: '勉強したのに, 高いのに',
        block: 'v-ta',
      },
      {
        with: `${NA}, ${N}`,
        how: '+ な + のに',
        eg: '日曜日なのに',
        block: 'na-link',
      },
    ],
    examples: [
      {
        ja: 'たくさん勉強[べんきょう]したのに、試験[しけん]に落[お]ちてしまった。',
        en: 'I studied a lot, and still failed the exam.',
      },
    ],
    compare: [
      {
        id: 'kedo',
        note: 'けど just contrasts; のに adds how you feel about it.',
      },
    ],
    keys: ['のに', 'なのに'],
  },

  // ── Listing examples ───────────────────────────────────────
  {
    id: 'tari',
    family: 'listing',
    pattern: '～たり～たりする',
    level: 'N4',
    meaning: 'do things like A and B',
    gist: 'A few actions as examples, not all of them, and not in order.',
    forms: [
      {
        with: V,
        how: 'た-form + り, た-form + り + する',
        eg: '掃除したり、買い物に行ったりする',
        block: 'v-ta',
      },
    ],
    examples: [
      {
        ja: '週末[しゅうまつ]は掃除[そうじ]をしたり、買[か]い物[もの]に行[い]ったりします。',
        en: 'At weekends I do things like cleaning and shopping.',
      },
    ],
    keys: ['たり', 'たりする'],
  },
  {
    id: 'ya',
    family: 'listing',
    pattern: '～や～',
    level: 'N5',
    meaning: 'A and B (among others)',
    gist: 'Some of the things, with more left unsaid; など adds "and so on".',
    forms: [{ with: N, how: 'noun + や + noun (+ など)', eg: '本やノート' }],
    examples: [
      {
        ja: '机[つくえ]の上[うえ]に本[ほん]やノートがあります。',
        en: 'There are books, notebooks and so on on the desk.',
      },
    ],
    compare: [{ id: 'p-to', note: 'と names everything; や names some of it.' }],
    keys: ['や', 'など'],
  },
  {
    id: 'toka',
    family: 'listing',
    pattern: '～とか',
    level: 'N4',
    meaning: 'things like …',
    gist: 'A spoken や; it can list actions too.',
    forms: [{ with: `${N}, ${V}`, how: '+ とか (+ とか)', eg: '映画とか買い物とか' }],
    examples: [
      {
        ja: '休[やす]みの日[ひ]は、映画[えいが]とか買[か]い物[もの]とかに行[い]きます。',
        en: 'On my days off I go to films, shopping, that kind of thing.',
      },
    ],
    keys: ['とか'],
  },

  // ── Clauses inside sentences ───────────────────────────────
  {
    id: 'no-nominal',
    family: 'clauses',
    pattern: '～の (makes a noun)',
    level: 'N4',
    meaning: 'turns a clause into a noun: …ing',
    gist: 'Before 好き, 上手, 見る, 聞く: something you do or perceive.',
    forms: [
      {
        with: V,
        how: 'plain form + の',
        eg: '料理をするのが好き',
        block: 'v-dict',
      },
      {
        with: `${NA}, ${N}`,
        how: '+ な + の',
        eg: '静かなのがいい',
        block: 'na-link',
      },
    ],
    examples: [
      {
        ja: '私[わたし]は料理[りょうり]をするのが好[す]きです。',
        en: 'I like cooking.',
      },
    ],
    compare: [
      {
        id: 'koto-nominal',
        note: 'こと for facts and in set phrases (ことができる); の for what you see, hear or feel.',
      },
    ],
    keys: ['の (nominaliser)', 'のが', 'のを', 'のは'],
  },
  {
    id: 'koto-nominal',
    family: 'clauses',
    pattern: '～こと (makes a noun)',
    level: 'N4',
    meaning: 'turns a clause into a noun: (the fact of) …ing',
    gist: 'For facts, hobbies, rules: 趣味は写真を撮ることです.',
    forms: [{ with: V, how: 'plain form + こと', eg: '撮ること', block: 'v-dict' }],
    examples: [
      {
        ja: '私[わたし]の趣味[しゅみ]は写真[しゃしん]を撮[と]ることです。',
        en: 'My hobby is taking photos.',
      },
    ],
    keys: ['こと'],
  },
  {
    id: 'kadouka',
    family: 'clauses',
    pattern: '～かどうか',
    level: 'N4',
    meaning: 'whether or not …',
    gist: 'A yes-or-no question inside a sentence.',
    forms: [
      {
        with: `${V}, ${I}`,
        how: 'plain form + かどうか',
        eg: '晴れるかどうか',
        block: 'v-dict',
      },
      { with: `${NA}, ${N}`, how: '+ かどうか', eg: '本当かどうか' },
    ],
    examples: [
      {
        ja: '明日[あした]晴[は]れるかどうか分[わ]かりません。',
        en: 'I don’t know whether it’ll be sunny tomorrow.',
      },
    ],
    compare: [{ id: 'ka-embedded', note: 'with a question word (何, いつ), just か.' }],
    keys: ['かどうか'],
  },
  {
    id: 'ka-embedded',
    family: 'clauses',
    pattern: 'Question word … か',
    level: 'N4',
    meaning: 'what, when, where … (inside a sentence)',
    gist: 'A question with 何, いつ, どこ inside a longer sentence: plain form + か.',
    forms: [
      {
        with: V,
        how: 'question word … plain form + か',
        eg: '何時に始まるか',
        block: 'v-dict',
      },
    ],
    examples: [
      {
        ja: 'パーティーが何時[なんじ]に始[はじ]まるか教[おし]えてください。',
        en: 'Please tell me what time the party starts.',
      },
    ],
    keys: ['か (question)'],
  },
  {
    id: 'to-omou',
    family: 'clauses',
    pattern: '～と思う / ～と言う',
    level: 'N4',
    meaning: 'I think that …; (someone) says that …',
    gist: 'Plain form + と quotes a thought or words; spoken って.',
    forms: [
      {
        with: `${V}, ${I}`,
        how: 'plain form + と思う / と言う',
        eg: '来ると思う',
        block: 'v-dict',
      },
      {
        with: `${NA}, ${N}`,
        how: '+ だ + と思う',
        eg: '雨だと思う',
        block: 'na-plain',
      },
    ],
    examples: [
      {
        ja: '明日[あした]は雨[あめ]だと思[おも]います。',
        en: 'I think it’ll rain tomorrow.',
      },
    ],
    keys: ['と思う', 'と言う', 'と言った', 'って'],
  },
  {
    id: 'to-iu',
    family: 'clauses',
    pattern: '～という',
    level: 'N4',
    meaning: 'called …, named …',
    gist: 'Names something the listener may not know: 「栞」というアプリ.',
    forms: [{ with: N, how: 'name + という + noun', eg: '田中という人' }],
    examples: [
      {
        ja: 'これは「栞[しおり]」というアプリです。',
        en: 'This is an app called Shiori.',
      },
    ],
    keys: ['という', 'っていう'],
  },

  // ── Honorific and humble ───────────────────────────────────
  {
    id: 'sonkeigo',
    family: 'keigo',
    pattern: 'お～になる',
    level: 'N4',
    meaning: 'honorific: raises the person who does it',
    gist: 'For what a teacher, a customer or a stranger does. Some verbs have their own: いらっしゃる, 召し上がる, おっしゃる.',
    forms: [
      {
        with: V,
        how: 'お + stem + になる',
        eg: 'お帰りになる',
        block: 'v-masu',
      },
      { with: 'する-nouns', how: 'ご + noun + になる', eg: 'ご利用になる' },
      {
        with: 'Own words',
        how: 'いる, 行く, 来る → いらっしゃる; 食べる, 飲む → 召し上がる; 言う → おっしゃる; 見る → ご覧になる; する → なさる; 知っている → ご存じだ',
      },
    ],
    examples: [
      {
        ja: '先生[せんせい]はもうお帰[かえ]りになりました。',
        en: 'The teacher has already gone home.',
      },
    ],
    compare: [{ id: 'kenjougo', note: 'お～になる raises them; お～する lowers you.' }],
    keys: ['尊敬語', 'いらっしゃる', '召し上がる', 'おっしゃる'],
  },
  {
    id: 'kenjougo',
    family: 'keigo',
    pattern: 'お～する',
    level: 'N4',
    meaning: 'humble: lowers yourself, for what you do for them',
    gist: 'Offering or doing something for someone above you. Own words: 参る, いただく, 申す, 伺う.',
    forms: [
      { with: V, how: 'お + stem + する', eg: 'お持ちする', block: 'v-masu' },
      { with: 'する-nouns', how: 'ご + noun + する', eg: 'ご案内する' },
      {
        with: 'Own words',
        how: '行く, 来る → 参る; 食べる, もらう → いただく; 言う → 申す; 聞く, 訪ねる → 伺う; する → いたす; いる → おる; 見る → 拝見する; 会う → お目にかかる',
      },
    ],
    examples: [{ ja: '荷物[にもつ]をお持[も]ちします。', en: 'Let me carry your bags.' }],
    keys: ['謙譲語', '参る', '申す', '伺う'],
  },
];
