(function () {
  'use strict';
  const C = window.PracticeNotebook;
  const STORAGE_KEY = 'practice-notebook-v1';
  const $ = id => document.getElementById(id);
  let records = [], editingDemo = false, toastTimer, confirmAction = null;
  let storedText = null, storageFailed = false;
  try {
    storedText = localStorage.getItem(STORAGE_KEY);
    if (storedText) records = C.validateState(JSON.parse(storedText)).records;
  } catch (error) {
    storageFailed = true;
    $('storageWarning').hidden = false;
    $('storageWarning').textContent = '无法读取本地记录：' + error.message + '。原数据没有被自动覆盖；确认清空后才能重新持久保存。';
  }
  function toast(message) {
    $('toast').textContent = message;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), 5000);
  }
  function persist() {
    if (storageFailed) { toast('本地存储读取失败；当前修改仅保留在页面，请导出匿名报告。'); return false; }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: C.VERSION, records })); return true; }
    catch (error) {
      $('storageWarning').hidden = false;
      $('storageWarning').textContent = '浏览器未允许持久保存。当前记录仅留在此页面；关闭前请导出。';
      return false;
    }
  }
  function confirm(message, action) {
    confirmAction = action;
    $('confirmMessage').textContent = message;
    $('confirmDialog').returnValue = '';
    $('confirmDialog').showModal();
  }
  $('confirmDialog').addEventListener('close', () => {
    if ($('confirmDialog').returnValue === 'confirm' && confirmAction) confirmAction();
    confirmAction = null;
  });
  function money(v) { return v === '' ? '未知' : v + ' 元'; }
  function fmtTime(value) { return value ? C.localInput(value).replace('T', ' ') : '未记录'; }
  function timeLabel(t) {
    if (t.status === 'unknown') return '未设置启动时间';
    if (t.status === 'scheduled') return '尚未启动';
    if (t.status === 'expired') return '已到期';
    const minutes = Math.ceil(t.remainingMs / 60000);
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return '剩余 ' + (h ? h + ' 小时 ' : '') + m + ' 分钟';
  }
  function el(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content != null) node.textContent = content;
    return node;
  }
  function chip(label, className) { return el('span', 'status-chip ' + (className || ''), label); }
  function meta(label, value) {
    const item = el('div', 'meta-item');
    item.append(el('span', 'meta-label', label), el('span', 'meta-value', value));
    return item;
  }
  function renderCard(r) {
    const card = el('article', 'record-card' + (r.demo ? ' is-demo' : ''));
    card.dataset.recordId = r.id;
    const top = el('div', 'record-top'), title = el('div', 'record-title'), kicker = el('div', 'record-kicker');
    kicker.append(el('span', 'period-chip', C.periodLabel(r)));
    if (r.demo) kicker.append(el('span', 'demo-chip', '虚构演示'));
    title.append(kicker, el('h3', '', r.caseName), el('p', 'record-target', r.taskName + ' · ' + r.objectKey));
    const actions = el('div', 'record-actions');
    const edit = el('button', 'icon-button', '✎'); edit.type = 'button'; edit.title = '编辑记录'; edit.setAttribute('aria-label', '编辑 ' + r.caseName); edit.addEventListener('click', () => fillForm(r));
    const remove = el('button', 'icon-button delete', '×'); remove.type = 'button'; remove.title = '删除记录'; remove.setAttribute('aria-label', '删除 ' + r.caseName); remove.addEventListener('click', () => confirm('确定删除“' + r.caseName + '”的本机记录？此操作不会影响任何平台记录。', () => { records = records.filter(x => x.id !== r.id); persist(); render(); if ($('recordId').value === r.id) resetForm(); toast('已删除本机记录'); }));
    actions.append(edit, remove); top.append(title, actions);
    const statuses = el('div', 'record-status-row'), fee = C.feeState(r);
    statuses.append(chip(fee.label, fee.status === 'free' ? 'success' : fee.status === 'paid' ? 'bad' : 'warn'));
    statuses.append(chip('动作 · ' + C.LABELS.action[r.action.status], r.action.status === 'completed' ? 'success' : r.action.status === 'failed' ? 'bad' : ''));
    statuses.append(chip('积分 · ' + C.LABELS.credit[r.credit.status], r.credit.status === 'credited' ? 'success' : 'warn'));
    const grid = el('div', 'record-meta');
    grid.append(meta('费用核对', '列表 ' + money(r.fees.listPrice) + ' / 详情 ' + money(r.fees.detailPrice)), meta('构建证据', C.LABELS.build[r.action.buildStatus] + (r.action.exitCode == null ? '' : ' · 退出码 ' + r.action.exitCode)));
    grid.append(meta('到期时间 · 设备时区', r.startAt ? fmtTime(C.timing(r).deadline) : '未记录'), meta('积分证据', r.credit.status === 'credited' ? r.credit.date + ' · +' + r.credit.points + (r.demo ? '（演示）' : '') : '尚无已确认入账明细'));
    const t = C.timing(r), timer = el('div', 'timer-line ' + t.status), track = el('div', 'timer-track'), progress = el('span');
    progress.style.width = (t.ratio * 100) + '%'; track.append(progress); timer.append(el('span', '', timeLabel(t)), track);
    card.append(top, statuses, grid, timer);
    if (r.action.notes) card.append(el('p', 'record-notes', r.action.notes));
    return card;
  }
  function render() {
    const query = $('searchInput').value.trim().toLocaleLowerCase();
    const filtered = records.filter(r => [r.caseName, r.taskName, r.objectKey].join(' ').toLocaleLowerCase().includes(query));
    $('recordList').replaceChildren(...filtered.map(renderCard));
    $('emptyState').classList.toggle('visible', records.length === 0);
    if (records.length && !filtered.length) $('recordList').append(el('div', 'empty-state visible', '没有匹配的记录。'));
    $('filteredCount').textContent = filtered.length + ' / ' + records.length + ' 条记录';
    $('recordTotal').textContent = String(records.length);
    $('creditTotal').textContent = '+' + C.creditedByDate(records, C.localDate());
    $('pendingTotal').textContent = String(records.filter(r => !r.demo && ['pending', 'unknown'].includes(r.credit.status)).length);
    const timers = records.map(r => ({ record: r, timing: C.timing(r) })).filter(x => ['active', 'soon'].includes(x.timing.status)).sort((a, b) => a.timing.deadline - b.timing.deadline);
    if (timers.length) {
      $('activeTimer').textContent = timeLabel(timers[0].timing);
      $('activeTimerNote').textContent = (timers[0].record.demo ? '演示 · ' : '') + timers[0].record.caseName + ' · 截止 ' + fmtTime(timers[0].timing.deadline).slice(-5);
    } else { $('activeTimer').textContent = '暂无计时'; $('activeTimerNote').textContent = '开始时间和时长均由你填写'; }
    updatePreview();
  }
  function setInput(id, value) { $(id).value = value == null ? '' : value; }
  function fillForm(r) {
    $('recordId').value = r.id; editingDemo = r.demo;
    setInput('caseName', r.caseName); setInput('taskName', r.taskName); setInput('objectKey', r.objectKey);
    setInput('periodType', r.periodType); setInput('periodValue', r.periodValue);
    setInput('startAt', r.startAt ? C.localInput(r.startAt) : ''); setInput('durationMinutes', r.durationMinutes);
    setInput('listPrice', r.fees.listPrice); setInput('detailPrice', r.fees.detailPrice); setInput('thirdParty', r.fees.thirdParty); setInput('renewal', r.fees.renewal); $('feesChecked').checked = r.fees.checked;
    setInput('actionStatus', r.action.status); setInput('buildStatus', r.action.buildStatus); setInput('exitCode', r.action.exitCode); setInput('artifact', r.action.artifact); setInput('actionNotes', r.action.notes);
    setInput('creditStatus', r.credit.status); setInput('creditPoints', r.credit.points); setInput('creditDate', r.credit.date); setInput('creditNote', r.credit.note);
    $('formTitle').textContent = r.demo ? '编辑演示记录' : '编辑实践记录';
    $('saveButton').firstChild.textContent = '保存修改 ';
    updatePeriod(false); updateCredit(); updatePreview();
    $('formTitle').scrollIntoView({ block: 'start', behavior: 'smooth' });
    $('caseName').focus({ preventScroll: true });
  }
  function resetForm() {
    const r = C.blank();
    $('entryForm').reset(); $('recordId').value = r.id; editingDemo = false;
    setInput('taskName', r.taskName); setInput('periodType', r.periodType); setInput('periodValue', r.periodValue); setInput('durationMinutes', 180);
    $('formTitle').textContent = '记录一次实践'; $('saveButton').firstChild.textContent = '保存到本机 ';
    updatePeriod(false); updateCredit(); updatePreview();
  }
  function readForm() {
    return {
      id: $('recordId').value || C.uid(), demo: editingDemo,
      caseName: $('caseName').value, taskName: $('taskName').value, objectKey: $('objectKey').value,
      periodType: $('periodType').value, periodValue: $('periodValue').value,
      startAt: $('startAt').value ? new Date($('startAt').value).toISOString() : '', durationMinutes: $('durationMinutes').value,
      fees: { listPrice: $('listPrice').value, detailPrice: $('detailPrice').value, thirdParty: $('thirdParty').value, renewal: $('renewal').value, checked: $('feesChecked').checked },
      action: { status: $('actionStatus').value, buildStatus: $('buildStatus').value, exitCode: $('exitCode').value, artifact: $('artifact').value, notes: $('actionNotes').value },
      credit: { status: $('creditStatus').value, points: $('creditPoints').value, date: $('creditDate').value, note: $('creditNote').value }
    };
  }
  function updatePeriod(reset) {
    const type = $('periodType').value;
    $('periodValue').type = type === 'daily' ? 'date' : type === 'monthly' ? 'month' : 'text';
    $('periodValue').disabled = type === 'once';
    $('periodHint').textContent = type === 'weekly' ? '照抄平台，未知留空' : type === 'once' ? '永久去重' : type === 'monthly' ? '平台月份' : '设备日期可修改';
    if (reset) $('periodValue').value = type === 'daily' ? C.localDate() : type === 'once' ? 'lifetime' : '';
    if (type === 'once') $('periodValue').value = 'lifetime';
    $('periodValue').placeholder = type === 'weekly' ? '例如：2026-12-07 至 12-13' : '';
  }
  function updateCredit() {
    const credited = $('creditStatus').value === 'credited';
    $('creditPoints').disabled = !credited; $('creditDate').disabled = !credited;
    if (credited && !$('creditDate').value) $('creditDate').value = C.localDate();
  }
  function updatePreview() {
    const fee = C.feeState({ fees: { listPrice: $('listPrice').value, detailPrice: $('detailPrice').value, thirdParty: $('thirdParty').value, renewal: $('renewal').value, checked: $('feesChecked').checked } });
    $('feeStatus').className = 'fee-callout fee-' + fee.status;
    $('feeStatus').textContent = fee.status === 'paid' ? '已记录到费用或续费：' + fee.label + '。请确认范围后再执行。' : fee.status === 'free' ? '人工记录显示0元；后续价格变化仍需重新核对。' : '费用尚未核实。筛选标签不代表案例和第三方 API 均免费。';
    const duration = Number($('durationMinutes').value), start = $('startAt').value;
    $('deadlineHint').className = 'deadline-hint';
    if (!start || !Number.isFinite(duration) || duration <= 0) { $('deadlineHint').textContent = '记录启动时间后显示到期倒计时；提醒仅在页面打开时显示。'; return; }
    const t = C.timing({ startAt: new Date(start).toISOString(), durationMinutes: duration });
    $('deadlineHint').classList.add('is-' + t.status);
    $('deadlineHint').textContent = timeLabel(t) + ' · 截止 ' + fmtTime(t.deadline) + '。页面关闭或设备休眠时无法保证提醒。';
  }
  function loadDemo() {
    const apply = () => {
      try {
        const demo = C.demo();
        records = C.validateState({ schemaVersion: C.VERSION, records: [...demo.records, ...records.filter(r => !r.demo)] }).records;
        persist(); render(); toast('已载入两条虚构演示记录；演示积分不计入真实汇总');
      } catch (error) { toast('演示未覆盖你的数据：' + error.message); }
    };
    if (records.some(r => r.demo)) confirm('重新生成演示会替换现有演示记录，保留你创建的记录。继续吗？', apply); else apply();
  }
  function download(filename, body, type) {
    const blob = new Blob([body], { type }); const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  $('entryForm').addEventListener('submit', event => {
    event.preventDefault();
    try { const r = C.normalize(readForm()); records = C.upsert(records, r); const saved = persist(); render(); resetForm(); toast(saved ? '已保存到此浏览器；动作状态与积分证据独立记录' : '已保留在页面；请在关闭前导出'); }
    catch (error) { toast(error.message); }
  });
  $('resetButton').addEventListener('click', resetForm);
  $('demoButton').addEventListener('click', loadDemo); $('emptyDemoButton').addEventListener('click', loadDemo);
  $('periodType').addEventListener('change', () => updatePeriod(true));
  $('creditStatus').addEventListener('change', updateCredit);
  $('searchInput').addEventListener('input', render);
  for (const id of ['listPrice', 'detailPrice', 'thirdParty', 'renewal', 'feesChecked', 'startAt', 'durationMinutes']) $(id).addEventListener('input', updatePreview);
  $('exportButton').addEventListener('click', () => { if (!records.length) return toast('先添加记录，或载入演示数据'); download('practice-report-' + C.localDate() + '.md', C.anonymousMarkdown(records), 'text/markdown;charset=utf-8'); toast('已导出匿名报告：移除了所有名称、对象和自由文本'); });
  $('clearAllButton').addEventListener('click', () => {
    if (!records.length && !storageFailed) return toast('当前没有记录');
    confirm('清空这个浏览器里的全部实践记录？已导出的文件不受影响。此操作无法撤销。', () => { records = []; storageFailed = false; $('storageWarning').hidden = true; persist(); resetForm(); render(); toast('已清空本机记录'); });
  });
  resetForm(); render();
  setInterval(render, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  window.addEventListener('focus', render);
})();
