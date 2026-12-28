/* إدخال الدرجات والغياب للمدرس — مصمّم للهاتف أولاً.
   يُحمَّل بعد script.js و enhance.js ويستبدل شاشات الإدخال فقط. */
(function () {
  'use strict';
  if (!document.body.classList.contains('teacher-page')) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const ls = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} } };
  const say = (m, bad) => (window.toast ? toast(m, bad) : alert(m));
  const me = ls.get('userData') || {};
  const latin = v => String(v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));

  /* ================= اختيار الصف بضغطة واحدة ================= */
  const PICK = {
    teacher: { tab: 'gradesTab', subject: true, go: () => window.loadStudentsForGrading() },
    absence: { tab: 'absencesTab', subject: false, go: () => window.loadStudentsForAttendance() },
    hw: { tab: 'homeworkTab', subject: true },
    eval: { tab: 'evaluationsTab', subject: true, go: () => window.loadStudentsForEvaluation() },
    lib: { tab: 'libraryTab', subject: true, noSection: true }
  };
  // (سرعة) قوائم صفوف المدرس تُحمَّل بصمت بعد فتح الصفحة، فيفتح الصف فوراً. صالحة دقيقتين
  const warm = {}, warmKey = q => [q.studentClass, q.studentSection, q.subject].join('|');
  function warmUp(items) {
    if (!window.prefetchApi) return;
    items.slice(0, 20).forEach(x => {
      const q = { studentClass: x.cls, studentSection: x.sec, subject: x.subject };
      if (!warm[warmKey(q)]) warm[warmKey(q)] = { at: Date.now(), p: window.prefetchApi('getStudentsForGrading', q) };
    });
  }
  async function takeWarm(q) {
    const k = warmKey(q), w = warm[k];
    if (!w) return null;
    delete warm[k];
    return Date.now() - w.at < 120000 ? w.p : null;
  }
  function buildPickers() {
    const asg = window.teacherRawAssignments || [];
    const st = window.academicStructure || {};
    Object.keys(PICK).forEach(prefix => {
      const p = PICK[prefix], tab = document.getElementById(p.tab), cs = document.getElementById(prefix + 'Classes');
      if (!tab || !cs) return;
      const box = cs.closest('.controls');
      const seen = {}, items = [];
      asg.forEach(a => {
        const all = (st.classSections && st.classSections[a.class]) || [];
        const secs = p.noSection ? [''] : (!a.section || a.section === 'الكل') ? (all.length ? all : ['الكل']) : [a.section];
        secs.forEach(sec => {
          const k = [a.class, sec, p.subject ? a.subject : ''].join('|');
          if (!seen[k]) { seen[k] = 1; items.push({ cls: a.class, sec: sec, subject: a.subject, one: all.length <= 1 }); }
        });
      });
      let el = $('.pick', tab);
      if (!el) { el = document.createElement('div'); el.className = 'pick'; box.before(el); }
      if (!items.length) { el.innerHTML = '<p class="info-note">لا توجد صفوف مسندة إليك بعد. راجع إدارة المدرسة.</p>'; return; }
      const order = st.classes || [];
      items.sort((a, b) => order.indexOf(a.cls) - order.indexOf(b.cls));
      el.innerHTML = '<p class="pick-t">اختر الصف:</p><div class="pick-list" role="group">' + items.map((x, i) =>
        `<button type="button" data-i="${i}" aria-pressed="false"><b>${esc(x.cls)}${x.one || !x.sec ? '' : ' / ' + esc(x.sec)}</b>${p.subject ? `<small>${esc(x.subject)}</small>` : ''}</button>`).join('') + '</div>';
      box.classList.add('picked');
      const choose = b => {
        const x = items[+b.dataset.i];
        cs.value = x.cls; window.updateTeacherFilters(prefix);
        const ss = document.getElementById(prefix + 'Sections'), sb = document.getElementById(prefix + 'Subjects');
        if (ss) ss.value = x.sec;
        if (sb) sb.value = x.subject;
        $$('button', el).forEach(o => { const on = o === b; o.classList.toggle('on', on); o.setAttribute('aria-pressed', on); });
        if (p.go) p.go();
      };
      $$('button', el).forEach(b => { b.onclick = () => choose(b); });
      if (items.length === 1 && !p.go) choose($('button', el));
      if (prefix === 'teacher') warmUp(items);
    });
  }
  const origSched = window.renderTeacherWeeklySchedules;
  window.renderTeacherWeeklySchedules = function () { const r = origSched.apply(this, arguments); buildPickers(); return r; };

  /* ================= الدرجات ================= */
  const BASE_COLS = [
    ['Term1_Month1', 'شهر 1', 'ف1'], ['Term1_Month2', 'شهر 2', 'ف1'], ['Term1_Month3', 'شهر 3', 'ف1'], ['Term1_Avg', 'السعي', 'ف1'],
    ['MidYear_Exam', 'نصف السنة', ''],
    ['Term2_Month1', 'شهر 1', 'ف2'], ['Term2_Month2', 'شهر 2', 'ف2'], ['Term2_Month3', 'شهر 3', 'ف2'], ['Term2_Avg', 'السعي', 'ف2'],
    ['Yearly_Effort', 'السنوي', ''], ['Final_Exam', 'النهائي', ''], ['Final_Result', 'النتيجة', '']
  ];
  const BASE_RULES = { Term1_Avg: ['Term1_Month1', 'Term1_Month2', 'Term1_Month3'], Term2_Avg: ['Term2_Month1', 'Term2_Month2', 'Term2_Month3'], Yearly_Effort: ['Term1_Avg', 'MidYear_Exam', 'Term2_Avg'], Final_Result: ['Yearly_Effort', 'Final_Exam'] };
  /* الشفوي والتحريري: خيار تفتحه الإدارة. كل واحد من 100 ودرجة الشهر معدلهما */
  const isMonth = t => /_Month[123]$/.test(t);
  const groupOf = t => t.replace(/_(Oral|Written)$/, '');
  let COLS = BASE_COLS, RULES = BASE_RULES;
  function setSplit(on) {
    COLS = !on ? BASE_COLS : [].concat(...BASE_COLS.map(c => isMonth(c[0]) ? [[c[0] + '_Oral', 'شفوي', c[2], c[1]], [c[0] + '_Written', 'تحريري', c[2], c[1]], c] : [c]));
    RULES = !on ? BASE_RULES : Object.assign({}, ...BASE_COLS.filter(c => isMonth(c[0])).map(c => ({ [c[0]]: [c[0] + '_Oral', c[0] + '_Written'] })), BASE_RULES);
  }
  const AFTER = { Term1_Month1: 'Term1_Avg', Term1_Month2: 'Term1_Avg', Term1_Month3: 'Term1_Avg', MidYear_Exam: 'Yearly_Effort', Term2_Month1: 'Term2_Avg', Term2_Month2: 'Term2_Avg', Term2_Month3: 'Term2_Avg', Final_Exam: 'Final_Result' };
  let S = null;      // الصف المفتوح حالياً
  const good = v => v !== '' && v !== null && v !== undefined;
  const ABS = 'غ';   // غائب
  const valid = v => v === ABS || (/^\d{1,3}$/.test(v) && +v <= 100);

  // قيمة الطالب الآن: ما كتبه المدرس، أو المحفوظ في الخادم
  const stored = (sid, t) => { const g = (S.grades[sid] || {})[t]; return g && g.status !== 'مرفوض' && good(g.grade) ? String(g.grade) : ''; };
  const typed = (sid, t) => { const k = sid + '|' + t; return k in S.edits ? S.edits[k] : null; };
  function value(sid, t) {
    if (RULES[t] && S.open(t)) {
      const inp = (/_Avg$/.test(t) ? RULES[t].slice(0, S.months) : RULES[t]).map(x => value(sid, x));
      if (inp.every(v => good(v) && valid(String(v)))) return inp.indexOf(ABS) > -1 ? ABS : String(Math.round(inp.reduce((a, b) => a + +b, 0) / inp.length));   // أقرب رقم صحيح
      return inp.some(good) ? '' : stored(sid, t);
    }
    const x = typed(sid, t);
    return x !== null ? x : stored(sid, t);
  }

  window.loadStudentsForGrading = async function (ready) {
    const q = { studentClass: $('#teacherClasses').value, studentSection: $('#teacherSections').value, subject: $('#teacherSubjects').value };
    const box = $('#studentsGradeContainer'), btn = $('#submitGradesBtn');
    if (!q.studentClass || !q.studentSection || !q.subject) return alert('الرجاء اختيار الصف أولاً.');
    btn.style.display = 'none';
    const token = {}; window.loadStudentsForGrading.token = token;
    box.innerHTML = '<p class="empty-note">جاري تحميل الطلاب…</p>';
    const r = (ready && ready.students && ready) || await takeWarm(q) || await callApi('getStudentsForGrading', q);
    if (window.loadStudentsForGrading.token !== token) return;      // اختار صفاً آخر أثناء التحميل
    if (!r.success || !r.students || !r.students.length) { S = null; box.innerHTML = `<p class="empty-note">${esc(r.message || 'لا يوجد طلاب في هذا الصف.')}</p>`; return; }
    const set = r.settings || {};
    const openT = t => !set[t + '_Status'] || set[t + '_Status'].value === 'مفتوح', split = !!(set.Oral_Written_Mode && set.Oral_Written_Mode.value === 'مفتوح');
    setSplit(split);
    S = { split: split, q: q, students: r.students, grades: r.grades || {}, edits: {}, months: r.months || (window.classMonthsFor ? classMonthsFor(q.studentClass) : 3), all: false, missing: false, active: null,
      open: t => openT(groupOf(t)), key: 'draft|' + [me.userId, q.studentClass, q.studentSection, q.subject].join('|') };
    const draft = ls.get(S.key) || {};
    let back = 0;
    Object.keys(draft).forEach(k => { const i = k.lastIndexOf('|'), sid = k.slice(0, i), t = k.slice(i + 1); if (S.open(t) && !RULES[t] && S.students.some(s => s.studentId === sid) && draft[k] !== stored(sid, t)) { S.edits[k] = draft[k]; back++; } });
    draw();
    const y = $('.ge').getBoundingClientRect().top; if (y > innerHeight * 0.45 || y < 0) window.scrollBy({ top: y - 72 });
    if (back) say('استرجعنا ' + back + ' درجة كتبتها سابقاً ولم تُرسل.');
  };

  const inClass = t => { const g = groupOf(t); return !/_Month[23]$/.test(g) || +g.slice(-1) <= S.months; };
  const hasData = t => S.students.some(s => stored(s.studentId, t) !== '');
  const colName = c => (c[1] + (c[3] ? ' ' + c[3] : '') + (c[2] ? ' ' + c[2] : ''));
  function shownCols() {
    const cols = COLS.filter(c => inClass(c[0]) && (S.open(c[0]) || (S.all && hasData(c[0]))));
    const entry = cols.filter(c => S.open(c[0]) && !RULES[c[0]]);
    S.entry = entry;
    if (S.all || cols.length <= 3 || !matchMedia('(max-width:700px)').matches) { S.tabs = false; return cols; }
    // أعمدة كثيرة على الهاتف: شهر واحد مع سعيه
    S.groups = entry.map(c => groupOf(c[0])).filter((g, i, a) => a.indexOf(g) === i);
    S.tabs = S.groups.length > 1;
    if (!S.active || S.groups.indexOf(S.active) < 0) S.active = S.groups[0] || cols[0][0];
    return cols.filter(c => groupOf(c[0]) === S.active || c[0] === AFTER[S.active]);
  }
  function statusOf(sid) {
    const g = S.grades[sid] || {}, all = Object.keys(g).filter(t => S.open(t)).map(t => g[t].status);
    return all.indexOf('مرفوض') > -1 ? ['مرفوض', 'bad'] : all.indexOf('بانتظار الموافقة') > -1 ? ['بانتظار الموافقة', 'warn'] : all.length ? ['معتمد', 'ok'] : ['', ''];
  }

  function draw() {
    const box = $('#studentsGradeContainer');
    const cols = shownCols(), canEdit = S.entry.length > 0;
    const locked = COLS.some(c => inClass(c[0]) && !S.open(c[0]) && hasData(c[0]));
    const autoOpen = cols.filter(c => RULES[c[0]] && S.open(c[0]));
    box.innerHTML = `<div class="ge${cols.length === 4 ? ' four' : ''}" style="--n:${cols.length}">
      <div class="ge-top"><div><b>${esc(S.q.studentClass)}</b><span>${esc(S.q.subject)} · ${S.students.length} طالب</span></div><div class="ge-count" id="geCount" aria-live="polite"></div></div>
      <div class="ge-prog"><i id="geBar"></i></div>
      ${canEdit ? '' : `<div class="info-note">${autoOpen.length ? 'الأشهر مغلقة، والسعي مفتوح ويُحسب تلقائياً.' : 'لا يوجد شهر مفتوح للإدخال الآن. تفتحه الإدارة من الإعدادات.'}</div>`}
      <div class="ge-tools">
        ${S.tabs ? `<div class="ge-tabs" role="group" aria-label="الشهر">${S.groups.map(g => `<button type="button" data-col="${g}" class="${g === S.active ? 'on' : ''}" aria-pressed="${g === S.active}">${esc(colName(COLS.find(c => c[0] === g)))}</button>`).join('')}</div>` : ''}
        ${canEdit ? `<button type="button" data-a="missing" class="ge-chip ${S.missing ? 'on' : ''}" aria-pressed="${S.missing}">الناقصون فقط</button><button type="button" data-a="paste" class="ge-chip">لصق قائمة درجات</button>` : ''}
        ${locked ? `<button type="button" data-a="all" class="ge-chip ${S.all ? 'on' : ''}" aria-pressed="${S.all}">الأشهر السابقة</button>` : ''}
      </div>
      <div class="ge-scroll ${cols.length <= 4 ? 'fit' : ''}"><div class="ge-head"><span class="ge-no">ت</span><span>اسم الطالب</span>${cols.map(c => `<span class="${RULES[c[0]] ? 'auto' : ''}">${esc(c[1])}${c[3] && !S.tabs ? `<small>${esc(c[3])}</small>` : ''}${c[2] && !S.tabs && cols.some(x => x[2] && x[2] !== c[2]) ? `<small>${c[2]}</small>` : ''}${RULES[c[0]] && S.open(c[0]) ? '<small>تلقائي</small>' : !S.open(c[0]) ? '<small>مغلق</small>' : ''}</span>`).join('')}</div>
      ${S.students.map((s, i) => { const st = statusOf(s.studentId); return `<div class="ge-row" data-s="${esc(s.studentId)}"><span class="ge-no">${i + 1}</span><span class="ge-name">${esc(s.name)}${st[0] ? `<small class="${st[1]}">${st[0]}</small>` : ''}</span>${cols.map(c => S.open(c[0]) && !RULES[c[0]]
        ? `<input class="ge-in" data-t="${c[0]}" inputmode="numeric" enterkeyhint="next" autocomplete="off" maxlength="3" aria-label="${esc(colName(c) + ' — ' + s.name)}">`
        : `<output class="ge-out ${RULES[c[0]] && S.open(c[0]) ? 'auto' : 'lock'}" data-t="${c[0]}"></output>`).join('')}</div>`; }).join('')}</div>
      <p class="empty-note" id="geNone" hidden>اكتملت درجات كل الطلاب ✓</p>
      ${canEdit || autoOpen.length ? `<div class="ge-foot"><span id="geState" aria-live="polite"></span>${canEdit ? '<button type="button" class="ge-chip ge-abs" id="geAbs" hidden>غ غائب</button>' : ''}<button type="button" class="button btn-publish" id="geSave">إرسال للمراجعة</button></div>` : ''}
    </div>`;
    $$('.ge-row', box).forEach(paint);
    summary();
    $$('[data-col]', box).forEach(b => { b.onclick = () => { S.active = b.dataset.col; draw(); }; });
    $$('[data-a]', box).forEach(b => { b.onclick = () => { if (b.dataset.a === 'paste') return pasteDialog(); S[b.dataset.a] = !S[b.dataset.a]; draw(); }; });
    const sv = $('#geSave'); if (sv) sv.onclick = send;
    // لوحة أرقام الهاتف بلا حروف: زر «غائب» للخانة المفتوحة
    const ab = $('#geAbs');
    if (ab) {
      ab.addEventListener('pointerdown', e => e.preventDefault());
      ab.addEventListener('mousedown', e => e.preventDefault());
      ab.onclick = () => { const el = document.activeElement; if (!el || !el.classList.contains('ge-in')) return; el.value = ABS; el.dispatchEvent(new Event('input', { bubbles: true })); };
    }
  }

  function paint(row) {
    const sid = row.dataset.s;
    $$('[data-t]', row).forEach(el => {
      const v = value(sid, el.dataset.t);
      if (el.tagName === 'INPUT') {
        if (document.activeElement !== el) el.value = v;
        el.classList.toggle('bad', v !== '' && !valid(v));
        el.classList.toggle('low', valid(v) && +v < 50);
        el.classList.toggle('dirty', typed(sid, el.dataset.t) !== null);
        el.setAttribute('aria-invalid', v !== '' && !valid(v));
      } else { el.textContent = v === '' ? '—' : v; el.classList.toggle('low', v !== '' && +v < 50); }
    });
  }
  const isMissing = s => S.entry.some(c => (S.tabs ? groupOf(c[0]) === S.active : true) && value(s.studentId, c[0]) === '');
  function changes() {
    const out = [], bad = [];
    S.students.forEach(s => {
      const g = {};
      S.entry.forEach(c => { const v = typed(s.studentId, c[0]); if (v === null || v === '') return; if (valid(v)) g[c[0]] = v; else bad.push(s.name); });
      // السعي فُتح بعد إدخال الأشهر: يُرسل ليُحسب في الخادم
      Object.keys(RULES).forEach(t => { if (S.open(t)) { const v = value(s.studentId, t); if (v !== '' && v !== stored(s.studentId, t)) g[t] = v; } });
      if (Object.keys(g).length) out.push({ studentId: s.studentId, grades: g });
    });
    return { list: out, bad: bad };
  }
  function summary() {
    const done = S.entry.length ? S.students.filter(s => !isMissing(s)).length : S.students.length;
    $('#geCount').innerHTML = S.entry.length ? `<b>${done}</b> من ${S.students.length}` : '';
    $('#geBar').style.width = Math.round(done / S.students.length * 100) + '%';
    if (S.missing) {
      let left = 0;
      $$('.ge-row').forEach(r => { const s = S.students.find(x => x.studentId === r.dataset.s); const hide = !isMissing(s) && !r.contains(document.activeElement); r.hidden = hide; if (!hide) left++; });
      $('#geNone').hidden = left > 0;
    }
    const f = $('#geState'), sv = $('#geSave');
    if (!f) return;
    const c = changes();
    const avgCol = Object.keys(BASE_RULES).filter(t => S.open(t))[0], vals = avgCol ? S.students.map(s => value(s.studentId, avgCol)).filter(v => good(v) && v !== ABS).map(Number) : [];
    const stats = vals.length ? `معدل السعي ${Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)} · دون 50: ${vals.filter(v => v < 50).length}` : '';
    f.innerHTML = c.bad.length ? `<b class="bad">صحّح ${c.bad.length} درجة: من 0 إلى 100</b>` : c.list.length ? `<b>${c.list.length} طالب لم تُرسل درجاتهم</b>${stats ? `<small>${stats}</small>` : ''}` : `<span>كل شيء مرسل</span>${stats ? `<small>${stats}</small>` : ''}`;
    sv.disabled = !c.list.length || c.bad.length > 0;
  }

  const keep = () => { if (Object.keys(S.edits).length) ls.set(S.key, S.edits); else ls.del(S.key); };
  function setEdit(sid, t, v) {
    const k = sid + '|' + t;
    if (v === stored(sid, t)) delete S.edits[k]; else S.edits[k] = v;
  }
  function move(el, step) {
    const same = $$(`.ge-in[data-t="${el.dataset.t}"]`).filter(x => !x.closest('.ge-row').hidden);
    const n = same[same.indexOf(el) + step];
    if (n) { n.focus(); n.select(); return; }
    if (step > 0) {      // نهاية القائمة: الشهر التالي من أول طالب
      const i = S.entry.findIndex(c => c[0] === el.dataset.t), nx = S.entry[i + 1];
      const f = nx && $(`.ge-in[data-t="${nx[0]}"]`);
      if (f) { f.focus(); f.select(); } else el.blur();
    }
  }
  const host = $('#studentsGradeContainer');
  host.addEventListener('input', e => {
    const el = e.target; if (!el.classList.contains('ge-in')) return;
    const v = el.value.indexOf(ABS) > -1 ? ABS : latin(el.value).replace(/\D/g, '').slice(0, 3);
    if (el.value !== v) el.value = v;
    setEdit(el.closest('.ge-row').dataset.s, el.dataset.t, v); keep();
    paint(el.closest('.ge-row')); summary();
    // رقمان يكفيان؛ «10» ينتظر لأنها قد تصبح 100
    if (e.inputType !== 'deleteContentBackward' && ((v.length === 2 && v !== '10' && v[0] !== '0') || v === '100' || v === ABS)) move(el, 1);
  });
  host.addEventListener('keydown', e => {
    const el = e.target; if (!el.classList || !el.classList.contains('ge-in')) return;
    if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); move(el, 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(el, -1); }
  });
  host.addEventListener('focusin', e => { if (e.target.classList.contains('ge-in')) { e.target.select(); e.target.closest('.ge-row').classList.add('now'); const ab = $('#geAbs'); if (ab) ab.hidden = false; } });
  host.addEventListener('focusout', e => {
    const el = e.target; if (!el.classList.contains('ge-in')) return;
    const row = el.closest('.ge-row'); row.classList.remove('now'); setTimeout(() => { const ab = $('#geAbs'), a = document.activeElement; if (ab && !(a && a.classList.contains('ge-in'))) ab.hidden = true; }, 0);
    if (el.value === '' && stored(row.dataset.s, el.dataset.t) !== '') { delete S.edits[row.dataset.s + '|' + el.dataset.t]; keep(); say('الدرجة المحفوظة تُعدَّل ولا تُحذف.', true); }
    paint(row); setTimeout(() => { if (S) summary(); }, 0);
  });

  async function send() {
    const c = changes(); if (!c.list.length || c.bad.length) return;
    const b = $('#geSave'); b.disabled = true; b.textContent = 'جارِ الإرسال…';
    const r = await callApi('submitGrades', { subject: S.q.subject, grades: c.list, refresh: S.q });
    if (!r.success) { b.disabled = false; b.textContent = 'إعادة الإرسال'; say((r.message || 'تعذّر الإرسال.') + ' درجاتك محفوظة في هذا الجهاز.', true); return; }
    ls.del(S.key); say(r.message);
    const y = window.scrollY; await window.loadStudentsForGrading(r.fresh); window.scrollTo({ top: y });
  }
  window.submitGradesForReview = function (e) { if (e) e.preventDefault(); if (S) send(); };
  window.addEventListener('resize', () => { if (S && $('.ge') && !$('.ge').contains(document.activeElement)) { const t = S.tabs; shownCols(); if (t !== S.tabs) draw(); } });

  /* ---------------- لصق عمود درجات من إكسل أو واتساب ---------------- */
  function pasteDialog() {
    const ov = document.createElement('div');
    ov.className = 'acc-ov';
    ov.innerHTML = `<div class="acc-box ge-paste" role="dialog" aria-modal="true" aria-label="لصق قائمة درجات"><h2>لصق قائمة درجات</h2>
      <p class="acc-lead">درجة في كل سطر، بنفس تسلسل الأسماء. اكتب غ للغائب، واترك سطراً فارغاً لمن لا درجة له.</p>
      <label for="gpCol">الخانة</label><select id="gpCol">${S.entry.map(c => `<option value="${c[0]}" ${groupOf(c[0]) === S.active ? 'selected' : ''}>${esc(colName(c))}</option>`).join('')}</select>
      <label for="gpText">الدرجات</label><textarea id="gpText" rows="7" inputmode="numeric" dir="ltr" placeholder="85&#10;72&#10;90"></textarea>
      <p class="acc-msg" id="gpMsg" role="alert"></p>
      <button type="button" class="button btn-publish" id="gpOk" disabled>وضع الدرجات</button><div class="acc-foot"><button type="button" class="link-btn" id="gpX">إلغاء</button></div></div>`;
    document.body.appendChild(ov);
    const parse = () => { const L = latin($('#gpText', ov).value).replace(/\s+$/, '').split(/\r?\n/); return L.length === 1 && !L[0].trim() ? [] : L.map(x => { if (/(^|\s)غ\s*$/.test(x)) return ABS; const m = x.match(/\d+/g); return m ? m[m.length - 1] : ''; }); };
    const check = () => {
      const v = parse(), bad = v.filter(x => x !== '' && !valid(x)).length, m = $('#gpMsg', ov);
      const over = v.length > S.students.length;
      m.className = 'acc-msg' + (bad || over ? '' : ' good');
      m.textContent = !v.length ? '' : bad ? bad + ' قيمة ليست بين 0 و100 أو غ.' : over ? 'عدد الأسطر ' + v.length + ' أكثر من عدد الطلاب ' + S.students.length + '.' : v.length + ' سطر من ' + S.students.length + ' طالب. الأول: ' + S.students[0].name.split(' ').slice(0, 2).join(' ') + ' = ' + (v[0] || 'فارغ');
      $('#gpOk', ov).disabled = !v.length || bad > 0 || over;
    };
    $('#gpText', ov).oninput = check;
    const close = () => ov.remove();
    $('#gpX', ov).onclick = close; ov.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    $('#gpOk', ov).onclick = () => { const t = $('#gpCol', ov).value; parse().forEach((x, i) => { if (x !== '') setEdit(S.students[i].studentId, t, x === ABS ? ABS : String(+x)); }); keep(); close(); draw(); say('وُضعت الدرجات. راجعها ثم أرسلها.'); };
    $('#gpText', ov).focus();
  }

  /* ================= الغياب: ضغطة على اسم الغائب ================= */
  window.loadStudentsForAttendance = async function () {
    const q = { studentClass: $('#absenceClasses').value, studentSection: $('#absenceSections').value };
    const box = $('#studentsForAbsenceContainer'), btn = $('#submitAbsencesBtn');
    if (!q.studentClass || !q.studentSection) return alert('الرجاء اختيار الصف أولاً.');
    btn.style.display = 'none'; box.innerHTML = '<p class="empty-note">جاري تحميل الطلاب…</p>';
    const r = await callApi('getStudentsForAttendance', q);
    if (!r.success || !r.students.length) { box.innerHTML = `<p class="empty-note">${esc(r.message || 'لا يوجد طلاب في هذا الصف.')}</p>`; return; }
    box.innerHTML = `<p class="ab-t">اضغط على اسم الغائب فقط. <b id="abN">لا غياب</b></p><div class="ab-list">${r.students.map((s, i) => `<label><input type="checkbox" name="absentStudent" value="${esc(s.studentId)}"><span class="ge-no">${i + 1}</span><span>${esc(s.name)}</span><i>حاضر</i></label>`).join('')}</div>`;
    box.onchange = () => { const n = $$('input:checked', box).length; $$('label', box).forEach(l => { $('i', l).textContent = $('input', l).checked ? 'غائب' : 'حاضر'; }); $('#abN').textContent = n ? 'الغائبون: ' + n : 'لا غياب'; btn.style.display = n ? 'block' : 'none'; };
  };

  /* ================= التقييم اليومي: الكل جيد ثم عدّل ================= */
  const origEval = window.loadStudentsForEvaluation;
  window.loadStudentsForEvaluation = async function () {
    await origEval();
    const box = $('#studentsForEvalContainer'); if (!$('tbody tr', box)) return;
    box.classList.add('ev-cards');
    const bar = document.createElement('div'); bar.className = 'ge-tools';
    bar.innerHTML = '<button type="button" class="ge-chip">اجعل الفارغ «جيد» للجميع</button><span class="muted">ثم غيّر من يختلف.</span>';
    box.prepend(bar);
    $('button', bar).onclick = () => $$('.eval-select:not(:disabled)', box).forEach(s => { if (!s.value) s.value = 'جيد'; });
  };

  // أزرار الإكسل تحت عنوان واحد حتى لا تزاحم شاشة الهاتف
  const ex = $('#downloadExcelBtn') && $('#downloadExcelBtn').closest('.controls');
  if (ex) { const d = document.createElement('details'); d.className = 'ge-excel'; d.innerHTML = '<summary>الإدخال من ملف إكسل</summary>'; $('#gradesForm').after(d); d.appendChild(ex); }
})();
