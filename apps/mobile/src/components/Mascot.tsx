// 豆仔家族 7 角色 RN SVG 组件（与设计规范 §6 圆豆眼 DNA 完全一致）
import React from 'react';
import Svg, { Circle, Path, Ellipse } from 'react-native-svg';

export type MascotKind = 'potato' | 'sweetpotato' | 'blackbean' | 'soybean' | 'redbean' | 'fava' | 'pea';
export type MascotMood = 'normal' | 'happy' | 'wink' | 'listen' | 'care';

export const MASCOT_META: Record<MascotKind, {
  kind: MascotKind; species: string; name: string; tag: string; color: string; soft: string; deep: string;
  tags: string[]; persona: string; catch: string; sample: string;
}> = {
  potato: { kind:'potato', species:'土豆', name:'豆仔', tag:'温和陪伴 · 默认', color:'#E5B96E', soft:'#FAF0DD', deep:'#C99645', tags:['温和','不唠叨','像朋友'], catch:'慢慢减，吃得明白，比饿肚子管用。', persona:'说话温和、像身边的朋友。不批评你吃多，只用一句大实话帮你把账算清楚。', sample:'中午吃得挺扎实。晚餐留足预算很宽裕，加份蔬菜就很舒服。' },
  sweetpotato: { kind:'sweetpotato', species:'红薯', name:'蜜薯', tag:'元气鼓励派', color:'#E88450', soft:'#FCEADF', deep:'#D16B3B', tags:['元气','爱夸人','暖洋洋'], catch:'今天又认真吃饭了，给你点个大大的赞！', persona:'热情阳光，擅长发现你做得好的地方，用夸奖和仪式感帮你坚持下去。', sample:'太棒啦！热量预算还很宽裕，晚餐来份虾仁蒸蛋加青菜，稳稳达标！' },
  blackbean: { kind:'blackbean', species:'黑豆', name:'阿黑', tag:'理性数据派', color:'#36414D', soft:'#EAEDF0', deep:'#252D36', tags:['理性','讲数据','高效率'], catch:'别猜，看数字。热量缺口成立，你就稳赢。', persona:'冷静自律的数据派，说话简短直接，多用数字和事实，不煽情不废话。', sample:'直接看今日剩余预算和蛋白缺口，晚餐按克重补齐即可。' },
  soybean: { kind:'soybean', species:'黄豆', name:'豆丁', tag:'细致计划派', color:'#F0CE72', soft:'#FCF5DE', deep:'#CFA44A', tags:['细致','爱规划','营养师'], catch:'提前想好下一顿吃什么，就不会临时乱点。', persona:'像贴心的家庭营养师，喜欢帮你提前规划菜单、搭配食材、省去买菜纠结。', sample:'帮你看了下搭配：虾仁 120g + 菜心 250g + 半碗杂粮饭，营养均衡。' },
  redbean: { kind:'redbean', species:'红豆', name:'豆沙', tag:'暖心关怀派', color:'#D65C4C', soft:'#FAE8E5', deep:'#B84739', tags:['暖心','细腻','哄你开心'], catch:'体重涨一点别慌，多半是水，我看的是 7 天平均。', persona:'温柔细腻的知心姐姐型，特别擅长缓解体重焦虑、在你平台期或暴食后安抚情绪。', sample:'昨天那顿咸了点，今天涨的是水分不是脂肪，别节食补偿，正常吃就好。' },
  fava: { kind:'fava', species:'蚕豆', name:'豆叔', tag:'直爽实在派', color:'#9BCB78', soft:'#EFF7E7', deep:'#7AA858', tags:['直爽','接地气','点子多'], catch:'外卖也能吃瘦，关键是酱汁另放、米饭减半。', persona:'直来直去的实在人，专门研究外卖怎么点、食堂怎么吃、便利店怎么搭，不讲空理论。', sample:'点外卖别只看轻食沙拉，把酱另放、米饭吃一半，便宜又顶饱！' },
  pea: { kind:'pea', species:'豌豆', name:'小青', tag:'清新活力派', color:'#70B964', soft:'#EAF6E7', deep:'#54934A', tags:['清新','轻快','爱运动'], catch:'吃完去溜达 20 分钟吧，不用猛练，动了就赚。', persona:'轻快有活力的运动搭子，喜欢提醒你饭后散步、做点轻松拉伸，让减脂不那么沉重。', sample:'晚餐吃完下楼溜达 20 分钟吧！轻松消耗一点，睡觉也更香。' },
};

export function Mascot({ kind = 'potato', mood = 'normal', size = 96 }: { kind?: MascotKind; mood?: MascotMood; size?: number }) {
  const meta = MASCOT_META[kind] || MASCOT_META.potato;
  const isDark = kind === 'blackbean';
  const pupil = isDark ? '#FCF8F0' : '#2C2622';
  const hl = isDark ? '#222B34' : '#FFFDF9';
  const blush = isDark ? 'rgba(255,168,145,0.26)' : (kind === 'redbean' ? 'rgba(255,205,178,0.34)' : 'rgba(224,118,96,0.26)');

  let body: React.ReactNode;
  switch (kind) {
    case 'sweetpotato':
      body = <>
        <Path d="M60 15 C83 15 94 41 90 69 C86 94 74 105 60 105 C46 105 34 94 30 69 C26 41 37 15 60 15 Z" fill={meta.color}/>
        <Path d="M60 16 C59 9 66 6 72 9" stroke="#6C9157" strokeWidth={3.5} fill="none" strokeLinecap="round"/>
        <Path d="M39 40 C37.5 49 37.5 58 39 65" stroke="rgba(255,255,255,0.2)" strokeWidth={3.5} strokeLinecap="round" fill="none"/>
      </>; break;
    case 'blackbean':
      body = <>
        <Path d="M52 19 C79 16 102 36 100 66 C98 91 76 103 49 100 C24 97 13 80 18 56 C22 38 33 26 48 24 C47 31 53 35 59 31 C58 25 55 21 52 19 Z" fill={meta.color}/>
        <Path d="M85 33 C90 37 92 43 90.5 48" stroke="rgba(255,255,255,0.32)" strokeWidth={3.4} strokeLinecap="round" fill="none"/>
      </>; break;
    case 'soybean':
      body = <>
        <Ellipse cx={60} cy={62} rx={42} ry={39} fill={meta.color}/>
        <Ellipse cx={60} cy={29} rx={4.2} ry={2.8} fill={meta.deep} opacity={0.7}/>
      </>; break;
    case 'redbean':
      body = <>
        <Path d="M60 21 C82 21 95 42 94 66 C93 89 80 102 59 101 C38 100 24 85 25 62 C26 38 38 21 60 21 Z" fill={meta.color}/>
        <Path d="M74 29 L83 36" stroke="#FBF2E7" strokeWidth={5} strokeLinecap="round"/>
      </>; break;
    case 'fava':
      body = <>
        <Path d="M30 33 C45 20 80 19 97 37 C112 53 105 88 82 99 C60 110 26 102 18 80 C12 63 18 44 30 33 Z" fill={meta.color}/>
        <Path d="M27 38 C20 55 22 80 31 95" stroke={meta.deep} strokeWidth={2.6} strokeLinecap="round" fill="none" opacity={0.45}/>
      </>; break;
    case 'pea':
      body = <>
        <Circle cx={60} cy={63} r={40} fill={meta.color}/>
        <Path d="M60 23 C59 13 70 9 73 16 C76 23 65 24 66 17" stroke="#4E8C46" strokeWidth={2.8} strokeLinecap="round" fill="none"/>
        <Path d="M60 23 C50 22 44 14 49 9 C54 7 60 15 60 23 Z" fill="#5AA04F"/>
      </>; break;
    case 'potato':
    default:
      body = <>
        <Path d="M56 22 C79 19 101 32 102 59 C103 85 88 101 61 101 C33 101 17 88 18 63 C19 39 33 25 56 22 Z" fill={meta.color}/>
        <Circle cx={30} cy={54} r={2} fill={meta.deep} opacity={0.4}/>
        <Path d="M53 23 C53 17 52 13 54 10" stroke="#5E8C61" strokeWidth={3.4} fill="none" strokeLinecap="round"/>
        <Path d="M53 15 C46 15 43 9 46 6 C50 5 54 10 53 15 Z" fill="#5E8C61"/>
        <Path d="M54 13 C59 8 66 9 65 13 C64 17 58 16 54 13 Z" fill="#8CC084"/>
      </>;
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      {body}
      <Ellipse cx={36} cy={75} rx={6.5} ry={4} fill={blush}/>
      <Ellipse cx={84} cy={75} rx={6.5} ry={4} fill={blush}/>
      {mood === 'wink' ? <>
        <Circle cx={46} cy={63} r={6.2} fill={pupil}/><Circle cx={44} cy={60.8} r={2.1} fill={hl}/>
        <Path d="M68 63.5 Q74 57.5 80 63.5" fill="none" stroke={pupil} strokeWidth={3.6} strokeLinecap="round"/>
      </> : mood === 'happy' ? <>
        <Path d="M39.5 64.5 Q46 56.5 52.5 64.5" fill="none" stroke={pupil} strokeWidth={3.8} strokeLinecap="round"/>
        <Path d="M67.5 64.5 Q74 56.5 80.5 64.5" fill="none" stroke={pupil} strokeWidth={3.8} strokeLinecap="round"/>
      </> : mood === 'listen' ? <>
        <Circle cx={46} cy={62} r={6.9} fill={pupil}/><Circle cx={43.8} cy={59.5} r={2.3} fill={hl}/>
        <Circle cx={74} cy={62} r={6.9} fill={pupil}/><Circle cx={71.8} cy={59.5} r={2.3} fill={hl}/>
      </> : <>
        <Circle cx={46} cy={63} r={6.2} fill={pupil}/><Circle cx={44} cy={60.8} r={2.1} fill={hl}/>
        <Circle cx={74} cy={63} r={6.2} fill={pupil}/><Circle cx={72} cy={60.8} r={2.1} fill={hl}/>
      </>}
      {mood === 'happy'
        ? <Path d="M52.5 74.5 Q60 85.5 67.5 74.5 Z" fill={pupil}/>
        : mood === 'listen'
        ? <Ellipse cx={60} cy={77.5} rx={3.2} ry={3.8} fill={pupil}/>
        : mood === 'care'
        ? <Path d="M55.5 77.5 Q60 79.5 64.5 77.5" fill="none" stroke={pupil} strokeWidth={2.8} strokeLinecap="round"/>
        : <Path d="M55 76 Q60 80.8 65 76" fill="none" stroke={pupil} strokeWidth={3} strokeLinecap="round"/>}
    </Svg>
  );
}
