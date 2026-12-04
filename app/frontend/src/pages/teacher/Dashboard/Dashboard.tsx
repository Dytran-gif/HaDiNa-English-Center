import { useState } from "react";
import { Link } from "react-router-dom";
import "../teacher-shared.css";
import { errorMessage, useTeacherApi, useTeacherQuery } from "../../../services/teacher/teacherApi";
import type { TeacherDashboard } from "../../../types/teacherApi";
import { Empty, Notice, QueryState } from "../Components/Common/Feedback";
import { fmtDate, fmtDateTime, fmtTime } from "../Components/Common/format";
import { PortalIcon, PortalQuickActions, type PortalIconName } from "../../../components/layout/PortalLayout";
import SectionCard from "../../admin/Components/Ui/SectionCard";
import Button from "../../admin/Components/Ui/Button";

// Số buổi chưa điểm danh hiện trên dashboard; còn lại xem ở trang Điểm danh
const UNMARKED_PREVIEW = 4;

// Bố cục giống Dashboard Admin: Thao tác nhanh -> thẻ KPI -> các khối nội dung có nút "Xem tất cả" góc phải.
export default function Dashboard() {
  const api = useTeacherApi();
  const { data, loading, error, reload } = useTeacherQuery<TeacherDashboard>("dashboard");
  const [notice, setNotice] = useState("");

  async function download(id: number, name: string) {
    try { await api.download(`submissions/${id}/download`, name); }
    catch (e) { setNotice(errorMessage(e)); }
  }

  const kpis: { label: string; value: string; to?: string; icon: PortalIconName; warn?: boolean }[] = data ? [
    { label: "Lớp đang dạy / tổng", value: `${data.ongoingClassCount}/${data.classCount}`, to: "/teacher/classes", icon: "classes" },
    { label: "Học viên đang học", value: String(data.studentCount), to: "/teacher/students", icon: "students" },
    { label: "Buổi dạy hôm nay", value: String(data.today.length), to: "/teacher/schedule", icon: "clock" },
    { label: "Buổi chưa điểm danh (7 ngày)", value: String(data.unmarkedSessions.length), to: "/teacher/attendance", icon: "attendance", warn: data.unmarkedSessions.length > 0 },
    { label: "Bài tập đã giao", value: String(data.assignmentCount), to: "/teacher/assignments", icon: "edit" },
    { label: "Bài nộp 7 ngày qua", value: String(data.newSubmissionCount), to: "/teacher/assignments", icon: "requests", warn: data.newSubmissionCount > 0 },
  ] : [];

  return (
    <div className="portal-overview">
      <PortalQuickActions title="Thao tác nhanh" actions={[
        { label: "Điểm danh", to: "/teacher/attendance", icon: "attendance", primary: true },
        { label: "Giao bài tập", to: "/teacher/assignments", icon: "plus" },
        { label: "Xem lịch dạy", to: "/teacher/schedule", icon: "clock" },
      ]} />

      <Notice message={notice} tone="error" onClose={() => setNotice("")} />
      <QueryState loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            <div className="admin-kpi-grid portal-kpi-grid--3" aria-label="Tổng quan giảng dạy">
              {kpis.map(k => (
                <Link key={k.label} className={`admin-kpi-card${k.warn ? " portal-kpi-card--warn" : ""}`} to={k.to ?? "/teacher/dashboard"}>
                  <span className="admin-kpi-icon"><PortalIcon name={k.icon} /></span>
                  <strong className="admin-kpi-value">{k.value}</strong>
                  <span className="admin-kpi-label">{k.label}</span>
                </Link>
              ))}
            </div>

            {/* Hai cột độc lập: khối ngắn không bị kéo giãn theo khối dài (trước đây chung hàng nên để trống rất lớn) */}
            <div className={`portal-section-grid${data.unmarkedSessions.length > 0 ? "" : " portal-section-grid--single"}`}>
              <div className="portal-section-col">
              <SectionCard title="Lịch dạy hôm nay" action={<Button variant="ghost" to="/teacher/schedule">Xem lịch dạy</Button>}>
                {data.today.length === 0 ? <Empty>Hôm nay không có buổi dạy.</Empty> : (
                  <ul className="t-list">
                    {data.today.map((e, i) => (
                      <li key={i}>
                        <div>
                          <strong>{fmtTime(e.startTime)}–{fmtTime(e.endTime)}</strong>{" "}
                          <Link className="t-link" to={`/teacher/classes/${e.classId}`}>{e.className}</Link>
                          <div className="t-muted t-small">{e.courseName} · Phòng {e.roomName}</div>
                        </div>
                        <Link className="t-link t-small" to={`/teacher/attendance?class=${e.classId}&date=${e.date}`}>{e.attendanceMarked ? "✓ Đã điểm danh" : "Điểm danh"}</Link>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>

              <SectionCard title="Bài nộp gần đây" action={<Button variant="ghost" to="/teacher/assignments">Xem bài tập</Button>}>
                {data.recentSubmissions.length === 0 ? <Empty>Chưa có học viên nộp bài.</Empty> : (
                  <ul className="t-list">
                    {data.recentSubmissions.map(s => (
                      <li key={s.id}>
                        <div>
                          <strong>{s.studentName}</strong> <span className="t-muted t-small">({s.studentCode})</span>
                          <div className="t-muted t-small">{s.assignmentTitle} · {fmtDateTime(s.submittedAt)}</div>
                        </div>
                        {s.hasFile
                          ? <button type="button" className="teacher-action-link" onClick={() => download(s.id, "bai-nop")}>Tải bài</button>
                          : <span className="t-muted t-small">File đã dọn</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
              </div>

              {data.unmarkedSessions.length > 0 && (
                <div className="portal-section-col">
                  <SectionCard title={`Buổi chưa điểm danh (${data.unmarkedSessions.length})`} action={<Button variant="ghost" to="/teacher/attendance">Mở điểm danh</Button>}>
                    <ul className="t-list">
                      {data.unmarkedSessions.slice(0, UNMARKED_PREVIEW).map(e => (
                        <li key={`${e.classId}-${e.date}`}>
                          <div>
                            <strong>{fmtDate(e.date)}</strong> {fmtTime(e.startTime)}–{fmtTime(e.endTime)}
                            <div className="t-muted t-small">{e.className}</div>
                          </div>
                          <Link className="t-link t-small" to={`/teacher/attendance?class=${e.classId}&date=${e.date}`}>Điểm danh</Link>
                        </li>
                      ))}
                    </ul>
                    {data.unmarkedSessions.length > UNMARKED_PREVIEW && (
                      <Link className="t-link t-small portal-more-link" to="/teacher/attendance">
                        + {data.unmarkedSessions.length - UNMARKED_PREVIEW} buổi khác chưa điểm danh
                      </Link>
                    )}
                  </SectionCard>
                </div>
              )}
            </div>
          </>
        )}
      </QueryState>
    </div>
  );
}
