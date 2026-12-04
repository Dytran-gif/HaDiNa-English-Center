namespace EnglishCenter.Api.Services;

// Lịch của một lớp tính từ lịch tuần (ClassSchedules) trong khoảng StartDate–EndDate.
// Dùng chung cho Student và Teacher để hai bên luôn cùng số buổi / trạng thái lớp.
// (Không có bảng buổi học riêng; EndDate do Admin tính từ tổng số buổi khi tạo lớp.)
public static class ClassCalendar
{
    public const string Upcoming = "Upcoming";   // sắp học
    public const string Ongoing = "Ongoing";     // đang học
    public const string Finished = "Finished";   // đã học xong

    public static string Status(DateOnly start, DateOnly end, DateOnly today) =>
        today < start ? Upcoming : today > end ? Finished : Ongoing;

    public record Slot(int DayOfWeek, TimeOnly StartTime, TimeOnly EndTime);
    public record Session(DateOnly Date, Slot Slot, int Number);

    // Mọi buổi học của lớp theo thứ tự (1 buổi = 1 ca trong lịch tuần ở 1 ngày).
    // maxSessions: số buổi tối đa của khóa (Courses.TotalSessions) — khoảng ngày của lớp có thể
    // dài hơn số buổi khóa quy định, cắt bớt để mọi nơi hiển thị đúng "Buổi n/tổng".
    public static IEnumerable<Session> Sessions(DateOnly start, DateOnly end, IEnumerable<Slot> slots, int? maxSessions = null)
    {
        var byDay = slots.GroupBy(s => s.DayOfWeek)
            .ToDictionary(g => g.Key, g => g.OrderBy(s => s.StartTime).ToList());
        if (byDay.Count == 0) yield break;
        var n = 0;
        for (var d = start; d <= end; d = d.AddDays(1))
            if (byDay.TryGetValue(AppTime.DayNo(d), out var list))
                foreach (var s in list)
                {
                    if (maxSessions is > 0 && n >= maxSessions) yield break;
                    yield return new Session(d, s, ++n);
                }
    }

    public static int TotalSessions(DateOnly start, DateOnly end, IEnumerable<Slot> slots, int? maxSessions = null) =>
        Sessions(start, end, slots, maxSessions).Count();

    // Số buổi đã diễn ra tính đến hết ngày today
    public static int DoneSessions(DateOnly start, DateOnly end, IEnumerable<Slot> slots, DateOnly today, int? maxSessions = null) =>
        Sessions(start, end < today ? end : today, slots, maxSessions).Count();

    // Buổi kế tiếp (chưa kết thúc) tính từ thời điểm now
    public static Session? Next(DateOnly start, DateOnly end, IEnumerable<Slot> slots, DateTime now, int? maxSessions = null)
    {
        var today = DateOnly.FromDateTime(now);
        var time = TimeOnly.FromDateTime(now);
        return Sessions(start, end, slots, maxSessions)
            .FirstOrDefault(s => s.Date > today || (s.Date == today && s.Slot.EndTime > time));
    }

    // Lịch tuần chỉ trùng nếu có ngày học chung trong khoảng giao nhau.
    public static bool Overlaps(DateOnly aStart, DateOnly aEnd, IEnumerable<Slot> aSlots,
        DateOnly bStart, DateOnly bEnd, IEnumerable<Slot> bSlots, out Slot? clash, DateTime? from = null)
    {
        clash = null;
        var start = aStart > bStart ? aStart : bStart;
        var end = aEnd < bEnd ? aEnd : bEnd;
        var fromDay = from.HasValue ? DateOnly.FromDateTime(from.Value) : start;
        if (fromDay > start) start = fromDay;
        if (start > end) return false;

        var startDay = AppTime.DayNo(start);
        foreach (var a in aSlots)
            foreach (var b in bSlots)
                if (a.DayOfWeek == b.DayOfWeek && a.StartTime < b.EndTime && b.StartTime < a.EndTime)
                {
                    var daysUntilClass = (a.DayOfWeek - startDay + 7) % 7;
                    var overlapEnd = a.EndTime < b.EndTime ? a.EndTime : b.EndTime;
                    if (daysUntilClass == 0 && start == fromDay && from.HasValue
                        && overlapEnd <= TimeOnly.FromDateTime(from.Value))
                        daysUntilClass += 7;
                    if (daysUntilClass > end.DayNumber - start.DayNumber) continue;
                    clash = b;
                    return true;
                }
        return false;
    }

    public static string DayNameVi(int d) => d == 7 ? "Chủ nhật" : $"Thứ {d + 1}";
}
