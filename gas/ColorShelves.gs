/**
 * Пересборка винила на 5 цветных полок.
 * Отдельный файл в том же проекте Apps Script (рядом с Code.gs).
 *
 * Запуск: выбери функцию rebuildColorShelves → ▶ Выполнить.
 * Перед изменениями скрипт сохраняет копию листа «Полная коллекция (жанры, копия)».
 * Можно запускать повторно: пластинки, у которых уже стоит цветная полка, остаются на месте,
 * а новые строки без полки раскладываются по правилам ниже.
 */

var COLOR_SHELVES = [
  { id: 'red',    name: 'Красная — Рок',                    tint: '#f6d5d2' },
  { id: 'orange', name: 'Оранжевая — Фанк, соул, диско',     tint: '#fbe1cc' },
  { id: 'yellow', name: 'Жёлтая — Поп и ретро',              tint: '#fbf0c4' },
  { id: 'green',  name: 'Зелёная — Джаз, фолк, спокойное',   tint: '#d9ecd3' },
  { id: 'blue',   name: 'Синяя — Электроника и хип-хоп',     tint: '#d3e2f3' },
  // Скрытая полка: видят только админы (лист «Админы»). Правила жанров сюда не раскладывают.
  { id: 'purple', name: 'Фиолетовая — Скрытая',             tint: '#e6d9f5' },
];

// Правила по колонке «Жанр / Стиль»: первое совпадение побеждает.
var COLOR_RULES = [
  ['blue',   /house|techno|idm|electronic|electronica|big room|edm|uk garage|hip-hop|hip hop|rap|хип-хоп|рэп|trip-hop|big beat|downtempo|chill-out|balearic|disco edits|minimal/i],
  ['orange', /funk|soul|disco|r&b|motown|neo-soul|gospel/i],
  ['green',  /jazz|fusion|folk|bolero|latin|flamenco|гитара|bossa|ambient|experimental|avant|minimalism|electroacoustic|contemporary|new age|бард|авторская|singer-songwriter|film score|shoegaze/i],
  ['yellow', /pop|new wave|synth|eurobeat|eurodance|city pop|chanson|schlager|эстрад|поп|диско|aor|soft rock/i],
  ['red',    /rock|punk|grunge|metal|britpop|garage|mod|post-hardcore|ska|glam/i],
];

// Ручные решения там, где жанр в таблице вводит в заблуждение. Ключ: «Исполнитель|Альбом».
var COLOR_OVERRIDES = {
  'The Kinks|Kinks (дебютный)': 'red',
  'The Rolling Stones|Big Hits (High Tide and Green Grass)': 'red',
  'Red Hot Chili Peppers|Californication': 'red',
  "The Beatles|A Hard Day's Night (OST)": 'red',
  'АукцЫон|Юла': 'red',
  'АукцЫон|Птица': 'red',
  'Oasis|Definitely Maybe': 'red',
  'Green Day|American Idiot': 'red',
  'David Bowie|Legacy': 'red',
  'Led Zeppelin|Led Zeppelin IV': 'red',
  'The Velvet Underground & Nico|The Velvet Underground & Nico': 'red',
  'Petra Janů|Já My': 'yellow',
  'Tight Fit|Tight Fit (Balkanton)': 'yellow',
  'Justin Bieber|SWAG': 'yellow',
  "Laurent Bardainne & Tigre d'Eau Douce|Love Is Everywhere": 'green',
  'Midori Takada|Through the Looking Glass': 'green',
};

function colorFor_(artist, album, genre) {
  var k = artist + '|' + album;
  if (COLOR_OVERRIDES[k]) return COLOR_OVERRIDES[k];
  for (var i = 0; i < COLOR_RULES.length; i++) if (COLOR_RULES[i][1].test(genre)) return COLOR_RULES[i][0];
  return 'yellow';
}

function shelfByName_(name) {
  name = String(name || '').trim();
  for (var i = 0; i < COLOR_SHELVES.length; i++) if (COLOR_SHELVES[i].name === name) return COLOR_SHELVES[i];
  return null;
}

function rebuildColorShelves() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(CATALOG_SHEET) || ss.getSheets()[0];
  var values = sh.getDataRange().getDisplayValues();

  // 1. Копия на всякий случай (только при первом запуске)
  var backupName = CATALOG_SHEET + ' (жанры, копия)';
  if (!ss.getSheetByName(backupName)) sh.copyTo(ss).setName(backupName);

  // 2. Разбираем текущий лист
  var headerIdx = -1;
  for (var i = 0; i < values.length; i++) if (String(values[i][1]).trim() === 'Исполнитель') { headerIdx = i; break; }
  if (headerIdx < 0) throw new Error('Не нашёл строку с заголовком «Исполнитель»');
  var hasOld = String(values[headerIdx][7] || '').trim() === 'Прежняя полка';
  var groups = {};
  COLOR_SHELVES.forEach(function (s) { groups[s.id] = []; });
  var currentHeader = '';
  for (var r = headerIdx + 1; r < values.length; r++) {
    var v = values[r];
    var num = String(v[0]).trim(), artist = String(v[1]).trim(), album = String(v[2]).trim();
    if (/^\d+\.\s/.test(num) && !artist) { currentHeader = num.replace(/^\d+\.\s*/, ''); continue; }
    if (!artist && !album) continue;
    var shelfCell = String(v[6]).trim();
    var existing = shelfByName_(shelfCell) || shelfByName_(currentHeader);
    var oldShelf = hasOld ? String(v[7]).trim() : (shelfCell || currentHeader);
    var color = existing ? existing.id : colorFor_(artist, album, String(v[4]));
    groups[color].push([artist, album, v[3], v[4], v[5], oldShelf]);
  }

  // 3. Собираем заново: заголовок полки, потом пластинки по году
  var out = [], tints = [];
  for (var t = 0; t < headerIdx; t++) out.push(padRow_(values[t], 8));
  out.push(['#', 'Исполнитель', 'Альбом', 'Год', 'Жанр / Стиль', 'BPM', 'Полка', 'Прежняя полка']);
  var summary = [];
  COLOR_SHELVES.forEach(function (s, si) {
    var list = groups[s.id];
    list.sort(function (a, b) { return (parseInt(a[2], 10) || 9999) - (parseInt(b[2], 10) || 9999) || a[0].localeCompare(b[0]); });
    tints.push({ row: out.length + 1, color: s.tint });
    out.push([(si + 1) + '. ' + s.name, '', '', '', '', '', '', '']);
    list.forEach(function (x, n) { out.push([n + 1, x[0], x[1], x[2], x[3], x[4], s.name, x[5]]); });
    summary.push([(si + 1) + '. ' + s.name, list.length]);
  });

  // 4. Записываем. Сначала разъединяем объединённые ячейки: в старой таблице строки-заголовки полок
  //    были объединены A:G, и пластинка, попавшая на такую строку, теряла всё кроме номера.
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart();
  sh.clearContents();
  sh.getRange(1, 1, sh.getMaxRows(), Math.max(sh.getMaxColumns(), 8)).setBackground(null).setFontWeight('normal');
  sh.getRange(1, 1, out.length, 8).setNumberFormat('@').setValues(out);
  sh.getRange(headerIdx + 1, 1, 1, 8).setFontWeight('bold');
  tints.forEach(function (x) { sh.getRange(x.row, 1, 1, 8).setBackground(x.color).setFontWeight('bold'); });

  // 5. Итоги, если такой лист есть
  var totals = ss.getSheetByName('Итого по полкам');
  if (totals) {
    var total = summary.reduce(function (a, b) { return a + b[1]; }, 0);
    totals.clearContents();
    totals.getRange(1, 1, summary.length + 2, 2).setValues([['Полка', 'Кол-во альбомов']].concat(summary, [['ИТОГО', total]]));
  }

  CacheService.getScriptCache().remove('catalog');
  Logger.log('Готово: ' + summary.map(function (s) { return s[0] + ' — ' + s[1]; }).join('; '));
}

/**
 * Возвращает пластинки, которые есть в копии «Полная коллекция (жанры, копия)», но пропали из основного листа.
 * Каждую ставит на её цветную полку и пересобирает лист. В журнале пишет, кого вернул.
 */
function restoreFromBackup() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(CATALOG_SHEET) || ss.getSheets()[0];
  var backup = ss.getSheetByName(CATALOG_SHEET + ' (жанры, копия)');
  if (!backup) throw new Error('Нет листа-копии «' + CATALOG_SHEET + ' (жанры, копия)»');
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart();

  var have = {};
  rowsOf_(sh.getDataRange().getDisplayValues()).forEach(function (x) { have[x.key] = (have[x.key] || 0) + 1; });
  var missing = [];
  rowsOf_(backup.getDataRange().getDisplayValues()).forEach(function (x) {
    if (have[x.key]) { have[x.key]--; return; }
    missing.push(x);
  });
  if (!missing.length) { Logger.log('Ничего не пропало: все пластинки из копии на месте'); return; }

  var add = missing.map(function (x) {
    var color = colorFor_(x.v[1], x.v[2], x.v[4]);
    var shelf = COLOR_SHELVES.filter(function (s) { return s.id === color; })[0];
    return ['', x.v[1], x.v[2], x.v[3], x.v[4], x.v[5], shelf.name, x.header || x.v[6]];
  });
  sh.getRange(sh.getLastRow() + 1, 1, add.length, 8).setNumberFormat('@').setValues(add);
  rebuildColorShelves();
  Logger.log('Вернул ' + add.length + ': ' + add.map(function (a) { return a[1] + ' — ' + a[2] + ' → ' + a[6]; }).join('; '));
}

/** Строки-пластинки листа с ключом «Исполнитель|Альбом» и названием полки-заголовка над ними. */
function rowsOf_(values) {
  var out = [], started = false, header = '';
  values.forEach(function (v) {
    if (!started) { started = String(v[1]).trim() === 'Исполнитель'; return; }
    var num = String(v[0]).trim(), artist = String(v[1]).trim(), album = String(v[2]).trim();
    if (/^\d+\.\s/.test(num) && !artist) { header = num.replace(/^\d+\.\s*/, ''); return; }
    if (!artist && !album) return;
    out.push({ key: artist + '|' + album, v: v, header: header });
  });
  return out;
}

function padRow_(row, n) {
  var r = row.slice(0, n);
  while (r.length < n) r.push('');
  return r;
}
