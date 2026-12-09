# Security Specification: Lost & Found Custody Ledger

## 1. Data Invariants
- Every `lostItems/{itemId}` document belongs to a single verified Firebase Auth user (`ownerId == request.auth.uid`).
- Document IDs must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
- `itemName` (1..100 chars), `category` (1..60 chars), and `foundLocation` (1..120 chars) are required non-empty strings.
- Newly created items must start in `status == '보관중'` with server timestamps `createdAt == request.time` and `updatedAt == request.time`.
- Updates are restricted to the owner, only allow transitioning from `보관중` to `반환 완료`, cannot modify `ownerId`, `itemName`, `category`, `foundLocation`, or `createdAt`, and must set `updatedAt == request.time`.
- Once an item reaches `반환 완료` (terminal state), no further updates are allowed.
- Unauthenticated users and non-owners cannot read, list, create, update, or delete any item.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated `create` on `/lostItems/item1` -> Denied (`isSignedIn()` fails).
2. Unverified email `create` (`email_verified: false`) -> Denied (`isVerified()` fails).
3. Identity spoofing `create` with `ownerId: "other-uid"` -> Denied (`data.ownerId == request.auth.uid` fails).
4. Shadow field `create` including extra key `isAdmin: true` -> Denied (`keys().hasOnly(...)` fails).
5. Invalid initial status `create` with `status: "반환 완료"` -> Denied (`incoming().status == '보관중'` fails).
6. Forged client timestamp `create` with `createdAt: Timestamp(2020-01-01)` -> Denied (`createdAt == request.time` fails).
7. Oversized `itemName` (>100 chars) or empty `itemName` (`""`) -> Denied (`size()` bounds fail).
8. Path variable poisoning `create` on `/lostItems/bad$id` -> Denied (`isValidId(itemId)` fails).
9. Blanket `list` query without `where('ownerId', '==', uid)` -> Denied (`resource.data.ownerId == request.auth.uid` fails).
10. Cross-user `update` attempting to mark another user's item as `반환 완료` -> Denied (`existing().ownerId == request.auth.uid` fails).
11. Field tampering `update` changing `itemName` along with `status` -> Denied (`affectedKeys().hasOnly(['status', 'updatedAt'])` fails).
12. Terminal state re-opening `update` changing `반환 완료` back to `보관중` -> Denied (`existing().status == '보관중'` fails).
