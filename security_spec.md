# Markov Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`sources`, `memories`, `artifacts`, `messages`, `workplaces`, `savedChats`) is strictly owned by `userId`, and `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. Every subcollection write requires the parent `/users/{userId}` profile document to exist (`Master Gate`), and every `savedChats` create/update verifies the referenced `workplaceId` exists under `/users/{userId}/workplaces`.
3. Every `ownerId` and `uid` field must match `request.auth.uid` on create and remain immutable on update.
4. Every `createdAt` timestamp must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
5. Every string field enforces strict `.size()` bounds; every array field enforces strict `.size() <= MAX` bounds and element type checks; every document ID matches `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
6. Every update uses an explicit `affectedKeys().hasOnly(...)` allowlist and validates the entire resulting document via `isValid[Entity](incoming())`.
7. Every `allow list` query enforces `resource.data.ownerId == request.auth.uid` so unauthorized scraping is rejected at the rule layer.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read or write to `/users/user123/sources/src1`.
2. Unverified email token (`email_verified: false`) writing `/users/user123`.
3. Cross-user access: `auth.uid = "userB"` reading/writing `/users/userA/memories/mem1`.
4. Shadow field injection on create: `/users/userA` with `{ uid: "userA", displayName: "A", isAdmin: true, createdAt: ..., updatedAt: ... }`.
5. Shadow field injection on update: updating `sources/src1` with an extra key `internalFlag: true`.
6. Owner spoofing: creating `/users/userA/sources/src1` with `ownerId: "userB"`.
7. Owner mutation on update: changing `ownerId` in `artifacts/art1`.
8. Oversized ID poisoning: document ID longer than 128 chars or containing invalid symbols.
9. Oversized string DoS: `content` exceeding 60000 bytes or `fact` exceeding 600 bytes.
10. Timestamp forgery: setting `createdAt` or `updatedAt` to a past client timestamp instead of `request.time`.
11. Orphaned subcollection write: creating `/users/userA/memories/mem1` referencing a non-existent `sourceId` or without parent `/users/userA`.
12. Unbounded array injection: sending `sheetRows` with 200 items or `citedSourceIds` with 25 items.
