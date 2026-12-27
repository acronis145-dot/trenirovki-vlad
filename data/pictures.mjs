// Картинки упражнений: начало и конец движения (Р-19, конституция 4.5).
// Только законное для открытого сайта и точно совпадающее с движением:
// - рисунки Everkinetic (https://github.com/everkinetic/data), CC BY-SA 4.0 —
//   не меняются, автор подписан. Имена файлов в их наборе местами перепутаны,
//   поэтому каждый рисунок выбран по тому, что на нём нарисовано;
// - свои схемы: жим с опорой на диван — из старого приложения,
//   остальные нарисованы инструменты/схемы.mjs.
// Фото из старого приложения (база free-exercise-db) сюда не попадают: они
// собраны с чужих сайтов без прав (проверено в проекте Евы, Р-37 там).

export const CREDITS = {
  everkinetic: {
    text: 'Рисунок: Everkinetic, CC BY-SA 4.0',
    url: 'https://creativecommons.org/licenses/by-sa/4.0/deed.ru',
  },
  own: { text: 'Схема: своя', url: null },
};

const pair = (base, ext, credit) => ({ files: [`images/${base}-1.${ext}`, `images/${base}-2.${ext}`], credit });

export const PICTURES = {
  rdl_pause: pair('rdl', 'svg', 'everkinetic'),
  db_row_pause: pair('db_bent_row', 'svg', 'own'),
  couch_press: pair('couch_press', 'webp', 'own'),
  couch_pause: pair('couch_press', 'webp', 'own'),
  pushup: pair('pushup', 'svg', 'own'),
  oh_ext: pair('oh_ext', 'png', 'everkinetic'),
  db_squat: pair('db_squat', 'svg', 'own'),
  lunge: pair('lunge', 'png', 'everkinetic'),
  calf_stand: pair('calf_stand', 'svg', 'own'),
  calf_seated: pair('calf_seated', 'svg', 'own'),
  db_bent_row: pair('db_bent_row', 'svg', 'own'),
  db_curl: pair('db_curl', 'png', 'everkinetic'),
  bb_curl: pair('bb_curl', 'svg', 'own'),
  conc_curl: pair('conc_curl', 'svg', 'own'),
  lat_raise: pair('lat_raise', 'svg', 'everkinetic'),
  rear_fly: pair('rear_fly', 'svg', 'own'),
  plank: pair('plank', 'svg', 'own'),
};
