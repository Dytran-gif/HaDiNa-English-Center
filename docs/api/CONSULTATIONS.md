# Consultation requests

## Public submission

`POST /api/public/consultations` (anonymous)

JSON: `submissionId` (nonempty GUID), `fullName` (required, max150), `phone` (required, exactly 10 digits starting with 0, e.g. `0912345678`), `email` (valid email, max255), `courseSlug` (lowercase letters/digits/hyphens, max150), `courseName` (required, max200), `classId` (optional, ≥ 1).

`classId` is sent when the customer clicks **Đăng ký** on a class on `/courses/:slug`. The server checks that the class belongs to `courseSlug`, is not deleted and is not Finished, and that the course is published and not archived. Otherwise it returns 400 `{message: "Lớp bạn chọn không còn mở đăng ký…"}`. The class name is taken from the DB (`ClassName` snapshot, max 150), never from the client. The homepage form and "Để lại thông tin" send no class.

Returns 201 `{message}` after a successful DB save; repeating an existing submission ID returns 200 and does not create another row. No personal data is returned. Invalid fields return 400 validation ProblemDetails. No anonymous GET/list endpoint exists.

Course slug/name are a snapshot of the public course selection, which currently comes from the website catalog, not a foreign key to operational Courses.

## Admin list

`GET /api/admin/consultations?search=&page=1&pageSize=10`

Requires a valid admin JWT. Anonymous callers receive 401; other roles receive 403. Search matches name, phone, email and course name using the existing accent-insensitive search helper. Maximum search length200; pageSize1–100. Pages clamp to the last valid page.

Response: `{items:[{id,fullName,phone,email,courseName,classId,className,createdAt}],total,page,pageSize,totalPages}`. Search also matches `className`. Newest first, stable secondary sort by ID. `createdAt` uses Vietnam business time, without Z, consistent with other Admin data.

## Admin delete — "khách không phù hợp"

`DELETE /api/admin/consultations/{id}` → 204; 404 `{message}` if the row is already gone.

Hard-deletes **only** that `ConsultationRequests` row (the customer's name, phone and email go with it). It never creates a user, enrollment, course registration or payment. UI confirmation: "Khách không phù hợp: xóa vĩnh viễn yêu cầu và thông tin liên hệ này. Không tạo tài khoản, không ghi danh."

## Admin enroll from a consultation (05/12/2026)

`GET /api/admin/consultations/{id}/enroll-options` → 200, or 404 if the request is gone.

```json
{
  "consultation": { "id", "fullName", "phone", "email", "courseSlug", "courseName", "classId", "className", "createdAt" },
  "course": { "id", "name", "slug", "tuition", "discountPercent" } | null,
  "class": { "id", "name", "schedule", "startDate", "endDate", "status", "teacherName", "enrolledCount", "maxStudents", "fee" } | null,
  "problem": "string" | null,
  "matchedStudent": { "id", "code", "fullName", "email", "phone", "status", "matchedBy": "email|phone" } | null
}
```

- `course` is resolved from `courseSlug`. It is `null` when the course was deleted or archived (`DeletedAt`) or is unpublished.
- `matchedStudent` is a student account (`Role = student`) whose email matches. Otherwise it is one whose phone matches after normalizing: digits only, and `+84`/`84` becomes `0`.
- `class` is the class the customer chose on the public form (`ConsultationRequests.ClassId`). It is `null` when the request has no class or the class was deleted. `schedule` looks like `"T2, T4 18:00–20:00"`. `fee` is the course tuition after the course discount.
- `problem` is why the request cannot be enrolled, or `null` when it can. Cases: no class chosen; class deleted, finished, full or of another course; course archived or unpublished.
- The admin **never picks a class**: there is no list of other classes.

`POST /api/admin/consultations/{id}/enroll`

Body: `{ studentId?, tempPassword?, extraDiscountAmount?, discountNote? }`. There is no `classId`: the student is always enrolled into the class stored on the request. A `classId` sent by the client is ignored.

- `studentId` set: enroll that existing student.
- `studentId` null: create a new student account from the request's name, email and normalized phone.
  - `tempPassword` (≥ 8 characters) is required in this case, the same rule as `POST /api/admin/students`, because no default password exists.
- `extraDiscountAmount > 0` requires `discountNote`.

Success: 201 `{ studentId, studentCode, enrollmentId, created, message }`. The consultation row is deleted.

| Code | When |
|---|---|
| 400 | Request has no chosen class; missing `tempPassword` or `discountNote`; password too short; request has no email (create the student on the Học viên page instead) |
| 404 | Consultation or student not found; chosen class deleted |
| 409 | Course archived/unpublished; chosen class finished, full or of another course; email/phone already belongs to a student (enroll that account instead); any `EnrollmentService` conflict (already enrolled, schedule clash, …) |

Atomicity:
- Enrollment goes through `EnrollmentService.EnrollAsync`, which is unchanged and keeps every rule (capacity, schedule clash, duplicate, tuition snapshot, notification).
- That service opens its own Serializable transaction, so the endpoint cannot wrap account creation and enrollment in one outer transaction.
- Instead it first checks everything that can be checked (course, class, capacity, finished, password, duplicate email/phone). It then creates the account.
- If enrollment then fails, it deletes the just-created account (compensation). No orphan account is left, and the consultation row is kept.
- The consultation is deleted only after a successful enrollment.

## Database / UI

Table `ConsultationRequests`; migrations `20261125023432_ConsultationRequests` and `20261205091418_ConsultationClassChoice` (adds nullable `ClassId` + `ClassName`; no foreign key, so deleting a class keeps the request). Unique SubmissionId prevents duplicate retry inserts; CreatedAt indexed. Apply committed migrations with `dotnet ef database update` after pulling on another machine. No sample customer records are seeded.

Homepage form calls the public API; successful response shows confirmation, failures retain input. Editing input generates a new submission ID. Admin menu: Nội dung → Yêu cầu tư vấn (`/admin/consultations`), with search, paging, reload, loading/error/empty states.

This change covers homepage consultation requests only. The separate Contact page form remains unchanged. No editing, contact-status workflow, email notification or export endpoint exists.

Each Admin row has two actions:
- **Ghi danh** (primary) opens a dialog that shows only what the customer registered, read-only.
  - Fields: name, phone, email, "Khóa học / Lớp", then the class schedule, teacher, dates, seats and fee.
  - It then shows either "Học viên đã có tài khoản" (code, name, match type, status; enrolls into that account) or "Chưa có tài khoản" (asks for a temp password).
  - There is no class select and no discount field.
  - When `problem` is set (no class chosen, class full/finished/deleted, course closed), the dialog shows it under "Không ghi danh được" and disables the button.
- **Xóa** hard-deletes the request.

On success the list reloads and a toast shows the message. For a new account the toast also reminds the admin to give the student their email and temp password.
