const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'Index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// Minimal DOM for state/aggregation checks; real layout and input tests live in ui/.
function app(rows = []) {
  const all = [];
  class Element {
    constructor() {
      this.children = []; this.cells = []; this.style = {}; this.dataset = {};
      this.attributes = {}; this.listeners = {}; this.value = ''; this.checked = false;
      all.push(this);
    }
    append(...children) { this.children.push(...children); }
    prepend(child) { this.children.unshift(child); }
    replaceChildren(...children) { this.children = children; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    addEventListener(event, listener) { this.listeners[event] = listener; }
    insertCell() { const cell = new Element(); this.cells.push(cell); return cell; }
    get selectedOptions() { return this.children.filter(child => child.value === this.value); }
  }
  const elements = {};
  const document = {
    getElementById: id => elements[id] ||= new Element(),
    createElement: () => new Element(), createElementNS: () => new Element(),
    createDocumentFragment: () => new Element(), createTextNode: text => text,
    querySelectorAll: () => all.filter(element => element.dataset.group !== undefined),
    addEventListener() {}
  };
  let success;
  const context = vm.createContext({ document, Intl, Date, google: { script: { run: {
    withSuccessHandler(callback) {
      success = callback;
      return { withFailureHandler: () => ({ readLedger() {} }) };
    }
  } } } });
  vm.runInContext(script, context);
  const reply = values => success({ entries: values, fetchedAt: '2025-02-01T00:00:00Z' });
  reply(rows);
  return { elements, reply, run: code => vm.runInContext(code, context) };
}
const row = { date: '2025-02-01', category: '餐飲', payment: '現金', amount: 60, merchant: '示範店家', item: '餐點', note: '' };

test('分類與付款統計分開累計正數及退款，保留空白與零元筆數', () => {
  const { run } = app([
    row, { ...row, amount: -20 }, { ...row, category: ' ', payment: '', amount: 0 },
    { ...row, category: '購物', payment: '信用卡', amount: 120 }
  ]);
  const stats = JSON.parse(run("JSON.stringify(groupStats(entries, 'category'))"));
  assert.equal(stats.total, 180);
  assert.equal(stats.refunds, 20);
  assert.deepEqual(stats.sorted, [
    { name: '購物', total: 120, refund: 0, count: 1 },
    { name: '餐飲', total: 60, refund: 20, count: 2 },
    { name: '未分類', total: 0, refund: 0, count: 1 }
  ]);
  assert.match(run("JSON.stringify(groupStats(entries, 'payment'))"), /未填付款方式/);
});

test('篩選與翻頁不改動全月圖表或摘要；點選保持圖表節點', () => {
  const { elements, run } = app([...Array.from({ length: 20 }, () => ({ ...row })), { ...row, category: '購物', amount: 400 }]);
  const svg = elements.donut.children[0];
  run("selectGroup('餐飲'); renderPage(2)");
  assert.equal(run('filteredEntries.length'), 20);
  assert.equal(run('currentPage'), 2);
  assert.equal(elements['chart-total'].textContent, '$1,600');
  assert.equal(elements['month-total'].textContent, '$1,600');
  assert.equal(elements.donut.children[0], svg);
  assert.equal(svg.children[0].attributes['aria-pressed'], 'true');
  run("selectGroup('餐飲')");
  assert.equal(run('filteredEntries.length'), 21);
  assert.equal(run('currentPage'), 1);
});

test('提示使用百分比括號金額格式，滑出後隱藏', () => {
  const { elements, run } = app([row]);
  run("showTip({name:'餐飲',total:1200},5128.2)");
  assert.equal(elements['chart-tooltip'].children[0].textContent, '餐飲');
  assert.equal(elements['chart-tooltip'].children[1].textContent, '23.4% ($1200)');
  assert.equal(elements['chart-tooltip'].hidden, false);
  elements.donut.children[0].children[0].listeners.pointerleave();
  assert.equal(elements['chart-tooltip'].hidden, true);
});

test('重新整理保留群組、更新退款；空月份與全退款無扇形', () => {
  const { elements, reply, run } = app([row]);
  run("selectGroup('餐飲')");
  reply([{ ...row, amount: -300 }]);
  assert.equal(run('selectedGroup'), '餐飲');
  assert.equal(elements['chart-total'].textContent, '$0');
  assert.equal(elements['month-total'].textContent, '-$300');
  assert.equal(elements.donut.children[0].children.length, 0);
  assert.match(elements['refund-note'].textContent, /餐飲 退款 \$300/);
  reply([]);
  assert.equal(elements['chart-total'].textContent, '$0');
  assert.equal(elements['month-count'].textContent, 0);
});

test('顏色依名稱固定，特殊名稱不讀取物件原型', () => {
  const { run } = app([row]);
  const color = run("groupColor('餐飲')");
  run("entries.reverse()");
  assert.equal(run("groupColor('餐飲')"), color);
  assert.match(run("groupColor('constructor')"), /^hsl\(/);
  assert.match(run("groupColor('__proto__')"), /^hsl\(/);
});

test('單一分類完整環形使用四個半圓弧，不產生無效座標', () => {
  const { elements } = app([row]);
  const d = elements.donut.children[0].children[0].attributes.d;
  assert.equal((d.match(/ A /g) || []).length, 4);
  assert(!/NaN|Infinity/.test(d));
});
