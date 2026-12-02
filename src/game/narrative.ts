import type { PlanetId } from './progress';

export type Speaker = '小王子' | '玫瑰' | '狐狸' | '叙述' | '守灯人' | '商人' | '国王';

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

export const DEPARTURE_LINES: Line[] = [
  {
    speaker: '玫瑰',
    text: '四束星光，够我开一次花了。可是你带回来的，还只有一颗星球的故事。',
  },
  {
    speaker: '小王子',
    text: '你是说……让我走？',
  },
  {
    speaker: '玫瑰',
    text: '去星图上看看吧。点灯人、商人、国王，他们都在很小的星球上，守着很大的东西。',
  },
  {
    speaker: '叙述',
    text: '玫瑰把一片花瓣放进他手心。花瓣背面，浮起三颗小小的、还没有被命名的星。',
    soft: true,
  },
  {
    speaker: '玫瑰',
    text: '带三段故事回来。我想听的不是“别处”，是你亲眼见过的别处。',
  },
];

export const ROSE_WAITING_LINES = (remaining: number): Line[] => [
  {
    speaker: '玫瑰',
    text:
      remaining > 1
        ? `还差 ${remaining} 段故事。别急，星星不会催你。`
        : '还差最后一段故事。回来的时候，记得先抖落鞋上的星尘。',
  },
  { speaker: '小王子', text: '我会回来的。这次不是离开，是去把宇宙带回来给你。' },
];

export const FINAL_ENDING_LINES: Line[] = [
  {
    speaker: '叙述',
    text: '三颗星球的光，顺着围巾的末端回到了 B-612。玫瑰抬起头，像第一次看见夜空。',
    soft: true,
  },
  {
    speaker: '玫瑰',
    text: '你带回来的不是星星。是三颗星球记得你的方式。',
  },
  {
    speaker: '小王子',
    text: '点灯人教会我守夜。商人教会我，有些东西不能装进瓶子。国王教会我，放一个人走也是一种权力。',
  },
  {
    speaker: '玫瑰',
    text: '那你呢？你学会了什么？',
  },
  {
    speaker: '小王子',
    text: '我学会了，离开不是把谁留在原地。是走到很远的地方，仍然记得回来的路。',
  },
  {
    speaker: '叙述',
    text: '玫瑰打开的时候，整颗星球轻轻震了一下。像一颗心，终于学会了呼吸。',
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

export const ENDING_LINES: Line[] = FINAL_ENDING_LINES;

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

export const CHAPTER_ARRIVAL: Record<Exclude<PlanetId, 'b612'>, Line[]> = {
  lamplighter: [
    {
      speaker: '叙述',
      text: 'B-329 小得几乎装不下一个黄昏。可山脊上亮着一排灯，像有人把星星种进了土里。',
      soft: true,
    },
    {
      speaker: '守灯人',
      text: '你来啦。别站在暗处，灯会找不到你。',
    },
  ],
  merchant: [
    {
      speaker: '叙述',
      text: 'B-328 的空气中飘着旧木头、铜和糖的味道。每一只玻璃瓶里，都关着一颗不肯安静的小星星。',
      soft: true,
    },
    {
      speaker: '商人',
      text: '欢迎，欢迎。本店什么都有，除了免费的东西。',
    },
  ],
  king: [
    {
      speaker: '叙述',
      text: 'B-325 的王座比星球本身还高。国王坐在上面，像是坐在一枚刚刚落地的句号上。',
      soft: true,
    },
    {
      speaker: '国王',
      text: '啊，一个臣民。走近些，我命令你。',
    },
  ],
};

export const LAMPLIGHTER_MEET: Line[] = [
  {
    speaker: '守灯人',
    text: '这颗星球转得太快了。太阳每来一次，我就得点一次灯；太阳一走，我又得把它吹灭。',
  },
  {
    speaker: '小王子',
    text: '那您不累吗？',
  },
  {
    speaker: '守灯人',
    text: '累。可是总得有人记得，夜里该有一盏灯。',
  },
  {
    speaker: '小王子',
    text: '今天晚上，让我替您守着吧。',
  },
];

export const LAMPLIGHTER_LIGHT: Line[] = [
  {
    speaker: '叙述',
    text: '小王子踮起脚，把大灯点亮。光沿着灯路一阶一阶地跑下去，整颗星球像睁开了眼睛。',
    soft: true,
  },
  {
    speaker: '守灯人',
    text: '原来我的灯，从远处看是这个样子的。',
  },
  {
    speaker: '守灯人',
    text: '谢谢你。守夜的人最需要的，不是替班，是有人相信这盏灯值得守。',
  },
];

export const LAMPLIGHTER_AFTER: Line[] = [
  {
    speaker: '守灯人',
    text: '去吧。下次路过，不必带礼物。带一个故事就好。',
  },
];

export const MERCHANT_MEET: Line[] = [
  {
    speaker: '商人',
    text: '星星，星星！会发光的、不会灭的、适合挂在客厅的。你买哪一颗？',
  },
  {
    speaker: '小王子',
    text: '星星也可以卖吗？',
  },
  {
    speaker: '商人',
    text: '当然。只要数得清，就能卖。来，替我数数这三罐——我的账本今天不太听话。',
  },
];

export const MERCHANT_COUNT_LINES: Line[][] = [
  [
    { speaker: '小王子', text: '第一罐：一百零三颗。有一颗在打喷嚏。' },
    { speaker: '商人', text: '一百零三。记下了。别漏掉躲在瓶底的那颗。' },
  ],
  [
    { speaker: '小王子', text: '第二罐：一百零三颗。可是有一颗在哭。' },
    { speaker: '商人', text: '哭的也算。只要它还在我的仓库里。' },
  ],
  [
    { speaker: '小王子', text: '第三罐……是空的。' },
    { speaker: '商人', text: '空的？不可能。我明明把它锁得很好。' },
  ],
];

export const MERCHANT_COMPLETE: Line[] = [
  {
    speaker: '小王子',
    text: '有些星星不需要被数清。它们只是路过，看了一眼，就走了。',
  },
  {
    speaker: '商人',
    text: '那我岂不是亏了？',
  },
  {
    speaker: '小王子',
    text: '不。你抬头的时候，它们还在。',
  },
  {
    speaker: '叙述',
    text: '商人第一次放下算盘。玻璃瓶里的小星星们轻轻碰了一下，像在鼓掌。',
    soft: true,
  },
];

export const MERCHANT_AFTER: Line[] = [
  {
    speaker: '商人',
    text: '下次来，我给你留一颗不标价的。别告诉别的客人。',
  },
];

export const KING_MEET: Line[] = [
  {
    speaker: '国王',
    text: '我命令你走近。很好。现在，我命令你坐下。',
  },
  {
    speaker: '小王子',
    text: '可是这里只有一把椅子。',
  },
  {
    speaker: '国王',
    text: '那就命令椅子让你一半。国王的命令，总是要有人执行才算数。',
  },
];

export const KING_SUNDIAL: Line[] = [
  {
    speaker: '国王',
    text: '我命令太阳在三点钟落下。它总是迟到。',
  },
  {
    speaker: '小王子',
    text: '也许太阳不是不听话。它只是有自己的路。',
  },
  {
    speaker: '国王',
    text: '……那我至少可以命令自己，等它回来。',
  },
];

export const KING_COMPLETE: Line[] = [
  {
    speaker: '国王',
    text: '你要走了。我命令你留下。',
  },
  {
    speaker: '小王子',
    text: '陛下，命令一个人留下，和让一个人愿意回来，是两件不同的事。',
  },
  {
    speaker: '国王',
    text: '……那么，我命令你自由。',
  },
  {
    speaker: '叙述',
    text: '国王把权杖放到一边，第一次像一个普通的老人那样，朝远去的旅人挥了挥手。',
    soft: true,
  },
];

export const KING_AFTER: Line[] = [
  {
    speaker: '国王',
    text: '下次来，不必行礼。直接坐下，那也是一道命令。',
  },
];

export const FOX_MEMORY_LINES: Record<Exclude<PlanetId, 'b612'>, Line[]> = {
  lamplighter: [
    { speaker: '狐狸', text: '灯亮起来的时候，我想起你的围巾。都是那种会在风里晃、却不会灭的东西。' },
  ],
  merchant: [
    { speaker: '狐狸', text: '这个商人想把所有东西都装进瓶子。幸好，麦子的香味装不进去。' },
  ],
  king: [
    { speaker: '狐狸', text: '他命令你留下，你没有留下。可你答应会回来。对狐狸来说，答应就够了。' },
  ],
};
