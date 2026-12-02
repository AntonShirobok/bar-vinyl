/**
 * Добавление новых пластинок в таблицу.
 * Отдельный файл в том же проекте Apps Script (рядом с Code.gs и ColorShelves.gs).
 *
 * Запуск: выбери функцию addNewRecords → ▶ Выполнить.
 * Пластинки, которые уже есть в таблице (совпадают исполнитель и альбом), пропускаются,
 * так что запускать повторно безопасно. Каждая новая пластинка встаёт на свою цветную полку,
 * потом лист пересобирается и сортируется по году.
 *
 * Чтобы добавить ещё, допиши строки в NEW_RECORDS (обычные полки по жанру)
 * или в HIDDEN_RECORDS (скрытая фиолетовая полка): [Исполнитель, Альбом, Год, Жанр / Стиль, BPM].
 */

var NEW_RECORDS = [
  // Фото полки, 02.12.2026
  ['Erykah Badu', 'Worldwide Underground', '2003', 'Neo-soul, R&B', '90'],
  ['The Cure', 'Standing on a Beach: The Singles', '1986', 'Post-punk, new wave rock', '130'],
  ['Michael Jackson', 'Thriller', '1982', 'Pop, funk', '118'],
  ['Sex Pistols', "Never Mind the Bollocks, Here's the Sex Pistols", '1977', 'Punk rock', '150'],
  ['Radiohead', 'OK Computer', '1997', 'Alternative rock', '100'],
  ['OutKast', 'Rosa Parks (12")', '1998', 'Hip-hop', '94'],
  ['Stevie Wonder', 'Songs in the Key of Life', '1976', 'Soul, funk', '105'],
  ['Coolio', 'Greatest Hits', '2001', 'Hip-hop', '95'],
  ['Massive Attack', 'Mezzanine', '1998', 'Trip-hop', '85'],
  ['Earth, Wind & Fire', 'I Am', '1979', 'Funk, disco', '120'],
  ['Viktor Lazlo', 'Hot and Soul', '1989', 'Sophisti-pop', '100'],
  ['Arctic Monkeys', 'AM', '2013', 'Indie rock', '85'],
  ['Daft Punk', 'Random Access Memories', '2013', 'Disco, funk', '115'],
  ['Al Jarreau', 'Jarreau', '1983', 'Jazz-funk, R&B', '110'],
  ['Blur', 'The Best Of', '2000', 'Britpop', '115'],
  ['Nick Luscombe', 'Tokyo Dreaming (сборник)', '', 'City pop, ambient, synth', '100'],
  ['Cream', 'Sunshine of Your Love (сборник)', '', 'Blues rock', '110'],
  ['BADBADNOTGOOD', 'IV', '2016', 'Jazz, hip-hop instrumental', '90'],
  ['The Prodigy', 'The Fat of the Land', '1997', 'Big beat', '135'],
  ['Jay-Z & Linkin Park', 'Collision Course', '2004', 'Рэп-рок', '100'],
  ['Daft Punk', 'Homework', '1997', 'French house', '124'],
  ['Wu-Tang Clan', "Legend of the Wu-Tang: Wu-Tang Clan's Greatest Hits", '2004', 'Hip-hop', '92'],
  ['Various Artists', 'Saturday Night Fever (OST)', '1977', 'Disco', '110'],
  ['Ultravox', 'Vienna', '1980', 'New wave, synth-pop', '125'],
];

// Эти пластинки идут на скрытую фиолетовую полку (видят только админы).
var HIDDEN_RECORDS = [
  // Фото полок, 03.12.2026
  ['Кино', 'Звезда по имени Солнце', '1989', 'Пост-панк, рок', '125'],
  ['Валерий Ободзинский', 'Эти глаза напротив', '', 'Эстрада', '100'],
  ['Андрей Губин', 'Лучшие песни', '', 'Поп, эстрада', '110'],
  ['Guf & Центр', 'Город дорог', '2007', 'Хип-хоп', '90'],
  ['Limp Bizkit', 'уточнить название', '', 'Nu metal', '100'],
  ['Various Artists', "Ozzfest '98 Live", '1998', 'Metal', '120'],
  ['Impish', 'Muted (уточнить)', '', '', ''],
  ['illo.trio', 'Wandering', '2025', 'Jazz', '95'],
  // Список от Антона, 03.12.2026
  ['Скальпель', 'Вовремя', '', '', ''],
];

// Пластинки, которые уже есть на других полках и переезжают на скрытую. Ключ: «Исполнитель|Альбом».
var MOVE_TO_HIDDEN = [
  'Nirvana|MTV Unplugged in New York',
  "Low Island|Don't Let the Light In (Villalobos Remix)",
  'Midori Takada|Through the Looking Glass',
  'Timeisnow|TIN053 (12")',
  'Osipenko|Bus Stop (EP)',
  'Various Artists|Music for Dance & Theatre Vol. 1',
  'АукцЫон|Юла',
  'АукцЫон|Птица',
  "?|Cosmic Surfin' (уточнить)",
  'DJ Smash|Smashworld',
];

// Ручные решения для новых пластинок, если жанр ведёт не на ту полку.
var NEW_OVERRIDES = {
  'BADBADNOTGOOD|IV': 'green',
  'The Cure|Standing on a Beach: The Singles': 'red',
  'Blur|The Best Of': 'red',
  'Michael Jackson|Thriller': 'yellow',
  'Nick Luscombe|Tokyo Dreaming (сборник)': 'yellow',
};

function addNewRecords() {
  Object.keys(NEW_OVERRIDES).forEach(function (k) { COLOR_OVERRIDES[k] = NEW_OVERRIDES[k]; });
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(CATALOG_SHEET) || ss.getSheets()[0];
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart();

  var have = {};
  rowsOf_(sh.getDataRange().getDisplayValues()).forEach(function (x) { have[x.key.toLowerCase()] = true; });

  var add = [], skipped = [];
  var hiddenKeys = {};
  HIDDEN_RECORDS.forEach(function (r) { hiddenKeys[(r[0] + '|' + r[1]).toLowerCase()] = true; });
  NEW_RECORDS.concat(HIDDEN_RECORDS).forEach(function (r) {
    var key = (r[0] + '|' + r[1]).toLowerCase();
    if (have[key]) { skipped.push(r[0] + ' — ' + r[1]); return; }
    have[key] = true;
    var color = hiddenKeys[key] ? 'purple' : colorFor_(r[0], r[1], r[3]);
    var shelf = COLOR_SHELVES.filter(function (s) { return s.id === color; })[0];
    add.push(['', r[0], r[1], r[2], r[3], r[4], shelf.name, '']);
  });

  if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, 8).setNumberFormat('@').setValues(add);

  // Переезд на скрытую полку: меняем колонку «Полка», пересборка поставит их под фиолетовый заголовок.
  var purple = COLOR_SHELVES.filter(function (s) { return s.id === 'purple'; })[0].name;
  var move = {};
  MOVE_TO_HIDDEN.forEach(function (k) { move[k.toLowerCase()] = true; });
  var values = sh.getDataRange().getDisplayValues(), moved = [];
  for (var i = 0; i < values.length; i++) {
    var key = (String(values[i][1]).trim() + '|' + String(values[i][2]).trim()).toLowerCase();
    if (move[key] && String(values[i][6]).trim() !== purple) {
      sh.getRange(i + 1, 7).setValue(purple);
      moved.push(values[i][1] + ' — ' + values[i][2]);
      delete move[key];
    }
  }

  if (add.length || moved.length) rebuildColorShelves();
  if (moved.length) Logger.log('Перенёс на скрытую полку ' + moved.length + ': ' + moved.join('; '));
  var notFound = Object.keys(move);
  if (notFound.length) Logger.log('Не нашёл для переноса (или уже на скрытой полке): ' + notFound.join('; '));
  Logger.log('Добавил ' + add.length + ': ' + add.map(function (a) { return a[1] + ' — ' + a[2] + ' → ' + a[6]; }).join('; '));
  if (skipped.length) Logger.log('Уже были, пропустил ' + skipped.length + ': ' + skipped.join('; '));
}
