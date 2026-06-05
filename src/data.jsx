// ─── data.jsx ────────────────────────────────────────────────────────────────
// 스키마 기준:
//   teams / members / resources / resource_blocks /
//   repeat_groups / reservations / reservation_attendees /
//   external_visitors / favorite_members
//
// 변경 요약 (이전 대비):
//   - PEOPLE.team(문자열) → TEAMS 엔티티 분리, members.teamId(FK)
//   - PEOPLE.status(연차상태) 제거 → leave_requests 에서 파생
//   - PEOPLE.me 플래그 제거 → SESSION_USER_ID 상수로 분리
//   - ROOMS → RESOURCES (자원 추상화, ADM-002/NFR-003)
//   - blockedDates 배열 → RESOURCE_BLOCKS 별도 테이블
//   - reservations.attendees(배열) → RESERVATION_ATTENDEES junction
//   - reservations.external(boolean) 제거 → attendeeType 으로 구분
//   - FAVORITE_GROUPS 제거 → FAVORITE_MEMBERS (별 토글, ATT-004)
//   - DEFAULT_FAVORITE_IDS → FAVORITE_MEMBERS 시드로 통합
// ─────────────────────────────────────────────────────────────────────────────

// ── 날짜/시간 헬퍼 (변경 없음) ───────────────────────────────────────────────
const TODAY = new Date(2026, 4, 14); // 2026-05-14 (목)

function startOfWeek(d) {
  const date = new Date(d);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  date.setHours(0, 0, 0, 0);
  return date;
}
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function fmtKDate(d) { return `${d.getFullYear()}년 ${d.getMonth()+1}월 ${d.getDate()}일`; }
function fmtMD(d) { return `${d.getMonth()+1}.${String(d.getDate()).padStart(2,'0')}`; }
function sameDay(a, b) {
  return a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
}
function isoDay(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function weekOfMonth(d) {
  const target = startOfWeek(d);
  const refMonth = target.getMonth() === d.getMonth() ? target : d;
  const firstOfMonth = new Date(refMonth.getFullYear(), refMonth.getMonth(), 1);
  const firstMonday = new Date(firstOfMonth);
  const dow = firstOfMonth.getDay();
  const offset = dow === 0 ? 1 : dow === 1 ? 0 : 8 - dow;
  firstMonday.setDate(firstOfMonth.getDate() + offset);
  firstMonday.setHours(0, 0, 0, 0);
  const diff = Math.round((target - firstMonday) / (7 * 24 * 3600 * 1000));
  return Math.max(1, diff + 1);
}
const KWEEK = ['첫째주','둘째주','셋째주','넷째주','다섯째주','여섯째주'];
const DAYS_KO = ['월','화','수','목','금','토','일'];

// ── 타임그리드 상수 (변경 없음) ──────────────────────────────────────────────
const DAY_START_MIN = 9 * 60;
const DAY_END_MIN   = 19 * 60;
const SLOT_MIN = 30;
const SLOTS  = (DAY_END_MIN - DAY_START_MIN) / SLOT_MIN; // 20
const SLOT_H = 28; // px per 30-min row

function minutesToLabel(m) {
  return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
}
function timeRangeLabel(s, e) { return `${minutesToLabel(s)} – ${minutesToLabel(e)}`; }
function ampmLabel(s, e) {
  const fmt = m => {
    const h = Math.floor(m/60), mm = m%60;
    const ampm = h < 12 ? '오전' : '오후';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${ampm} ${h12}:${String(mm).padStart(2,'0')}`;
  };
  return `${fmt(s)} – ${fmt(e)}`;
}

// ── 세션 사용자 (me 플래그 대체) ─────────────────────────────────────────────
// 실제 구현 시 JWT에서 추출. 시드에서는 상수로 고정.
const SESSION_USER_ID = 'u1';

// ══════════════════════════════════════════════════════════════════════════════
// 1. TEAMS
// ══════════════════════════════════════════════════════════════════════════════
const TEAMS = [
  { id: 't1', name: '사업기획실' },
  { id: 't2', name: '프로덕트디자인팀' },
  { id: 't3', name: '개발실' },
  { id: 't4', name: '경영지원실' },
];

// ══════════════════════════════════════════════════════════════════════════════
// 2. MEMBERS
//   - status(연차) 제거: 당일 연차 여부는 leave_requests에서 계산
//   - me 제거: SESSION_USER_ID 비교로 처리
//   - absenceStatus: 자리비움 수동 설정 (PPL-003), 연차와 별개
// ══════════════════════════════════════════════════════════════════════════════
const MEMBERS = [
  { id:'u1',  teamId:'t1', name:'전윤하', email:'younha@company.com',   phone:'010-1234-5678',
    initial:'전', color:'#F5A623',
    role:'MEMBER', employmentStatus:'ACTIVE',
    joinedAt:'2022-03-02', resignedAt:null,
    canHalfQuarter:false, absenceStatus:null },

  { id:'u2',  teamId:'t2', name:'김민준', email:'minjun@company.com',   phone:null,
    initial:'김', color:'#3B82F6',
    role:'MEMBER', employmentStatus:'ACTIVE',
    joinedAt:'2023-07-10', resignedAt:null,
    canHalfQuarter:false, absenceStatus:null },

  { id:'u3',  teamId:'t1', name:'이서연', email:'seoyeon@company.com',  phone:null,
    initial:'이', color:'#10B981',
    role:'MEMBER', employmentStatus:'ACTIVE',
    joinedAt:'2021-01-04', resignedAt:null,
    canHalfQuarter:false, absenceStatus:null },

  { id:'u4',  teamId:'t3', name:'박지호', email:'jiho@company.com',     phone:null,
    initial:'박', color:'#8B5CF6',
    role:'MEMBER', employmentStatus:'ACTIVE',
    joinedAt:'2022-11-14', resignedAt:null,
    canHalfQuarter:false, absenceStatus:null },

  { id:'u5',  teamId:'t2', name:'최유진', email:'yujin@company.com',    phone:null,
    initial:'최', color:'#EC4899',
    role:'MEMBER', employmentStatus:'ACTIVE',
    joinedAt:'2023-03-06', resignedAt:null,
    canHalfQuarter:false, absenceStatus:null },

  { id:'u6',  teamId:'t3', name:'한도윤', email:'doyun@company.com',    phone:null,
    initial:'한', color:'#F97316',
    role:'MEMBER', employmentStatus:'ACTIVE',
    joinedAt:'2024-02-19', resignedAt:null,
    canHalfQuarter:true,  absenceStatus:null }, // 7세 이하 자녀 있음

  { id:'u7',  teamId:'t4', name:'정하린', email:'harin@company.com',    phone:null,
    initial:'정', color:'#06B6D4',
    role:'ADMIN',  employmentStatus:'ACTIVE',
    joinedAt:'2020-08-31', resignedAt:null,
    canHalfQuarter:false, absenceStatus:null },

  { id:'u8',  teamId:'t1', name:'조태경', email:'taekyung@company.com', phone:null,
    initial:'조', color:'#6366F1',
    role:'MEMBER', employmentStatus:'ACTIVE',
    joinedAt:'2021-06-07', resignedAt:null,
    canHalfQuarter:false, absenceStatus:null },

  { id:'u9',  teamId:'t3', name:'윤서아', email:'seoa@company.com',     phone:null,
    initial:'윤', color:'#EF4444',
    role:'MEMBER', employmentStatus:'ACTIVE',
    joinedAt:'2023-10-23', resignedAt:null,
    canHalfQuarter:false, absenceStatus:null },

  { id:'u10', teamId:'t2', name:'장민서', email:'minseo@company.com',   phone:null,
    initial:'장', color:'#22C55E',
    role:'MEMBER', employmentStatus:'ACTIVE',
    joinedAt:'2024-05-13', resignedAt:null,
    canHalfQuarter:false, absenceStatus:null },
];

// ── 연차 상태 색상 토큰 (leave_requests.type 기준, 컴포넌트에서 참조) ─────────
const LEAVE_STATUS_COLORS = {
  annual:   { label:'연차',    bg:'#FEF3C7', fg:'#92400E' },
  am_half:  { label:'오전반차', bg:'#FEF3C7', fg:'#92400E' },
  pm_half:  { label:'오후반차', bg:'#FEF3C7', fg:'#92400E' },
  quarter:  { label:'반반차',  bg:'#FEF3C7', fg:'#92400E' },
  sick:     { label:'병가',    bg:'#FEE2E2', fg:'#991B1B' },
  public:   { label:'공가',    bg:'#E0F2FE', fg:'#075985' },
};

// ══════════════════════════════════════════════════════════════════════════════
// 3. RESOURCES (자원 추상화 — 회의실·차량·장비 등)
//   요구사항: ADM-002, NFR-003
//   customFields: JSONB — 자원 유형별 예약 시 추가 입력 항목 (ADM-003)
// ══════════════════════════════════════════════════════════════════════════════
const RESOURCES = [
  { id:'res1', name:'A 회의실', type:'ROOM',
    capacity:8, floor:'4F 출입구 앞',
    operatingHours:{ start:'08:30', end:'20:00' }, slotMinutes:30,
    active:true,
    customFields:{ amenities:['모니터'] } },

  { id:'res2', name:'B 회의실', type:'ROOM',
    capacity:10, floor:'4F 대표실 옆',
    operatingHours:{ start:'08:30', end:'20:00' }, slotMinutes:30,
    active:true,
    customFields:{ amenities:['화이트보드'] } },
];

// ── 하위 호환: 기존 ROOMS 참조 컴포넌트를 위한 뷰 ─────────────────────────
// 리소스 타입이 ROOM인 것만 추출. 컴포넌트 리팩터링 완료 후 제거 예정.
const ROOMS = RESOURCES
  .filter(r => r.type === 'ROOM' && r.active)
  .map(r => ({
    id:       r.id === 'res1' ? 'A' : r.id === 'res2' ? 'B' : r.id,
    name:     r.name,
    capacity: r.capacity,
    floor:    r.floor,
    amenities:r.customFields?.amenities ?? [],
  }));

// ══════════════════════════════════════════════════════════════════════════════
// 4. RESOURCE_BLOCKS (자원 운영 불가 일정)
//   이전: RESOURCES_SEED[n].blockedDates 배열 → 별도 테이블로 분리
//   요구사항: RES-005, ADM-004
// ══════════════════════════════════════════════════════════════════════════════
const RESOURCE_BLOCKS = [
  { id:'rb1', resourceId:'res1', fromDate:'2026-06-02', toDate:'2026-06-02', reason:'A 회의실 전기 점검' },
];

// ══════════════════════════════════════════════════════════════════════════════
// 5. EXTERNAL_VISITORS (외부인)
//   요구사항: ATT-006~007, EXT-010~012
// ══════════════════════════════════════════════════════════════════════════════
const EXTERNAL_VISITORS = [
  { id:'ext1', name:'박준혁', email:'junhyuk@partner.com',  phone:null,  createdByMemberId:'u8' },
  { id:'ext2', name:'이다은', email:null,                   phone:null,  createdByMemberId:'u8' },
];

// ══════════════════════════════════════════════════════════════════════════════
// 6. REPEAT_GROUPS (반복 예약 그룹)
//   요구사항: RES-008 — 반복 예약 종료일, 노쇼 3회 취소 트리거
// ══════════════════════════════════════════════════════════════════════════════
const REPEAT_GROUPS = [
  { id:'rg1', pattern:'WEEKLY', endDate:'2026-08-29', noShowCount:0 },
  { id:'rg2', pattern:'WEEKLY', endDate:'2026-08-28', noShowCount:2 }, // 노쇼 주의
];

// ══════════════════════════════════════════════════════════════════════════════
// 7. RESERVATIONS
//   변경:
//     - room:'A'/'B' → resourceId:'res1'/'res2'
//     - attendees:[] 배열 제거 → RESERVATION_ATTENDEES junction
//     - external:boolean 제거 → attendeeType 으로 구분
//     - me:boolean 제거 → SESSION_USER_ID 비교
//     - status 추가: 'UPCOMING'|'IN_PROGRESS'|'COMPLETED'|'NO_SHOW'|'CANCELLED'
// ══════════════════════════════════════════════════════════════════════════════
function makeSeed() {
  const ws = startOfWeek(TODAY);
  const d  = n => isoDay(addDays(ws, n));

  return [
    // ── 월요일 ────────────────────────────────────────────────────────────
    { id:'r1',  day:d(0), resourceId:'res1', start:9*60+30, end:10*60+30,
      title:'주간 OKR 점검',        organizerId:'u3', category:'정기',
      status:'COMPLETED', repeatGroupId:'rg1',
      desc:'사업기획실 주간 OKR 진척도 점검' },

    { id:'r2',  day:d(0), resourceId:'res2', start:11*60, end:12*60,
      title:'온보딩 1:1',            organizerId:'u5', category:'1:1',
      status:'COMPLETED', repeatGroupId:null, desc:null },

    // ── 화요일 ────────────────────────────────────────────────────────────
    { id:'r3',  day:d(1), resourceId:'res1', start:13*60, end:14*60+30,
      title:'파트너사 미팅',         organizerId:'u8', category:'외부',
      status:'COMPLETED', repeatGroupId:null,
      desc:'B사 PoC 킥오프, 외부 참석자 2인' },

    { id:'r4',  day:d(1), resourceId:'res2', start:15*60, end:16*60,
      title:'스프린트 회고',         organizerId:'u4', category:'정기',
      status:'COMPLETED', repeatGroupId:'rg2', desc:null },

    // ── 수요일 ────────────────────────────────────────────────────────────
    { id:'r5',  day:d(2), resourceId:'res1', start:10*60, end:11*60,
      title:'경영지원실 정기 보고',   organizerId:'u7', category:'정기',
      status:'COMPLETED', repeatGroupId:null, desc:null },

    { id:'r6',  day:d(2), resourceId:'res2', start:14*60, end:15*60+30,
      title:'디자인 시스템 워크샵',  organizerId:'u5', category:'워크샵',
      status:'COMPLETED', repeatGroupId:null, desc:null },

    // ── 목요일 (오늘) ─────────────────────────────────────────────────────
    { id:'r7',  day:d(3), resourceId:'res1', start:10*60, end:11*60,
      title:'사업기획실 주간 보고',  organizerId:'u1', category:'정기',
      status:'COMPLETED', repeatGroupId:'rg1',
      desc:'금주 진척도 공유 및 다음 주 우선순위' },

    { id:'r8',  day:d(3), resourceId:'res2', start:14*60, end:15*60+30,
      title:'디자인 리뷰',           organizerId:'u2', category:'리뷰',
      status:'IN_PROGRESS', repeatGroupId:null,
      desc:'5월 2주차 디자인 산출물 리뷰' },

    { id:'r9',  day:d(3), resourceId:'res1', start:16*60, end:17*60,
      title:'채용 인터뷰 — 프로덕트 PM', organizerId:'u8', category:'채용',
      status:'UPCOMING', repeatGroupId:null, desc:null },

    // ── 금요일 ────────────────────────────────────────────────────────────
    { id:'r10', day:d(4), resourceId:'res1', start:9*60,  end:10*60,
      title:'전사 위클리',           organizerId:'u7', category:'전사',
      status:'UPCOMING', repeatGroupId:'rg1', desc:null },

    { id:'r11', day:d(4), resourceId:'res2', start:11*60, end:12*60,
      title:'기획-디자인 싱크',      organizerId:'u1', category:'1:1',
      status:'UPCOMING', repeatGroupId:null, desc:null },

    { id:'r12', day:d(4), resourceId:'res1', start:15*60+30, end:17*60,
      title:'PoC 기술 검토',         organizerId:'u4', category:'리뷰',
      status:'UPCOMING', repeatGroupId:null, desc:null },
  ];
}

// ══════════════════════════════════════════════════════════════════════════════
// 8. RESERVATION_ATTENDEES (참석자 junction)
//   attendeeType: 'MEMBER' | 'EXTERNAL'
//   memberId: members.id (attendeeType=MEMBER 일 때)
//   externalId: external_visitors.id (attendeeType=EXTERNAL 일 때)
//
//   이전 attendees:['u1','u3'] 배열을 이 구조로 전개.
//   외부인은 externalId로 연결 (r3 파트너사 미팅, r9 채용 인터뷰).
// ══════════════════════════════════════════════════════════════════════════════
const RESERVATION_ATTENDEES = [
  // r1 주간 OKR 점검
  { reservationId:'r1',  attendeeType:'MEMBER',   memberId:'u1',   externalId:null },
  { reservationId:'r1',  attendeeType:'MEMBER',   memberId:'u3',   externalId:null },
  { reservationId:'r1',  attendeeType:'MEMBER',   memberId:'u8',   externalId:null },

  // r2 온보딩 1:1
  { reservationId:'r2',  attendeeType:'MEMBER',   memberId:'u5',   externalId:null },
  { reservationId:'r2',  attendeeType:'MEMBER',   memberId:'u10',  externalId:null },

  // r3 파트너사 미팅 (외부인 포함)
  { reservationId:'r3',  attendeeType:'MEMBER',   memberId:'u8',   externalId:null },
  { reservationId:'r3',  attendeeType:'MEMBER',   memberId:'u1',   externalId:null },
  { reservationId:'r3',  attendeeType:'MEMBER',   memberId:'u3',   externalId:null },
  { reservationId:'r3',  attendeeType:'EXTERNAL',  memberId:null,   externalId:'ext1' },
  { reservationId:'r3',  attendeeType:'EXTERNAL',  memberId:null,   externalId:'ext2' },

  // r4 스프린트 회고
  { reservationId:'r4',  attendeeType:'MEMBER',   memberId:'u4',   externalId:null },
  { reservationId:'r4',  attendeeType:'MEMBER',   memberId:'u6',   externalId:null },
  { reservationId:'r4',  attendeeType:'MEMBER',   memberId:'u9',   externalId:null },

  // r5 경영지원실 정기 보고
  { reservationId:'r5',  attendeeType:'MEMBER',   memberId:'u7',   externalId:null },
  { reservationId:'r5',  attendeeType:'MEMBER',   memberId:'u8',   externalId:null },

  // r6 디자인 시스템 워크샵
  { reservationId:'r6',  attendeeType:'MEMBER',   memberId:'u5',   externalId:null },
  { reservationId:'r6',  attendeeType:'MEMBER',   memberId:'u2',   externalId:null },
  { reservationId:'r6',  attendeeType:'MEMBER',   memberId:'u10',  externalId:null },

  // r7 사업기획실 주간 보고
  { reservationId:'r7',  attendeeType:'MEMBER',   memberId:'u1',   externalId:null },
  { reservationId:'r7',  attendeeType:'MEMBER',   memberId:'u3',   externalId:null },
  { reservationId:'r7',  attendeeType:'MEMBER',   memberId:'u8',   externalId:null },
  { reservationId:'r7',  attendeeType:'MEMBER',   memberId:'u7',   externalId:null },

  // r8 디자인 리뷰
  { reservationId:'r8',  attendeeType:'MEMBER',   memberId:'u2',   externalId:null },
  { reservationId:'r8',  attendeeType:'MEMBER',   memberId:'u5',   externalId:null },

  // r9 채용 인터뷰 (외부인 포함)
  { reservationId:'r9',  attendeeType:'MEMBER',   memberId:'u8',   externalId:null },
  { reservationId:'r9',  attendeeType:'MEMBER',   memberId:'u1',   externalId:null },
  { reservationId:'r9',  attendeeType:'EXTERNAL',  memberId:null,   externalId:'ext1' },

  // r10 전사 위클리
  { reservationId:'r10', attendeeType:'MEMBER',   memberId:'u1',   externalId:null },
  { reservationId:'r10', attendeeType:'MEMBER',   memberId:'u3',   externalId:null },
  { reservationId:'r10', attendeeType:'MEMBER',   memberId:'u4',   externalId:null },
  { reservationId:'r10', attendeeType:'MEMBER',   memberId:'u5',   externalId:null },
  { reservationId:'r10', attendeeType:'MEMBER',   memberId:'u7',   externalId:null },
  { reservationId:'r10', attendeeType:'MEMBER',   memberId:'u8',   externalId:null },

  // r11 기획-디자인 싱크
  { reservationId:'r11', attendeeType:'MEMBER',   memberId:'u1',   externalId:null },
  { reservationId:'r11', attendeeType:'MEMBER',   memberId:'u2',   externalId:null },
  { reservationId:'r11', attendeeType:'MEMBER',   memberId:'u5',   externalId:null },

  // r12 PoC 기술 검토
  { reservationId:'r12', attendeeType:'MEMBER',   memberId:'u4',   externalId:null },
  { reservationId:'r12', attendeeType:'MEMBER',   memberId:'u6',   externalId:null },
  { reservationId:'r12', attendeeType:'MEMBER',   memberId:'u9',   externalId:null },
];

// ══════════════════════════════════════════════════════════════════════════════
// 9. FAVORITE_MEMBERS (즐겨찾기 — 별 토글, 개인 단위)
//   memberId: 즐겨찾기를 등록한 사람
//   targetMemberId: 즐겨찾기 대상
//   이전: DEFAULT_FAVORITE_IDS + FAVORITE_GROUPS → 이 단일 테이블로 통합
//   요구사항: ATT-004
// ══════════════════════════════════════════════════════════════════════════════
const FAVORITE_MEMBERS = [
  { memberId:'u1', targetMemberId:'u3' }, // 전윤하 → 이서연 즐겨찾기
  { memberId:'u1', targetMemberId:'u2' }, // 전윤하 → 김민준 즐겨찾기
];

// ══════════════════════════════════════════════════════════════════════════════
// 헬퍼 함수 (컴포넌트에서 자주 쓰는 조회)
// ══════════════════════════════════════════════════════════════════════════════

/** members.id → member 객체 */
function getMember(id) {
  return MEMBERS.find(m => m.id === id) ?? null;
}

/** teams.id → team 객체 */
function getTeam(id) {
  return TEAMS.find(t => t.id === id) ?? null;
}

/** reservationId → attendee 행 목록 */
function getAttendees(reservationId) {
  return RESERVATION_ATTENDEES.filter(a => a.reservationId === reservationId);
}

/** reservationId → 해당 예약에 SESSION_USER_ID 가 포함되는지 */
function isMyReservation(reservationId) {
  const r = makeSeed().find(r => r.id === reservationId);
  if (!r) return false;
  if (r.organizerId === SESSION_USER_ID) return true;
  return RESERVATION_ATTENDEES.some(
    a => a.reservationId === reservationId &&
         a.attendeeType === 'MEMBER' &&
         a.memberId === SESSION_USER_ID
  );
}

/** reservationId → 외부인 포함 여부 */
function hasExternalAttendee(reservationId) {
  return RESERVATION_ATTENDEES.some(
    a => a.reservationId === reservationId && a.attendeeType === 'EXTERNAL'
  );
}

/**
 * 컴포넌트 하위 호환용 변환:
 * 새 구조의 reservation → 기존 컴포넌트가 기대하는 shape로 변환.
 * 컴포넌트를 새 구조로 마이그레이션하면 이 함수는 제거한다.
 */
function toCompatReservation(r) {
  const attendeeRows = getAttendees(r.id);
  const memberAttendees = attendeeRows
    .filter(a => a.attendeeType === 'MEMBER')
    .map(a => a.memberId);
  // 하위 호환: room 필드 (A/B) 복원
  const room = r.resourceId === 'res1' ? 'A' : r.resourceId === 'res2' ? 'B' : r.resourceId;
  return {
    ...r,
    room,
    attendees: memberAttendees,
    me:       isMyReservation(r.id),
    external: hasExternalAttendee(r.id),
  };
}

/** makeSeed() 결과를 하위 호환 shape 로 반환 */
function makeSeedCompat() {
  return makeSeed().map(toCompatReservation);
}

// ══════════════════════════════════════════════════════════════════════════════
// export
// ══════════════════════════════════════════════════════════════════════════════
window.AppData = {
  // 상수
  TODAY, SESSION_USER_ID,
  KWEEK, DAYS_KO,
  DAY_START_MIN, DAY_END_MIN, SLOT_MIN, SLOTS, SLOT_H,
  LEAVE_STATUS_COLORS,

  // 엔티티 시드
  TEAMS,
  MEMBERS,
  RESOURCES,
  RESOURCE_BLOCKS,
  EXTERNAL_VISITORS,
  REPEAT_GROUPS,
  RESERVATION_ATTENDEES,
  FAVORITE_MEMBERS,

  // 하위 호환 (기존 컴포넌트 마이그레이션 완료 전까지 유지)
  PEOPLE: MEMBERS,   // 이름만 다름
  ROOMS,             // RESOURCES 중 ROOM 타입 뷰
  FAVORITE_GROUPS: [],           // 제거됨, 빈 배열 유지
  DEFAULT_FAVORITE_IDS: ['u3','u2'], // 제거됨, FAVORITE_MEMBERS로 이동
  STATUS_COLORS: Object.fromEntries( // 이전 키 형식 유지
    Object.entries(LEAVE_STATUS_COLORS).map(([k,v])=>[v.label, {bg:v.bg, fg:v.fg}])
  ),

  // 헬퍼
  startOfWeek, addDays, fmtKDate, fmtMD, sameDay, isoDay, weekOfMonth,
  minutesToLabel, timeRangeLabel, ampmLabel,
  getMember, getTeam, getAttendees, isMyReservation,
  hasExternalAttendee, toCompatReservation,

  // 시드 팩토리
  makeSeed,
  makeSeedCompat, // 하위 호환용
};
