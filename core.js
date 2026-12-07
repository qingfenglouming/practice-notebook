(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PracticeNotebook = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSION = 1;
  const MAX_RECORDS = 500;
  const LABELS = {
    period: { daily: '每日', weekly: '每周', monthly: '每月', once: '一次性' },
    action: { not_started: '未开始', in_progress: '进行中', completed: '已完成', failed: '失败', pending_check: '待核实' },
    build: { not_started: '未构建', success: '构建成功', failed: '构建失败' },
    credit: { unknown: '尚未核实', pending: '等待入账', credited: '已确认入账', not_credited: '未入账' }
  };
  function text(value, name, max = 200, required = false) {
    if (value != null && typeof value !== 'string') throw new Error(name + '须为文字');
    const result = String(value == null ? '' : value).trim();
    if ((required && !result) || result.length > max) throw new Error(name + '为空或过长');
    return result;
  }
  function choice(value, allowed, name) {
    if (!allowed.includes(value)) throw new Error(name + '无效');
    return value;
  }
  function integer(value, name, min, max, empty = false) {
    if (empty && (value === '' || value == null)) return null;
    if (typeof value === 'boolean' || (value != null && typeof value === 'object') || value === '') throw new Error(name + '须为整数');
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < min || n > max) throw new Error(name + '超出有效范围');
    return n;
  }
  function date(value, name, required = false) {
    const s = text(value, name, 10, required);
    if (s && (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !Number.isFinite(Date.parse(s + 'T00:00:00Z')) || new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) !== s)) throw new Error(name + '无效');
    return s;
  }
  function iso(value, name, required = false) {
    const s = text(value, name, 40, required);
    if (!s) return '';
    const n = Date.parse(s);
    if (!Number.isFinite(n)) throw new Error(name + '无效');
    return new Date(n).toISOString();
  }
  function price(value, name) {
    if (value == null || value === '') return '';
    const s = String(value).trim();
    if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(s)) throw new Error(name + '须为非负金额，最多两位小数');
    return String(Number(s));
  }
  function localDate(value = Date.now()) {
    const d = new Date(value);
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  }
  function localInput(value = Date.now()) {
    const d = new Date(value);
    return localDate(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function uid() {
    return typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'r-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  }
  function normalize(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('记录格式无效');
    const f = input.fees || {}, a = input.action || {}, c = input.credit || {};
    const periodType = choice(input.periodType, Object.keys(LABELS.period), '周期类型');
    let periodValue = text(input.periodValue, '平台周期', 80);
    if (periodType === 'daily') periodValue = date(periodValue, '每日周期', true);
    if (periodType === 'monthly' && periodValue && !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodValue)) throw new Error('每月周期使用YYYY-MM，未知时留空');
    if (periodType === 'once') periodValue = 'lifetime';
    const actionStatus = choice(a.status, Object.keys(LABELS.action), '动作状态');
    const buildStatus = choice(a.buildStatus, Object.keys(LABELS.build), '构建状态');
    const exitCode = integer(a.exitCode, '退出码', -2147483648, 2147483647, true);
    if (buildStatus === 'success' && exitCode !== 0) throw new Error('构建成功须记录退出码0');
    if (buildStatus === 'failed' && exitCode === 0) throw new Error('失败构建的退出码不能为0');
    const creditStatus = choice(c.status, Object.keys(LABELS.credit), '积分状态');
    const points = creditStatus === 'credited' ? integer(c.points, '入账积分', 1, 1000000) : null;
    const creditDate = creditStatus === 'credited' ? date(c.date, '入账日期', true) : '';
    return {
      id: text(input.id || uid(), '记录ID', 100, true),
      demo: input.demo === true,
      caseName: text(input.caseName, '案例名称', 120, true),
      taskName: text(input.taskName, '任务名称', 100, true),
      objectKey: text(input.objectKey, '公开对象标识', 160, true),
      periodType, periodValue,
      startAt: iso(input.startAt, '启动时间'),
      durationMinutes: integer(input.durationMinutes, '可用时长', 1, 43200),
      fees: {
        listPrice: price(f.listPrice, '列表价格'), detailPrice: price(f.detailPrice, '详情价格'),
        thirdParty: choice(f.thirdParty, ['unknown', 'free', 'paid'], '第三方费用'),
        renewal: choice(f.renewal, ['unknown', 'no', 'yes'], '自动续费'),
        checked: f.checked === true
      },
      action: { status: actionStatus, buildStatus, exitCode, artifact: text(a.artifact, '产物摘要', 160), notes: text(a.notes, '动作证据', 1200) },
      credit: { status: creditStatus, points, date: creditDate, note: text(c.note, '积分证据', 600) }
    };
  }
  function dedupeKey(record) {
    const r = normalize(record);
    return JSON.stringify([r.taskName.toLocaleLowerCase(), r.periodType, r.periodValue || 'unverified', r.objectKey.toLocaleLowerCase()]);
  }
  function validateState(value) {
    if (!value || value.schemaVersion !== VERSION || !Array.isArray(value.records) || value.records.length > MAX_RECORDS) throw new Error('数据版本无效或超过500条');
    const records = value.records.map(normalize), ids = new Set(), keys = new Set();
    for (const r of records) {
      const key = dedupeKey(r);
      if (ids.has(r.id) || keys.has(key)) throw new Error('发现相同ID或任务/周期/对象的重复记录');
      ids.add(r.id); keys.add(key);
    }
    return { schemaVersion: VERSION, records };
  }
  function upsert(records, input) {
    const record = normalize(input), key = dedupeKey(record);
    if (records.some(r => r.id !== record.id && dedupeKey(r) === key)) throw new Error('该任务、周期和对象已有记录。请编辑原记录，勿重复执行。');
    if (!records.some(r => r.id === record.id) && records.length >= MAX_RECORDS) throw new Error('最多保存500条，请先整理记录');
    const next = records.filter(r => r.id !== record.id);
    next.unshift(record);
    return next;
  }
  function timing(record, now = Date.now()) {
    if (!record.startAt) return { status: 'unknown', remainingMs: null, deadline: null, ratio: 0 };
    const start = Date.parse(record.startAt), duration = record.durationMinutes * 60000, deadline = start + duration;
    const remainingMs = deadline - now;
    const status = now < start ? 'scheduled' : remainingMs <= 0 ? 'expired' : remainingMs <= 15 * 60000 ? 'soon' : 'active';
    return { status, remainingMs, deadline, ratio: Math.min(1, Math.max(0, (now - start) / duration)) };
  }
  function feeState(record) {
    const f = record.fees;
    if ((f.listPrice !== '' && Number(f.listPrice) > 0) || (f.detailPrice !== '' && Number(f.detailPrice) > 0) || f.thirdParty === 'paid' || f.renewal === 'yes') return { status: 'paid', label: '存在费用或续费' };
    if (!f.checked || f.listPrice === '' || f.detailPrice === '' || f.thirdParty === 'unknown' || f.renewal === 'unknown') return { status: 'unknown', label: '费用待核对' };
    return { status: 'free', label: '已人工核对0元' };
  }
  function creditedByDate(records, day, includeDemo = false) {
    date(day, '统计日期', true);
    return records.filter(r => (includeDemo || !r.demo) && r.credit.status === 'credited' && r.credit.date === day).reduce((n, r) => n + r.credit.points, 0);
  }
  function periodLabel(r, anonymous = false) {
    if (r.periodType === 'once') return '一次性';
    if (!r.periodValue) return LABELS.period[r.periodType] + ' / 平台周期未核实';
    if (anonymous && r.periodType === 'weekly') return '每周 / 平台周期已填写';
    return LABELS.period[r.periodType] + ' / ' + r.periodValue;
  }
  function anonymousMarkdown(records, day = localDate()) {
    date(day, '导出日期', true);
    const lines = ['# 实践记录（匿名）', '', '导出日期：' + day, '', '已移除案例/任务名称、对象标识、产物名称和所有自由文本。演示数据单独标记，不计入真实积分汇总。', '', '当天已录入的正向明细合计：+' + creditedByDate(records, day) + '。此值只代表本地已录入明细，不能代替平台完整核账。', ''];
    records.forEach((record, i) => {
      const r = normalize(record);
      lines.push('## 记录 ' + (i + 1) + (r.demo ? '（演示）' : ''), '', '- 周期：' + periodLabel(r, true));
      lines.push('- 可用时长：' + r.durationMinutes + ' 分钟', '- 启动时间：' + (r.startAt ? localInput(r.startAt).replace('T', ' ') + '（设备时区）' : '未记录'));
      lines.push('- 费用：' + feeState(r).label + '；列表 ' + (r.fees.listPrice === '' ? '未知' : r.fees.listPrice + ' 元') + '；详情 ' + (r.fees.detailPrice === '' ? '未知' : r.fees.detailPrice + ' 元'));
      lines.push('- 动作：' + LABELS.action[r.action.status], '- 构建：' + LABELS.build[r.action.buildStatus] + '；退出码 ' + (r.action.exitCode == null ? '未记录' : r.action.exitCode));
      lines.push('- 积分：' + LABELS.credit[r.credit.status] + (r.credit.status === 'credited' ? '；+' + r.credit.points + '；入账日 ' + r.credit.date : ''), '');
    });
    return lines.join('\n');
  }
  function blank(now = Date.now()) {
    return { id: uid(), demo: false, caseName: '', taskName: '实践记录', objectKey: '', periodType: 'daily', periodValue: localDate(now), startAt: '', durationMinutes: 180, fees: { listPrice: '', detailPrice: '', thirdParty: 'unknown', renewal: 'unknown', checked: false }, action: { status: 'not_started', buildStatus: 'not_started', exitCode: null, artifact: '', notes: '' }, credit: { status: 'pending', points: null, date: '', note: '' } };
  }
  function demo(now = Date.now()) {
    const first = blank(now);
    Object.assign(first, { id: 'demo-window', demo: true, caseName: '虚构案例 Alpha', objectKey: 'demo-alpha', startAt: new Date(now - 125 * 60000).toISOString() });
    first.fees = { listPrice: '0', detailPrice: '50', thirdParty: 'unknown', renewal: 'no', checked: false };
    first.action = { status: 'completed', buildStatus: 'success', exitCode: 0, artifact: 'demo-output.zip（虚构）', notes: '演示：构建已完成，不能据此推断积分到账。' };
    const second = blank(now);
    Object.assign(second, { id: 'demo-expired', demo: true, caseName: '虚构案例 Beta', objectKey: 'demo-beta', startAt: new Date(now - 200 * 60000).toISOString() });
    second.fees = { listPrice: '0', detailPrice: '0', thirdParty: 'free', renewal: 'no', checked: true };
    second.action = { status: 'completed', buildStatus: 'not_started', exitCode: null, artifact: '', notes: '演示：环境已到期，历史证据仍保存在本地。' };
    second.credit = { status: 'credited', points: 10, date: localDate(now), note: '虚构明细 +10，仅供功能演示，不计入真实汇总。' };
    return { schemaVersion: VERSION, records: [normalize(first), normalize(second)] };
  }
  return { VERSION, MAX_RECORDS, LABELS, localDate, localInput, uid, normalize, dedupeKey, validateState, upsert, timing, feeState, creditedByDate, periodLabel, anonymousMarkdown, blank, demo };
});
