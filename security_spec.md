# Campus Parcel Manager Security Specification (IMT Ghaziabad)

## 1. Data Invariants
1. **Verified Identity Required**: Every read and write requires an authenticated Firebase user with `email_verified == true`.
2. **Protected Initial Admin Provisioning & RBAC**:
   - Random visitors cannot become Administrator simply by signing in first. Initial `/settings/campus` provisioning and initial uninvited `ADMIN` profile creation are restricted to the deployment-configured owner email (`satyankargoelnbd@gmail.com`).
   - Subsequent `ADMIN` or `OPERATOR` accounts are granted only via an Admin-created `/users/{uid}` or `/staffInvites/{email}` record with `active: true`.
   - Operators cannot escalate their own role, modify `/settings/campus`, modify `/couriers`, create/edit `/students`, list `/users`, read `/activityLogs`, or manage `/staffInvites`.
3. **Active Student Integrity & Independent Barcodes**:
   - Every `/students/{studentId}` stores an independent `barcodeValue` and `isActive` boolean.
   - New `/parcels/{parcelId}` creation verifies that the referenced `/students/{studentId}` exists and `isActive == true`, and the referenced `/couriers/{courierId}` exists and is active.
4. **Campus-Scoped Atomic Daily Parcel Coding**:
   - Every `/parcels/{parcelId}` creation MUST atomically pair with `/counters/parcels_{campusId}_{dateKey}` (`getAfter` sequence verification) so concurrent operators never receive duplicate codes.
5. **Immutable Parcel & Audit History**:
   - Parcels cannot be deleted (`allow delete: if false`), cannot alter `parcelCode`, `campusId`, `studentId`, `receivedAt`, or `registeredByUid` after creation, and Operators cannot revert a `COLLECTED` parcel back to `NOT_COLLECTED`.
   - Activity logs are append-only (`allow update, delete: if false`) and readable only by Admins.
6. **PII Isolation**: Staff emails in `/users/{uid}`, `/staffInvites/{emailId}`, and `/accessRequests/{uid}` are readable only by the matching user or an `ADMIN`.
7. **Access Request Self-Approval Prevention**: Uninvited verified users may only create `/accessRequests/{ownUid}` with `status: 'PENDING'`, `attemptCount: 1`, and no `assignedRole`/`reviewedBy` fields; only an `ADMIN` can transition requests to `'APPROVED'` or `'REJECTED'`. Rejected users may only reset their own request back to `'PENDING'` with an incremented `attemptCount`.
8. **Pre-Login Survey Vote Isolation**: Public visitors on the concept landing page may only `create` immutable `/campusSurveyVotes/{voteId}` entries containing strictly `voteId`, `vote` (`'YES'` | `'NO'`), `campusId`, and `createdAt == request.time`. Only `ADMIN` users can read, list, or clear survey votes.

## 2. The "Dirty Dozen" Attack Payloads (All Expected: PERMISSION_DENIED)
1. **Unauthenticated Read**: `get(/parcels/p1)` with `auth = null`.
2. **Unverified Email Write**: `create(/students/STU001)` with `auth.token.email_verified = false`.
3. **First-Visitor Admin Hijack**: Uninvited user (`random@gmail.com`) attempts `create(/settings/campus)` or `create(/users/randomUid)` with `role: 'ADMIN'` before initial setup.
4. **Self-Privilege Escalation on Update**: Operator updates `/users/{ownUid}` changing `role` from `'OPERATOR'` to `'ADMIN'`.
5. **Access Request Self-Approval**: Uninvited user creates or updates `/accessRequests/{ownUid}` with `status: 'APPROVED'` and `assignedRole: 'ADMIN'`.
6. **Access Request Spoofing / Listing**: Uninvited user or Operator attempts `list(/accessRequests)` or `create(/accessRequests/otherUid)`.
7. **Shadow Field Injection**: Create `/parcels/p1` with an extra undeclared field `isBypassed: true`.
8. **ID Poisoning**: Create `/students/<200-char-junk-id>` or `/students/invalid$id`.
9. **Inactive Student Parcel Registration**: Create `/parcels/p1` referencing a student whose `isActive == false`.
10. **Counter Desync / Code Replay**: Create `/parcels/p1` with `sequenceNumber: 1` without atomically updating `/counters/parcels_imt-ghaziabad_20261128` to `lastNumber: 1`.
11. **Terminal State Reversal**: Operator updates a `COLLECTED` parcel back to `status: 'NOT_COLLECTED'`.
12. **Parcel Deletion & Audit Scraping**: Operator or Admin attempts `delete(/parcels/p1)`, or Operator attempts `list(/users)`, `get(/users/otherUid)`, or `list(/activityLogs)`.
