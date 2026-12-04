# Security Specification — Thittam Thunai

## 1. Data Invariants
1. **Strict Zero-PII Persistence**: Firestore never stores names, phone numbers, Aadhaar numbers, addresses, emails, ages, or income details. Personal eligibility profiles remain strictly in browser session memory.
2. **Owner-Only Access**: A user (`request.auth.uid`) can only read, create, update, or delete documents under `/users/{userId}/preferences/{docId}` and `/users/{userId}/bookmarks/{schemeId}` where `userId == request.auth.uid` and `request.auth.token.email_verified == true`.
3. **Key Whitelisting & Boundary Enforcement**: Every write must match `keys().hasAll(...)` and `keys().hasOnly(...)` with strict type, enum, regex, and string `.size()` checks.
4. **Immutable Ownership & Temporal Integrity**: `userId` and `schemeId` cannot be altered on update; `updatedAt` and `savedAt` must equal `request.time`.
5. **Path Hardening**: All path parameters (`userId`, `docId`, `schemeId`) must pass `isValidId()` or explicit regex validation (`^[A-Z][0-9]{1,3}$`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: `auth = null` attempting `get` or `create` on `/users/u1/preferences/settings` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `auth = { uid: 'u1', token: { email_verified: false } }` creating preferences -> `PERMISSION_DENIED`.
3. **Cross-Tenant Read**: `uid: 'u2'` reading `/users/u1/bookmarks/W1` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: `uid: 'u1'` writing `{ userId: 'u2', ... }` under `/users/u1/preferences/settings` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: `uid: 'u1'` writing `{ userId: 'u1', language: 'ta', speakSlowly: false, theme: 'light', updatedAt: serverTimestamp(), aadhaar: '1234-5678-9012' }` -> `PERMISSION_DENIED`.
6. **Invalid Language Enum**: `uid: 'u1'` writing `language: 'xx'` -> `PERMISSION_DENIED`.
7. **Invalid Theme Enum**: `uid: 'u1'` writing `theme: 'neon'` -> `PERMISSION_DENIED`.
8. **Fake Client Timestamp**: `uid: 'u1'` writing `updatedAt: new Date('2020-01-01')` instead of `request.time` -> `PERMISSION_DENIED`.
9. **Path Variable Poisoning**: `uid: 'u1'` targeting `/users/u1/preferences/invalid_doc_id_1234` (only `settings` allowed) or oversized `schemeId` -> `PERMISSION_DENIED`.
10. **Scheme ID Format Poisoning**: `uid: 'u1'` writing `/users/u1/bookmarks/evil<script>` -> `PERMISSION_DENIED`.
11. **Ownership Mutation on Update**: `uid: 'u1'` updating `/users/u1/preferences/settings` to change `userId` -> `PERMISSION_DENIED`.
12. **Blanket Collection Scrape**: `uid: 'u2'` running `list` on `/users/u1/bookmarks` -> `PERMISSION_DENIED`.
