# CronoBlock Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document under `/users/{userId}/...` belongs exclusively to `userId == request.auth.uid` with `request.auth.token.email_verified == true`. No user can read, list, create, update, or delete another user's profile, blocks, or preferences.
2. **PII Split Isolation**: User email, displayName, and photoURL live strictly at `/users/{userId}/private/profile` with `allow get` restricted to `isOwner(userId)` and no `list` access.
3. **Master Gate Relational Integrity**: Writing a block at `/users/{userId}/blocks/{blockId}` or preferences at `/users/{userId}/preferences/app` requires the user's private profile document to exist (`exists(...)` or `existsAfter(...)`).
4. **Immutable Ownership & Timestamps**: `id`, `ownerId`, `uid`, and `createdAt` cannot be modified after creation. `createdAt` (on create) and `updatedAt` (on create/update) must equal `request.time`.
5. **Strict Schema & Bounded Payloads**: No unvalidated shadow keys (`hasOnly`), strict regex on IDs/dates/times, bounded lengths on all strings, bounded `subtasks` (<= 30) and `photos` (<= 10) arrays.

## 2. "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/u1/blocks/b1`.
2. Unverified email (`email_verified: false`) attempting create/update on `/users/u1/blocks/b1`.
3. Cross-tenant `get` or `list` on `/users/victimUid/blocks` by `attackerUid`.
4. Spoofed `ownerId` (`ownerId: "victimUid"`) inside `/users/attackerUid/blocks/b1`.
5. Shadow field injection (`isAdmin: true` or `ghostField: 123`) on block create or update.
6. Client-forged timestamp (`createdAt: new Date("2020-01-01")` instead of `serverTimestamp()`).
7. Mutating immutable `ownerId` or `createdAt` during an update on `/users/u1/blocks/b1`.
8. Oversized document ID (`blockId` > 128 chars or containing `$` / spaces).
9. Resource exhaustion: `title` > 200 chars or `note` > 2000 chars or `subtasks.size() > 30`.
10. Invalid enum injection (`category: "hacked"`, `priority: "urgent"`).
11. Unbounded/malformed `subtasks[0]` missing `id`/`text`/`done` or wrong types.
12. Query scraping `list` without matching `ownerId == request.auth.uid` or blanket collection access on `/users/{userId}/private`.
