// =====================================================================
//  데이터 계층 — Supabase(실제 운영) 또는 localStorage(체험 모드)
//  화면 코드는 이 파일의 함수만 사용합니다.
// =====================================================================
const CFG = window.APP_CONFIG || {};
export const MODE = CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY ? 'supabase' : 'demo';

// 테이블별 고유키 (upsert 충돌 기준)
const KEYS = {
  attendance: 'student_id,class_id,date',
  payments: 'student_id,month',
  student_notes: 'student_id',
  class_members: 'class_id,student_id',
  submissions: 'lesson_id,student_id',
};
const BUCKET = 'homework';

/* ------------------------------------------------------------------ */
/*  Supabase                                                           */
/* ------------------------------------------------------------------ */
let sb = null;
async function client() {
  if (!sb) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    sb = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  }
  return sb;
}
function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

const supa = {
  async session() {
    const c = await client();
    return check(await c.auth.getSession()).session;
  },
  async onAuth(cb) {
    const c = await client();
    c.auth.onAuthStateChange((event, session) => cb(event, session));
  },
  async signIn(email, password) {
    const c = await client();
    return check(await c.auth.signInWithPassword({ email, password }));
  },
  async signUp(email, password) {
    const c = await client();
    return check(await c.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } }));
  },
  async resetPassword(email) {
    const c = await client();
    return check(await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
  },
  async updatePassword(password) {
    const c = await client();
    return check(await c.auth.updateUser({ password }));
  },
  async signOut() {
    const c = await client();
    await c.auth.signOut();
  },
  async whoami() {
    const c = await client();
    const s = await this.session();
    if (!s) return null;
    const [t, m] = await Promise.all([c.rpc('is_teacher'), c.rpc('my_student_id')]);
    const isTeacher = check(t);
    const studentId = check(m);
    return {
      email: s.user.email,
      role: isTeacher ? 'teacher' : studentId ? 'student' : 'none',
      studentId: studentId || null,
    };
  },
  async all(table) {
    const c = await client();
    let q = c.from(table).select('*');
    if (['students', 'classes', 'attendance', 'payments', 'lessons', 'submissions', 'applications'].includes(table)) q = q.order('id');
    return check(await q);
  },
  async insert(table, row) {
    const c = await client();
    return check(await c.from(table).insert(row).select().single());
  },
  async update(table, id, patch) {
    const c = await client();
    return check(await c.from(table).update(patch).eq('id', id).select().single());
  },
  async remove(table, id) {
    const c = await client();
    check(await c.from(table).delete().eq('id', id));
  },
  async removeWhere(table, match) {
    const c = await client();
    check(await c.from(table).delete().match(match));
  },
  async upsert(table, rows) {
    const c = await client();
    check(await c.from(table).upsert(rows, { onConflict: KEYS[table] }));
  },
  // 수강 신청 (비로그인) — 신청자는 결과를 읽을 권한이 없으므로 insert 만
  async apply(row) {
    const c = await client();
    check(await c.from('applications').insert(row));
  },
  // 과제 파일 (Supabase Storage)
  async upload(path, blob, contentType) {
    const c = await client();
    check(await c.storage.from(BUCKET).upload(path, blob, { contentType: contentType || 'application/octet-stream', upsert: false }));
  },
  async fileUrl(path) {
    const c = await client();
    return check(await c.storage.from(BUCKET).createSignedUrl(path, 60 * 60)).signedUrl;
  },
  async removeFiles(paths) {
    if (!paths.length) return;
    const c = await client();
    check(await c.storage.from(BUCKET).remove(paths));
  },
};

/* ------------------------------------------------------------------ */
/*  체험 모드 (localStorage)                                            */
/* ------------------------------------------------------------------ */
const STORE_KEY = 'amy_class_demo_v1';
const ROLE_KEY = 'amy_class_demo_role';
const FILE_KEY = 'amy_class_demo_file:';
const TABLES = ['students', 'student_notes', 'classes', 'class_members', 'attendance', 'payments', 'lessons', 'submissions', 'applications'];

function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(STORE_KEY)); } catch { /* 무시 */ }
  if (!s) { s = seed(); save(s); }
  for (const t of TABLES) s[t] ||= [];
  s._seq ||= {};
  return s;
}
function save(s) { localStorage.setItem(STORE_KEY, JSON.stringify(s)); }
function keyMatch(table, a, b) {
  return KEYS[table].split(',').every(k => String(a[k] ?? '') === String(b[k] ?? ''));
}
const clone = o => JSON.parse(JSON.stringify(o));
let authCb = () => {};
const blobUrls = {};

const demo = {
  async session() {
    const r = localStorage.getItem(ROLE_KEY);
    return r ? { role: r } : null;
  },
  async onAuth(cb) { authCb = cb; },
  async demoLogin(role) {
    localStorage.setItem(ROLE_KEY, role);
    authCb('SIGNED_IN');
  },
  async signOut() {
    localStorage.removeItem(ROLE_KEY);
    authCb('SIGNED_OUT');
  },
  async whoami() {
    const r = localStorage.getItem(ROLE_KEY);
    if (!r) return null;
    const s = load();
    if (r === 'teacher') return { email: 'teacher@demo', role: 'teacher', studentId: null };
    const st = s.students.find(x => x.email === 'minji@demo');
    return { email: 'minji@demo', role: 'student', studentId: st ? st.id : null };
  },
  async all(table) {
    const s = load();
    let rows = clone(s[table] || []);
    // 수강생 체험 시에는 실제 운영(RLS)과 똑같이 본인 데이터만 보이도록 필터
    const me = await this.whoami();
    if (me && me.role === 'student') {
      const sid = me.studentId;
      const myClasses = s.class_members.filter(m => m.student_id === sid).map(m => m.class_id);
      const f = {
        students: r => r.id === sid,
        student_notes: () => false,
        classes: r => myClasses.includes(r.id),
        class_members: r => r.student_id === sid,
        attendance: r => r.student_id === sid,
        payments: r => r.student_id === sid,
        lessons: r => r.student_id === sid || (!r.student_id && myClasses.includes(r.class_id)),
        submissions: r => r.student_id === sid,
        applications: () => false,
      }[table];
      rows = rows.filter(f);
    }
    return rows;
  },
  async insert(table, row) {
    const s = load();
    s._seq[table] = (s._seq[table] || 0) + 1;
    const r = { id: s._seq[table], ...row };
    s[table].push(r);
    save(s);
    return clone(r);
  },
  async update(table, id, patch) {
    const s = load();
    const r = s[table].find(x => x.id === id);
    Object.assign(r, patch);
    save(s);
    return clone(r);
  },
  async remove(table, id) {
    const s = load();
    s[table] = s[table].filter(x => x.id !== id);
    // on delete cascade 흉내
    if (table === 'students') {
      for (const t of ['student_notes', 'class_members', 'attendance', 'payments', 'lessons', 'submissions'])
        s[t] = s[t].filter(x => x.student_id !== id);
    }
    if (table === 'lessons') s.submissions = s.submissions.filter(x => x.lesson_id !== id);
    if (table === 'classes') {
      s.class_members = s.class_members.filter(x => x.class_id !== id);
      for (const t of ['attendance', 'lessons']) s[t].forEach(x => { if (x.class_id === id) x.class_id = null; });
    }
    save(s);
  },
  async removeWhere(table, match) {
    const s = load();
    s[table] = s[table].filter(x => !Object.entries(match).every(([k, v]) => x[k] === v));
    save(s);
  },
  async upsert(table, rows) {
    const s = load();
    for (const row of [].concat(rows)) {
      const ex = s[table].find(x => keyMatch(table, x, row));
      if (ex) Object.assign(ex, row);
      else {
        const r = { ...row };
        if (!['student_notes', 'class_members'].includes(table)) {
          s._seq[table] = (s._seq[table] || 0) + 1;
          r.id = s._seq[table];
        }
        s[table].push(r);
      }
    }
    save(s);
  },
  async apply(row) { await this.insert('applications', { status: 'new', created_at: new Date().toISOString(), ...row }); },
  // 과제 파일: 체험 모드에서는 브라우저 저장공간에 보관 (용량이 작아요)
  async upload(path, blob) {
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(new Error('파일을 읽지 못했어요.'));
      r.readAsDataURL(blob);
    });
    try { localStorage.setItem(FILE_KEY + path, dataUrl); }
    catch { throw new Error('체험 모드는 저장 공간이 작아서 이 파일을 올릴 수 없어요. (실제 운영에서는 파일당 10MB까지 가능)'); }
  },
  async fileUrl(path) {
    if (blobUrls[path]) return blobUrls[path];
    const d = localStorage.getItem(FILE_KEY + path);
    if (!d) throw new Error('파일이 없어요.');
    const blob = await (await fetch(d)).blob();
    return (blobUrls[path] = URL.createObjectURL(blob));
  },
  async removeFiles(paths) {
    for (const p of paths) { localStorage.removeItem(FILE_KEY + p); delete blobUrls[p]; }
  },
  resetDemo() {
    localStorage.removeItem(STORE_KEY);
    Object.keys(localStorage).filter(k => k.startsWith(FILE_KEY)).forEach(k => localStorage.removeItem(k));
  },
};

/* ------------------------------------------------------------------ */
/*  체험용 샘플 데이터                                                   */
/* ------------------------------------------------------------------ */
function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function seed() {
  const today = new Date();
  const month = ymd(today).slice(0, 7);
  const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const prevMonth = ymd(prev).slice(0, 7);

  const students = [
    { id: 1, name: '김민지', eng_name: 'Minji', phone: '010-1111-2222', email: 'minji@demo', level: 'Intermediate', goal: '해외 출장에서 자신 있게 미팅하기', start_date: '2026-03-04', monthly_fee: 220000, status: 'active' },
    { id: 2, name: '이준호', eng_name: 'Jun', phone: '010-2222-3333', email: '', level: 'Elementary', goal: '여행 영어 & 기초 회화', start_date: '2026-06-10', monthly_fee: 180000, status: 'active' },
    { id: 3, name: '박서연', eng_name: 'Sarah', phone: '010-3333-4444', email: '', level: 'Upper', goal: '영어 면접 준비', start_date: '2026-01-15', monthly_fee: 320000, status: 'active' },
    { id: 4, name: '최영수', eng_name: 'Young', phone: '010-4444-5555', email: '', level: 'Beginner', goal: '손주와 영어로 대화하기', start_date: '2026-09-02', monthly_fee: 180000, status: 'active' },
    { id: 5, name: '정하은', eng_name: 'Grace', phone: '010-5555-6666', email: '', level: 'Intermediate', goal: '미드 자막 없이 보기', start_date: '2026-04-20', monthly_fee: 220000, status: 'active' },
    { id: 6, name: '한지훈', eng_name: 'Jay', phone: '010-6666-7777', email: '', level: 'Elementary', goal: '이직 준비 중 잠시 휴강', start_date: '2026-02-01', monthly_fee: 180000, status: 'paused' },
  ];
  const classes = [
    { id: 1, title: '직장인 아침 회화', type: 'group', level: 'Intermediate', day_of_week: 2, start_time: '07:00', end_time: '08:00', color: 'sky' },
    { id: 2, title: '직장인 아침 회화', type: 'group', level: 'Intermediate', day_of_week: 4, start_time: '07:00', end_time: '08:00', color: 'sky' },
    { id: 3, title: '왕초보 탈출반', type: 'group', level: 'Beginner', day_of_week: 1, start_time: '10:30', end_time: '11:30', color: 'mustard' },
    { id: 4, title: '왕초보 탈출반', type: 'group', level: 'Beginner', day_of_week: 3, start_time: '10:30', end_time: '11:30', color: 'mustard' },
    { id: 5, title: 'Sarah 면접 1:1', type: 'private', level: 'Upper', day_of_week: 5, start_time: '19:30', end_time: '20:30', color: 'rose' },
    { id: 6, title: '토요 프리토킹', type: 'group', level: 'Mixed', day_of_week: 6, start_time: '10:00', end_time: '11:00', color: 'sage' },
  ];
  const class_members = [
    [1, 1], [1, 5], [2, 1], [2, 5], [3, 2], [3, 4], [4, 2], [4, 4], [5, 3], [6, 1], [6, 3], [6, 5],
  ].map(([class_id, student_id]) => ({ class_id, student_id }));

  // 최근 3주 출석
  const attendance = [];
  let aid = 0;
  for (let back = 21; back >= 1; back--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
    const dow = d.getDay();
    for (const c of classes.filter(c => c.day_of_week === dow)) {
      for (const m of class_members.filter(m => m.class_id === c.id)) {
        const r = (m.student_id * 7 + back * 3) % 11;
        const status = r === 0 ? 'absent' : r === 1 ? 'late' : r === 2 ? 'excused' : 'present';
        attendance.push({ id: ++aid, student_id: m.student_id, class_id: c.id, date: ymd(d), status, note: '' });
      }
    }
  }

  const payments = [];
  let pid = 0;
  for (const st of students.filter(s => s.status === 'active')) {
    payments.push({ id: ++pid, student_id: st.id, month: prevMonth, amount: st.monthly_fee, paid: true, paid_date: `${prevMonth}-05`, method: '계좌이체', memo: '' });
    if (st.id % 2 === 1 || st.id === 2)
      payments.push({ id: ++pid, student_id: st.id, month, amount: st.monthly_fee, paid: true, paid_date: `${month}-03`, method: st.id === 3 ? '카드' : '계좌이체', memo: '' });
  }

  const dBack = n => ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - n));
  const lessons = [
    { id: 1, date: dBack(9), class_id: 1, student_id: null, topic: 'Small talk before a meeting', content: '회의 전 가벼운 대화 열기, 날씨·주말 이야기로 분위기 풀기.', homework: '이번 주 회의에서 small talk 한 문장 실제로 써보고 후기 남기기', expressions: "How was your weekend? | 주말 잘 보내셨어요?\nShall we get started? | 시작해 볼까요?\nThanks for making the time. | 시간 내주셔서 감사합니다.", feedback: '' },
    { id: 2, date: dBack(7), class_id: 3, student_id: null, topic: '카페에서 주문하기', content: '메뉴 묻기, 사이즈·옵션 말하기, 계산하기 롤플레이.', homework: '좋아하는 음료 주문 문장 3개 녹음해서 카톡으로 보내기', expressions: "Can I get a latte, please? | 라떼 한 잔 주세요.\nFor here or to go? | 드시고 가세요, 가져가세요?\nCould I have it iced? | 아이스로 주실 수 있나요?", feedback: '' },
    { id: 3, date: dBack(4), class_id: null, student_id: 3, topic: 'Tell me about yourself', content: '1분 자기소개 구조 잡기: 현재 → 경력 → 지원 동기.', homework: '자기소개 스크립트 2차 수정본 작성', expressions: "I'm currently working as ... | 현재 ...로 일하고 있습니다.\nWhat drew me to this role is ... | 이 직무에 끌린 이유는 ...입니다.", feedback: '내용 구성 아주 좋아요! 문장 끝을 올리는 습관만 조금 줄이면 훨씬 자신 있게 들립니다.' },
    { id: 4, date: dBack(2), class_id: 2, student_id: null, topic: 'Giving opinions politely', content: '의견을 부드럽게 말하기, 동의·반대 표현 연습.', homework: '뉴스 기사 하나 읽고 내 의견 3문장 쓰기', expressions: "From my perspective, ... | 제 관점에서는 ...\nI see your point, but ... | 무슨 말씀인지 알겠지만 ...\nThat makes sense. | 일리가 있네요.", feedback: '' },
    { id: 5, date: dBack(2), class_id: null, student_id: 1, topic: '개별 피드백', content: '', homework: '', expressions: '', feedback: 'Minji, 이번 주 발음이 훨씬 또렷해졌어요 👏 다음 시간엔 숫자·날짜 말하기를 집중해서 연습해요.' },
  ];

  const tsBack = (n, h = 21) => { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - n, h, 10); return d.toISOString(); };
  const submissions = [
    { id: 1, lesson_id: 1, student_id: 1, text: "월요일 팀 회의 전에 'How was your weekend?'로 시작해 봤어요. 다들 웃으면서 대답해 줘서 분위기가 훨씬 부드러워졌어요!", files: [], audio: null, status: 'checked', teacher_comment: 'Great job, Minji! 실제로 써본 게 제일 중요해요 👏 다음엔 상대 대답에 꼬리 질문도 하나 붙여봐요.', submitted_at: tsBack(8), checked_at: tsBack(7, 9) },
    { id: 2, lesson_id: 3, student_id: 3, text: "2차 수정본입니다.\n\nI'm currently working as a marketing specialist at a mid-sized IT company. Over the past three years, I've led several product launch campaigns. What drew me to this role is the chance to work on global markets.", files: [], audio: null, status: 'checked', teacher_comment: '구성이 훨씬 탄탄해졌어요. 마지막 문장에 구체적인 성과(숫자)를 하나 넣으면 완벽해요!', submitted_at: tsBack(3), checked_at: tsBack(2, 10) },
    { id: 3, lesson_id: 4, student_id: 5, text: 'From my perspective, working from home twice a week is the best balance. I see the point of meeting in person, but commuting takes too much time.', files: [], audio: null, status: 'submitted', teacher_comment: null, submitted_at: tsBack(1), checked_at: null },
    { id: 4, lesson_id: 2, student_id: 2, text: '주문 문장 3개 연습했어요. 녹음은 다음 시간에 직접 들려드릴게요!', files: [], audio: null, status: 'submitted', teacher_comment: null, submitted_at: tsBack(5), checked_at: null },
  ];

  const applications = [
    { id: 1, name: '윤수진', phone: '010-7777-8888', email: '', class_type: 'group', days: '화,목', times: '아침', level: 'Elementary', goal: '해외여행 가서 당당하게 주문하고 길 묻기', message: '직장인이라 출근 전 시간이 좋아요. 아침반 자리 있을까요?', agreed: true, status: 'new', teacher_memo: null, student_id: null, created_at: tsBack(0, 9) },
    { id: 2, name: '강도윤', phone: '010-8888-9999', email: 'doyun@demo', class_type: 'private', days: '금,토', times: '저녁,주말', level: 'Intermediate', goal: '외국계 이직 면접 준비', message: '', agreed: true, status: 'contacted', teacher_memo: '12/10 저녁 상담 통화 예정', student_id: null, created_at: tsBack(2, 20) },
  ];

  return {
    students, submissions, applications,
    student_notes: [{ student_id: 1, memo: '출장 일정 많음 — 결석 시 보강 우선 배정' }, { student_id: 4, memo: '천천히 반복 설명 선호' }],
    classes, class_members, attendance, payments, lessons,
    _seq: { students: 6, classes: 6, attendance: aid, payments: pid, lessons: 5, submissions: 4, applications: 2 },
  };
}

export const db = MODE === 'supabase' ? supa : demo;
export const TABLE_NAMES = TABLES;
