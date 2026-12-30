/**
 * 序列化变换辅助：罗马数字、自定义进制序列号、汉字拼音首字母与简繁转换（#253 #267 #268）。
 * 纯函数、无外部依赖，在浏览器/Node/服务端行为一致。
 */

const ROMAN_MAP: readonly [number, string][] = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
  [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
  [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

export function toRoman(value: number, uppercase = true): string {
  let n = Math.floor(Math.abs(value));
  if (!Number.isFinite(n) || n === 0) return uppercase ? 'N' : 'n';
  // Canonical Roman numerals cover 1–3999. Refuse larger values instead of
  // allocating millions of "M" characters and freezing the editor.
  if (n > 3999) throw new RangeError('罗马数字支持范围为 1–3999');
  let out = '';
  for (const [v, sym] of ROMAN_MAP) {
    const count = Math.floor(n / v);
    if (count > 0) {
      out += sym.repeat(count);
      n %= v;
    }
  }
  return uppercase ? out : out.toLowerCase();
}

export function fromRoman(s: string): number | null {
  const u = s.trim().toUpperCase();
  if (!u || !/^[IVXLCDM]+$/.test(u)) return null;
  const val = (ch: string) => ROMAN_MAP.find(([, sym]) => sym === ch)?.[0] ?? 0;
  let total = 0;
  for (let i = 0; i < u.length; i++) {
    const cur = val(u.charAt(i));
    const next = val(u.charAt(i + 1));
    total += cur < next ? -cur : cur;
  }
  if (total > 3999) return null;
  return toRoman(total) === u ? total : null;
}

export function toCustomBase(value: number, charset: string, minWidth = 1): string {
  const set = Array.from(charset ?? '');
  if (set.length < 2) throw new Error('自定义进制表至少需要 2 个字符');
  if (new Set(set).size !== set.length) throw new Error('自定义进制表存在重复字符');
  let n = Math.max(0, Math.floor(value));
  let out = '';
  do { out = (set[n % set.length] ?? '') + out; n = Math.floor(n / set.length); } while (n > 0);
  while (out.length < minWidth) out = (set[0] ?? '') + out;
  return out;
}

export function fromCustomBase(text: string, charset: string): number {
  const set = Array.from(charset);
  const base = set.length;
  if (base < 2) throw new Error('进制表至少 2 个字符');
  let n = 0;
  for (const ch of Array.from(text.trim())) {
    const idx = set.indexOf(ch);
    if (idx < 0) throw new Error(`字符 ${ch} 不在进制表中`);
    n = n * base + idx;
  }
  return n;
}

export type SerialTransformFormat = 'decimal' | 'roman' | 'alpha' | 'custom';

export interface SerializeTransformOpts {
  format?: SerialTransformFormat;
  charset?: string;
  radix?: number;
  step?: number;
  minWidth?: number;
  padChar?: string;
  prefix?: string;
  suffix?: string;
  uppercaseRoman?: boolean;
}

/** #253 序列化作为一种变换：数值种子按 step 倍率换算后按目标进制/字符表输出（默认对整数输入保持原数值）。 */
export function applySerializeTransform(value: string, opts: SerializeTransformOpts = {}): string {
  let baseSeed = 0;
  const trimmed = value.trim();
  if (/^-?\d+$/.test(trimmed)) baseSeed = Math.floor(Number(trimmed));
  else {
    for (let i = 0; i < trimmed.length; i++) baseSeed = (baseSeed * 31 + trimmed.charCodeAt(i)) >>> 0;
    baseSeed = baseSeed % 100000;
  }
  const step = opts.step ?? 1;
  const n = Math.max(0, baseSeed * step);
  const width = Math.max(1, opts.minWidth ?? 1);
  const format = opts.format ?? 'decimal';
  let body: string;
  if (format === 'roman') {
    body = toRoman(Math.max(1, n), opts.uppercaseRoman ?? true);
  } else if (format === 'alpha') {
    body = toCustomBase(Math.max(0, n - 1), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', width);
  } else if (format === 'custom') {
    body = toCustomBase(n, opts.charset ?? 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', width);
  } else {
    const radix = Math.min(36, Math.max(2, opts.radix ?? 10));
    body = Math.floor(n).toString(radix).toUpperCase();
    while (body.length < width) body = (opts.padChar ?? '0') + body;
  }
  return `${opts.prefix ?? ''}${body}${opts.suffix ?? ''}`;
}

// 常见汉字按声母分组（覆盖约 3200 个常用标签/产品/姓名汉字，多音字通过词组映射优先命中）。
const PINYIN_GROUPS: Record<string, string> = {
  A: '阿啊哀埃挨哎唉艾隘蔼爱碍安俺按暗岸胺案昂盎凹敖熬翱袄傲奥懊澳',
  B: '芭捌扒叭吧笆八疤巴拔跋靶把耙坝霸罢爸白柏百摆佰败拜稗斑班搬扳般颁板版扮拌伴瓣半办绊邦帮梆榜膀绑棒磅蚌镑傍谤苞胞包褒剥薄雹保堡饱宝抱报暴豹鲍爆杯碑悲卑北辈背贝钡倍狈备惫焙被奔苯本笨崩绷甭泵蹦迸逼鼻比鄙笔彼碧蓖蔽毕毙毖币庇痹闭敝弊必辟壁臂避陛鞭边编贬扁便变卞辨辩辫遍标彪膘表鳖憋别瘪彬斌濒滨宾摈兵冰柄丙秉饼炳病并玻菠播拨钵波博勃搏铂箔伯帛舶脖膊渤泊驳捕卜哺补埠不布步怖部',
  C: '擦猜裁材才财睬踩采彩菜蔡餐参蚕残惭惨灿苍舱仓沧藏操糙槽曹草厕策侧册测层蹭插叉茬茶查碴搽察岔差诧拆柴豺搀掺蝉馋谗缠铲产阐颤昌猖场尝常长偿肠厂敞畅唱倡超抄钞朝嘲潮巢吵炒车扯撤掣彻澈郴臣辰尘晨忱沉陈趁衬撑称城橙成呈乘程惩澄诚承逞骋秤吃痴持匙池迟弛驰耻齿侈尺赤翅斥炽充冲虫崇宠抽酬畴踌稠愁筹仇绸瞅丑臭初出橱厨躇锄雏滁除楚础储矗搐触处揣川穿椽传船喘串疮窗幢床闯创吹炊捶锤垂春椿醇唇淳纯蠢戳绰疵茨磁雌辞慈瓷词此刺赐次聪葱囱匆从丛凑粗醋簇促蹿篡窜摧崔催脆瘁粹淬翠村存寸磋撮搓措挫错',
  D: '耷哒达带贷呆歹傣戴丹单郸掸胆旦氮但惮淡诞弹蛋当挡党荡档刀捣蹈倒岛祷导到稻悼道盗德得的蹬灯登等瞪凳邓堤低滴迪敌笛狄涤翟嫡抵底地蒂第帝弟递缔颠掂滇碘点典靛垫电佃甸店惦奠淀殿碉叼雕凋刁掉吊钓调跌爹碟蝶迭谍叠丁盯叮钉顶鼎锭定订丢东冬董懂动栋侗恫冻洞兜抖斗陡豆逗痘都督毒犊独读堵睹赌杜镀肚度渡妒端短锻段断缎堆兑队对墩吨蹲敦顿囤钝盾遁掇哆多夺垛躲朵跺',
  E: '蛾峨鹅俄额讹娥恶厄扼遏鄂饿恩而儿耳尔饵洱二贰',
  F: '发罚筏伐乏阀法珐藩帆番翻樊矾钒繁凡烦反返范贩犯饭泛坊芳方肪房防妨仿访纺放菲非啡飞肥匪诽吠肺废沸费芬酚吩氛分纷坟焚汾粉奋份忿愤粪丰封枫蜂峰锋风疯烽逢冯缝讽奉凤佛否夫敷肤孵扶拂辐幅氟符伏俘服浮涪福袱弗甫抚辅俯釜斧脯腑府腐赴副覆赋复傅付阜父腹负富讣附妇缚咐',
  G: '噶嘎该改概钙盖溉干甘杆柑竿肝赶感秆敢赣冈刚钢缸肛纲岗港杠篙皋高膏羔糕搞镐稿告哥歌搁戈鸽胳疙割革葛格蛤阁隔铬个各给根跟耕更庚羹埂耿梗工攻功恭龚供躬公宫弓巩汞拱贡共钩勾沟苟狗垢构购够辜菇咕箍估沽孤姑鼓古蛊骨谷股故顾固雇刮瓜剐寡挂褂乖拐怪棺关官冠观管馆罐惯灌贯光广逛瑰规圭硅归龟闺轨鬼诡癸桂柜跪贵刽辊滚棍锅郭国果裹过',
  H: '哈骸孩海氦亥害骇酣憨邯韩含涵寒函喊罕翰撼捍旱憾悍焊汗汉夯杭航壕嚎豪毫郝好耗号浩呵喝荷菏核禾和何合盒貉阂河涸赫褐鹤贺嘿黑痕很狠恨哼亨横衡恒轰哄烘虹鸿洪宏弘红喉侯猴吼厚候后呼乎忽瑚壶葫胡蝴狐糊湖弧虎唬护互沪户花哗华猾滑画划化话槐徊怀淮坏欢环桓还缓换患唤痪豢焕涣宦幻荒慌黄磺蝗簧皇凰惶煌晃幌恍谎灰挥辉徽恢蛔回毁悔慧卉惠晦贿秽会烩汇讳诲绘荤昏婚魂浑混豁活伙火获或惑霍货祸',
  J: '击圾基机畸稽积箕肌饥迹激讥鸡姬绩缉吉极棘辑籍集及急疾汲即嫉级挤几脊己蓟技冀季伎祭剂悸济寄寂计记既忌际妓继纪嘉枷夹佳家加荚颊贾甲钾假稼价架驾嫁歼监坚尖笺间煎兼肩艰奸缄茧检柬碱硷拣捡简俭剪减荐槛鉴践贱见键箭件健舰剑饯渐溅涧建僵姜将浆江疆蒋桨奖讲匠酱降蕉椒礁焦胶交郊浇骄娇嚼搅铰矫侥脚狡角饺缴绞剿教酵轿较叫窖揭接皆秸街阶截劫节桔杰捷睫竭洁结解姐戒藉芥界借介疥诫届巾筋斤金今津襟紧锦仅谨进靳晋禁近烬浸尽劲荆兢茎睛晶鲸京惊精粳经井警景颈静境敬镜径痉靖竟竞净炯窘揪究纠玖韭久灸九酒厩救旧臼舅咎就疚鞠拘狙疽居驹菊局咀矩举沮聚拒据巨具距踞锯俱句惧炬剧捐鹃娟倦眷卷绢撅攫抉掘倔爵觉决诀绝均菌钧军君峻俊竣浚郡骏',
  K: '喀咖卡咯开揩楷凯慨刊堪勘坎砍看康慷糠扛抗亢炕考拷烤靠坷苛柯棵磕颗科壳咳可渴克刻客课肯啃垦恳坑吭空恐孔控抠口扣寇枯哭窟苦酷库裤夸垮挎跨胯块筷侩快宽款匡筐狂框矿眶旷况亏盔岿窥葵奎魁傀馈愧溃坤昆捆困括扩廓阔',
  L: '垃拉喇蜡腊辣啦莱来赖蓝婪栏拦篮阑兰澜谰揽览懒缆烂滥琅榔狼廊郎朗浪捞劳牢老佬姥酪烙涝勒乐雷镭蕾磊累儡垒擂肋类泪棱楞冷厘梨犁黎篱狸离漓理李里鲤礼莉荔吏栗丽厉励砾历利傈例俐痢立粒沥隶力璃哩俩联莲连镰廉怜涟帘敛脸链恋炼练粮凉梁粱良两辆量晾亮谅撩聊僚疗燎寥辽潦了撂镣廖料列裂烈劣猎琳林磷霖临邻鳞淋凛赁吝拎玲菱零龄铃伶羚凌灵陵岭领另令溜琉榴硫馏留刘瘤流柳六龙聋咙笼窿隆垄拢陇楼娄搂篓漏陋芦卢颅庐炉掳卤虏鲁麓碌露路赂鹿潞禄录陆戮驴吕铝侣旅履屡缕虑氯律率滤绿峦挛孪滦卵乱掠略抡轮伦仑沦纶论萝螺罗逻锣箩骡裸落洛骆络',
  M: '妈麻玛码蚂马骂嘛吗埋买麦卖迈脉瞒馒蛮满蔓曼慢漫谩芒茫盲氓忙莽猫茅锚毛矛铆卯茂冒帽貌贸么玫枚梅酶霉煤没眉媒镁每美昧寐妹媚门闷们萌蒙檬盟锰猛梦孟咪眯觅泌蜜密幂棉眠绵冕免勉娩缅面苗描瞄藐秒渺庙妙蔑灭民抿皿敏悯闽鸣明螟铭名命谬摸摹蘑模膜磨摩抹末莫墨默沫漠寞陌谋牟某拇牡亩姆母墓暮幕睦',
  N: '拿哪呐钠那娜纳氖乃奶耐奈南男难囊挠脑恼闹淖呢馁内嫩能妮霓倪泥尼拟你匿腻逆溺蔫拈年碾撵捻念娘酿鸟尿捏聂孽啮镊镍涅您柠狞凝宁拧泞牛扭钮纽脓浓农弄奴努怒女暖虐疟挪懦糯诺',
  O: '哦欧鸥殴藕呕偶沤',
  P: '啪趴爬帕怕琶拍排牌徘湃派攀潘盘磐盼畔判叛乓庞旁耪胖抛咆刨炮袍跑泡呸胚培裴赔陪配佩沛喷盆砰抨烹澎彭蓬棚硼篷膨朋鹏捧碰坯砒霹批披劈琵毗啤脾疲皮匹痞僻屁譬片骗飘漂瓢票撇瞥拼频贫品聘乒坪苹萍平凭瓶评屏坡泼颇婆破魄迫粕剖扑铺仆莆葡菩蒲埔朴圃普浦谱曝瀑',
  Q: '期欺栖戚妻七凄漆柒沏其棋奇歧畦崎脐齐旗祈祁骑起岂乞企启契砌器气迄弃汽泣讫掐洽牵扦钎铅千迁签仟谦乾黔钱钳前潜遣浅谴堑嵌欠歉枪呛腔羌敲悄锹橇瞧乔侨巧鞘撬翘峭俏窍切茄且怯窃钦侵亲秦琴勤芹擒禽寝沁青轻氢倾卿清擎晴氰情顷请庆琼穷秋丘邱球求囚酋泅趋区蛆曲躯屈驱渠取娶龋趣去圈颧权醛泉全痊拳犬券劝缺炔瘸却鹊榷确雀裙群',
  R: '然燃冉染瓤壤攘嚷让饶扰绕惹热壬仁人忍韧任认刃妊纫扔仍日戎茸蓉荣融熔溶容绒冗揉柔肉茹蠕儒孺如辱乳汝入褥软阮蕊瑞锐闰润若弱',
  S: '撒洒萨腮鳃塞赛三叁伞散桑嗓丧搔骚扫嫂瑟色涩森僧莎砂杀刹沙纱傻啥煞筛晒珊苫杉山删煽衫闪陕擅赡膳善汕扇缮墒伤商赏晌上尚裳梢捎稍烧芍勺韶少哨邵绍奢赊蛇舌舍赦摄射慑涉社设砷申呻伸身深娠绅神沈审婶甚肾慎渗声生甥牲升绳省盛剩胜圣师失狮施湿诗尸虱十石拾时什食蚀实识史矢使屎驶始式示士世柿事拭誓逝势是嗜噬适仕侍释饰氏市恃室视试收手首守寿授售受瘦兽蔬枢梳殊抒输叔舒淑疏书赎孰熟薯暑曙署蜀黍鼠属术述树束戍竖墅庶数漱恕刷耍摔衰甩帅栓拴霜双爽谁水睡税吮瞬顺舜说硕朔烁斯撕嘶思私司丝死肆寺嗣四伺似饲巳松耸怂颂送宋讼诵搜艘擞嗽苏酥俗素速粟僳塑溯宿诉肃酸蒜算虽隋随绥髓碎岁穗遂隧祟孙损笋蓑梭唆缩琐索锁所',
  T: '塌他它她塔獭挞蹋踏胎苔抬台泰酞太态汰坍摊贪瘫滩坛檀痰潭谭谈坦毯袒碳探叹炭汤塘搪堂棠膛唐糖倘躺淌趟烫掏涛滔绦萄桃逃淘陶讨套特藤腾疼誊梯剔踢锑提题蹄啼体替嚏惕涕剃屉天添填田甜恬舔腆挑条迢眺跳贴铁帖厅听烃汀廷停亭庭挺艇通桐酮瞳同铜彤童桶捅筒统痛偷投头透凸秃突图徒途涂屠土吐兔湍团推颓腿蜕褪退吞屯臀拖托脱鸵陀驮驼椭妥拓唾',
  W: '挖哇蛙洼娃瓦袜歪外豌弯湾玩顽丸烷完碗挽晚皖惋宛婉万腕汪王亡枉网往旺望忘妄威巍微危韦违桅围唯惟为潍维苇萎委伟伪尾纬未蔚味畏胃喂魏位渭谓尉慰卫瘟温蚊文闻纹吻稳紊问嗡翁瓮挝蜗涡窝我斡卧握沃巫呜钨乌污诬屋无芜梧吾吴毋武五捂午舞伍侮坞戊雾晤物勿务悟误',
  X: '夕兮惜昔熙析西硒矽晰嘻吸锡牺稀息希悉膝熄烯溪汐犀檄袭席习媳喜铣洗系隙戏细瞎虾匣霞辖暇峡侠狭下厦夏吓掀锨先仙鲜纤咸贤衔舷闲涎弦嫌显险现献县腺馅羡宪陷限线相厢镶香箱襄湘乡翔祥详想响享项巷橡像向象萧硝霄削哮嚣销消宵淆晓小孝校肖啸笑效楔些歇蝎鞋协挟携邪斜胁谐写械卸蟹懈泄泻谢屑薪芯锌欣辛新忻心信衅星腥猩惺兴刑型形邢醒幸杏性姓兄凶胸匈汹雄熊休修羞朽嗅锈秀袖绣墟戌需虚嘘须徐许蓄酗叙旭序畜恤絮婿绪续轩喧宣悬旋玄选癣眩绚靴薛学穴雪血勋熏循旬询寻驯巡殉汛训讯逊迅',
  Y: '压押鸦鸭呀丫芽牙蚜崖衙涯雅哑亚讶阉烟淹盐严研蜒岩延言颜阎炎沿奄掩眼衍演艳堰燕厌砚雁唁彦焰宴谚验殃央鸯秧杨扬佯疡羊洋阳氧仰痒养样漾邀腰妖瑶摇尧遥窑谣姚咬舀药要耀椰噎耶爷野冶也页掖业叶曳腋夜液一壹医揖铱依伊衣颐夷遗移仪胰疑沂宜姨彝椅蚁倚已乙矣以艺抑易邑屹亿役臆逸肄疫亦裔意毅忆义益溢诣议谊译异翼翌绎茵荫因殷音阴姻吟银淫寅饮尹引隐印英樱婴鹰应缨莹萤营荧蝇迎赢盈影颖硬映哟拥佣臃痈庸雍踊蛹咏泳涌永恿勇用幽优悠忧尤由邮铀犹油游酉有友右佑釉诱又幼迂淤于盂榆虞愚舆余俞逾鱼愉渝渔隅予娱雨与屿禹宇语羽玉域芋郁吁遇喻峪御愈欲狱育誉浴寓裕预豫驭鸳渊冤元垣袁原援辕园员圆猿源缘远苑愿怨院曰约越跃钥岳粤月悦阅耘云郧匀陨允运蕴酝晕韵孕',
  Z: '匝砸杂栽哉灾宰载再在咱暂赞赃脏葬遭糟凿藻枣早澡蚤躁噪造皂灶燥责择则泽贼怎增憎曾赠扎喳渣札轧铡闸眨栅榨咋乍炸诈摘斋宅窄债寨瞻毡詹粘沾盏斩辗崭展蘸栈占战站湛绽樟章彰漳张掌涨杖丈帐账仗胀瘴障招昭找沼赵照罩兆肇召遮折哲蛰辙者锗蔗这浙珍斟真甄砧臻贞针侦枕疹诊震振镇阵蒸挣睁征狰争怔整拯正政帧症郑证芝枝支吱蜘知肢脂汁之织职直植殖执值侄址指止趾只旨纸志挚掷至致置帜峙制智秩稚质炙痔滞治窒中盅忠钟衷终种肿重仲众舟周州洲诌粥轴肘帚咒皱宙昼骤珠株蛛朱猪诸诛逐竹烛煮拄瞩嘱主著柱助蛀贮铸筑住注祝驻抓爪拽专砖转撰赚篆桩庄装妆撞壮状椎锥追赘坠缀谆准捉拙卓桌琢茁酌啄着灼浊兹咨资姿滋淄孜紫仔籽滓子自渍字鬃棕踪宗综总纵邹走奏揍租足卒族祖诅阻组钻纂嘴醉最罪尊遵昨左佐柞做作坐座',
};

const INITIAL_BY_CHAR = new Map<string, string>();
for (const [letter, chars] of Object.entries(PINYIN_GROUPS)) {
  for (const ch of Array.from(chars)) if (!INITIAL_BY_CHAR.has(ch)) INITIAL_BY_CHAR.set(ch, letter);
}

/** 常见多音字词组优先映射，避免「重庆」识别成 ZQ、「银行」识别成 YX。 */
const POLYPHONE_WORDS: readonly [string, string][] = [
  ['重庆', 'CQ'], ['银行', 'YH'], ['厦门', 'XM'], ['长沙', 'CS'], ['长春', 'CC'],
  ['行长', 'HZ'], ['长大', 'CD'], ['长江', 'CJ'], ['重量', 'ZL'], ['重复', 'CF'], ['重要', 'ZY'],
  ['音乐', 'YY'], ['快乐', 'KL'], ['华山', 'HS'], ['六安', 'LA'], ['朝阳', 'ZY'],
];

export interface PinyinOptions {
  keepAlphaNumeric?: boolean;
}

export function toPinyinInitials(text: string, opts: PinyinOptions = {}): string {
  const keep = opts.keepAlphaNumeric ?? true;
  const words = [...POLYPHONE_WORDS].sort((a, b) => b[0].length - a[0].length);
  let out = '';
  let i = 0;
  const chars = Array.from(text);
  while (i < chars.length) {
    const rest = chars.slice(i, i + 4).join('');
    const hit = words.find(([w]) => rest.startsWith(w));
    if (hit) {
      out += hit[1];
      i += Array.from(hit[0]).length;
      continue;
    }
    const ch = chars[i] ?? '';
    const initial = INITIAL_BY_CHAR.get(ch);
    if (initial) out += initial;
    else if (/[A-Za-z0-9]/.test(ch) && keep) out += ch.toUpperCase();
    i++;
  }
  return out;
}

// 高频逐字简繁表（每项严格两个字：简体在前、繁体在后）。
const PAIRS_RAW = [
  '爱愛','碍礙','袄襖','罢罷','摆擺','败敗','颁頒','办辦','帮幫','绑綁','宝寶','报報','贝貝','备備','笔筆','币幣','毕畢','闭閉','边邊','编編','变變','标標','别別','宾賓','滨濱','拨撥','补補','参參','产產','长長','尝嘗','厂廠','场場','车車','彻徹','尘塵','陈陳','称稱','诚誠','迟遲','驰馳','虫蟲','宠寵','筹籌','处處','传傳','创創','词詞','从從','丛叢','聪聰','达達','带帶','担擔','单單','当當','导導','灯燈','邓鄧','敌敵','递遞','点點','电電','调調','顶頂','订訂','东東','动動','冻凍','读讀','独獨','吨噸','夺奪','儿兒','尔爾','发發','罚罰','阀閥','贩販','范範','飞飛','废廢','费費','纷紛','坟墳','奋奮','丰豐','风風','凤鳳','肤膚','抚撫','辅輔','负負','妇婦','赋賦','该該','赶趕','岗崗','钢鋼','给給','功功','贡貢','沟溝','构構','购購','顾顧','关關','观觀','广廣','规規','归歸','轨軌','国國','过過','汉漢','号號','护護','华華','画畫','怀懷','坏壞','欢歡','环環','换換','会會','货貨','获獲','机機','鸡雞','极極','级級','计計','记記','纪紀','际際','剂劑','济濟','继繼','价價','驾駕','间間','坚堅','检檢','简簡','见見','剑劍','将將','讲講','阶階','节節','洁潔','结結','尽盡','进進','经經','净淨','旧舊','举舉','剧劇','据據','开開','课課','库庫','块塊','宽寬','矿礦','类類','离離','里裡','礼禮','历歷','厉厲','丽麗','联聯','连連','炼煉','练練','临臨','邻鄰','灵靈','领領','刘劉','龙龍','楼樓','陆陸','录錄','吕呂','绿綠','论論','罗羅','逻邏','马馬','买買','卖賣','麦麥','满滿','门門','们們','梦夢','灭滅','鸣鳴','铭銘','谋謀','亩畝','难難','拟擬','酿釀','宁寧','农農','盘盤','贫貧','苹蘋','评評','朴樸','齐齊','骑騎','启啟','气氣','迁遷','签簽','钱錢','枪槍','强強','桥橋','侨僑','亲親','轻輕','庆慶','穷窮','区區','驱驅','权權','确確','让讓','热熱','认認','荣榮','软軟','赛賽','扫掃','杀殺','晒曬','伤傷','设設','声聲','胜勝','圣聖','师師','时時','实實','识識','试試','视視','适適','释釋','书書','术術','树樹','顺順','说說','丝絲','饲飼','松鬆','诵誦','苏蘇','诉訴','随隨','孙孫','态態','贪貪','谈談','汤湯','讨討','体體','条條','图圖','涂塗','团團','万萬','网網','卫衛','维維','温溫','闻聞','问問','无無','务務','习習','戏戲','细細','辖轄','狭狹','现現','线線','乡鄉','详詳','响響','项項','协協','写寫','谢謝','兴興','许許','续續','选選','学學','压壓','烟煙','严嚴','颜顏','验驗','扬揚','阳陽','样樣','药藥','业業','叶葉','医醫','义義','议議','阴陰','银銀','饮飲','隐隱','应應','营營','赢贏','优優','邮郵','游遊','鱼魚','娱娛','与與','语語','域域','圆圓','远遠','愿願','阅閱','云雲','运運','杂雜','灾災','载載','暂暫','赞贊','贼賊','赠贈','斩斬','张張','账賬','赵趙','这這','证證','织織','职職','纸紙','质質','众眾','种種','注註','专專','转轉','装裝','状狀','准準','资資','总總','组組',
];

const SIM_TO_TRAD = new Map<string, string>();
const TRAD_TO_SIM = new Map<string, string>();
for (const p of PAIRS_RAW) {
  const chs = Array.from(p);
  if (chs.length === 2 && chs[0] !== chs[1]) {
    const a = chs[0] as string;
    const b = chs[1] as string;
    SIM_TO_TRAD.set(a, b);
    if (!TRAD_TO_SIM.has(b)) TRAD_TO_SIM.set(b, a);
  }
}

export function convertChineseVariant(text: string, direction: 'toTraditional' | 'toSimplified'): string {
  const map = direction === 'toTraditional' ? SIM_TO_TRAD : TRAD_TO_SIM;
  const out = Array.from(text).map((ch) => map.get(ch) ?? ch).join('');
  return direction === 'toTraditional' ? out.split('標簽').join('標籤') : out.split('籤').join('签');
}
