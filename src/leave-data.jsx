// ─── leave-data.jsx ──────────────────────────────────────────────────────────
// 연차 탭 전용 데이터 및 상수
//
// 변경 요약 (이전 대비):
//   - PEOPLE_LEAVE 제거 → AppData.MEMBERS 공유 (중복 제거)
//   - SEED_LEAVES.date(단일) → startDate + endDate (범위)
//   - SEED_LEAVES → LEAVE_REQUESTS (이름 명확화)
//   - QUOTA(하드코딩) → LEAVE_ALLOCATIONS (사원×연도별 할당 테이블)
//   - usedDays 저장 제거 → calcStats에서 LEAVE_REQUESTS 집계
//   - remainingDays 저장 제거 → 파생값으로 계산
//   - sick·public 유형을 LEAVE_TYPES에 추가 (이전엔 reason에만 있었음)
// ─────────────────────────────────────────────────────────────────────────────

const { TODAY, isoDay, addDays } = window.AppData;

// ══════════════════════════════════════════════════════════════════════════════
// 상수 & 메타
// ══════════════════════════════════════════════════════════════════════════════

/**
 * 연차 유형 (leave_requests.type enum)
 *   - sick/public은 연차 차감 없음 (deductsLeave: false)
 *   - restricted: 관리자가 canHalfQuarter 플래그를 설정한 사원만 신청 가능
 */
const LEAVE_TYPES = [
  { id:'annual',  label:'연차',    days:1,    deductsLeave:true,  restricted:false,
    color:'#F5A623', bg:'#FFF4E0', fg:'#8A5A0F' },
  { id:'am_half', label:'오전반차', days:0.5,  deductsLeave:true,  restricted:false,
    color:'#3B82F6', bg:'#E8F0FE', fg:'#1E40AF' },
  { id:'pm_half', label:'오후반차', days:0.5,  deductsLeave:true,  restricted:false,
    color:'#8B5CF6', bg:'#EDE9FE', fg:'#5B21B6' },
  { id:'quarter', label:'반반차',  days:0.25, deductsLeave:true,  restricted:true,
    color:'#EC4899', bg:'#FCE7F3', fg:'#9D174D' },
  { id:'sick',    label:'병가',    days:1,    deductsLeave:false, restricted:false,
    color:'#EF4444', bg:'#FEE2E2', fg:'#991B1B' },
  { id:'public',  label:'공가',    days:1,    deductsLeave:false, restricted:false,
    color:'#3B82F6', bg:'#E0F2FE', fg:'#075985' },
];

/**
 * 연차 사유 (leave_requests.reason enum)
 *   - 병가·공가는 LEAVE_TYPES에서 선택하는 것이므로 여기엔 없음
 *   - birthday·childcare: 관리자가 개인별 활성화 (ADM 요구사항)
 *   - attachRequired: 경조사만 첨부 필요 (병가·공가는 타입 레벨에서 처리)
 */
const LEAVE_REASONS = [
  { id:'personal',  label:'개인사유',  attachRequired:false, adminOnly:false },
  { id:'ceremony',  label:'경조사',    attachRequired:true,  adminOnly:false },
  { id:'birthday',  label:'생일',      attachRequired:false, adminOnly:true  },
  { id:'childcare', label:'자녀돌봄',  attachRequired:false, adminOnly:true  },
];

// 첨부파일이 필요한 경우:
//   1. reason 기준: ceremony
//   2. type 기준: sick, public (타입 선택만으로 자동 처리)
const ATTACH_REQUIRED_REASONS = ['ceremony'];
const ATTACH_REQUIRED_TYPES   = ['sick', 'public'];

// ══════════════════════════════════════════════════════════════════════════════
// LEAVE_ALLOCATIONS (연도별 연차 할당)
//   이전 QUOTA 하드코딩 → 사원×연도 단위 테이블
//   요구사항: LVE-002, LVE-006, ADM-002
//
//   legalDays:     법정 연차 (1년 미만: 월 1일 발생 → 관리자 입력, 1년 이상: 15일)
//   carriedOverDays: 전년도 이월 연차
//   extraDays:     추가 연차 (경조사·생일 특별연차, ADM-002)
//
//   usedDays / remainingDays: leave_requests 에서 집계 (저장 안 함)
// ══════════════════════════════════════════════════════════════════════════════
const LEAVE_ALLOCATIONS = [
  { id:'la1', memberId:'u1', year:2026, legalDays:15, carriedOverDays:3, extraDays:1 },
  { id:'la2', memberId:'u2', year:2026, legalDays:15, carriedOverDays:0, extraDays:0 },
  { id:'la3', memberId:'u3', year:2026, legalDays:15, carriedOverDays:2, extraDays:0 },
  { id:'la4', memberId:'u4', year:2026, legalDays:15, carriedOverDays:0, extraDays:0 },
  { id:'la5', memberId:'u5', year:2026, legalDays:15, carriedOverDays:1, extraDays:0 },
  { id:'la6', memberId:'u6', year:2026, legalDays:15, carriedOverDays:0, extraDays:0 },
  { id:'la7', memberId:'u7', year:2026, legalDays:15, carriedOverDays:5, extraDays:2 },
];

// ══════════════════════════════════════════════════════════════════════════════
// LEAVE_REQUESTS (연차 신청)
//   이전 SEED_LEAVES.date → startDate + endDate (범위, 요구사항 LVE-003)
//   하루짜리는 startDate === endDate
//   days: 실제 차감 일수 (반차=0.5, 반반차=0.25)
//   attachmentUrl: 병가·공가 첨부파일 (LVE-009)
// ══════════════════════════════════════════════════════════════════════════════
const LEAVE_REQUESTS = [
  // ── u1 전윤하 ──────────────────────────────────────────────────────────
  { id:'l1',  memberId:'u1', startDate:'2026-01-08', endDate:'2026-01-08',
    type:'annual',  days:1,   reason:'personal', memo:'',     status:'CONFIRMED', attachmentUrl:null },
  { id:'l2',  memberId:'u1', startDate:'2026-02-14', endDate:'2026-02-14',
    type:'am_half', days:0.5, reason:'personal', memo:'병원', status:'CONFIRMED', attachmentUrl:null },
  { id:'l3',  memberId:'u1', startDate:'2026-03-03', endDate:'2026-03-03',
    type:'annual',  days:1,   reason:'ceremony', memo:'',     status:'CONFIRMED', attachmentUrl:null },
  { id:'l4',  memberId:'u1', startDate:'2026-03-20', endDate:'2026-03-20',
    type:'pm_half', days:0.5, reason:'personal', memo:'',     status:'CONFIRMED', attachmentUrl:null },
  { id:'l5',  memberId:'u1', startDate:'2026-04-10', endDate:'2026-04-10',
    type:'annual',  days:1,   reason:'personal', memo:'',     status:'CONFIRMED', attachmentUrl:null },
  { id:'l6',  memberId:'u1', startDate:'2026-04-22', endDate:'2026-04-22',
    type:'am_half', days:0.5, reason:'personal', memo:'',     status:'CONFIRMED', attachmentUrl:null },
  { id:'l7',  memberId:'u1', startDate:'2026-05-06', endDate:'2026-05-06',
    type:'annual',  days:1,   reason:'promote',  memo:'',     status:'CONFIRMED', attachmentUrl:null },
  { id:'l8',  memberId:'u1', startDate:'2026-05-20', endDate:'2026-05-20',
    type:'annual',  days:1,   reason:'personal', memo:'',     status:'UNCONFIRMED', attachmentUrl:null },
  { id:'l9',  memberId:'u1', startDate:'2026-05-28', endDate:'2026-05-28',
    type:'am_half', days:0.5, reason:'personal', memo:'',     status:'UNCONFIRMED', attachmentUrl:null },

  // ── u2 김민준 ──────────────────────────────────────────────────────────
  { id:'l10', memberId:'u2', startDate:'2026-05-07', endDate:'2026-05-07',
    type:'annual',  days:1,   reason:'personal', memo:'',     status:'CONFIRMED', attachmentUrl:null },
  { id:'l11', memberId:'u2', startDate:'2026-05-13', endDate:'2026-05-13',
    type:'am_half', days:0.5, reason:'ceremony', memo:'',     status:'CONFIRMED', attachmentUrl:null },

  // ── u3 이서연 (오늘 오후반차 → 오늘 leave_requests에 존재) ──────────
  { id:'l12', memberId:'u3', startDate:'2026-05-14', endDate:'2026-05-14',
    type:'pm_half', days:0.5, reason:'personal', memo:'',     status:'UNCONFIRMED', attachmentUrl:null },

  // ── u4 박지호 (오늘 연차) ─────────────────────────────────────────────
  { id:'l13', memberId:'u4', startDate:'2026-05-14', endDate:'2026-05-14',
    type:'annual',  days:1,   reason:'personal', memo:'',     status:'CONFIRMED', attachmentUrl:null },

  // ── u5 최유진 ──────────────────────────────────────────────────────────
  { id:'l14', memberId:'u5', startDate:'2026-05-19', endDate:'2026-05-19',
    type:'annual',  days:1,   reason:'personal', memo:'',     status:'UNCONFIRMED', attachmentUrl:null },

  // ── u6 한도윤 (오늘 반반차) ───────────────────────────────────────────
  { id:'l15', memberId:'u6', startDate:'2026-05-14', endDate:'2026-05-14',
    type:'quarter', days:0.25, reason:'childcare', memo:'',   status:'UNCONFIRMED', attachmentUrl:null },

  // ── u7 정하린 ──────────────────────────────────────────────────────────
  { id:'l16', memberId:'u7', startDate:'2026-05-15', endDate:'2026-05-16',
    type:'annual',  days:2,   reason:'ceremony', memo:'',     status:'CONFIRMED', attachmentUrl:null },

  // ── u9 윤서아 (병가 — 차감 없음) ─────────────────────────────────────
  { id:'l17', memberId:'u9', startDate:'2026-05-12', endDate:'2026-05-15',
    type:'sick',    days:0,   reason:'sick',     memo:'',     status:'CONFIRMED',
    attachmentUrl:'진단서_윤서아_20260512.pdf' },
];

// ══════════════════════════════════════════════════════════════════════════════
// 헬퍼 함수
// ══════════════════════════════════════════════════════════════════════════════

/** leave_requests.type id → LEAVE_TYPES 객체 */
const lt = id => LEAVE_TYPES.find(t => t.id === id) ?? LEAVE_TYPES[0];

/** leave_requests.reason id → LEAVE_REASONS 객체 */
const lr = id => LEAVE_REASONS.find(r => r.id === id) ?? { label: id };

/**
 * 특정 날짜(isoDay 문자열)에 연차 중인 memberId 목록을 반환.
 * 이전 PEOPLE.status 인라인 값을 대체하는 핵심 함수.
 * 컴포넌트에서 "오늘 부재중 사원" 표시에 사용.
 */
function getAbsentMemberIds(dateStr) {
  return LEAVE_REQUESTS
    .filter(l =>
      l.status === 'CONFIRMED' &&
      l.startDate <= dateStr &&
      l.endDate   >= dateStr
    )
    .map(l => l.memberId);
}

/**
 * 특정 날짜의 특정 사원 연차 신청 반환 (없으면 null).
 * 참석자 추가 시 연차자 경고(ATT-005)에 사용.
 */
function getLeaveOn(memberId, dateStr) {
  return LEAVE_REQUESTS.find(l =>
    l.memberId  === memberId &&
    l.startDate <= dateStr  &&
    l.endDate   >= dateStr  &&
    l.status    === 'CONFIRMED'
  ) ?? null;
}

/**
 * 특정 사원의 연차 통계 계산.
 *   - usedDays: LEAVE_REQUESTS에서 집계 (파생값, DB 저장 안 함)
 *   - remainingDays: allotted + extra - used
 * 요구사항: LVE-006, DSH-003
 */
function calcStats(memberId, year) {
  const alloc = LEAVE_ALLOCATIONS.find(a => a.memberId === memberId && a.year === year);
  if (!alloc) return { legalDays:0, allotted:0, extraDays:0, used:0, remaining:0 };

  const allotted = alloc.legalDays + alloc.carriedOverDays;

  // 해당 연도에 차감된 연차만 합산 (sick/public은 deductsLeave:false이므로 제외)
  const used = LEAVE_REQUESTS
    .filter(l =>
      l.memberId === memberId &&
      l.startDate.startsWith(String(year)) &&
      l.status === 'CONFIRMED' &&
      lt(l.type).deductsLeave
    )
    .reduce((sum, l) => sum + l.days, 0);

  const remaining = allotted + alloc.extraDays - used;
  return {
    legalDays:  alloc.legalDays,
    allotted,
    extraDays:  alloc.extraDays,
    used,
    remaining,
  };
}

/**
 * 연차 유형에 따른 기본 시간 자동 입력 (요구사항 LVE-003).
 * 오전반차: 평일 14:00~18:00, 금요일 13:30~17:30.
 * 오후반차: 09:00~13:00.
 */
function getDefaultTime(typeId, dateObj) {
  const isFri = dateObj ? dateObj.getDay() === 5 : false;
  switch (typeId) {
    case 'annual':  return { start:'09:00', end:'18:00', allDay:true  };
    case 'am_half': return isFri
      ? { start:'13:30', end:'17:30', allDay:false }
      : { start:'14:00', end:'18:00', allDay:false };
    case 'pm_half': return { start:'09:00', end:'13:00', allDay:false };
    case 'quarter': return { start:'09:00', end:'11:00', allDay:false };
    default:        return { start:'09:00', end:'18:00', allDay:true  };
  }
}

function makeTimeOptions() {
  const opts = [];
  for (let h = 8; h <= 19; h++)
    for (let m = 0; m < 60; m += 30)
      opts.push(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`);
  opts.push('20:00');
  return opts;
}
const TIME_OPTIONS = makeTimeOptions();

// ── 하위 호환: 이전 QUOTA 형태 (컴포넌트 마이그레이션 전까지 유지) ──────────
const QUOTA = (() => {
  const alloc = LEAVE_ALLOCATIONS.find(a => a.memberId === 'u1' && a.year === 2026);
  return alloc
    ? { legal: alloc.legalDays, carryover: alloc.carriedOverDays, extra: alloc.extraDays }
    : { legal: 15, carryover: 0, extra: 0 };
})();

// ── 하위 호환: ICON_MAP (leave.jsx가 ICON_MAP[reason.icon]으로 참조) ─────────
// CommonUI.Icon 에 실제 컴포넌트가 있으므로 그대로 매핑.
const ICON_MAP = {
  User:  window.CommonUI.Icon.User,
  Heart: window.CommonUI.Icon.Heart,
  Smile: window.CommonUI.Icon.Smile,
  Baby:  window.CommonUI.Icon.Baby,
  Zap:   window.CommonUI.Icon.Zap,
};

// ── 하위 호환: PEOPLE_LEAVE (컴포넌트에서 아직 참조 중인 경우) ───────────────
// AppData.MEMBERS를 직접 써야 하지만 마이그레이션 전까지 유지.
const PEOPLE_LEAVE = window.AppData.MEMBERS.map(m => ({
  id:    m.id,
  name:  m.name,
  team:  window.AppData.getTeam(m.teamId)?.name ?? '',
  initial: m.initial,
  color:   m.color,
}));

// ── 하위 호환: SEED_LEAVES (기존 컴포넌트가 참조하는 경우) ──────────────────
const SEED_LEAVES = LEAVE_REQUESTS.map(l => ({
  ...l,
  userId: l.memberId,     // 이전 필드명
  date:   l.startDate,    // 이전 단일 날짜 필드
}));

// ══════════════════════════════════════════════════════════════════════════════
// export
// ══════════════════════════════════════════════════════════════════════════════
window.LeaveData = {
  // 상수
  LEAVE_TYPES,
  LEAVE_REASONS,
  ATTACH_REQUIRED_REASONS,
  ATTACH_REQUIRED_TYPES,
  TIME_OPTIONS,
  ICON_MAP,

  // 엔티티 시드
  LEAVE_ALLOCATIONS,
  LEAVE_REQUESTS,

  // 헬퍼
  lt, lr,
  getAbsentMemberIds,
  getLeaveOn,
  calcStats,
  getDefaultTime,

  // 하위 호환
  QUOTA,
  PEOPLE_LEAVE,
  SEED_LEAVES,
  ATTACH_REASONS: ATTACH_REQUIRED_TYPES, // 이전엔 reason 기준이었으나 타입 기준으로 변경
  personLeave: id => PEOPLE_LEAVE.find(p => p.id === id) ?? { name:'알 수 없음', initial:'?', color:'#9CA3AF', team:'' },
};
