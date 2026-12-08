import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import "../teacher-shared.css";
// Dùng chung giao diện lưới lịch với trang Lịch học của học viên -> hai cổng nhìn giống nhau
import "../../student/Schedule/Components/ScheduleMain.css";
import Button from "../../../components/ui/Button";
import Card from "../../../components/ui/Card";
import Modal from "../../../components/ui/Modal";
import { query, useTeacherQuery } from "../../../services/teacher/teacherApi";
import type { ClassOption, ScheduleEvent } from "../../../types/teacherApi";
import { Empty, QueryState } from "../Components/Common/Feedback";
import { addDays, dayNames, dayNo, fmtDate, fmtTime, todayStr } from "../Components/Common/format";

/** Thứ Hai của tuần chứa ngày date */
function mondayOf(date: string) {
  return addDays(date, 1 - dayNo(date));
}

// Lưới 07:30–21:30, mỗi ô 30 phút (giống lịch học viên). Đổi SLOT_PX thì sửa cả CSS .time-slot/.line-bg.
const SLOT_MIN = 30;
const SLOT_PX = 40;
const GRID_START = 7 * 60 + 30;
const GRID_END = 21 * 60 + 30;
const fmtMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const TIME_SLOTS = Array.from({ length: (GRID_END - GRID_START) / SLOT_MIN }, (_, i) => {
  const start = GRID_START + i * SLOT_MIN;
  return { start: fmtMin(start), onHour: start % 60 === 0, lineStrong: (start + SLOT_MIN) % 60 === 0 };
});
const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

type Tab = "week" | "history";

export default function Schedule() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get("tab") === "history" ? "history" : "week";
  return (
    <div className="t-page">
      <div className="t-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "week"} className={`t-tab ${tab === "week" ? "active" : ""}`} onClick={() => setParams({})}>Lịch tuần</button>
        <button type="button" role="tab" aria-selected={tab === "history"} className={`t-tab ${tab === "history" ? "active" : ""}`} onClick={() => setParams({ tab: "history" })}>Lịch sử dạy</button>
      </div>
      {tab === "week" ? <WeekView /> : <HistoryView />}
    </div>
  );
}

function WeekView() {
  const [monday, setMonday] = useState(() => mondayOf(todayStr()));
  const sunday = addDays(monday, 6);
  const { data, loading, error, reload } = useTeacherQuery<ScheduleEvent[]>(`schedule${query({ from: monday, to: sunday })}`);
  const [selected, setSelected] = useState<ScheduleEvent | null>(null);
  const today = todayStr();
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const total = data?.length ?? 0;

  const cardStyle = (e: ScheduleEvent) => {
    const s = Math.max(toMin(e.startTime), GRID_START), end = Math.min(toMin(e.endTime), GRID_END);
    return { top: `${((s - GRID_START) / SLOT_MIN) * SLOT_PX}px`, height: `${Math.max(end - s, SLOT_MIN) / SLOT_MIN * SLOT_PX}px` };
  };
  const clickable = (e: ScheduleEvent) => ({
    role: "button" as const, tabIndex: 0, onClick: () => setSelected(e),
    onKeyDown: (k: React.KeyboardEvent) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); setSelected(e); } },
    "aria-label": `${e.className} ${fmtDate(e.date)} ${fmtTime(e.startTime)}`,
  });

  return (
    <>
      <QueryState loading={loading} error={error} onRetry={reload}>
        <div className="schedule-clean-container">
          <div className="schedule-header-simple">
            <button type="button" className="nav-btn" aria-label="Tuần trước" onClick={() => setMonday(addDays(monday, -7))}><i className="fa-solid fa-chevron-left"></i></button>
            <span className="week-label">
              Tuần {fmtDate(monday)} – {fmtDate(sunday)} · {total} buổi dạy
              {monday !== mondayOf(today) && <> · <button type="button" className="teacher-action-link" onClick={() => setMonday(mondayOf(today))}>Về tuần này</button></>}
            </span>
            <button type="button" className="nav-btn" aria-label="Tuần sau" onClick={() => setMonday(addDays(monday, 7))}><i className="fa-solid fa-chevron-right"></i></button>
          </div>

          <div className="schedule-grid-desktop">
            <div className="grid-box">
              <div className="grid-header">
                <div className="cell-time-head">Giờ</div>
                {days.map(d => (
                  <div key={d} className={`cell-day-head ${d === today ? "is-today" : ""}`}>
                    <strong>{dayNames[dayNo(d)]}</strong><span>{fmtDate(d).slice(0, 5)}</span>
                  </div>
                ))}
              </div>
              <div className="grid-body">
                <div className="time-col">
                  {TIME_SLOTS.map(slot => <div key={slot.start} className={`time-slot ${slot.onHour ? "on-hour" : ""}`}>{slot.start}</div>)}
                </div>
                <div className="days-col-wrapper">
                  {days.map(d => (
                    <div key={d} className={`day-col ${d === today ? "is-today" : ""}`}>
                      {TIME_SLOTS.map(slot => <div key={slot.start} className={`line-bg ${slot.lineStrong ? "strong" : ""}`}></div>)}
                      {(data ?? []).filter(e => e.date === d).map(e => (
                        <div key={`${e.classId}-${e.startTime}`} className="class-card-styled sx-clickable" style={cardStyle(e)} {...clickable(e)}>
                          <div className="card-content">
                            <div className="card-top-row">
                              <h4 className="title">{e.courseName}</h4>
                              {e.sessionNo ? <span className="lesson-badge">Buổi {e.sessionNo}/{e.totalSessions}</span> : null}
                            </div>
                            <p className="time"><i className="fa-regular fa-clock"></i> {fmtTime(e.startTime)} - {fmtTime(e.endTime)}</p>
                            <div className="card-meta">
                              <span className="meta-item"><i className="fa-solid fa-hashtag"></i> {e.className}</span>
                              <span className="meta-item"><i className="fa-solid fa-location-dot"></i> {e.roomName}</span>
                              {d <= today && <span className={`meta-item ${e.attendanceMarked ? "" : "t-danger-text"}`}>
                                <i className={`fa-solid ${e.attendanceMarked ? "fa-circle-check" : "fa-circle-exclamation"}`}></i> {e.attendanceMarked ? "Đã điểm danh" : "Chưa điểm danh"}
                              </span>}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Mobile: danh sách theo ngày */}
          <div className="schedule-agenda">
            {days.map(d => {
              const list = (data ?? []).filter(e => e.date === d);
              return (
                <section key={d} className={`agenda-day ${d === today ? "is-today" : ""}`}>
                  <header className="agenda-day-head">
                    <span className="agenda-day-name">{dayNames[dayNo(d)]}</span>
                    <span className="agenda-day-date">{fmtDate(d).slice(0, 5)}</span>
                    {d === today && <span className="agenda-today-chip">Hôm nay</span>}
                  </header>
                  {list.length ? (
                    <div className="agenda-cards">
                      {list.map(e => (
                        <article key={`${e.classId}-${e.startTime}`} className="agenda-card sx-clickable" {...clickable(e)}>
                          <div className="agenda-card-top">
                            <h4 className="agenda-course">{e.courseName}</h4>
                            {e.sessionNo ? <span className="agenda-badge">Buổi {e.sessionNo}/{e.totalSessions}</span> : null}
                          </div>
                          <p className="agenda-time"><i className="fa-regular fa-clock"></i> {fmtTime(e.startTime)} - {fmtTime(e.endTime)}</p>
                          <div className="agenda-meta">
                            <span><i className="fa-solid fa-hashtag"></i> {e.className}</span>
                            <span><i className="fa-solid fa-location-dot"></i> {e.roomName}</span>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : <p className="agenda-empty">Không có buổi dạy</p>}
                </section>
              );
            })}
          </div>
        </div>
      </QueryState>
      {selected && <SessionModal e={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

/** Popup chi tiết buổi dạy (giống popup buổi học của học viên). Bấm tên lớp -> xem thông tin lớp. */
function SessionModal({ e, onClose }: { e: ScheduleEvent; onClose: () => void }) {
  const navigate = useNavigate();
  const past = e.date <= todayStr();
  return (
    <Modal open title={`${e.courseName}${e.sessionNo ? ` · Buổi ${e.sessionNo}/${e.totalSessions}` : ""}`} onClose={onClose}
      footer={<div className="t-actions">
        <Button variant="ghost" onClick={() => navigate(`/teacher/classes/${e.classId}`)}>Thông tin lớp</Button>
        {past && <Button onClick={() => navigate(`/teacher/attendance?class=${e.classId}&date=${e.date}`)}>{e.attendanceMarked ? "Xem / sửa điểm danh" : "Điểm danh"}</Button>}
      </div>}>
      <dl className="t-kv">
        <dt>Lớp</dt><dd><Link className="t-link" to={`/teacher/classes/${e.classId}`}>{e.className}</Link></dd>
        <dt>Ngày</dt><dd>{dayNames[dayNo(e.date)]}, {fmtDate(e.date)}</dd>
        <dt>Giờ dạy</dt><dd>{fmtTime(e.startTime)} – {fmtTime(e.endTime)}</dd>
        <dt>Phòng</dt><dd>{e.roomName}</dd>
        <dt>Sĩ số</dt><dd>{e.studentCount ?? "—"} học viên</dd>
        <dt>Điểm danh</dt>
        <dd>{!past ? <span className="t-muted">Chưa tới buổi</span>
          : e.attendanceMarked ? <AttendanceCounts e={e} />
          : <span className="t-danger-text">Chưa điểm danh</span>}</dd>
      </dl>
    </Modal>
  );
}

function AttendanceCounts({ e }: { e: ScheduleEvent }) {
  return (
    <span>
      {e.present ?? 0} có mặt{e.late ? ` · ${e.late} muộn` : ""}{e.absent ? ` · ${e.absent} vắng` : ""}{e.excused ? ` · ${e.excused} có phép` : ""}
    </span>
  );
}

/** Lịch sử dạy: bảng các buổi đã dạy, lọc theo lớp và khoảng ngày */
function HistoryView() {
  const today = todayStr();
  const [classId, setClassId] = useState("");
  const [from, setFrom] = useState(addDays(today, -89));
  const [to, setTo] = useState(today);
  const { data: classes } = useTeacherQuery<ClassOption[]>("assignments/classes");
  const { data, loading, error, reload } = useTeacherQuery<ScheduleEvent[]>(`schedule/history${query({ classId, from, to })}`);

  const stats = useMemo(() => {
    const rows = data ?? [];
    const marked = rows.filter(r => r.attendanceMarked);
    const att = marked.reduce((a, r) => ({ ok: a.ok + (r.present ?? 0) + (r.late ?? 0), all: a.all + (r.present ?? 0) + (r.late ?? 0) + (r.absent ?? 0) + (r.excused ?? 0) }), { ok: 0, all: 0 });
    return { total: rows.length, unmarked: rows.length - marked.length, rate: att.all ? Math.round(100 * att.ok / att.all) : null };
  }, [data]);

  return (
    <>
      <Card>
        <div className="t-form-grid">
          <label className="t-label">Lớp
            <select className="t-input" value={classId} onChange={e => setClassId(e.target.value)}>
              <option value="">Tất cả lớp</option>
              {classes?.map(c => <option key={c.id} value={c.id}>{c.name} · {c.courseName}{c.status === "Finished" ? " (đã kết thúc)" : ""}</option>)}
            </select>
          </label>
          <label className="t-label">Từ ngày
            <input className="t-input" type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} />
          </label>
          <label className="t-label">Đến ngày
            <input className="t-input" type="date" value={to} min={from} max={today} onChange={e => setTo(e.target.value)} />
          </label>
        </div>
      </Card>

      <QueryState loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            <div className="t-grid--stats">
              <div className="t-stat"><span className="t-stat__value">{stats.total}</span><span className="t-stat__label">Buổi đã dạy</span></div>
              <div className={`t-stat ${stats.unmarked ? "t-stat--warn" : ""}`}><span className="t-stat__value">{stats.unmarked}</span><span className="t-stat__label">Buổi chưa điểm danh</span></div>
              <div className="t-stat"><span className="t-stat__value">{stats.rate === null ? "—" : `${stats.rate}%`}</span><span className="t-stat__label">Chuyên cần trung bình</span></div>
            </div>
            {data.length === 0 ? <Empty>Không có buổi dạy nào trong khoảng này.</Empty> : (
              <Card padded={false} className="t-table-wrap">
                <table className="teacher-table">
                  <thead><tr><th>Ngày</th><th>Giờ</th><th>Lớp</th><th>Buổi</th><th>Phòng</th><th className="t-center">Sĩ số</th><th>Điểm danh</th><th></th></tr></thead>
                  <tbody>
                    {data.map(e => (
                      <tr key={`${e.classId}-${e.date}-${e.startTime}`} className={e.attendanceMarked ? "" : "t-row-warn"}>
                        <td>{dayNames[dayNo(e.date)]}, {fmtDate(e.date)}</td>
                        <td>{fmtTime(e.startTime)}–{fmtTime(e.endTime)}</td>
                        <td><Link to={`/teacher/classes/${e.classId}`} className="t-code" style={{ textDecoration: "none" }}>{e.className}</Link><div className="t-muted t-small">{e.courseName}</div></td>
                        <td>{e.sessionNo ? `${e.sessionNo}/${e.totalSessions}` : "—"}</td>
                        <td>{e.roomName}</td>
                        <td className="t-center">{e.studentCount ?? "—"}</td>
                        <td>{e.attendanceMarked ? <AttendanceCounts e={e} /> : <span className="t-danger-text">Chưa điểm danh</span>}</td>
                        <td><Link className="t-link t-small" to={`/teacher/attendance?class=${e.classId}&date=${e.date}`}>{e.attendanceMarked ? "Xem" : "Điểm danh"}</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </>
        )}
      </QueryState>
    </>
  );
}
