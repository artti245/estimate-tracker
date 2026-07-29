/**
 * Собирает fixtures/*.xlsx из fixtures/*.csv.
 *
 * .xlsx намеренно не хранится в git: .gitignore запрещает бинарные таблицы,
 * чтобы реальные сметы заказчика не попали в репозиторий по невнимательности.
 * Исходник фикстуры — CSV с разделителем ';', позиции строк сохраняются как есть
 * (включая пустые строки преамбулы), чтобы автодетект заголовка работал
 * на тех же условиях, что и на настоящих файлах.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as xlsx from 'xlsx';

const fixturesDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');

/** Числа вида "500" и "12.5" кладём числом, всё остальное — текстом. */
const toCell = (raw) => {
  const value = raw.trim();
  if (value === '') return null;
  return /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value;
};

const csvFiles = readdirSync(fixturesDir).filter((f) => f.endsWith('.csv'));

if (csvFiles.length === 0) {
  console.error('В fixtures/ не найдено ни одного .csv');
  process.exit(1);
}

for (const file of csvFiles) {
  const text = readFileSync(join(fixturesDir, file), 'utf8').replace(/\r\n/g, '\n');
  const rows = text.split('\n');

  // Убираем только завершающий перевод строки, пустые строки внутри — значимы.
  if (rows.at(-1) === '') rows.pop();

  const aoa = rows.map((row) => (row === '' ? [] : row.split(';').map(toCell)));

  const sheet = xlsx.utils.aoa_to_sheet(aoa);
  const book = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(book, sheet, 'Лист1');

  const out = join(fixturesDir, file.replace(/\.csv$/, '.xlsx'));
  writeFileSync(out, xlsx.write(book, { type: 'buffer', bookType: 'xlsx' }));
  console.log(`${file} -> ${file.replace(/\.csv$/, '.xlsx')} (${aoa.length} строк)`);
}
