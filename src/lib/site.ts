export const name = 'SORA 青空';
export const tagline = '冰蓝色的记忆';
export const hero = 'images/gallery/snowfield-wide.webp';
export const mobileHero = 'images/gallery/snowfield-portrait.webp';

export const sections = [
  { key: 'moments', image: 'images/gallery/forest-crows.webp', label: '行迹', title: '行迹', description: '路过的地方，和当时的风。' },
  { key: 'books', image: 'images/gallery/snow-umbrella.webp', label: '书页', title: '书页', description: '读过的书、划下的句子，以及合上书之后的念头。' },
  { key: 'movies', image: 'images/gallery/snow-crystal.webp', label: '银幕', title: '银幕', description: '灯光暗下来之后，留在记忆里的画面。' },
  { key: 'posts', image: 'images/gallery/ice-branches.webp', label: '随笔', title: '随笔', description: '写给寻常日子里那些值得记下的念头。' },
] as const;

export const navigation = [
  { key: 'timeline', label: '时间' },
  ...sections,
  { key: 'gallery', label: '收藏' },
  { key: 'about', label: '关于' },
];

export function path(value = '') {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/${value.replace(/^\//, '')}`;
}
