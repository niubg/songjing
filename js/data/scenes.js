/**
 * Sacred & Nature Scene Catalog (清境八境场景典藏)
 */

export const SCENES = [
  {
    id: 'buddha-hall',
    name: '大雄佛堂',
    shortLabel: '佛堂',
    category: '室内佛堂',
    desc: '金身烛影，檀烟袅袅，庄严礼佛',
    src: './assets/scene-buddha-hall.webp',
    fallback: './assets/scene-buddha-hall.jpg',
    thumb: './assets/thumb-buddha-hall.webp',
    soundProfile: { drone: 0.34, chimes: 0.34, wind: 0.08, rain: 0, stream: 0 },
  },
  {
    id: 'meditation-room',
    name: '静心禅房',
    shortLabel: '禅房',
    category: '静心禅室',
    desc: '悟道圆窗，蒲团清坐，安住当下',
    src: './assets/scene-meditation-room.webp',
    fallback: './assets/scene-meditation-room.jpg',
    thumb: './assets/thumb-meditation-room.webp',
    soundProfile: { wind: 0.26, chimes: 0.32, drone: 0.16, rain: 0, stream: 0.18 },
  },
  {
    id: 'bell-tower',
    name: '古刹钟楼',
    shortLabel: '钟楼',
    category: '古刹建筑',
    desc: '飞檐木构，梵钟高悬，远山闻音',
    src: './assets/scene-bell-tower.webp',
    fallback: './assets/scene-bell-tower.jpg',
    thumb: './assets/thumb-bell-tower.webp',
    soundProfile: { wind: 0.36, drone: 0.25, chimes: 0.42, rain: 0, stream: 0 },
  },
  {
    id: 'sutra-pavilion',
    name: '禅院书阁',
    shortLabel: '书阁',
    category: '古刹建筑',
    desc: '青灯古刹，经卷墨香，静读明心',
    src: './assets/scene-sutra-pavilion.webp',
    fallback: './assets/scene-sutra-pavilion.jpg',
    thumb: './assets/thumb-sutra-pavilion.webp',
    soundProfile: { rain: 0.22, wind: 0.16, chimes: 0.2, drone: 0.14, stream: 0 },
  },
  {
    id: 'snow-temple',
    name: '雪山古寺',
    shortLabel: '雪寺',
    category: '山水四季',
    desc: '飞雪禅庭，松柏素裹，万籁俱寂',
    src: './assets/scene-snow-temple.webp',
    fallback: './assets/scene-snow-temple.jpg',
    thumb: './assets/thumb-snow-temple.webp',
    soundProfile: { wind: 0.48, chimes: 0.38, drone: 0.22, rain: 0, stream: 0 },
  },
  {
    id: 'bamboo',
    name: '竹林听雨',
    shortLabel: '竹雨',
    category: '山水四季',
    desc: '翠竹细雨，青石苔阶，涤尘洗心',
    src: './assets/scene-bamboo.webp',
    fallback: './assets/scene-bamboo.jpg',
    thumb: './assets/thumb-bamboo.webp',
    soundProfile: { rain: 0.56, stream: 0.24, wind: 0.22, drone: 0.08, chimes: 0.22 },
  },
  {
    id: 'night',
    name: '月下莲池',
    shortLabel: '莲池',
    category: '山水四季',
    desc: '满月澄池，灯火微茫，寄愿随波',
    src: './assets/scene-night.webp',
    fallback: './assets/scene-night.jpg',
    thumb: './assets/thumb-night.webp',
    soundProfile: { stream: 0.38, wind: 0.2, chimes: 0.34, drone: 0.14, rain: 0 },
  },
  {
    id: 'dawn',
    name: '古寺晨山',
    shortLabel: '晨山',
    category: '山水四季',
    desc: '金光破雾，松涛拂晓，自在清朗',
    src: './assets/scene-dawn.webp',
    fallback: './assets/scene-dawn.jpg',
    thumb: './assets/thumb-dawn.webp',
    soundProfile: { wind: 0.32, stream: 0.3, chimes: 0.36, drone: 0.18, rain: 0 },
  },
];

export const VIEW_DEFAULT_SCENE = {
  bell: 'bell-tower',
  'bell:muyu': 'buddha-hall',
  'bell:bowl': 'buddha-hall',
  sutra: 'sutra-pavilion',
  meditate: 'meditation-room',
  blessing: 'buddha-hall',
  'blessing:pond': 'night',
};

export function getSceneById(id) {
  return SCENES.find((s) => s.id === id) || SCENES[2];
}
