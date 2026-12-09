import { db, MODE } from './db.js?v=20261210040141';

const CFG = window.APP_CONFIG || {};

// '로그인 상태 유지'를 끈 경우: 브라우저를 새로 열면 로그인 정보를 지워 다시 로그인하게 함
const LS_EMAIL = 'amy_saved_email', LS_NOKEEP = 'amy_no_keep';
try {
  if (localStorage.getItem(LS_NOKEEP) === '1' && !sessionStorage.getItem('amy_alive'))
    Object.keys(localStorage).filter(k => /^sb-.*-auth-token$/.test(k)).forEach(k => localStorage.removeItem(k));
  sessionStorage.setItem('amy_alive', '1');
} catch {}
const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const modal = $('#modal');

/* ================================================================== */
/*  유틸                                                               */
/* ================================================================== */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const thisMonth = () => today().slice(0, 7);
const addMonth = (m, n) => { const [y, mm] = m.split('-').map(Number); return ymd(new Date(y, mm - 1 + n, 1)).slice(0, 7); };
const monthLabel = m => { const [y, mm] = m.split('-'); return `${y}년 ${Number(mm)}월`; };
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const hm = t => (t || '').slice(0, 5);
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const fmtD = s => { if (!s) return ''; const d = parse(s); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAYS[d.getDay()]})`; };
const won = n => (Number(n) || 0).toLocaleString('ko-KR') + '원';
const LEVELS = ['Beginner', 'Elementary', 'Intermediate', 'Upper', 'Advanced', 'Mixed'];
const TYPES = { group: '그룹수업', private: '1:1 개별수업' };
const typeOf = c => (c?.type === 'private' ? 'private' : 'group');
const typeBadge = c => `<span class="badge ${typeOf(c) === 'private' ? 'r' : ''}">${typeOf(c) === 'private' ? '1:1' : '그룹'}</span>`;
const ATT = { present: '출석', late: '지각', absent: '결석', excused: '사유/보강' };
const ATT_BADGE = { present: 'ok', late: 'warn', absent: 'bad', excused: '' };
const STATUS = { active: ['수강중', 'ok'], paused: ['휴강', 'warn'], ended: ['종료', 'gray'] };
const COLORS = { sky: '#6fa3bf', mustard: '#d6b23a', rose: '#c9787a', sage: '#7fa07c', ink: '#2a3540' };
const METHODS = ['계좌이체', '카드', '현금', '기타'];
const STK = n => `assets/stickers/${n}.png`;
const sel = (a, b) => (String(a) === String(b) ? 'selected' : '');

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2200);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  toast('복사했어요. 카톡/문자에 붙여넣기 하세요.');
}
const empty = (msg, sticker = 'hmm') => `<div class="empty"><img src="${STK(sticker)}" alt="">${msg}</div>`;

const I = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICON = {
  home: I('<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
  users: I('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .7 3.2 2.5 3.6 5.2"/>'),
  calendar: I('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  check: I('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 12.5l3 3 5-6"/>'),
  pay: I('<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M7 15h4"/>'),
  book: I('<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H20"/><path d="M8 7h8M8 11h6"/>'),
  cards: I('<rect x="3" y="6" width="14" height="14" rx="3"/><path d="M7 3h11a3 3 0 0 1 3 3v11"/>'),
  chart: I('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  pen: I('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>'),
};

/* ================================================================== */
/*  상태                                                               */
/* ================================================================== */
let ME = null;
let D = {};
let recovering = false;
const VS = { attDate: today(), payMonth: thisMonth(), stuFilter: 'active', lessonFilter: '', authTab: 'login', cardOrder: null, classType: 'all' };

const TEACHER_TABS = [
  ['dashboard', '홈', 'home'], ['students', '수강생', 'users'], ['schedule', '시간표', 'calendar'],
  ['attendance', '출석', 'check'], ['payments', '수강료', 'pay'], ['lessons', '수업일지', 'book'], ['homework', '과제', 'pen'],
];
const STUDENT_TABS = [
  ['home', '홈', 'home'], ['homework', '과제', 'pen'], ['journal', '수업일지', 'book'], ['cards', '표현카드', 'cards'], ['records', '출석·수강료', 'chart'],
];

async function loadAll(tables) {
  const all = ['students', 'classes', 'class_members', 'attendance', 'payments', 'lessons', 'submissions'];
  if (ME.role === 'teacher') all.push('student_notes', 'applications');
  const names = tables || all;
  const res = await Promise.all(names.map(n => db.all(n)));
  names.forEach((n, i) => { D[n] = res[i]; });
  D.student_notes ||= [];
  D.applications ||= [];
  for (const c of D.classes) { c.start_time = hm(c.start_time); c.end_time = hm(c.end_time); }
  D.classes.sort((a, b) => WEEK_ORDER.indexOf(a.day_of_week) - WEEK_ORDER.indexOf(b.day_of_week) || a.start_time.localeCompare(b.start_time));
  D.students.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}
const stu = id => D.students.find(s => s.id === id);
const cls = id => D.classes.find(c => c.id === id);
const membersOf = cid => D.class_members.filter(m => m.class_id === cid).map(m => stu(m.student_id)).filter(Boolean);
const classesOf = sid => D.class_members.filter(m => m.student_id === sid).map(m => cls(m.class_id)).filter(Boolean);
const noteOf = sid => (D.student_notes.find(n => n.student_id === sid) || {}).memo || '';
const dname = s => (s ? (s.eng_name ? `${s.name} <span class="muted">${esc(s.eng_name)}</span>` : esc(s.name)) : '(삭제됨)');
const avatar = s => `<div class="avatar c${(s?.id || 0) % 4}">${esc((s?.name || '?').slice(0, 1))}</div>`;
const classLabel = c => `${esc(c.title)} · ${DAYS[c.day_of_week]} ${c.start_time}`;

async function act(fn, msg, tables) {
  try {
    await fn();
    await loadAll(tables);
    render();
    if (msg) toast(msg);
    return true;
  } catch (e) {
    console.error(e);
    toast('저장하지 못했어요: ' + e.message);
    return false;
  }
}

/* ================================================================== */
/*  모달                                                               */
/* ================================================================== */
function openModal({ title, body, foot, onSubmit, acts = {}, wide, onOpen }) {
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = body;
  $('#modalFoot').innerHTML = foot ?? `<span class="spacer"></span><button type="button" class="btn btn-ghost" data-close>취소</button><button class="btn btn-primary">저장</button>`;
  modal.style.width = wide ? 'min(720px, calc(100vw - 24px))' : '';
  modal._submit = onSubmit;
  modal._acts = acts;
  if (!modal.open) modal.showModal();
  $('#modalBody').scrollTop = 0;
  modal._onClose = null;
  onOpen?.($('#modalBody'));
  hydrate($('#modalBody'));
}
// 비공개 파일(과제)의 주소를 불러와 연결
async function hydrate(root) {
  for (const el of root.querySelectorAll('[data-src]')) {
    try { el.src = await db.fileUrl(el.dataset.src); } catch (e) { console.warn(e); }
  }
  for (const a of root.querySelectorAll('a[data-file]')) {
    try { a.href = await db.fileUrl(a.dataset.file); a.target = '_blank'; a.rel = 'noopener'; a.download = a.dataset.name || ''; } catch (e) { console.warn(e); }
  }
}
modal.addEventListener('close', () => { const f = modal._onClose; modal._onClose = null; f?.(); });
$('#modalForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!modal._submit) { modal.close(); return; }
  const btns = [...e.target.querySelectorAll('button')];
  btns.forEach(b => (b.disabled = true));
  const ok = await modal._submit(new FormData(e.target));
  btns.forEach(b => (b.disabled = false));
  if (ok !== false) modal.close();
});
modal.addEventListener('click', e => {
  if (e.target === modal || e.target.closest('[data-close]')) { modal.close(); return; }
  const b = e.target.closest('[data-mact]');
  if (b && modal._acts[b.dataset.mact]) modal._acts[b.dataset.mact](b);
});

/* ================================================================== */
/*  부팅 / 인증                                                        */
/* ================================================================== */
// 배경음악: 두 번째 화면에서만 (Enter the Studio를 누르면 시작)
const BGM = { el: null, missing: false, off: (() => { try { return localStorage.getItem('amy_bgm_off') === '1'; } catch { return false; } })() };
function bgmPlay() {
  if (BGM.off || BGM.missing) return;
  if (!BGM.el) {
    BGM.el = new Audio('assets/bgm.mp3');
    BGM.el.loop = true; BGM.el.volume = 0.35;
    BGM.el.onerror = () => { BGM.missing = true; $('.bgm-btn')?.remove(); };
  }
  BGM.el.play().catch(() => {});
}
function bgmStop() { BGM.el?.pause(); }
modal.addEventListener('close', () => { if (VS.entered && $('.landing') && !ME) bgmPlay(); });

async function boot() {
  try { ME = await db.whoami(); }
  catch (e) { console.error(e); ME = null; toast('서버 연결 오류: ' + e.message); }
  if (recovering && MODE === 'supabase') return renderRecovery();
  if (!ME) return renderLanding();
  bgmStop();
  if (ME.role === 'none') return renderNoRole();
  try { await loadAll(); }
  catch (e) { console.error(e); toast('데이터를 불러오지 못했어요: ' + e.message); }
  render();
}

db.onAuth(ev => {
  if (ev === 'INITIAL_SESSION' || ev === 'TOKEN_REFRESHED') return;
  if (ev === 'PASSWORD_RECOVERY') recovering = true;
  setTimeout(boot, 0);
});
boot();

// 신청서 링크(…#apply)로 들어오면 신청서를 바로 열기
function openApplyFromLink() {
  if (location.hash === '#apply' && !modal.open) {
    history.replaceState(null, '', location.pathname + location.search);
    applyForm();
  }
}

const contactRow = () => `
  <div class="contact-row">
    <a href="tel:${esc((CFG.PHONE || '').replace(/-/g, ''))}">📞 전화 문의</a>
    ${CFG.KAKAO ? `<a class="kakao" href="${esc(CFG.KAKAO)}" target="_blank" rel="noopener">💬 카카오톡 상담</a>` : ''}
  </div>`;

function landingHero() {
  return `
  <section class="l-hero">
    <img class="l-sticker" src="${STK('fighting')}" alt="">
    <p class="l-slogan"><b>A</b>my <b>M</b>aximizes <b>Y</b>our potential</p>
    <h1 class="l-title">어른이의 영어회화,<br><em>매일매일 맞춤관리</em></h1>
    <p class="l-desc">당신의 마지막 영어 선생님,<br>Amy의 Learning Studio입니다.<br>수강과 관련된 모든 내용을 확인하세요.</p>
    <div class="l-cta"><div class="l-cta-btns"><div class="l-cta-row"><button class="btn btn-accent l-login" data-act="goLogin">👩🏻‍🏫 수업 시작</button><span class="muted small l-cta-note">수강생 전용 공간이에요</span></div><div class="l-cta-row"><button class="btn btn-accent" data-act="apply">🗣️ 상담 신청</button><span class="muted small l-cta-note">로그인 없이 1분이면 신청돼요</span></div></div></div>
    <div class="l-feats">
      <div class="l-feat">📅 내 수업 시간표<span>다음 수업이 언제인지 한눈에</span></div>
      <div class="l-feat">📝 수업일지 · 숙제<span>매 수업 내용과 숙제 확인</span></div>
      <div class="l-feat">💬 오늘의 표현 카드<span>배운 표현을 카드로 복습</span></div>
      <div class="l-feat">✅ 출석 · 수강료<span>내 기록을 정확하게</span></div>
    </div>
  </section>`;
}

// 첫 화면(스플래시): 남색 배경 + 가운데 사진·이름·소개 + 금색 '학습실 들어가기'
function renderSplash() {
  bgmStop();
  modal.open && modal.close();
  app.innerHTML = `
    <div class="splash">
      <main class="sp-main">
        <div class="sp-photo"><img src="assets/photo.jpg" alt="${esc(CFG.TEACHER_EN)} 선생님"></div>
        <p class="sp-desc"><span>당신의 마지막 영어선생님</span></p>
        <h1 class="sp-title">Amy's Learning Studio</h1>
        <button class="sp-enter" data-act="enter">Enter the Studio</button>
      </main>
      <footer class="sp-foot">
        <img class="sp-logo" src="assets/logo-white.png" alt="Rosetta Stone 로제타스톤 영어교실">
        <div class="sp-info">부산광역시 북구 함박봉로 25 · <a href="tel:0513378505">051-337-8505</a></div>
        <div class="sp-links">${CFG.INSTAGRAM ? `<a href="${esc(CFG.INSTAGRAM)}" target="_blank" rel="noopener">인스타그램</a> · ` : ''}<a href="privacy.html">개인정보처리방침</a></div>
      </footer>
    </div>`;
  openApplyFromLink();
}

function renderLanding() {
  if (!VS.entered) return renderSplash();
  modal.open && modal.close();
  let body;
  if (MODE === 'demo') {
    body = `
      <div class="demo-note"><b>체험 모드</b>로 실행 중이에요. 데이터는 이 브라우저에만 저장됩니다.<br>실제 운영(로그인·온라인 저장)은 <b>README.md</b>의 Supabase 연결 방법을 따라 설정하세요.</div>
      <div class="demo-btns">
        <button class="demo-btn" data-act="demoLogin" data-role="teacher"><img src="${STK('fighting')}" alt=""><div><b>선생님으로 둘러보기</b><span>수강생·시간표·출석·수강료·수업일지 관리</span></div></button>
        <button class="demo-btn" data-act="demoLogin" data-role="student"><img src="${STK('love')}" alt=""><div><b>수강생(김민지)으로 둘러보기</b><span>내 수업·숙제·표현카드·출석 확인</span></div></button>
      </div>
      ${contactRow()}`;
  } else {
    const signup = VS.authTab === 'signup';
    body = `
      <div class="tabs-mini">
        <button data-act="authTab" data-tab="login" class="${signup ? '' : 'on'}">로그인</button>
        <button data-act="authTab" data-tab="signup" class="${signup ? 'on' : ''}">처음이에요 (가입)</button>
      </div>
      <form id="authForm">
        <label class="field"><span>이메일</span><input name="email" type="email" required autocomplete="${signup ? 'email' : 'username'}" placeholder="선생님께 알려드린 이메일" value="${signup ? '' : esc(localStorage.getItem(LS_EMAIL) || '')}"></label>
        <label class="field"><span>비밀번호</span><input name="password" type="password" required minlength="6" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="6자 이상"></label>
        ${signup ? '' : `<div class="remember">
          <label><input type="checkbox" name="saveEmail" ${localStorage.getItem(LS_EMAIL) === '' ? '' : 'checked'}> 이메일 저장</label>
          <label><input type="checkbox" name="keep" ${localStorage.getItem(LS_NOKEEP) === '1' ? '' : 'checked'}> 로그인 상태 유지</label>
        </div>`}
        <button class="btn btn-primary btn-block" style="margin-top:6px">${signup ? '가입하기' : '로그인'}</button>
      </form>
      <p class="small muted" style="margin-top:12px;text-align:center">${signup
        ? '선생님께 등록한 이메일로 가입하면 내 수업 정보가 자동으로 연결돼요.'
        : '<button class="link" data-act="forgot">비밀번호를 잊으셨나요?</button>'}</p>
      ${contactRow()}`;
  }
  app.innerHTML = `<div class="landing${VS.showLogin ? ' show-login' : ''}">${landingHero()}<div class="login-dim" data-act="closeLogin"></div><section class="login-card"><button class="lc-close" data-act="closeLogin" aria-label="닫기">✕</button><div class="lc-body">${body}</div></section>
    <button class="link back-splash" data-act="toSplash">← 처음 화면으로</button>${BGM.missing ? '' : `<button class="bgm-btn" data-act="bgm" aria-label="배경음악 켜기/끄기">${BGM.off ? '🔇' : '🔈'}</button>`}</div>`;
  openApplyFromLink();

  const f = $('#authForm');
  if (f) f.onsubmit = async e => {
    e.preventDefault();
    const { email, password } = Object.fromEntries(new FormData(f));
    const btn = f.querySelector('button'); btn.disabled = true;
    try {
      if (VS.authTab === 'signup') {
        const r = await db.signUp(email, password);
        if (r.session) toast('가입 완료!');
        else { toast('확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인하세요.'); VS.authTab = 'login'; renderLanding(); }
      } else {
        const fd = new FormData(f);
        try {
          if (fd.get('saveEmail')) localStorage.setItem(LS_EMAIL, email); else localStorage.setItem(LS_EMAIL, '');
          if (fd.get('keep')) localStorage.removeItem(LS_NOKEEP); else localStorage.setItem(LS_NOKEEP, '1');
        } catch {}
        await db.signIn(email, password);
      }
    } catch (err) {
      const m = err.message || '';
      toast(/Invalid login/i.test(m) ? '이메일 또는 비밀번호가 맞지 않아요.' : /confirm/i.test(m) ? '메일함에서 가입 확인 링크를 먼저 눌러주세요.' : m);
    } finally { btn.disabled = false; }
  };
}

function renderNoRole() {
  app.innerHTML = `
    <div class="landing">${landingHero()}
      <section class="login-card"><div class="lc-body" style="text-align:center">
        <img src="${STK('hmm')}" alt="" style="width:110px">
        <h2 style="font-size:19px;margin:6px 0 8px">아직 수강생 등록이 안 된 계정이에요</h2>
        <p class="muted small">로그인한 이메일 <b>${esc(ME.email)}</b> 을(를) 선생님께 알려주세요.<br>등록되면 바로 내 수업 정보를 볼 수 있어요.</p>
        ${contactRow()}
        <button class="btn btn-ghost btn-block" style="margin-top:12px" data-act="logout">로그아웃</button>
      </div></section>
    </div>`;
  openApplyFromLink();
}

function renderRecovery() {
  app.innerHTML = `
    <div class="landing">${landingHero()}
      <section class="login-card"><div class="lc-body">
        <h2 style="font-size:19px;margin-bottom:14px">새 비밀번호 설정</h2>
        <form id="pwForm">
          <label class="field"><span>새 비밀번호</span><input name="password" type="password" minlength="6" required autocomplete="new-password"></label>
          <button class="btn btn-primary btn-block">변경하기</button>
        </form>
      </div></section>
    </div>`;
  $('#pwForm').onsubmit = async e => {
    e.preventDefault();
    try {
      await db.updatePassword(new FormData(e.target).get('password'));
      recovering = false; toast('비밀번호를 변경했어요.'); boot();
    } catch (err) { toast(err.message); }
  };
}

/* ================================================================== */
/*  앱 셸                                                              */
/* ================================================================== */
function currentTab() {
  const tabs = ME.role === 'teacher' ? TEACHER_TABS : STUDENT_TABS;
  const r = location.hash.slice(1);
  return tabs.find(t => t[0] === r) ? r : tabs[0][0];
}

function render() {
  if (!ME || ME.role === 'none') return;
  // 카톡 알림의 '신청서 보기' 링크(…#apps) → 수강생 > 수강 신청 목록
  if (location.hash === '#apps') {
    if (ME.role === 'teacher') VS.stuFilter = 'apps';
    history.replaceState(null, '', location.pathname + location.search + (ME.role === 'teacher' ? '#students' : ''));
  }
  const teacher = ME.role === 'teacher';
  const tabs = teacher ? TEACHER_TABS : STUDENT_TABS;
  const tab = currentTab();
  const views = teacher
    ? { dashboard: vDashboard, students: vStudents, schedule: vSchedule, attendance: vAttendance, payments: vPayments, lessons: vLessons, homework: vHomework }
    : { home: vMeHome, homework: vMeHomework, journal: vMeJournal, cards: vMeCards, records: vMeRecords };
  const me = teacher ? null : stu(ME.studentId);
  const who = teacher ? `${esc(CFG.TEACHER_EN)} 선생님` : esc(me?.name || ME.email);
  const brand = `<div class="brand"><img src="${STK('fighting')}" alt=""><div><b>Amy's Learning Studio</b><span>${esc(CFG.ACADEMY)}</span></div></div>`;

  app.innerHTML = `
  <div class="shell">
    <aside class="side">
      ${brand}
      <nav class="nav">${tabs.map(([k, l, ic]) => `<a href="#${k}" class="${k === tab ? 'on' : ''}">${ICON[ic]}${l}</a>`).join('')}</nav>
      <div class="side-foot">${who}<br><span>${teacher ? '관리자' : '수강생'}</span><button data-act="logout">로그아웃</button></div>
    </aside>
    <main class="main">
      <div class="mobile-top">${brand}<button class="btn btn-ghost btn-sm" data-act="logout">로그아웃</button></div>
      ${MODE === 'demo' ? `<div class="demo-bar"><span>🧪 <b>체험 모드</b> · ${teacher ? '선생님' : '수강생'} 화면 · 데이터는 이 브라우저에만 저장돼요</span>
        <span class="toolbar"><button class="btn btn-ghost btn-sm" data-act="demoSwitch">${teacher ? '수강생 화면 보기' : '선생님 화면 보기'}</button><button class="btn btn-ghost btn-sm" data-act="demoReset">샘플 데이터 초기화</button></span></div>` : ''}
      ${views[tab]()}
    </main>
    <nav class="bottom-nav">${tabs.map(([k, l, ic]) => `<a href="#${k}" class="${k === tab ? 'on' : ''}">${ICON[ic]}${l}</a>`).join('')}</nav>
  </div>`;
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

/* ================================================================== */
/*  선생님: 홈                                                          */
/* ================================================================== */
function vDashboard() {
  const t = today(), dow = parse(t).getDay(), m = thisMonth();
  const active = D.students.filter(s => s.status === 'active');
  const todays = D.classes.filter(c => c.day_of_week === dow);
  const monthAtt = D.attendance.filter(a => a.date.startsWith(m));
  const rate = monthAtt.length ? Math.round(monthAtt.filter(a => a.status === 'present' || a.status === 'late').length / monthAtt.length * 100) : null;
  const unpaid = active.filter(s => !D.payments.find(p => p.student_id === s.id && p.month === m && p.paid));
  const unpaidSum = unpaid.reduce((a, s) => a + Number((D.payments.find(p => p.student_id === s.id && p.month === m) || {}).amount ?? s.monthly_fee ?? 0), 0);
  const h = new Date().getHours();
  const hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const recent = [...D.lessons].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 4);

  return `
  <div class="welcome">
    <img src="${STK('fighting')}" alt="">
    <div><h1><span class="script">${hello},</span> ${esc(CFG.TEACHER_EN)}!</h1><p>${fmtD(t)} · 오늘 수업 ${todays.length}개</p></div>
  </div>
  <div class="stats">
    <div class="stat"><div class="k">수강중</div><div class="v">${active.length}<small>명</small></div></div>
    <div class="stat y"><div class="k">오늘 수업</div><div class="v">${todays.length}<small>개</small></div></div>
    <div class="stat g"><div class="k">이번 달 출석률</div><div class="v">${rate ?? '–'}<small>${rate === null ? '' : '%'}</small></div></div>
    <div class="stat r"><div class="k">이번 달 미납</div><div class="v">${unpaid.length}<small>명 · ${won(unpaidSum)}</small></div></div>
  </div>
  <div class="grid cols-3-1">
    <div>
      <div class="card">
        <h2>오늘 수업 <a class="btn btn-ghost btn-sm" href="#schedule">시간표</a></h2>
        ${todays.length ? `<div class="list">${todays.map(c => {
          const mem = membersOf(c.id);
          const done = D.attendance.filter(a => a.class_id === c.id && a.date === t).length;
          return `<div class="row">
            <div class="avatar" style="background:${COLORS[c.color] || COLORS.sky}22;color:${COLORS[c.color] || COLORS.sky}">${DAYS[c.day_of_week]}</div>
            <div class="grow"><div class="t">${c.start_time}–${c.end_time} · ${esc(c.title)}</div>
            <div class="s">${TYPES[typeOf(c)]} · ${mem.map(s => esc(s.name)).join(', ') || '배정된 수강생 없음'}</div></div>
            ${done >= mem.length && mem.length ? `<span class="badge ok">출석 완료</span>` : `<button class="btn btn-accent btn-sm" data-act="goAtt" data-date="${t}">출석 체크</button>`}
          </div>`;
        }).join('')}</div>` : empty('오늘은 수업이 없어요. 푹 쉬세요!', 'sleepy')}
      </div>
      <div class="card">
        <h2>최근 수업일지 <button class="btn btn-primary btn-sm" data-act="newLesson">+ 작성</button></h2>
        ${recent.length ? `<div class="list">${recent.map(l => `
          <div class="row click" data-act="editLesson" data-id="${l.id}">
            <div class="grow"><div class="t">${esc(l.topic)}</div><div class="s">${fmtD(l.date)} · ${lessonTarget(l)}</div></div>
            ${l.homework ? '<span class="badge y">숙제</span>' : ''}
          </div>`).join('')}</div>` : empty('아직 작성한 수업일지가 없어요.')}
      </div>
    </div>
    <div>
      ${(() => {
        const na = D.applications.filter(a => a.status === 'new');
        return na.length ? `<div class="card new-apps"><h2>🆕 새 수강 신청 ${na.length}건 <a class="btn btn-ghost btn-sm" href="#students" data-act="goApps">전체</a></h2>
          <div class="list">${na.map(a => `<div class="row click" data-act="showApp" data-id="${a.id}"><div class="avatar c1">${esc(a.name.slice(0, 1))}</div><div class="grow"><div class="t">${esc(a.name)} ${appTypeBadge(a)}</div><div class="s">${fmtTs(a.created_at)} · ${esc(a.goal || a.phone)}</div></div></div>`).join('')}</div></div>` : '';
      })()}
      <div class="card">
        <h2>확인할 과제 <a class="btn btn-ghost btn-sm" href="#homework">과제</a></h2>
        ${(() => {
          const pend = D.submissions.filter(x => x.status !== 'checked').sort((a, b) => (a.submitted_at || '').localeCompare(b.submitted_at || ''));
          return pend.length ? `<div class="list">${pend.slice(0, 5).map(x => { const st = stu(x.student_id), l = D.lessons.find(l => l.id === x.lesson_id);
            return `<div class="row click" data-act="reviewSub" data-lid="${x.lesson_id}" data-sid="${x.student_id}">${avatar(st)}<div class="grow"><div class="t">${esc(st?.name)} <span class="small">${subIcons(x)}</span></div><div class="s">${esc(l?.topic || '')}</div></div><span class="badge warn">확인</span></div>`; }).join('')}</div>`
            : '<p class="muted small">새로 제출된 과제가 없어요.</p>';
        })()}
      </div>
      <div class="card">
        <h2>${Number(m.slice(5))}월 미납 <a class="btn btn-ghost btn-sm" href="#payments">수강료</a></h2>
        ${unpaid.length ? `<div class="list">${unpaid.map(s => `
          <div class="row">${avatar(s)}<div class="grow"><div class="t">${esc(s.name)}</div><div class="s">${won(s.monthly_fee)}</div></div>
          <button class="btn btn-ghost btn-sm" data-act="quickPay" data-sid="${s.id}" data-month="${m}">납부</button></div>`).join('')}</div>`
          : empty('이번 달 수강료가 모두 들어왔어요!', 'love')}
      </div>
      <div class="card">
        <h2>빠른 작업</h2>
        <div class="grid" style="gap:8px">
          <button class="btn btn-ghost" data-act="newStudent">+ 수강생 등록</button>
          <button class="btn btn-ghost" data-act="newClass" data-type="group">+ 그룹수업 추가</button>
          <button class="btn btn-ghost" data-act="newClass" data-type="private">+ 1:1 개별수업 추가</button>
          <button class="btn btn-ghost" data-act="newLesson">+ 수업일지 작성</button>
        </div>
      </div>
    </div>
  </div>`;
}

/* ================================================================== */
/*  선생님: 수강생                                                       */
/* ================================================================== */
function vStudents() {
  const f = VS.stuFilter;
  if (f === 'apps') return vApplications();
  const list = D.students.filter(s => f === 'all' || s.status === f);
  const m = thisMonth();
  const counts = { all: D.students.length, active: 0, paused: 0, ended: 0 };
  D.students.forEach(s => { counts[s.status] = (counts[s.status] || 0) + 1; });
  return `
  <div class="page-head">
    <div><h1>수강생</h1><p>등록 ${D.students.length}명 · 수강중 ${counts.active}명</p></div>
    <div class="toolbar">
      <input class="input" style="width:200px" placeholder="이름·연락처 검색" data-input="stuSearch">
      <button class="btn btn-primary" data-act="newStudent">+ 수강생 등록</button>
    </div>
  </div>
  <div class="chips" style="margin-bottom:14px">
    ${[['active', '수강중'], ['paused', '휴강'], ['ended', '종료'], ['all', '전체']].map(([k, l]) =>
      `<button class="chip ${f === k ? 'on' : ''}" data-act="stuFilter" data-f="${k}">${l} ${counts[k] || 0}</button>`).join('')}
    ${appsChip(f)}
  </div>
  <div class="card">
    ${list.length ? `<div class="table-wrap"><table class="tbl">
      <thead><tr><th>이름</th><th>레벨</th><th>수업</th><th>연락처</th><th class="num">월 수강료</th><th>${Number(m.slice(5))}월 납부</th><th>상태</th></tr></thead>
      <tbody>${list.map(s => {
        const p = D.payments.find(p => p.student_id === s.id && p.month === m);
        const [sl, sb] = STATUS[s.status] || STATUS.active;
        return `<tr class="click" data-act="showStudent" data-id="${s.id}" data-search="${esc([s.name, s.eng_name, s.phone, s.email].join(' ').toLowerCase())}">
          <td><div style="display:flex;gap:10px;align-items:center">${avatar(s)}<div><b>${esc(s.name)}</b><div class="small muted">${esc(s.eng_name || '')}</div></div></div></td>
          <td><span class="badge">${esc(s.level || '-')}</span></td>
          <td class="small">${classesOf(s.id).map(c => `${DAYS[c.day_of_week]} ${c.start_time}`).join(', ') || '<span class="muted">-</span>'}</td>
          <td class="small">${esc(s.phone || '')}</td>
          <td class="num">${won(s.monthly_fee)}</td>
          <td>${p?.paid ? '<span class="badge ok">완료</span>' : s.status === 'active' ? '<span class="badge bad">미납</span>' : '<span class="muted small">-</span>'}</td>
          <td><span class="badge ${sb}">${sl}</span></td>
        </tr>`;
      }).join('')}</tbody></table></div>` : empty('해당하는 수강생이 없어요.')}
  </div>`;
}

function studentForm(s, after) {
  s ||= { level: 'Beginner', status: 'active', start_date: today(), monthly_fee: 0 };
  openModal({
    title: s.id ? '수강생 정보 수정' : '새 수강생 등록',
    body: `
      <div class="grid2">
        <label class="field"><span>이름 *</span><input name="name" required value="${esc(s.name)}"></label>
        <label class="field"><span>영어 이름</span><input name="eng_name" value="${esc(s.eng_name)}" placeholder="예: Minji"></label>
        <label class="field"><span>연락처</span><input name="phone" value="${esc(s.phone)}" placeholder="010-0000-0000"></label>
        <label class="field"><span>이메일 (수강생 로그인용)</span><input name="email" type="email" value="${esc(s.email)}"></label>
      </div>
      <p class="hint" style="margin:-6px 0 12px">수강생이 이 이메일로 가입하면 수강생 화면(내 수업·숙제·출석)이 자동으로 연결돼요.</p>
      <div class="grid3">
        <label class="field"><span>레벨</span><select name="level">${LEVELS.map(l => `<option ${sel(l, s.level)}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>수강 시작일</span><input name="start_date" type="date" value="${esc(s.start_date)}"></label>
        <label class="field"><span>상태</span><select name="status">${Object.entries(STATUS).map(([k, [l]]) => `<option value="${k}" ${sel(k, s.status)}>${l}</option>`).join('')}</select></label>
      </div>
      <div class="grid2">
        <label class="field"><span>월 수강료 (원)</span><input name="monthly_fee" type="number" min="0" step="1000" value="${esc(s.monthly_fee)}"></label>
        <label class="field"><span>학습 목표</span><input name="goal" value="${esc(s.goal)}" placeholder="예: 해외 출장 미팅"></label>
      </div>
      <label class="field"><span>선생님 메모 (수강생에게 보이지 않아요)</span><textarea name="memo">${esc(s.id ? noteOf(s.id) : '')}</textarea></label>`,
    onSubmit: fd => {
      const row = {
        name: fd.get('name').trim(), eng_name: fd.get('eng_name').trim(), phone: fd.get('phone').trim(),
        email: fd.get('email').trim().toLowerCase() || null, level: fd.get('level'), start_date: fd.get('start_date') || null,
        status: fd.get('status'), monthly_fee: Number(fd.get('monthly_fee')) || 0, goal: fd.get('goal').trim(),
      };
      const memo = fd.get('memo').trim();
      return act(async () => {
        const saved = s.id ? await db.update('students', s.id, row) : await db.insert('students', row);
        if (after) await after(saved);
        if (memo || (s.id && noteOf(s.id))) await db.upsert('student_notes', { student_id: saved.id, memo });
      }, s.id ? '수정했어요.' : `${row.name} 님을 등록했어요.`);
    },
  });
}

function showStudent(id) {
  const s = stu(id);
  if (!s) return;
  const att = D.attendance.filter(a => a.student_id === id).sort((a, b) => a.date.localeCompare(b.date));
  const cnt = k => att.filter(a => a.status === k).length;
  const pays = D.payments.filter(p => p.student_id === id).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 6);
  const lessons = D.lessons.filter(l => l.student_id === id || (!l.student_id && classesOf(id).some(c => c.id === l.class_id)));
  const [sl, sb] = STATUS[s.status] || STATUS.active;
  const memo = noteOf(id);
  openModal({
    title: s.name + (s.eng_name ? ` (${s.eng_name})` : ''),
    wide: true,
    body: `
      <dl class="detail-grid">
        <dt>상태</dt><dd><span class="badge ${sb}">${sl}</span> <span class="badge">${esc(s.level)}</span></dd>
        <dt>연락처</dt><dd>${s.phone ? `<a href="tel:${esc(s.phone.replace(/-/g, ''))}">${esc(s.phone)}</a>` : '-'}</dd>
        <dt>이메일</dt><dd>${esc(s.email || '-')}</dd>
        <dt>수강 시작</dt><dd>${s.start_date ? fmtD(s.start_date) : '-'}</dd>
        <dt>월 수강료</dt><dd>${won(s.monthly_fee)}</dd>
        <dt>학습 목표</dt><dd>${esc(s.goal || '-')}</dd>
        <dt>수업</dt><dd>${classesOf(id).map(c => `<span class="badge y">${classLabel(c)}</span>`).join(' ') || '-'}</dd>
      </dl>
      ${memo ? `<div class="box hw" style="margin-top:14px"><b>선생님 메모</b>${esc(memo)}</div>` : ''}
      <div class="sec-t">출석 (전체 ${att.length}회)</div>
      <div class="chips" style="margin-bottom:8px">${Object.entries(ATT).map(([k, l]) => `<span class="badge ${ATT_BADGE[k]}">${l} ${cnt(k)}</span>`).join('')}</div>
      <div class="att-dots">${att.slice(-40).map(a => `<i class="${a.status}" title="${a.date} ${ATT[a.status]}"></i>`).join('')}</div>
      <div class="sec-t">최근 수강료</div>
      ${pays.length ? pays.map(p => `<div class="row"><div class="grow">${monthLabel(p.month)}</div><div>${won(p.amount)}</div>${p.paid ? `<span class="badge ok">${p.paid_date ? fmtD(p.paid_date) : '완료'}</span>` : '<span class="badge bad">미납</span>'}</div>`).join('') : '<p class="muted small">기록 없음</p>'}
      <div class="sec-t">수업일지 ${lessons.length}건</div>
      ${lessons.slice(-3).reverse().map(l => `<div class="row"><div class="grow"><div class="t">${esc(l.topic)}</div><div class="s">${fmtD(l.date)}</div></div></div>`).join('') || '<p class="muted small">기록 없음</p>'}`,
    foot: `<button type="button" class="btn btn-danger" data-mact="del">삭제</button><span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-mact="lesson">개별 피드백 작성</button>
      <button type="button" class="btn btn-primary" data-mact="edit">수정</button>`,
    acts: {
      edit: () => studentForm(s),
      lesson: () => lessonForm({ target: 's:' + id, topic: '개별 피드백' }),
      del: async () => {
        if (!confirm(`${s.name} 님을 삭제할까요?\n출석·수강료·개별 피드백 기록도 함께 삭제되며 되돌릴 수 없어요.\n(그만둔 수강생은 '상태: 종료'로 바꾸는 것을 권장해요)`)) return;
        const paths = subFiles(D.submissions.filter(x => x.student_id === id));
        if (await act(async () => { await db.remove('students', id); await db.removeFiles(paths).catch(() => {}); }, '삭제했어요.')) modal.close();
      },
    },
  });
}

/* ================================================================== */
/*  선생님: 시간표                                                       */
/* ================================================================== */
function vSchedule() {
  const dow = new Date().getDay();
  const f = VS.classType;
  const n = t => D.classes.filter(c => t === 'all' || typeOf(c) === t).length;
  return `
  <div class="page-head">
    <div><h1>주간 시간표</h1><p>그룹수업 ${n('group')}개 · 1:1 개별수업 ${n('private')}개 · 블록을 누르면 수정할 수 있어요</p></div>
    <div class="toolbar">
      <button class="btn btn-primary" data-act="newClass" data-type="group">+ 그룹수업</button>
      <button class="btn btn-accent" data-act="newClass" data-type="private">+ 1:1 개별수업</button>
    </div>
  </div>
  <div class="chips" style="margin-bottom:14px">
    ${[['all', '전체'], ['group', '그룹수업'], ['private', '1:1 개별수업']].map(([k, l]) =>
      `<button class="chip ${f === k ? 'on' : ''}" data-act="classType" data-f="${k}">${l} ${n(k)}</button>`).join('')}
  </div>
  <div class="week">
    ${WEEK_ORDER.map(d => {
      const list = D.classes.filter(c => c.day_of_week === d && (f === 'all' || typeOf(c) === f));
      return `<div class="day ${d === dow ? 'today' : ''}">
        <div class="day-h">${DAYS[d]}요일 ${d === dow ? '<span class="badge y">오늘</span>' : `<small>${list.length ? list.length + '개' : ''}</small>`}</div>
        <div class="day-b">
          ${list.map(c => {
            const mem = membersOf(c.id);
            return `<div class="slot ${esc(c.color || 'sky')}" data-act="editClass" data-id="${c.id}">
              <div class="tm">${c.start_time} – ${c.end_time}</div>
              <div class="tt">${esc(c.title)}</div>
              <div class="mm">${typeBadge(c)}${c.level ? ' · ' + esc(c.level) : ''} · ${mem.length}명</div>
            </div>`;
          }).join('')}
          <button class="add-slot" data-act="newClass" data-day="${d}" data-type="${f === 'private' ? 'private' : 'group'}">+ 추가</button>
        </div>
      </div>`;
    }).join('')}
  </div>`;
}

function classForm(c) {
  c ||= { type: 'group', day_of_week: 1, start_time: '19:00', end_time: '20:00', color: 'sky', level: 'Beginner' };
  const t0 = typeOf(c);
  const mem = c.id ? D.class_members.filter(m => m.class_id === c.id).map(m => m.student_id) : [];
  const candidates = D.students.filter(s => s.status !== 'ended' || mem.includes(s.id));
  openModal({
    title: c.id ? '수업 수정' : '수업 추가',
    body: `
      <div class="type-pick">
        <label><input type="radio" name="type" value="group" ${t0 === 'group' ? 'checked' : ''}><span><b>👥 그룹수업</b>여러 명이 함께 듣는 정규반</span></label>
        <label><input type="radio" name="type" value="private" ${t0 === 'private' ? 'checked' : ''}><span><b>🙋 1:1 개별수업</b>수강생 한 명 맞춤 수업</span></label>
      </div>
      <label class="field"><span>수업 이름 <em class="t-group">*</em><em class="t-private muted">(비우면 '이름 1:1'로 자동 저장)</em></span><input name="title" value="${esc(c.title)}" placeholder="예: 직장인 아침 회화"></label>
      <div class="grid2">
        <label class="field"><span>레벨</span><select name="level">${LEVELS.map(l => `<option ${sel(l, c.level)}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>요일</span><select name="day_of_week">${WEEK_ORDER.map(d => `<option value="${d}" ${sel(d, c.day_of_week)}>${DAYS[d]}요일</option>`).join('')}</select></label>
      </div>
      <div class="grid2">
        <label class="field"><span>시작</span><input name="start_time" type="time" required value="${esc(c.start_time)}"></label>
        <label class="field"><span>종료</span><input name="end_time" type="time" required value="${esc(c.end_time)}"></label>
      </div>
      <div class="field"><span>색상</span><div class="colors">${Object.entries(COLORS).map(([k, v]) =>
        `<label><input type="radio" name="color" value="${k}" ${c.color === k ? 'checked' : ''}><span style="background:${v}"></span></label>`).join('')}</div></div>
      <div class="field"><span><span class="t-group">수강생 (여러 명 선택)</span><span class="t-private">수강생 (1명 선택)</span></span>
        <div class="check-list">${candidates.map(s => `<label><input type="${t0 === 'private' ? 'radio' : 'checkbox'}" name="members" value="${s.id}" ${mem.includes(s.id) ? 'checked' : ''}>${esc(s.name)}</label>`).join('') || '<span class="muted small">먼저 수강생을 등록하세요.</span>'}</div>
      </div>
      <p class="hint">같은 수업을 주 2회 한다면 요일별로 하나씩 추가하세요.</p>`,
    onOpen: body => {
      const apply = () => {
        const t = body.querySelector('[name=type]:checked').value;
        body.dataset.type = t;
        const boxes = [...body.querySelectorAll('[name=members]')];
        const want = t === 'private' ? 'radio' : 'checkbox';
        if (boxes[0] && boxes[0].type !== want) {
          let kept = false;
          boxes.forEach(b => { const on = b.checked && !kept; b.type = want; b.checked = on; if (on && want === 'radio') kept = true; });
        }
      };
      body.querySelectorAll('[name=type]').forEach(r => r.addEventListener('change', () => {
        apply();
        if (!c.id) { const col = body.querySelector(`[name=color][value=${body.dataset.type === 'private' ? 'rose' : 'sky'}]`); if (col) col.checked = true; }
      }));
      apply();
    },
    foot: `${c.id ? '<button type="button" class="btn btn-danger" data-mact="del">삭제</button>' : ''}<span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-close>취소</button><button class="btn btn-primary">저장</button>`,
    acts: {
      del: async () => {
        if (!confirm(`'${c.title}' (${DAYS[c.day_of_week]}) 수업을 삭제할까요?\n출석·수업일지 기록은 남지만 수업 연결이 해제됩니다.`)) return;
        if (await act(() => db.remove('classes', c.id), '삭제했어요.')) modal.close();
      },
    },
    onSubmit: fd => {
      const ids = fd.getAll('members').map(Number);
      const type = fd.get('type') === 'private' ? 'private' : 'group';
      let title = fd.get('title').trim();
      if (type === 'private') {
        if (ids.length !== 1) { toast('1:1 개별수업은 수강생 1명을 선택하세요.'); return false; }
        if (!title) title = `${stu(ids[0]).name} 1:1`;
      }
      if (!title) { toast('수업 이름을 입력하세요.'); return false; }
      const row = {
        title, type, level: fd.get('level'), day_of_week: Number(fd.get('day_of_week')),
        start_time: fd.get('start_time'), end_time: fd.get('end_time'), color: fd.get('color') || 'sky',
      };
      if (row.end_time <= row.start_time) { toast('종료 시간이 시작 시간보다 늦어야 해요.'); return false; }
      return act(async () => {
        const saved = c.id ? await db.update('classes', c.id, row) : await db.insert('classes', row);
        await db.removeWhere('class_members', { class_id: saved.id });
        if (ids.length) await db.upsert('class_members', ids.map(student_id => ({ class_id: saved.id, student_id })));
      }, '저장했어요.');
    },
  });
}

/* ================================================================== */
/*  선생님: 출석                                                         */
/* ================================================================== */
function vAttendance() {
  const d = VS.attDate, dow = parse(d).getDay();
  const list = D.classes.filter(c => c.day_of_week === dow);
  const m = d.slice(0, 7);
  const monthAtt = D.attendance.filter(a => a.date.startsWith(m));
  const people = D.students.filter(s => s.status === 'active' || monthAtt.some(a => a.student_id === s.id));
  return `
  <div class="page-head">
    <div><h1>출석 체크</h1><p>${fmtD(d)}</p></div>
    <div class="date-nav">
      <button class="btn btn-ghost btn-sm" data-act="attMove" data-n="-1">◀</button>
      <input class="input" type="date" value="${d}" data-input="attDate">
      <button class="btn btn-ghost btn-sm" data-act="attMove" data-n="1">▶</button>
      <button class="btn btn-ghost btn-sm" data-act="attMove" data-n="0">오늘</button>
    </div>
  </div>
  ${list.length ? list.map(c => {
    const mem = membersOf(c.id);
    return `<div class="card">
      <h2><span>${c.start_time}–${c.end_time} · ${esc(c.title)} ${typeBadge(c)}</span>
        ${mem.length ? `<button class="btn btn-ghost btn-sm" data-act="attAll" data-cid="${c.id}">모두 출석</button>` : ''}</h2>
      ${mem.length ? mem.map(s => {
        const rec = D.attendance.find(a => a.student_id === s.id && a.class_id === c.id && a.date === d);
        return `<div class="att-row">${avatar(s)}<div class="grow" style="flex:1;min-width:120px"><b>${dname(s)}</b></div>
          <div class="seg">${Object.entries(ATT).map(([k, l]) =>
            `<button class="${k} ${rec?.status === k ? 'on' : ''}" data-act="attSet" data-sid="${s.id}" data-cid="${c.id}" data-st="${k}">${l}</button>`).join('')}</div>
        </div>`;
      }).join('') : '<p class="muted small">이 수업에 배정된 수강생이 없어요. 시간표에서 수강생을 추가하세요.</p>'}
    </div>`;
  }).join('') : `<div class="card">${empty(`${DAYS[dow]}요일에는 수업이 없어요.`, 'sleepy')}</div>`}

  <div class="card">
    <h2>${monthLabel(m)} 출석 현황</h2>
    ${people.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>이름</th><th>기록</th>${Object.values(ATT).map(l => `<th class="num">${l}</th>`).join('')}</tr></thead><tbody>
    ${people.map(s => {
      const a = monthAtt.filter(x => x.student_id === s.id).sort((x, y) => x.date.localeCompare(y.date));
      return `<tr><td><b>${esc(s.name)}</b></td><td><div class="att-dots">${a.map(x => `<i class="${x.status}" title="${x.date} ${ATT[x.status]}"></i>`).join('') || '<span class="muted small">-</span>'}</div></td>
        ${Object.keys(ATT).map(k => `<td class="num">${a.filter(x => x.status === k).length}</td>`).join('')}</tr>`;
    }).join('')}</tbody></table></div>` : empty('기록이 없어요.')}
  </div>`;
}

/* ================================================================== */
/*  선생님: 수강료                                                       */
/* ================================================================== */
function vPayments() {
  const m = VS.payMonth;
  const recs = D.payments.filter(p => p.month === m);
  const people = D.students.filter(s => s.status === 'active' || recs.some(p => p.student_id === s.id));
  const rows = people.map(s => {
    const p = recs.find(p => p.student_id === s.id);
    return { s, p, amount: Number(p?.amount ?? s.monthly_fee ?? 0), paid: !!p?.paid };
  });
  const paidSum = rows.filter(r => r.paid).reduce((a, r) => a + r.amount, 0);
  const dueSum = rows.filter(r => !r.paid).reduce((a, r) => a + r.amount, 0);
  return `
  <div class="page-head">
    <div><h1>수강료</h1><p>${monthLabel(m)} · 대상 ${rows.length}명</p></div>
    <div class="date-nav">
      <button class="btn btn-ghost btn-sm" data-act="payMove" data-n="-1">◀</button>
      <b style="min-width:100px;text-align:center">${monthLabel(m)}</b>
      <button class="btn btn-ghost btn-sm" data-act="payMove" data-n="1">▶</button>
      <button class="btn btn-ghost btn-sm" data-act="payMove" data-n="0">이번 달</button>
    </div>
  </div>
  <div class="stats" style="grid-template-columns:repeat(3,1fr)">
    <div class="stat"><div class="k">청구 합계</div><div class="v">${won(paidSum + dueSum)}</div></div>
    <div class="stat g"><div class="k">납부 완료 (${rows.filter(r => r.paid).length}명)</div><div class="v">${won(paidSum)}</div></div>
    <div class="stat r"><div class="k">미납 (${rows.filter(r => !r.paid).length}명)</div><div class="v">${won(dueSum)}</div></div>
  </div>
  <div class="card">
    ${rows.length ? `<div class="table-wrap"><table class="tbl">
      <thead><tr><th>이름</th><th class="num">금액</th><th>상태</th><th>납부일</th><th>방법</th><th></th></tr></thead>
      <tbody>${rows.map(({ s, p, amount, paid }) => `<tr>
        <td><b>${esc(s.name)}</b>${s.status !== 'active' ? ` <span class="badge gray">${STATUS[s.status][0]}</span>` : ''}</td>
        <td class="num">${won(amount)}</td>
        <td>${paid ? '<span class="badge ok">납부 완료</span>' : '<span class="badge bad">미납</span>'}</td>
        <td class="small">${p?.paid_date ? fmtD(p.paid_date) : '-'}</td>
        <td class="small">${esc(p?.method || '-')}</td>
        <td style="text-align:right;white-space:nowrap">
          ${paid ? `<button class="btn btn-ghost btn-sm" data-act="unPay" data-sid="${s.id}" data-month="${m}">취소</button>`
                 : `<button class="btn btn-ghost btn-sm" data-act="remind" data-sid="${s.id}" data-amount="${amount}">안내문 복사</button>
                    <button class="btn btn-accent btn-sm" data-act="quickPay" data-sid="${s.id}" data-month="${m}">납부 처리</button>`}
          <button class="btn btn-ghost btn-sm" data-act="editPay" data-sid="${s.id}" data-month="${m}">수정</button>
        </td></tr>`).join('')}</tbody></table></div>` : empty('이 달에 청구할 수강생이 없어요.')}
  </div>`;
}

function payForm(sid, month) {
  const s = stu(sid);
  const p = D.payments.find(p => p.student_id === sid && p.month === month) || { amount: s.monthly_fee, paid: false, method: '계좌이체' };
  openModal({
    title: `${s.name} · ${monthLabel(month)} 수강료`,
    body: `
      <div class="grid2">
        <label class="field"><span>금액 (원)</span><input name="amount" type="number" min="0" step="1000" value="${esc(p.amount)}"></label>
        <label class="field"><span>납부 방법</span><select name="method">${METHODS.map(x => `<option ${sel(x, p.method)}>${x}</option>`).join('')}</select></label>
        <label class="field"><span>납부일</span><input name="paid_date" type="date" value="${esc(p.paid_date || (p.paid ? '' : today()))}"></label>
        <label class="field"><span>상태</span><select name="paid"><option value="1" ${p.paid ? 'selected' : ''}>납부 완료</option><option value="0" ${p.paid ? '' : 'selected'}>미납</option></select></label>
      </div>
      <label class="field"><span>메모</span><input name="memo" value="${esc(p.memo)}" placeholder="예: 3개월 선납, 할인 적용"></label>`,
    onSubmit: fd => {
      const paid = fd.get('paid') === '1';
      return act(() => db.upsert('payments', {
        student_id: sid, month, amount: Number(fd.get('amount')) || 0, paid,
        paid_date: paid ? fd.get('paid_date') || today() : null, method: fd.get('method'), memo: fd.get('memo').trim(),
      }), '저장했어요.', ['payments']);
    },
  });
}

/* ================================================================== */
/*  선생님: 수업일지                                                     */
/* ================================================================== */
function lessonTarget(l) {
  if (l.student_id) { const s = stu(l.student_id); return `1:1 · ${esc(s?.name || '')}`; }
  const c = cls(l.class_id);
  return c ? esc(c.title) + ` (${DAYS[c.day_of_week]})` : '전체';
}
const parseExpr = t => (t || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => {
  const [en, ...ko] = x.split('|');
  return { en: en.trim(), ko: ko.join('|').trim() };
});

function lessonCard(l, editable) {
  const ex = parseExpr(l.expressions);
  return `<article class="lesson">
    <div class="lesson-h">
      <div><div class="meta"><span>${fmtD(l.date)}</span><span class="badge ${l.student_id ? 'r' : ''}">${lessonTarget(l)}</span></div>
      <h3>${esc(l.topic)}</h3></div>
      ${editable ? `<button class="btn btn-ghost btn-sm" data-act="editLesson" data-id="${l.id}">수정</button>` : ''}
    </div>
    ${l.content ? `<p>${esc(l.content)}</p>` : ''}
    ${ex.length ? `<div class="expr"><div class="expr-h">TODAY'S EXPRESSIONS</div>${ex.map(e => `<div class="expr-r"><span class="en">${esc(e.en)}</span><span class="ko">${esc(e.ko)}</span></div>`).join('')}</div>` : ''}
    ${l.homework ? `<div class="box hw"><b>HOMEWORK</b>${esc(l.homework)}</div>` : ''}
    ${l.feedback ? `<div class="box fb"><b>FEEDBACK FROM ${esc((CFG.TEACHER_EN || '').toUpperCase())}</b>${esc(l.feedback)}</div>` : ''}
  </article>`;
}

function vLessons() {
  const f = VS.lessonFilter;
  const list = [...D.lessons]
    .filter(l => !f || (f.startsWith('c:') ? l.class_id === Number(f.slice(2)) && !l.student_id : l.student_id === Number(f.slice(2))))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  return `
  <div class="page-head">
    <div><h1>수업일지</h1><p>수업 내용 · 숙제 · 오늘의 표현 · 피드백 — 수강생 화면에 그대로 보여요</p></div>
    <div class="toolbar">
      <select class="input" style="width:auto" data-input="lessonFilter">
        <option value="">전체 보기</option>
        ${['group', 'private'].map(t => `<optgroup label="${TYPES[t]}">${D.classes.filter(c => typeOf(c) === t).map(c => `<option value="c:${c.id}" ${sel('c:' + c.id, f)}>${classLabel(c)}</option>`).join('')}</optgroup>`).join('')}
        <optgroup label="수강생 개별 피드백">${D.students.map(s => `<option value="s:${s.id}" ${sel('s:' + s.id, f)}>${esc(s.name)}</option>`).join('')}</optgroup>
      </select>
      <button class="btn btn-primary" data-act="newLesson">+ 수업일지 작성</button>
    </div>
  </div>
  ${list.length ? list.map(l => lessonCard(l, true)).join('') : `<div class="card">${empty('아직 수업일지가 없어요. 첫 일지를 작성해 보세요!')}</div>`}`;
}

function lessonForm(l) {
  l ||= {};
  const dow = new Date().getDay();
  const todayClass = D.classes.find(c => c.day_of_week === dow);
  const target = l.target || (l.student_id ? 's:' + l.student_id : l.class_id ? 'c:' + l.class_id : todayClass ? 'c:' + todayClass.id : '');
  openModal({
    title: l.id ? '수업일지 수정' : '수업일지 작성',
    wide: true,
    body: `
      <div class="grid2">
        <label class="field"><span>날짜</span><input name="date" type="date" required value="${esc(l.date || today())}"></label>
        <label class="field"><span>대상 *</span><select name="target" required>
          <option value="">선택하세요</option>
          ${['group', 'private'].map(t => `<optgroup label="${TYPES[t]} (수업 수강생에게 보여요)">${D.classes.filter(c => typeOf(c) === t).map(c => `<option value="c:${c.id}" ${sel('c:' + c.id, target)}>${classLabel(c)}</option>`).join('')}</optgroup>`).join('')}
          <optgroup label="수강생 개별 피드백 (본인에게만 보여요)">${D.students.filter(s => s.status !== 'ended').map(s => `<option value="s:${s.id}" ${sel('s:' + s.id, target)}>${esc(s.name)}</option>`).join('')}</optgroup>
        </select></label>
      </div>
      <label class="field"><span>주제 *</span><input name="topic" required value="${esc(l.topic)}" placeholder="예: Small talk before a meeting"></label>
      <label class="field"><span>수업 내용</span><textarea name="content" placeholder="오늘 다룬 내용">${esc(l.content)}</textarea></label>
      <label class="field"><span>오늘의 표현 (한 줄에 하나 · 영어 | 한국어)</span><textarea name="expressions" style="min-height:110px" placeholder="How was your weekend? | 주말 잘 보내셨어요?&#10;Shall we get started? | 시작해 볼까요?">${esc(l.expressions)}</textarea></label>
      <label class="field"><span>숙제</span><textarea name="homework" style="min-height:60px">${esc(l.homework)}</textarea></label>
      <label class="field"><span>피드백</span><textarea name="feedback" style="min-height:60px" placeholder="칭찬과 다음 목표를 적어주세요">${esc(l.feedback)}</textarea></label>`,
    foot: `${l.id ? '<button type="button" class="btn btn-danger" data-mact="del">삭제</button>' : ''}<span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-close>취소</button><button class="btn btn-primary">저장</button>`,
    acts: {
      del: async () => {
        if (!confirm('이 수업일지를 삭제할까요? 되돌릴 수 없어요.')) return;
        const paths = subFiles(D.submissions.filter(x => x.lesson_id === l.id));
        if (await act(async () => { await db.remove('lessons', l.id); await db.removeFiles(paths).catch(() => {}); }, '삭제했어요.', ['lessons', 'submissions'])) modal.close();
      },
    },
    onSubmit: fd => {
      const t = fd.get('target');
      const row = {
        date: fd.get('date'), topic: fd.get('topic').trim(), content: fd.get('content').trim(),
        expressions: fd.get('expressions').trim(), homework: fd.get('homework').trim(), feedback: fd.get('feedback').trim(),
        class_id: t.startsWith('c:') ? Number(t.slice(2)) : null,
        student_id: t.startsWith('s:') ? Number(t.slice(2)) : null,
      };
      return act(() => (l.id ? db.update('lessons', l.id, row) : db.insert('lessons', row)), '저장했어요.', ['lessons']);
    },
  });
}

/* ================================================================== */
/*  수강생 화면                                                          */
/* ================================================================== */
const myLessons = () => [...D.lessons].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

function nextClass() {
  const t = today(), now = nowHM();
  for (let i = 0; i < 8; i++) {
    const d = addDays(t, i), dow = parse(d).getDay();
    const c = D.classes.filter(c => c.day_of_week === dow && (i > 0 || c.end_time > now))[0];
    if (c) return { c, d, i };
  }
  return null;
}

function vMeHome() {
  const s = stu(ME.studentId) || {};
  const nx = nextClass();
  const ls = myLessons();
  const hw = ls.find(l => l.homework && !subOf(l.id, ME.studentId)) || ls.find(l => l.homework);
  const hwSub = hw && subOf(hw.id, ME.studentId);
  const fb = ls.find(l => l.feedback);
  const m = thisMonth();
  const att = D.attendance.filter(a => a.date.startsWith(m));
  const ok = att.filter(a => a.status === 'present' || a.status === 'late').length;
  const pay = D.payments.find(p => p.month === m);
  return `
  <div class="me-hero">
    <div style="position:relative;z-index:1">
      <div class="hi"><b>${esc(CFG.TEACHER_EN || 'Amy')}</b> helps you improve your English</div>
      ${s.level ? `<div style="margin-top:8px"><span class="badge y">${esc(s.level)}</span></div>` : ''}
      ${s.goal ? `<div class="goal">My goal · <b>${esc(s.goal)}</b></div>` : ''}
    </div>
    <img src="${STK('love')}" alt="">
  </div>
  <div class="grid cols-2">
    <div class="card">
      <h2>다음 수업</h2>
      ${nx ? `<div class="next-class">
        <div class="when"><span>${nx.i === 0 ? '오늘' : nx.i === 1 ? '내일' : DAYS[nx.c.day_of_week] + '요일'}</span><b>${nx.c.start_time}</b></div>
        <div><div style="font-weight:800;font-size:16px">${esc(nx.c.title)}</div><div class="muted small">${fmtD(nx.d)} · ${nx.c.start_time}–${nx.c.end_time} · ${TYPES[typeOf(nx.c)]}</div></div>
      </div>` : empty('예정된 수업이 없어요.', 'sleepy')}
      <div class="sec-t">내 시간표</div>
      ${D.classes.map(c => `<div class="row"><span class="badge ${c.color === 'mustard' ? 'y' : c.color === 'rose' ? 'r' : c.color === 'sage' ? 'g' : ''}">${DAYS[c.day_of_week]}</span><div class="grow"><div class="t">${c.start_time}–${c.end_time}</div><div class="s">${esc(c.title)}</div></div></div>`).join('') || '<p class="muted small">배정된 수업이 없어요.</p>'}
    </div>
    <div>
      <div class="card">
        <h2>이번 숙제 ${hw ? `<span class="muted small">${fmtD(hw.date)}</span>` : ''}</h2>
        ${hw ? `<div style="font-weight:700;margin-bottom:6px">${esc(hw.topic)} ${subBadge(hwSub)}</div><div class="box hw" style="margin-top:0"><b>HOMEWORK</b>${esc(hw.homework)}</div>
          <button class="btn ${hwSub ? 'btn-ghost' : 'btn-accent'} btn-block" style="margin-top:12px" data-act="submitHw" data-id="${hw.id}">${hwSub ? '내 제출 보기' : '✍️ 과제 제출하기'}</button>` : empty('숙제가 없어요!', 'love')}
      </div>
      ${fb ? `<div class="card"><h2>선생님 피드백 <span class="muted small">${fmtD(fb.date)}</span></h2><div class="box fb" style="margin-top:0"><b>FROM ${esc((CFG.TEACHER_EN || '').toUpperCase())}</b>${esc(fb.feedback)}</div></div>` : ''}
      <div class="card">
        <h2>${Number(m.slice(5))}월 기록 <a class="btn btn-ghost btn-sm" href="#records">자세히</a></h2>
        <div class="row"><div class="grow">출석</div><b>${ok} / ${att.length}회</b></div>
        <div class="row"><div class="grow">수강료</div>${pay?.paid ? '<span class="badge ok">납부 완료</span>' : '<span class="badge warn">납부 전</span>'}</div>
      </div>
    </div>
  </div>
  <div class="card" style="margin-top:16px">
    <h2>최근 배운 표현 <a class="btn btn-ghost btn-sm" href="#cards">카드로 복습</a></h2>
    ${(() => {
      const ex = ls.flatMap(l => parseExpr(l.expressions)).slice(0, 5);
      return ex.length ? `<div class="expr" style="margin-top:0">${ex.map(e => `<div class="expr-r"><span class="en">${esc(e.en)}</span><span class="ko">${esc(e.ko)}</span></div>`).join('')}</div>` : '<p class="muted small">아직 없어요.</p>';
    })()}
  </div>`;
}

function vMeJournal() {
  const ls = myLessons();
  return `
  <div class="page-head"><div><h1>수업일지</h1><p>수업 내용 · 숙제 · 표현 · 피드백 ${ls.length}건</p></div></div>
  ${ls.length ? ls.map(l => lessonCard(l, false)).join('') : `<div class="card">${empty('아직 수업일지가 없어요.')}</div>`}`;
}

function vMeCards() {
  const all = myLessons().flatMap(l => parseExpr(l.expressions).map(e => ({ ...e, date: l.date })));
  const order = VS.cardOrder && VS.cardOrder.length === all.length ? VS.cardOrder : all.map((_, i) => i);
  return `
  <div class="page-head">
    <div><h1>표현 카드</h1><p>카드를 누르면 뜻이 보여요 · 총 ${all.length}개</p></div>
    ${all.length > 1 ? '<button class="btn btn-ghost" data-act="shuffle">🔀 섞기</button>' : ''}
  </div>
  ${all.length ? `<div class="flash-grid">${order.map(i => all[i]).map(e => `
    <div class="flash" data-act="flip"><div class="flash-in">
      <div class="flash-f">${esc(e.en)}<small>${fmtD(e.date)}</small></div>
      <div class="flash-b">${esc(e.ko || '—')}<small>tap to flip</small></div>
    </div></div>`).join('')}</div>` : `<div class="card">${empty('수업에서 배운 표현이 여기에 쌓여요.')}</div>`}`;
}

function vMeRecords() {
  const att = [...D.attendance].sort((a, b) => b.date.localeCompare(a.date));
  const cnt = k => att.filter(a => a.status === k).length;
  const pays = [...D.payments].sort((a, b) => b.month.localeCompare(a.month));
  return `
  <div class="page-head"><div><h1>출석 · 수강료</h1></div></div>
  <div class="grid cols-2">
    <div class="card">
      <h2>출석 기록 <span class="muted small">총 ${att.length}회</span></h2>
      <div class="chips" style="margin-bottom:10px">${Object.entries(ATT).map(([k, l]) => `<span class="badge ${ATT_BADGE[k]}">${l} ${cnt(k)}</span>`).join('')}</div>
      ${att.length ? `<div class="list">${att.slice(0, 30).map(a => `<div class="row"><div class="grow"><div class="t">${fmtD(a.date)}</div><div class="s">${esc(cls(a.class_id)?.title || '')}</div></div><span class="badge ${ATT_BADGE[a.status]}">${ATT[a.status]}</span></div>`).join('')}</div>` : empty('아직 출석 기록이 없어요.')}
    </div>
    <div class="card">
      <h2>수강료 납부</h2>
      ${pays.length ? `<div class="list">${pays.map(p => `<div class="row"><div class="grow"><div class="t">${monthLabel(p.month)}</div><div class="s">${won(p.amount)}${p.method ? ' · ' + esc(p.method) : ''}</div></div>${p.paid ? `<span class="badge ok">완료 ${p.paid_date ? fmtD(p.paid_date).split(' (')[0] : ''}</span>` : '<span class="badge warn">납부 전</span>'}</div>`).join('')}</div>` : empty('수강료 기록이 없어요.')}
      <p class="small muted" style="margin-top:12px">수강료 관련 문의는 선생님께 편하게 연락 주세요.</p>
      ${contactRow()}
    </div>
  </div>`;
}



/* ================================================================== */
/*  수강 신청서                                                          */
/* ================================================================== */
const APP_STATUS = { new: ['새 신청', 'bad'], contacted: ['상담 중', 'warn'], enrolled: ['등록 완료', 'ok'], declined: ['보류·종료', 'gray'] };
const APP_TYPES = { group: '그룹수업', private: '1:1 개별수업', any: '상관없음' };
const APPLY_LEVELS = [
  ['Elementary', '초급', '단어로 의사소통해요'],
  ['Intermediate', '중급', '일상 대화는 가능해요'],
  ['Upper', '상급', '업무·토론도 가능해요'],
  ['', '잘 모르겠어요', '레벨테스트 원해요'],
];
const APPLY_TIMES = ['08~10시', '10~12시', '12~14시', '14~16시', '16~18시', '18~20시', '20~22시', '기타'];
const APPLY_CONSULT = [['visit', '🏫 방문 상담'], ['phone', '📞 전화 상담'], ['kakao', '💬 카톡 상담']];
const consultLabel = v => (APPLY_CONSULT.find(c => c[0] === v) || [, ''])[1].replace(/^\S+\s/, '');
const appTypeBadge = a => `<span class="badge ${a.class_type === 'private' ? 'r' : a.class_type === 'group' ? '' : 'gray'}">${APP_TYPES[a.class_type] || ''}</span>`;
const appStatusBadge = a => { const [l, b] = APP_STATUS[a.status] || APP_STATUS.new; return `<span class="badge ${b}">${l}</span>`; };
const openApps = () => D.applications.filter(a => a.status === 'new' || a.status === 'contacted');
const appsChip = f => `<button class="chip ${f === 'apps' ? 'on' : ''}" data-act="stuFilter" data-f="apps">📝 수강 신청 ${openApps().length}</button>`;

function applyForm() {
  openModal({
    title: '상담 신청서',
    wide: true,
    body: `
      <div class="apply-intro"><img src="${STK('love')}" alt=""><p><b>Welcome to my Studio!</b><br>아래 신청서를 꼼꼼히 작성해주시면,<br><b>${esc(CFG.TEACHER_EN)} 선생님</b>이 연락드릴게요^^</p></div>
      <div class="grid2">
        <label class="field"><span>한글이름/영어이름 *</span><input name="name" required maxlength="40" autocomplete="name" placeholder="예: 홍길동 / Tom"></label>
        <label class="field"><span>연락처 *</span><input name="phone" required inputmode="tel" maxlength="20" placeholder="010-0000-0000" autocomplete="tel"></label>
      </div>
      <label class="field"><span>이메일 (선택)</span><input name="email" type="email" maxlength="100" autocomplete="email" placeholder="등록 후 홈페이지 로그인에 쓸 이메일"></label>
      <div class="field"><span>선호하는 상담 방법 *</span>
        <div class="pills consult3">${APPLY_CONSULT.map(([v, l], i) => `<label><input type="radio" name="consult" value="${v}" ${i === 0 ? 'required' : ''}><span>${l}</span></label>`).join('')}</div>
      </div>

      <div class="field"><span>수업 가능한 요일</span>
        <div class="pills days7">${WEEK_ORDER.map(d => `<label><input type="checkbox" name="days" value="${DAYS[d]}"><span>${DAYS[d]}</span></label>`).join('')}</div>
      </div>
      <div class="field"><span>수업 가능한 시간대</span>
        <div class="pills times4">${APPLY_TIMES.map(t => `<label><input type="checkbox" name="times" value="${t}"><span>${t}</span></label>`).join('')}</div>
        <input name="times_etc" class="times-etc" maxlength="25" placeholder="원하는 시간을 적어주세요 (예: 06~08시)" hidden>
      </div>
      <div class="field"><span>지금 내 영어 실력</span>
        <div class="level-pick">${APPLY_LEVELS.map(([v, l, d], i) => `<label><input type="radio" name="level" value="${v}" ${v === '' ? 'checked' : ''}><span><b>${l}</b>${d}</span></label>`).join('')}</div>
      </div>
      <div class="field"><span>희망 수업 *</span>
        <div class="type-pick three">
          <label><input type="radio" name="class_type" value="group" required><span><b>👥 그룹수업</b>함께 배워요</span></label>
          <label><input type="radio" name="class_type" value="private"><span><b>🙋 1:1 개별수업</b>나에게 딱 맞춘 수업</span></label>
          <label><input type="radio" name="class_type" value="any"><span><b>🤔 상담 후 결정</b>추천받고 싶어요</span></label>
        </div>
      </div>
      <label class="field"><span>영어 수업이 필요한 이유</span><input name="goal" maxlength="300" placeholder="예: 여행회화, 영어면접, 외국인 친구 사귀기 등"></label>
      <label class="field"><span>하고 싶은 말 (선택)</span><textarea name="message" maxlength="1000" placeholder="궁금한 점과 원하는 수업 내용 등 자유롭게 남겨주세요"></textarea></label>
      <input name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">

      <details class="privacy"><summary>개인정보 수집·이용 안내</summary>
        <ul>
          <li><b>수집 항목</b>: 이름, 연락처, 이메일(선택), 희망 수업·시간, 영어 수준, 영어 수업이 필요한 이유, 선호 상담 방법, 문의 내용</li>
          <li><b>이용 목적</b>: 수강 상담, 레벨 테스트 및 수업 등록 안내</li>
          <li><b>보유 기간</b>: 상담 종료 후 1년 (수강 등록 시 수강 종료 후 1년), 이후 지체 없이 파기</li>
          <li>동의를 거부할 수 있으며, 이 경우 온라인 신청은 어렵고 전화·카톡으로 문의하실 수 있어요.</li>
        </ul>
      </details>
      <label class="agree"><input type="checkbox" name="agreed" required> 개인정보 수집·이용에 동의합니다 (필수)</label>`,
    foot: `<span class="spacer"></span><button type="button" class="btn btn-ghost" data-close>닫기</button><button class="btn btn-accent">신청서 보내기</button>`,
    onOpen: body => {   // '기타' 시간대를 고르면 시간 적는 칸 보이기
      const etc = body.querySelector('[name=times][value="기타"]'), box = body.querySelector('[name=times_etc]');
      etc.addEventListener('change', () => { box.hidden = !etc.checked; if (etc.checked) box.focus(); else box.value = ''; });
    },
    onSubmit: async fd => {
      if (fd.get('website')) { applyDone(); return true; }   // 스팸 봇
      const phone = fd.get('phone').trim();
      if (phone.replace(/\D/g, '').length < 9) { toast('연락처를 다시 확인해 주세요.'); return false; }
      const row = {
        name: fd.get('name').trim().slice(0, 40), phone: phone.slice(0, 20),
        email: fd.get('email').trim().toLowerCase().slice(0, 100) || null,
        class_type: fd.get('class_type') || 'any',
        days: fd.getAll('days').join(','),
        times: fd.getAll('times').map(t => t === '기타' && fd.get('times_etc').trim() ? `기타(${fd.get('times_etc').trim().slice(0, 25)})` : t).join(','),
        level: fd.get('level') || '', consult: fd.get('consult') || null, goal: fd.get('goal').trim().slice(0, 300), message: fd.get('message').trim().slice(0, 1000),
        agreed: fd.get('agreed') === 'on',
      };
      try {
        await db.apply(row);
      } catch (e) {
        console.error(e);
        toast('신청서를 보내지 못했어요. 잠시 후 다시 시도하거나 전화·카톡으로 문의해 주세요.');
        return false;
      }
      applyDone(row.name);
      if (ME?.role === 'teacher') { await loadAll(['applications']); render(); }
      return false;   // 완료 화면을 보여주기 위해 모달 유지
    },
  });
}

function applyDone(name) {
  $('#modalTitle').textContent = '신청 완료';
  $('#modalBody').innerHTML = `
    <div class="apply-done">
      <img src="${STK('love')}" alt="">
      <h3>${name ? esc(name) + ' 님, ' : ''}신청이 접수됐어요!</h3>
      <p>${esc(CFG.TEACHER_EN)} 선생님이 1~2일 안에 남겨주신 연락처로 연락드릴게요.<br>빨리 상담받고 싶으시면 카톡으로 말씀해 주세요 😊</p>
      ${contactRow()}
    </div>`;
  $('#modalFoot').innerHTML = `<span class="spacer"></span><button type="button" class="btn btn-primary" data-close>닫기</button>`;
  modal._submit = null;
}

function vApplications() {
  const list = [...D.applications].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  const order = ['new', 'contacted', 'enrolled', 'declined'];
  list.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  const counts = { all: D.students.length, active: 0, paused: 0, ended: 0 };
  D.students.forEach(s => { counts[s.status] = (counts[s.status] || 0) + 1; });
  return `
  <div class="page-head">
    <div><h1>수강 신청</h1><p>홈페이지 첫 화면의 '상담 신청'으로 들어온 신청서예요 · 새 신청 ${D.applications.filter(a => a.status === 'new').length}건</p></div>
    <div class="toolbar"><button class="btn btn-ghost" data-act="copyApplyLink">신청서 링크 복사</button></div>
  </div>
  <div class="chips" style="margin-bottom:14px">
    ${[['active', '수강중'], ['paused', '휴강'], ['ended', '종료'], ['all', '전체']].map(([k, l]) =>
      `<button class="chip" data-act="stuFilter" data-f="${k}">${l} ${counts[k] || 0}</button>`).join('')}
    ${appsChip('apps')}
  </div>
  <div class="card">
    ${list.length ? `<div class="list">${list.map(a => `
      <div class="row click ${a.status === 'enrolled' || a.status === 'declined' ? 'dim' : ''}" data-act="showApp" data-id="${a.id}">
        <div class="avatar c1">${esc(a.name.slice(0, 1))}</div>
        <div class="grow"><div class="t">${esc(a.name)} ${appTypeBadge(a)} <span class="muted small">${esc(a.phone)}</span></div>
          <div class="s">${fmtTs(a.created_at)} 신청 · ${[a.days, a.times].filter(Boolean).map(esc).join(' / ') || '시간 미정'}${a.goal ? ' · ' + esc(a.goal) : ''}</div></div>
        ${appStatusBadge(a)}
      </div>`).join('')}</div>` : empty('아직 들어온 신청서가 없어요. "신청서 링크 복사"로 홍보해 보세요!')}
  </div>`;
}

function showApp(id) {
  const a = D.applications.find(x => x.id === id);
  if (!a) return;
  const lv = APPLY_LEVELS.find(l => l[0] === (a.level || ''));
  const linked = a.student_id && stu(a.student_id);
  openModal({
    title: `수강 신청 · ${a.name}`,
    wide: true,
    body: `
      <dl class="detail-grid">
        <dt>신청일</dt><dd>${fmtTs(a.created_at)}</dd>
        <dt>연락처</dt><dd><a href="tel:${esc(a.phone.replace(/\D/g, ''))}">${esc(a.phone)}</a></dd>
        <dt>이메일</dt><dd>${esc(a.email || '-')}</dd>
        <dt>희망 수업</dt><dd>${appTypeBadge(a)}</dd>
        <dt>가능 요일</dt><dd>${esc(a.days || '-')}</dd>
        <dt>가능 시간</dt><dd>${esc(a.times || '-')}</dd>
        <dt>영어 실력</dt><dd>${lv ? `${lv[1]} <span class="muted small">(${lv[2]})</span>` : esc(a.level || '-')}</dd>
        <dt>필요한 이유</dt><dd>${esc(a.goal || '-')}</dd>
        <dt>선호 상담</dt><dd>${esc(consultLabel(a.consult) || '-')}</dd>
      </dl>
      ${a.message ? `<div class="box sub-text"><b>남긴 말</b>${esc(a.message)}</div>` : ''}
      ${linked ? `<div class="box hw"><b>등록 완료</b>${esc(linked.name)} 님으로 수강생 명단에 등록됐어요.</div>` : ''}
      <div class="sec-t">상담 기록</div>
      <div class="grid2">
        <label class="field"><span>진행 상태</span><select name="status">${Object.entries(APP_STATUS).map(([k, [l]]) => `<option value="${k}" ${sel(k, a.status)}>${l}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>상담 메모 (선생님만 보여요)</span><textarea name="memo" placeholder="예: 12/10 통화, 화목 아침반 체험 수업 예정">${esc(a.teacher_memo)}</textarea></label>`,
    foot: `<button type="button" class="btn btn-danger" data-mact="del">삭제</button><span class="spacer"></span>
      ${linked ? '' : '<button type="button" class="btn btn-accent" data-mact="enroll">수강생으로 등록</button>'}
      <button class="btn btn-primary">저장</button>`,
    acts: {
      enroll: () => studentForm(
        { name: a.name, phone: a.phone, email: a.email || '', level: a.level || 'Beginner', goal: a.goal || '', status: 'active', start_date: today(), monthly_fee: 0 },
        saved => db.update('applications', a.id, { status: 'enrolled', student_id: saved.id }),
      ),
      del: async () => {
        if (!confirm(`${a.name} 님의 신청서를 삭제할까요? 되돌릴 수 없어요.`)) return;
        if (await act(() => db.remove('applications', a.id), '삭제했어요.', ['applications'])) modal.close();
      },
    },
    onSubmit: fd => act(() => db.update('applications', a.id, { status: fd.get('status'), teacher_memo: fd.get('memo').trim() || null }), '저장했어요.', ['applications']),
  });
  // 새 신청을 열어보면 자동으로 '상담 중'으로 넘기지는 않음 (선생님이 직접 선택)
}

/* ================================================================== */
/*  과제 제출 (공통 도우미)                                              */
/* ================================================================== */
const MAX_FILES = 5;
const MAX_FILE_MB = MODE === 'demo' ? 1 : 10;
const MAX_REC_SEC = MODE === 'demo' ? 60 : 180;
const hwLessons = () => D.lessons.filter(l => (l.homework || '').trim()).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
const assignees = l => (l.student_id ? [stu(l.student_id)].filter(Boolean) : membersOf(l.class_id));
const subOf = (lid, sid) => D.submissions.find(x => x.lesson_id === lid && x.student_id === sid);
const subFiles = subs => subs.flatMap(x => [...(x.files || []).map(f => f.path), ...(x.audio ? [x.audio.path] : [])]);
const subBadge = x => (!x ? '<span class="badge gray">미제출</span>' : x.status === 'checked' ? '<span class="badge ok">확인 완료</span>' : '<span class="badge warn">제출 · 확인 대기</span>');
const subIcons = x => [x.text ? '✏️' : '', x.files?.length ? `📎${x.files.length}` : '', x.audio ? '🎙️' : ''].filter(Boolean).join(' ');
const fmtSize = n => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + 'KB' : (n / 1048576).toFixed(1) + 'MB');
const fmtDur = sec => `${Math.floor(sec / 60)}:${pad(Math.floor(sec % 60))}`;
const fmtTs = iso => { if (!iso) return ''; const d = new Date(iso); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fileIcon = t => (/^image/.test(t) ? '🖼️' : /^audio/.test(t) ? '🎵' : /^video/.test(t) ? '🎬' : /pdf/.test(t) ? '📕' : '📄');

function subContent(x) {
  const imgs = (x.files || []).filter(f => /^image/.test(f.type));
  const others = (x.files || []).filter(f => !/^image/.test(f.type));
  return `
    ${x.text ? `<div class="box sub-text"><b>답변</b>${esc(x.text)}</div>` : ''}
    ${x.audio ? `<div class="sub-audio"><span>🎙️ 녹음${x.audio.duration ? ' · ' + fmtDur(x.audio.duration) : ''}</span><audio controls preload="metadata" data-src="${esc(x.audio.path)}"></audio></div>` : ''}
    ${imgs.length ? `<div class="thumbs">${imgs.map(f => `<a data-file="${esc(f.path)}" data-name="${esc(f.name)}" title="${esc(f.name)}"><img data-src="${esc(f.path)}" alt="${esc(f.name)}"></a>`).join('')}</div>` : ''}
    ${others.length ? `<div class="file-list">${others.map(f => `<a class="file-chip" data-file="${esc(f.path)}" data-name="${esc(f.name)}">${fileIcon(f.type)} <span>${esc(f.name)}</span> <small>${fmtSize(f.size || 0)}</small></a>`).join('')}</div>` : ''}`;
}

/* ================================================================== */
/*  선생님: 과제 확인                                                    */
/* ================================================================== */
function vHomework() {
  const f = VS.hwFilter || 'todo';
  const pend = D.submissions.filter(x => x.status !== 'checked').sort((a, b) => (a.submitted_at || '').localeCompare(b.submitted_at || ''));
  const list = hwLessons();
  return `
  <div class="page-head">
    <div><h1>과제</h1><p>수강생이 글 · 파일 · 녹음으로 제출한 과제를 확인하고 코멘트를 남겨요</p></div>
    <button class="btn btn-primary" data-act="newLesson">+ 숙제 내기 (수업일지)</button>
  </div>
  <div class="chips" style="margin-bottom:14px">
    <button class="chip ${f === 'todo' ? 'on' : ''}" data-act="hwFilter" data-f="todo">확인 대기 ${pend.length}</button>
    <button class="chip ${f === 'all' ? 'on' : ''}" data-act="hwFilter" data-f="all">과제별 보기 ${list.length}</button>
  </div>
  ${f === 'todo' ? `<div class="card">${pend.length ? `<div class="list">${pend.map(x => {
      const st = stu(x.student_id), l = D.lessons.find(l => l.id === x.lesson_id);
      return `<div class="row click" data-act="reviewSub" data-lid="${x.lesson_id}" data-sid="${x.student_id}">${avatar(st)}
        <div class="grow"><div class="t">${dname(st)} <span class="small">${subIcons(x)}</span></div><div class="s">${esc(l?.topic || '')} · ${fmtTs(x.submitted_at)} 제출</div></div>
        <button class="btn btn-accent btn-sm">확인하기</button></div>`;
    }).join('')}</div>` : empty('확인할 과제를 모두 봤어요!', 'love')}</div>`
  : list.length ? list.map(l => {
      const ppl = assignees(l);
      const done = ppl.filter(p => subOf(l.id, p.id)).length;
      return `<article class="lesson">
        <div class="lesson-h"><div><div class="meta"><span>${fmtD(l.date)}</span><span class="badge ${l.student_id ? 'r' : ''}">${lessonTarget(l)}</span></div><h3>${esc(l.topic)}</h3></div>
          <div class="prog-wrap"><b>${done}/${ppl.length}</b> 제출<div class="prog"><i style="width:${ppl.length ? Math.round(done / ppl.length * 100) : 0}%"></i></div></div></div>
        <div class="box hw"><b>HOMEWORK</b>${esc(l.homework)}</div>
        <div class="list" style="margin-top:8px">${ppl.map(p => { const x = subOf(l.id, p.id);
          return `<div class="row click" data-act="reviewSub" data-lid="${l.id}" data-sid="${p.id}">${avatar(p)}<div class="grow"><div class="t">${dname(p)} <span class="small">${x ? subIcons(x) : ''}</span></div><div class="s">${x ? fmtTs(x.submitted_at) + ' 제출' : '아직 제출하지 않았어요'}</div></div>${subBadge(x)}</div>`; }).join('') || '<p class="muted small">이 수업에 배정된 수강생이 없어요.</p>'}</div>
      </article>`;
    }).join('') : `<div class="card">${empty('수업일지의 "숙제" 칸에 내용을 적으면 여기에 과제가 생겨요.')}</div>`}`;
}

function reviewSub(lid, sid) {
  const l = D.lessons.find(l => l.id === lid), st = stu(sid), x = subOf(lid, sid);
  if (!l || !st) return;
  openModal({
    title: `${st.name} · 과제`,
    wide: true,
    body: `
      <div class="meta muted small">${fmtD(l.date)} · ${lessonTarget(l)}</div>
      <div style="font-weight:800;font-size:16px;margin:2px 0 8px">${esc(l.topic)}</div>
      <div class="box hw" style="margin-top:0"><b>HOMEWORK</b>${esc(l.homework)}</div>
      ${x ? `<div class="sec-t">제출 내용 · ${fmtTs(x.submitted_at)} ${subBadge(x)}</div>${subContent(x)}
        <label class="field" style="margin-top:16px"><span>선생님 코멘트 (수강생에게 보여요)</span><textarea name="comment" placeholder="잘한 점과 다음에 고칠 점을 적어주세요">${esc(x.teacher_comment)}</textarea></label>`
      : `<div style="margin-top:14px">${empty('아직 제출하지 않았어요.', 'sleepy')}</div>`}`,
    foot: x
      ? `<span class="spacer"></span><button type="button" class="btn btn-ghost" data-close>닫기</button><button class="btn btn-primary">${x.status === 'checked' ? '코멘트 수정' : '✔ 확인 완료'}</button>`
      : `<span class="spacer"></span><button type="button" class="btn btn-ghost" data-mact="remind">제출 안내문 복사</button><button type="button" class="btn btn-primary" data-close>닫기</button>`,
    acts: { remind: () => ACTIONS.remindHw({ dataset: { sid, lid } }) },
    onSubmit: x ? fd => act(() => db.update('submissions', x.id, {
      teacher_comment: fd.get('comment').trim() || null, status: 'checked', checked_at: x.checked_at || new Date().toISOString(),
    }), x.status === 'checked' ? '코멘트를 수정했어요.' : '확인 완료! 수강생 화면에 표시돼요.', ['submissions']) : null,
  });
}

/* ================================================================== */
/*  수강생: 과제 제출                                                    */
/* ================================================================== */
function vMeHomework() {
  const list = hwLessons();
  const todo = list.filter(l => !subOf(l.id, ME.studentId)).length;
  return `
  <div class="page-head"><div><h1>과제</h1><p>${todo ? `아직 제출하지 않은 과제 <b>${todo}개</b>` : '모든 과제를 제출했어요 👏'} · 글, 파일, 녹음으로 제출할 수 있어요</p></div></div>
  ${list.length ? list.map(l => {
    const x = subOf(l.id, ME.studentId);
    return `<article class="lesson">
      <div class="lesson-h"><div><div class="meta"><span>${fmtD(l.date)}</span><span class="badge ${l.student_id ? 'r' : ''}">${lessonTarget(l)}</span></div><h3>${esc(l.topic)}</h3></div>${subBadge(x)}</div>
      <div class="box hw"><b>HOMEWORK</b>${esc(l.homework)}</div>
      ${x ? `<div class="small muted" style="margin-top:10px">${fmtTs(x.submitted_at)} 제출 · ${subIcons(x)}</div>` : ''}
      ${x?.teacher_comment ? `<div class="box fb"><b>FROM ${esc((CFG.TEACHER_EN || '').toUpperCase())}</b>${esc(x.teacher_comment)}</div>` : ''}
      <div style="margin-top:12px;display:flex;justify-content:flex-end">
        <button class="btn ${x ? 'btn-ghost' : 'btn-accent'}" data-act="submitHw" data-id="${l.id}">${!x ? '✍️ 제출하기' : x.status === 'checked' ? '내 제출 보기 / 다시 제출' : '내 제출 보기 / 수정'}</button>
      </div>
    </article>`;
  }).join('') : `<div class="card">${empty('아직 받은 숙제가 없어요.', 'love')}</div>`}`;
}

function submitForm(lid) {
  const l = D.lessons.find(l => l.id === lid);
  if (!l) return;
  const sid = ME.studentId;
  const x = subOf(lid, sid);
  const R = { blob: null, duration: 0, removeOld: false, removed: new Set(), rec: null, stream: null, timer: null, url: null };

  const existingFiles = (x?.files || []).map(f => `
    <div class="file-row" data-path="${esc(f.path)}">${fileIcon(f.type)} <a data-file="${esc(f.path)}" data-name="${esc(f.name)}">${esc(f.name)}</a> <small class="muted">${fmtSize(f.size || 0)}</small>
      <button type="button" class="x sm" data-mact="rmFile" data-path="${esc(f.path)}" title="빼기">×</button></div>`).join('');

  openModal({
    title: x ? '내 과제 제출' : '과제 제출하기',
    wide: true,
    body: `
      <div class="meta muted small">${fmtD(l.date)} · ${lessonTarget(l)}</div>
      <div style="font-weight:800;font-size:16px;margin:2px 0 8px">${esc(l.topic)}</div>
      <div class="box hw" style="margin-top:0"><b>HOMEWORK</b>${esc(l.homework)}</div>
      ${x?.teacher_comment ? `<div class="box fb"><b>FROM ${esc((CFG.TEACHER_EN || '').toUpperCase())}</b>${esc(x.teacher_comment)}</div>` : ''}
      ${x?.status === 'checked' ? '<p class="hint" style="margin-top:8px">선생님이 이미 확인한 과제예요. 다시 제출하면 "확인 대기"로 바뀌어요.</p>' : ''}

      <div class="sec-t">✏️ 글로 답하기</div>
      <label class="field"><textarea name="text" style="min-height:110px" placeholder="여기에 영어 문장이나 답을 적어주세요">${esc(x?.text)}</textarea></label>

      <div class="sec-t">🎙️ 녹음하기 <span class="muted" style="font-weight:500;letter-spacing:0">(최대 ${MAX_REC_SEC / 60}분)</span></div>
      <div class="rec">
        <div class="rec-ctl">
          <button type="button" class="btn btn-accent btn-sm" data-mact="recStart">● 녹음 시작</button>
          <button type="button" class="btn btn-danger btn-sm hidden" data-mact="recStop">■ 녹음 끝내기</button>
          <span class="rec-time hidden"><i></i><b>0:00</b></span>
        </div>
        <div class="rec-out">${x?.audio ? `<div class="rec-saved"><audio controls preload="metadata" data-src="${esc(x.audio.path)}"></audio><button type="button" class="btn btn-ghost btn-sm" data-mact="recDel">녹음 삭제</button></div>` : ''}</div>
      </div>

      <div class="sec-t">📎 파일 첨부 <span class="muted" style="font-weight:500;letter-spacing:0">(사진·문서·음성 파일, 최대 ${MAX_FILES}개, 파일당 ${MAX_FILE_MB}MB)</span></div>
      ${existingFiles ? `<div class="file-rows">${existingFiles}</div>` : ''}
      <label class="file-drop"><input type="file" name="newfiles" multiple accept="image/*,audio/*,video/*,.pdf,.doc,.docx,.hwp,.hwpx,.ppt,.pptx,.xls,.xlsx,.txt">
        <span>파일 선택 (여러 개 가능)</span><em class="muted small" data-newfiles>선택된 파일 없음</em></label>`,
    foot: `${x && x.status !== 'checked' ? '<button type="button" class="btn btn-danger" data-mact="cancelSub">제출 취소</button>' : ''}<span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-close>닫기</button><button class="btn btn-primary">${x ? '다시 제출하기' : '제출하기'}</button>`,
    onOpen: body => {
      const inp = body.querySelector('[name=newfiles]');
      inp.addEventListener('change', () => {
        const fs = [...inp.files];
        body.querySelector('[data-newfiles]').textContent = fs.length ? fs.map(f => `${f.name} (${fmtSize(f.size)})`).join(', ') : '선택된 파일 없음';
      });
    },
    acts: {
      rmFile: b => {
        const p = b.dataset.path, row = b.closest('.file-row');
        if (R.removed.has(p)) { R.removed.delete(p); row.classList.remove('off'); b.textContent = '×'; }
        else { R.removed.add(p); row.classList.add('off'); b.textContent = '↺'; }
      },
      recStart: () => startRec(R),
      recStop: () => stopRec(R),
      recDel: () => {
        if (R.blob) { R.blob = null; } else { R.removeOld = true; }
        $('#modalBody .rec-out').innerHTML = '<p class="muted small">녹음이 삭제돼요. (제출해야 반영)</p>';
      },
      cancelSub: async () => {
        if (!confirm('제출을 취소할까요? 올린 글·파일·녹음이 모두 지워져요.')) return;
        if (await act(async () => { await db.remove('submissions', x.id); await db.removeFiles(subFiles([x])).catch(() => {}); }, '제출을 취소했어요.', ['submissions'])) modal.close();
      },
    },
    onSubmit: async fd => {
      if (R.rec && R.rec.state === 'recording') { toast('녹음을 먼저 끝내주세요.'); return false; }
      const text = (fd.get('text') || '').trim();
      const newFiles = fd.getAll('newfiles').filter(f => f && f.name && f.size > 0);
      const kept = (x?.files || []).filter(f => !R.removed.has(f.path));
      if (kept.length + newFiles.length > MAX_FILES) { toast(`파일은 최대 ${MAX_FILES}개까지 올릴 수 있어요.`); return false; }
      const big = newFiles.find(f => f.size > MAX_FILE_MB * 1048576);
      if (big) { toast(`'${big.name}' 파일이 너무 커요. (파일당 ${MAX_FILE_MB}MB까지)`); return false; }
      const hasAudio = R.blob || (x?.audio && !R.removeOld);
      if (!text && !kept.length && !newFiles.length && !hasAudio) { toast('글, 녹음, 파일 중 하나는 있어야 제출할 수 있어요.'); return false; }
      if (newFiles.length || R.blob) toast('올리는 중이에요… 잠시만요');

      return act(async () => {
        const base = `${sid}/${lid}`, ts = Date.now();
        const files = [...kept];
        for (const [i, f] of newFiles.entries()) {
          const ext = ((f.name.includes('.') ? f.name.split('.').pop() : '') || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
          const path = `${base}/${ts}-${i}.${ext}`;
          await db.upload(path, f, f.type);
          files.push({ name: f.name, path, type: f.type || '', size: f.size });
        }
        let audio = R.removeOld ? null : x?.audio || null;
        if (R.blob) {
          const t = R.blob.type || 'audio/webm';
          const path = `${base}/${ts}-voice.${t.includes('mp4') ? 'm4a' : t.includes('ogg') ? 'ogg' : 'webm'}`;
          await db.upload(path, R.blob, t);
          audio = { path, type: t, size: R.blob.size, duration: R.duration };
        }
        const stale = [
          ...(x?.files || []).filter(f => R.removed.has(f.path)).map(f => f.path),
          ...((R.blob || R.removeOld) && x?.audio ? [x.audio.path] : []),
        ];
        await db.upsert('submissions', {
          lesson_id: lid, student_id: sid, text, files, audio,
          status: 'submitted', submitted_at: new Date().toISOString(), checked_at: null,
        });
        if (stale.length) await db.removeFiles(stale).catch(() => {});
      }, x ? '다시 제출했어요! 👏' : '과제를 제출했어요! 👏', ['submissions']);
    },
  });
  modal._onClose = () => cleanupRec(R);
}

/* 녹음기 */
async function startRec(R) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    toast('이 브라우저는 녹음을 지원하지 않아요. 휴대폰 녹음 앱으로 녹음한 파일을 첨부해 주세요.');
    return;
  }
  try {
    R.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    toast('마이크 사용을 허용해 주세요. (브라우저 주소창 옆 🔒 아이콘에서 설정)');
    return;
  }
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
  const rec = new MediaRecorder(R.stream, mime ? { mimeType: mime } : {});
  const chunks = [];
  const t0 = Date.now();
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    clearInterval(R.timer);
    R.stream?.getTracks().forEach(t => t.stop());
    R.stream = null;
    if (!modal.open) return;
    R.blob = new Blob(chunks, { type: (rec.mimeType || mime || 'audio/webm').split(';')[0] });
    R.duration = Math.max(1, Math.round((Date.now() - t0) / 1000));
    if (R.url) URL.revokeObjectURL(R.url);
    R.url = URL.createObjectURL(R.blob);
    const body = $('#modalBody');
    body.querySelector('[data-mact=recStart]').classList.remove('hidden');
    body.querySelector('[data-mact=recStart]').textContent = '● 다시 녹음';
    body.querySelector('[data-mact=recStop]').classList.add('hidden');
    body.querySelector('.rec-time').classList.add('hidden');
    body.querySelector('.rec-out').innerHTML = `<div class="rec-saved"><audio controls src="${R.url}"></audio><button type="button" class="btn btn-ghost btn-sm" data-mact="recDel">녹음 삭제</button></div><p class="hint">새 녹음 ${fmtDur(R.duration)} · 제출하기를 눌러야 저장돼요</p>`;
  };
  R.rec = rec;
  rec.start(1000);
  const body = $('#modalBody');
  body.querySelector('[data-mact=recStart]').classList.add('hidden');
  body.querySelector('[data-mact=recStop]').classList.remove('hidden');
  const tEl = body.querySelector('.rec-time');
  tEl.classList.remove('hidden');
  tEl.querySelector('b').textContent = '0:00';
  R.timer = setInterval(() => {
    const sec = (Date.now() - t0) / 1000;
    tEl.querySelector('b').textContent = fmtDur(sec);
    if (sec >= MAX_REC_SEC) { stopRec(R); toast(`최대 ${MAX_REC_SEC / 60}분까지 녹음돼요.`); }
  }, 300);
}
function stopRec(R) { if (R.rec && R.rec.state === 'recording') R.rec.stop(); }
function cleanupRec(R) {
  clearInterval(R.timer);
  if (R.rec && R.rec.state === 'recording') R.rec.stop();
  R.stream?.getTracks().forEach(t => t.stop());
  if (R.url) URL.revokeObjectURL(R.url);
}

/* ================================================================== */
/*  이벤트                                                              */
/* ================================================================== */
const ACTIONS = {
  demoLogin: el => db.demoLogin(el.dataset.role),
  demoSwitch: () => { location.hash = ''; db.demoLogin(ME.role === 'teacher' ? 'student' : 'teacher'); },
  demoReset: () => { if (confirm('체험용 샘플 데이터로 초기화할까요? 체험 중 입력한 내용은 지워져요.')) { db.resetDemo(); boot(); toast('초기화했어요.'); } },
  logout: () => { location.hash = ''; VS.entered = false; db.signOut(); },
  authTab: el => { VS.authTab = el.dataset.tab; renderLanding(); },
  enter: () => { bgmPlay(); VS.entered = true; renderLanding(); window.scrollTo(0, 0); },
  goLogin: () => { VS.showLogin = true; renderLanding(); setTimeout(() => $('.login-card input')?.focus(), 50); },
  closeLogin: () => { VS.showLogin = false; renderLanding(); },
  toSplash: () => { VS.entered = false; VS.showLogin = false; renderSplash(); window.scrollTo(0, 0); },
  forgot: async () => {
    const email = $('#authForm [name=email]').value.trim();
    if (!email) { toast('이메일을 먼저 입력하세요.'); return; }
    try { await db.resetPassword(email); toast('비밀번호 재설정 메일을 보냈어요.'); } catch (e) { toast(e.message); }
  },

  newStudent: () => studentForm(),
  showStudent: el => showStudent(Number(el.dataset.id)),
  stuFilter: el => { VS.stuFilter = el.dataset.f; render(); },

  newClass: el => {
    const type = el.dataset.type === 'private' ? 'private' : 'group';
    const day = el.dataset.day ? Number(el.dataset.day) : 1;
    classForm({ type, day_of_week: day, start_time: '19:00', end_time: '20:00', color: type === 'private' ? 'rose' : 'sky', level: 'Beginner' });
  },
  classType: el => { VS.classType = el.dataset.f; render(); },
  editClass: el => classForm(cls(Number(el.dataset.id))),

  goAtt: el => { VS.attDate = el.dataset.date; location.hash = 'attendance'; },
  attMove: el => { const n = Number(el.dataset.n); VS.attDate = n ? addDays(VS.attDate, n) : today(); render(); },
  attSet: el => {
    const student_id = Number(el.dataset.sid), class_id = Number(el.dataset.cid), status = el.dataset.st, date = VS.attDate;
    const rec = D.attendance.find(a => a.student_id === student_id && a.class_id === class_id && a.date === date);
    if (rec && rec.status === status) return act(() => db.remove('attendance', rec.id), null, ['attendance']);
    return act(() => db.upsert('attendance', { student_id, class_id, date, status }), null, ['attendance']);
  },
  attAll: el => {
    const class_id = Number(el.dataset.cid), date = VS.attDate;
    const rows = membersOf(class_id)
      .filter(s => !D.attendance.find(a => a.student_id === s.id && a.class_id === class_id && a.date === date))
      .map(s => ({ student_id: s.id, class_id, date, status: 'present' }));
    if (!rows.length) { toast('이미 모두 체크되어 있어요.'); return; }
    return act(() => db.upsert('attendance', rows), `${rows.length}명 출석 처리했어요.`, ['attendance']);
  },

  payMove: el => { const n = Number(el.dataset.n); VS.payMonth = n ? addMonth(VS.payMonth, n) : thisMonth(); render(); },
  quickPay: el => {
    const sid = Number(el.dataset.sid), month = el.dataset.month, s = stu(sid);
    const p = D.payments.find(p => p.student_id === sid && p.month === month);
    return act(() => db.upsert('payments', { student_id: sid, month, amount: p?.amount ?? s.monthly_fee ?? 0, paid: true, paid_date: today(), method: p?.method || '계좌이체', memo: p?.memo || '' }),
      `${s.name} 님 납부 처리했어요.`, ['payments']);
  },
  unPay: el => {
    const sid = Number(el.dataset.sid), month = el.dataset.month;
    if (!confirm('납부 완료를 취소할까요?')) return;
    return act(() => db.upsert('payments', { student_id: sid, month, paid: false, paid_date: null }), '미납으로 바꿨어요.', ['payments']);
  },
  editPay: el => payForm(Number(el.dataset.sid), el.dataset.month),
  remind: el => {
    const s = stu(Number(el.dataset.sid));
    copy(`[${CFG.ACADEMY}]\n${s.name} 님, 안녕하세요 :)\n${monthLabel(VS.payMonth)} 수강료 ${won(el.dataset.amount)} 안내드립니다.\n편하실 때 납부 부탁드려요. 감사합니다!\n- ${CFG.TEACHER_EN} (${CFG.TEACHER_KO})`);
  },

  newLesson: () => lessonForm(),
  hwFilter: el => { VS.hwFilter = el.dataset.f; render(); },
  apply: () => { bgmStop(); applyForm(); },
  bgm: el => { BGM.off = !BGM.off; try { localStorage.setItem('amy_bgm_off', BGM.off ? '1' : '0'); } catch {} BGM.off ? bgmStop() : bgmPlay(); el.textContent = BGM.off ? '🔇' : '🔈'; },
  showApp: el => showApp(Number(el.dataset.id)),
  goApps: () => { VS.stuFilter = 'apps'; if (location.hash === '#students') render(); else location.hash = 'students'; },
  copyApplyLink: () => copy(`[${CFG.ACADEMY}] 성인 영어회화 수강 신청
아래 링크에서 1분이면 신청할 수 있어요 :)
${location.origin + location.pathname}#apply`),
  reviewSub: el => reviewSub(Number(el.dataset.lid), Number(el.dataset.sid)),
  submitHw: el => submitForm(Number(el.dataset.id)),
  remindHw: el => {
    const s = stu(Number(el.dataset.sid)), l = D.lessons.find(l => l.id === Number(el.dataset.lid));
    copy(`[${CFG.ACADEMY}]\n${s.name} 님, ${fmtD(l.date)} 수업(${l.topic}) 숙제가 아직 제출 전이에요 :)\n홈페이지 '과제' 메뉴에서 글·파일·녹음으로 편하게 제출해 주세요!\n${location.origin + location.pathname}#homework\n- ${CFG.TEACHER_EN}`);
  },
  editLesson: el => lessonForm(D.lessons.find(l => l.id === Number(el.dataset.id))),

  flip: el => el.classList.toggle('flip'),
  shuffle: () => {
    const n = myLessons().flatMap(l => parseExpr(l.expressions)).length;
    const o = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
    VS.cardOrder = o; render();
  },
};

const INPUTS = {
  attDate: el => { if (el.value) { VS.attDate = el.value; render(); } },
  lessonFilter: el => { VS.lessonFilter = el.value; render(); },
  stuSearch: el => {
    const q = el.value.trim().toLowerCase();
    app.querySelectorAll('tr[data-search]').forEach(tr => tr.classList.toggle('hidden', !!q && !tr.dataset.search.includes(q)));
  },
};

app.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || !app.contains(el)) return;
  e.preventDefault();
  ACTIONS[el.dataset.act]?.(el, e);
});
app.addEventListener('input', e => { const el = e.target.closest('[data-input]'); if (el && el.dataset.input === 'stuSearch') INPUTS.stuSearch(el); });
app.addEventListener('change', e => { const el = e.target.closest('[data-input]'); if (el && el.dataset.input !== 'stuSearch') INPUTS[el.dataset.input]?.(el); });
