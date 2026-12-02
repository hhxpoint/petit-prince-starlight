export type Speaker = '小王子' | '玫瑰' | '狐狸' | '叙述' | '守灯人';

export interface Line {
  speaker: Speaker;
  text: string;
  /** smaller, quieter line — used for narration */
  soft?: boolean;
}

export const INTRO_LINES: Line[] = [
  {
    speaker: '小王子',
    text: '我的星球很小。小到只要把椅子往前挪一点，就能再看一次落日。',
  },
  {
    speaker: '叙述',
    text: '离开很久以后，他终于回来了。B-612 还是老样子：一株玫瑰，两座火山，和一片刚刚学会发光的麦田。',
    soft: true,
  },
  {
    speaker: '玫瑰',
    text: '别急着做英雄。先替我把水壶拿来，好吗？',
  },
];

export const ROSE_WATER_LINES: Line[][] = [
  [
    { speaker: '玫瑰', text: '水要慢慢浇。你看，叶子会先亮起来。' },
    { speaker: '小王子', text: '我在很远的地方见过很多玫瑰。可她们都不是你。' },
  ],
  [
    { speaker: '玫瑰', text: '今天没有猴面包树的风。那很好。' },
    { speaker: '叙述', text: '一滴水沿着叶脉走了一圈，像一颗很小的行星完成了它的旅行。', soft: true },
  ],
  [
    { speaker: '玫瑰', text: '好了。现在，让我替你看着星星。' },
    { speaker: '小王子', text: '还差一点。等我把四束光都带回来。' },
  ],
];

export const BAOBAB_INTRO: Line[] = [
  {
    speaker: '小王子',
    text: '猴面包树的根，会把整颗星球撑裂。必须在它们长大以前拔掉。',
  },
  {
    speaker: '叙述',
    text: '幼苗看起来那么小。可有些告别，正是因为舍不得，才必须早一点发生。',
    soft: true,
  },
];

export const BAOBAB_LINES: Line[] = [
  { speaker: '小王子', text: '一株。还有几株藏在草里。' },
  { speaker: '小王子', text: '根离开泥土的时候，星球轻轻松了一口气。' },
  { speaker: '玫瑰', text: '我听见了。谢谢你把我们的家，留在原来的地方。' },
];

export const VENT_INTRO: Line[] = [
  { speaker: '小王子', text: '火山也会做梦。睡得太久，梦就会变成烟。' },
  { speaker: '叙述', text: '他蹲下来，把火山口里的灰烬一点点拂去，像替一位老人整理衣领。', soft: true },
];

export const VENT_LINES: Line[] = [
  { speaker: '小王子', text: '第一座火山醒了。它打了个小小的喷嚏。' },
  { speaker: '叙述', text: '第二座火山没有喷嚏，只吐出一圈温热的、金色的雾。', soft: true },
];

export const LAMP_DAY_LINES: Line[] = [
  { speaker: '守灯人', text: '灯要在天暗下来以后点。太阳还在的时候，光会迷路。' },
  { speaker: '小王子', text: '那我等。等晚霞把山脊染成玫瑰的颜色。' },
];

export const LAMP_LINES: Line[] = [
  { speaker: '守灯人', text: '谢谢你。今夜，这颗星球不用摸黑做梦了。' },
  {
    speaker: '叙述',
    text: '灯亮起来的一刻，远处所有的星星都像被谁轻轻擦亮了一遍。',
    soft: true,
  },
];

export const FOX_MEET_LINES: Line[] = [
  {
    speaker: '狐狸',
    text: '你来得正好。麦子快熟了。金黄色会让我想起一些事。',
  },
  {
    speaker: '小王子',
    text: '我可以坐在这里吗？',
  },
  {
    speaker: '狐狸',
    text: '可以。不过，如果你愿意每天在同一时刻来，等待也会变成一件温柔的事。',
  },
];

export const FOX_TAMED_LINES: Line[] = [
  {
    speaker: '狐狸',
    text: '现在，风穿过麦田的声音，对我来说也不一样了。',
  },
  {
    speaker: '小王子',
    text: '我会记住的。记住麦子的颜色，也记住你。',
  },
];

export const LAMP_WAIT_LINE: Line = {
  speaker: '小王子',
  text: '灯要在天暗下来以后点。再等一会儿，晚霞还在山脊上。',
};

export const FINAL_LOCKED_LINE: Line = {
  speaker: '玫瑰',
  text: '还差一点光。去把星球上那些小小的心愿照料好吧。我会等你。',
};

export const ENDING_LINES: Line[] = [
  {
    speaker: '玫瑰',
    text: '你收集的星光，够我开一次花了。',
  },
  {
    speaker: '叙述',
    text: '玫瑰打开的时候，星球轻轻震了一下。像一颗心，终于学会了呼吸。',
    soft: true,
  },
  {
    speaker: '狐狸',
    text: '你要走了吗？',
  },
  {
    speaker: '小王子',
    text: '我会回来看麦田。风一吹，它就会替我想起你。',
  },
  {
    speaker: '玫瑰',
    text: '别把玻璃罩带走。留一点风给我，也留一点想念给你。',
  },
  {
    speaker: '叙述',
    text: 'B-612 又变小了一点。但这一次，它装得下整个宇宙。',
    soft: true,
  },
];

export const EPILOGUE_LINES: Line[] = [
  {
    speaker: '叙述',
    text: '在很远的地方，如果你抬头看见一颗会笑的星星，那大概就是 B-612。',
    soft: true,
  },
  {
    speaker: '小王子',
    text: '当你驯养了什么，就要永远对它负责。不过，想念不算负担。',
  },
];

export const IDLE_WHISPERS: string[] = [
  '风从麦田那边来，带着一点蜂蜜的味道。',
  '星星很轻。轻轻一碰，就会落下一小片光。',
  '玫瑰说，她今天不需要玻璃罩。她只是想看看云。',
  '远处的火山在打盹。别吵醒它。',
  '如果你走累了，就坐下来。星球会自己转。',
];
