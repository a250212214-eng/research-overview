(function () {
  'use strict';
  var section = document.getElementById('sec-us-economy');
  var list = document.getElementById('usEconomyList');
  var status = document.getElementById('usEconomyStatus');
  var count = document.getElementById('usEconomyCount');
  var retry = document.getElementById('usEconomyRetry');
  if (!section || !list || !status || !count || !retry) return;
  var working = false;
  var loadedAt = 0;
  function node(tag, cls, value) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (value) el.textContent = value;
    return el;
  }
  function render(data) {
    if (!data || data.version !== 1 || !Array.isArray(data.reports)) throw new Error('Invalid archive');
    var seen = Object.create(null);
    var entries = data.reports.filter(function (r) {
      if (!r || typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || seen[r.date]) return false;
      var d = new Date(r.date + 'T00:00:00Z');
      if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== r.date) return false;
      seen[r.date] = true;
      return true;
    }).sort(function (a, b) { return b.date.localeCompare(a.date); });
    list.replaceChildren();
    count.textContent = '共 ' + entries.length + ' 期 · 按月归档';
    status.textContent = entries.length ? '最新一期：' + entries[0].date : '首期简报将在下一次自动任务运行后发布。';
    var month = '', grid;
    entries.forEach(function (entry) {
      var current = entry.date.slice(0, 7);
      if (month !== current) {
        month = current;
        list.appendChild(node('h4', 'us-month', current));
        grid = node('div', 'us-archive-grid');
        list.appendChild(grid);
      }
      var link = node('a', 'us-archive-card');
      link.href = 'us-economy/' + entry.date + '.html';
      link.appendChild(node('span', 'us-archive-date', entry.date));
      link.appendChild(node('span', 'us-archive-label', '美国经济每日简报'));
      link.appendChild(node('span', 'us-archive-arrow', '阅读 ›'));
      grid.appendChild(link);
    });
  }
  async function refresh(force) {
    if (!section.classList.contains('on') || working || (!force && Date.now() - loadedAt < 60000)) return;
    working = true; retry.hidden = true;
    try {
      var response = await fetch('us-economy/index.json', {cache: 'no-store'});
      if (!response.ok) throw new Error('Archive HTTP ' + response.status);
      render(await response.json());
      loadedAt = Date.now();
    } catch (err) {
      status.textContent = '暂时无法读取简报目录，请稍后重试。';
      retry.hidden = false;
    } finally { working = false; }
  }
  retry.addEventListener('click', function () { refresh(true); });
  window.addEventListener('hashchange', function () { refresh(false); });
  window.addEventListener('load', function () { refresh(false); });
  refresh(false);
}());
