const { test, expect } = require('./browser.cjs');

const february = {
  date: '2025-02-01', merchant: '晨光早餐店', item: '蛋餅', category: '餐飲',
  payment: '現金', amount: 45, note: '加起司'
};
const january = {
  date: '2025-01-28', merchant: '轉角書店', item: '筆記本', category: '文具',
  payment: '信用卡', amount: 120, note: ''
};
const entries = [
  february,
  january,
  { ...january, date: '2025-01-20', merchant: '河岸文具', item: '鉛筆', amount: 12.5 }
];

const refresh = page => page.getByRole('button', { name: '重新整理' });
const month = page => page.getByRole('combobox', { name: '選擇月份' });

async function expectMonth(page, selected, merchants, total) {
  await expect(month(page)).toBeVisible();
  await expect(month(page)).toHaveValue(selected);
  await expect(page.locator('#transactions tr td:nth-child(2)')).toHaveText(merchants);
  if (merchants.length) await expect(page.getByRole('table')).toBeVisible();
  await expect(page.locator('#month-count')).toBeVisible();
  await expect(page.locator('#month-count')).toHaveText(String(merchants.length));
  await expect(page.locator('#month-total')).toBeVisible();
  await expect(page.locator('#month-total')).toHaveText(total);
}

test('初次載入時停用重新整理，完成後顯示明細', async ({ page, ledger }) => {
  await expect(page.getByRole('status')).toHaveText('讀取中…');
  await expect(refresh(page)).toBeDisabled();
  await ledger.success(entries);
  await expect(refresh(page)).toBeEnabled();
  await expect(page.getByRole('status')).toContainText('最近讀取（台灣時間）');
  await expectMonth(page, '2025-02', ['晨光早餐店'], '$45');
  await expect(page.getByRole('row').last().getByRole('cell')).toHaveText([
    '02/01', '晨光早餐店', '蛋餅', '餐飲', '現金', '$45', '加起司'
  ]);
});

test('切換月份後重新整理，保留選擇並更新明細', async ({ page, ledger }) => {
  await ledger.success(entries);
  await month(page).selectOption({ label: '2025 年 1 月' });
  await expectMonth(page, '2025-01', ['轉角書店', '河岸文具'], '$132.5');
  await refresh(page).click();
  await expect(page.getByRole('status')).toHaveText('讀取中…');
  await expect(refresh(page)).toBeDisabled();
  await ledger.success([february, { ...january, merchant: '山丘書屋', amount: 200 }]);
  await expectMonth(page, '2025-01', ['山丘書屋'], '$200');
  await expect(refresh(page)).toBeEnabled();
});

test('空帳本顯示台北當月、零元及零筆', async ({ page, ledger }) => {
  await ledger.success([]);
  await expectMonth(page, '2025-02', [], '$0');
  await expect(month(page).locator('option')).toHaveText(['2025 年 2 月']);
  await expect(page.locator('#pagination')).toBeHidden();
  await expect(page.getByText('目前沒有支出紀錄。')).toBeVisible();
  await expect(page.getByRole('table')).toBeHidden();
});

function expenses(date, count) {
  return Array.from({ length: count }, (_, i) => ({
    ...february, date, merchant: date + ' 店家 ' + (i + 1), amount: i + 1
  }));
}

test('剛好 15 筆時完整顯示，不提供翻頁', async ({ page, ledger }) => {
  const rows = expenses('2025-02-01', 15);
  await ledger.success(rows);
  await expectMonth(page, '2025-02', rows.map(row => row.merchant), '$120');
  await expect(page.locator('#pagination')).toBeHidden();
});

test('16 筆分成 15 加 1，往返保留順序與完整摘要', async ({ page, ledger }) => {
  const rows = expenses('2025-02-01', 16);
  await ledger.success(rows);
  const previous = page.getByRole('button', { name: '上一頁' });
  const next = page.getByRole('button', { name: '下一頁' });
  const merchants = page.locator('#transactions td:nth-child(2)');
  const first = rows.slice(0, 15).map(row => row.merchant);
  await expect(merchants).toHaveText(first);
  await expect(previous).toBeDisabled();
  await expect(page.locator('#page-info')).toHaveText('第 1 / 2 頁');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  await next.click();
  await expect(merchants).toHaveText([rows[15].merchant]);
  await expect(next).toBeDisabled();
  await expect(page.locator('#page-info')).toHaveText('第 2 / 2 頁');
  await expect(page.locator('#month-count')).toHaveText('16');
  await expect(page.locator('#month-total')).toHaveText('$136');
  await previous.click();
  await expect(merchants).toHaveText(first);
  await expect(page.locator('#month-total')).toHaveText('$136');
});

test('切換月份、查詢方式或日期後回第一頁，單日獨立分頁', async ({ page, ledger }) => {
  await ledger.success([...expenses('2025-02-02', 16), ...expenses('2025-02-01', 16), ...expenses('2025-01-28', 16)]);
  const next = page.getByRole('button', { name: '下一頁' });
  const info = page.locator('#page-info');
  await expect(info).toHaveText('第 1 / 3 頁');
  await next.click();
  await month(page).selectOption('2025-01');
  await expect(info).toHaveText('第 1 / 2 頁');
  await next.click();
  await page.getByRole('radio', { name: '依日期' }).check();
  await expect(info).toHaveText('第 1 / 2 頁');
  await next.click();
  await expect(page.locator('#transactions td:nth-child(2)')).toHaveText(['2025-02-01 店家 16']);
  await expect(page.locator('#month-total')).toHaveText('$136');
  await expect(page.locator('#month-count')).toHaveText('16');
  const day = page.getByLabel('查看日期');
  await day.fill('2025-02-02');
  await expect(info).toHaveText('第 1 / 2 頁');
  await expect(page.locator('#transactions td:first-child')).toHaveText(Array(15).fill('02/02'));
  await next.click();
  await day.fill('2025-02-03');
  await expect(page.locator('#pagination')).toBeHidden();
  await expect(page.locator('#transactions tr')).toHaveCount(0);
  await expect(page.locator('#month-total')).toHaveText('$0');
});

test('首次讀取失敗時提供重試', async ({ page, ledger }) => {
  await ledger.failure();
  await expect(page.getByRole('status')).toHaveText('無法讀取記帳資料，請重新整理。');
  await expect(month(page)).toBeHidden();
  await refresh(page).click();
  await ledger.success(entries);
  await expectMonth(page, '2025-02', ['晨光早餐店'], '$45');
});

test('依日期精確篩選同日多筆，切回月份時還原月摘要', async ({ page, ledger }) => {
  const extra = { ...january, merchant: '紙品小舖', amount: 25.5 };
  await ledger.success([...entries, extra]);
  await month(page).selectOption('2025-01');
  await page.getByRole('radio', { name: '依日期' }).check();
  const day = page.getByLabel('查看日期');
  await expect(day).toHaveValue('2025-02-01');
  await expect(month(page)).toBeHidden();
  await day.fill('2025-01-28');
  await expect(page.getByText('當日支出', { exact: true })).toBeVisible();
  await expect(page.getByText('當日筆數', { exact: true })).toBeVisible();
  await expect(page.locator('#transactions tr td:first-child')).toHaveText(['01/28', '01/28']);
  await expect(page.locator('#transactions tr td:nth-child(2)')).toHaveText(['轉角書店', '紙品小舖']);
  await expect(page.locator('#month-total')).toHaveText('$145.5');
  await expect(page.locator('#month-count')).toHaveText('2');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  await page.getByRole('radio', { name: '依月份' }).check();
  await expect(day).toBeHidden();
  await expect(page.getByText('當月支出', { exact: true })).toBeVisible();
  await expectMonth(page, '2025-01', ['轉角書店', '河岸文具', '紙品小舖'], '$158');
});

test('單日沒有紀錄時顯示空狀態，重新整理保留日期並顯示新資料', async ({ page, ledger }) => {
  await ledger.success(entries);
  const daily = page.getByRole('radio', { name: '依日期' });
  const day = page.getByLabel('查看日期');
  await daily.check();
  await day.fill('2024-12-08');
  await expect(page.getByText('目前沒有支出紀錄。')).toBeVisible();
  await expect(page.locator('#transactions tr')).toHaveCount(0);
  await expect(page.getByRole('table')).toBeHidden();
  await expect(page.locator('#month-total')).toHaveText('$0');
  await expect(page.locator('#month-count')).toHaveText('0');
  await refresh(page).click();
  await ledger.success([...entries, { ...january, date: '2024-12-08', merchant: '冬日書屋' }]);
  await expect(refresh(page)).toBeEnabled();
  await expect(daily).toBeChecked();
  await expect(day).toHaveValue('2024-12-08');
  await expect(page.getByText('目前沒有支出紀錄。')).toBeHidden();
  await expect(page.getByRole('cell', { name: '冬日書屋' })).toBeVisible();
  await expect(page.locator('#month-total')).toHaveText('$120');
  await expect(page.locator('#month-count')).toHaveText('1');
});

test('重新整理後原選月份已無資料，仍保留該月並顯示空狀態', async ({ page, ledger }) => {
  await ledger.success(entries);
  await month(page).selectOption('2025-01');
  await refresh(page).click();
  await ledger.success([february]);
  await expectMonth(page, '2025-01', [], '$0');
  await expect(page.getByText('目前沒有支出紀錄。')).toBeVisible();
});

test('重新整理失敗時保留前次成功資料與時間', async ({ page, ledger }) => {
  await ledger.success(entries);
  await month(page).selectOption('2025-01');
  await expectMonth(page, '2025-01', ['轉角書店', '河岸文具'], '$132.5');
  const status = page.getByRole('status');
  const timestamp = (await status.innerText()).replace('最近讀取（台灣時間） ', '');
  await refresh(page).click();
  await ledger.failure();
  await expect(status).toHaveText('更新失敗，目前顯示 ' + timestamp + ' 讀取的資料。');
  await expectMonth(page, '2025-01', ['轉角書店', '河岸文具'], '$132.5');
  await expect(refresh(page)).toBeEnabled();
});

test('日期、店家與品項對齊欄名，保留完整日期及所有明細', async ({ page, ledger }) => {
  await ledger.success(entries);
  const headers = page.locator('thead th');
  const cells = page.locator('#transactions tr').first().locator('td');
  await expect(headers).toHaveText(['日期', '店家／用途', '品項', '分類', '支付方式', '金額', '備註']);
  await expect(cells.first().locator('time')).toHaveAttribute('datetime', february.date);
  const mobile = page.viewportSize().width <= 740;
  let right = 0;
  for (let i = 0; i < (mobile ? 3 : 7); i++) {
    const header = await headers.nth(i).boundingBox();
    const cell = await cells.nth(i).boundingBox();
    expect(cell.x).toBeCloseTo(header.x, 0);
    expect(cell.x).toBeGreaterThanOrEqual(right - 0.1);
    right = cell.x + cell.width;
  }
  if (mobile) {
    expect((await cells.nth(5).boundingBox()).y).toBeGreaterThan((await cells.first().boundingBox()).y);
  }
});

test('青綠總覽顯示分類標籤與金額，長備註自動換行', async ({ page, ledger }, testInfo) => {
  await ledger.success(entries);
  await month(page).selectOption('2025-01');
  await expectMonth(page, '2025-01', ['轉角書店', '河岸文具'], '$132.5');
  await page.screenshot({ path: testInfo.outputPath('ledger.png'), fullPage: true });
  await refresh(page).click();
  await ledger.success([{ ...january, note: '跨頁明細測試文字'.repeat(30) }]);
  const region = page.getByRole('region', { name: '支出明細表' });
  await expect(region.getByText('跨頁明細測試文字', { exact: false })).toBeVisible();
  await expect(region.locator('.tag')).toHaveText('文具');
  await expect(region.locator('.symbol svg')).toBeVisible({ visible: page.viewportSize().width > 740 });
  await expect(region.getByRole('cell', { name: '$120' })).toBeVisible();
  expect(await region.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(await region.evaluate(el => el.clientWidth));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  expect(await page.evaluate(() => window.scrollX)).toBe(0);
});
