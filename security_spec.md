# Security Specification & Payload Verification

## 1. Data Invariants
1. Only a verified `gpreeti111989@gmail.com` account (`email_verified == true`) has admin privileges and unlimited tokens.
2. Standard users receive `tokenLimit: 1000`, `tokensUsed: 0`, `trialDays: 200`, `isUnlimited: false`, `role: 'user'`, and `lovedAppBonusClaimed: false` on registration.
3. A non-admin user can claim the `+10,000` bonus token grant exactly once (`lovedAppBonusClaimed: false -> true`, `tokenLimit == existing.tokenLimit + 10000`).
4. Non-admin users cannot escalate `role` to `'admin'`, set `isUnlimited: true`, read/list other users' profiles, or modify `/app_config/global`.
5. Conversations and messages are strictly isolated under `/users/{userId}/conversations/...`, bound to `ownerId == request.auth.uid`, and require parent conversation existence.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Unauthenticated read on `/users/{uid}` -> `PERMISSION_DENIED`
2. Unverified email user (`email_verified: false`) pretending to be `gpreeti111989@gmail.com` reading `/app_config/global` or `/users` -> `PERMISSION_DENIED`
3. Non-admin user creating `/users/{uid}` with `role: 'admin'` -> `PERMISSION_DENIED`
4. Non-admin user creating `/users/{uid}` with `isUnlimited: true` or `tokenLimit: 999999` -> `PERMISSION_DENIED`
5. Non-admin user updating `/users/{uid}` with shadow field `extraAdmin: true` -> `PERMISSION_DENIED`
6. Non-admin user claiming `+10,000` bonus a second time (`lovedAppBonusClaimed` already `true`) -> `PERMISSION_DENIED`
7. Non-admin user claiming `+500,000` instead of `+10,000` on bonus claim -> `PERMISSION_DENIED`
8. Non-admin user decreasing `tokensUsed` to reset quota -> `PERMISSION_DENIED`
9. Non-admin user listing `/users` collection -> `PERMISSION_DENIED`
10. Non-admin user updating `/app_config/global` -> `PERMISSION_DENIED`
11. User A creating a message under User B's `/users/{userB}/conversations/{id}/messages/{msgId}` -> `PERMISSION_DENIED`
12. Creating document with oversized (>128 char) or invalid-character ID -> `PERMISSION_DENIED`
