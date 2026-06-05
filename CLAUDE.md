# 프로젝트 개요
회의실 예약 + 연차 관리 PWA 웹앱 (사원 50명 규모 사내 시스템)

# 기술 스택
- Frontend: React + TypeScript
- Calendar: FullCalendar
- Backend: Node.js + Express 또는 NestJS
- DB: PostgreSQL (JSONB 커스텀 필드)
- PWA: Service Worker + FCM
- Auth: MS SSO (Microsoft Entra ID) + JWT
- 배포: Railway / Render

# 현재 파일
- admin.html: 관리자 페이지 껍데기
- user.html: 일반 사용자 페이지 껍데기
- 260528_회의실_요구사항정의서_v6.xlsx: 요구사항/엔티티/ENUM 정의

# 개발 원칙
- 자원(Resource)을 추상화하여 회의실 외 확장 가능하게 설계
- 논리 삭제 방식 (status 변경, 실제 삭제 금지)
- 모바일 우선 반응형