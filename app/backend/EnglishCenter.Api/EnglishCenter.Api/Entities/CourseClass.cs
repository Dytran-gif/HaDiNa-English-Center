namespace EnglishCenter.Api.Entities;

public class CourseClass
{
    public int Id { get; set; }
    public int CourseId { get; set; }
    public int TeacherId { get; set; }
    public string Name { get; set; } = "";
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public int MaxStudents { get; set; }
    // Lưu trữ (Admin "xóa" lớp ĐÃ KẾT THÚC có học viên): ẩn khỏi danh sách quản lý, nhưng giữ ghi danh,
    // phiếu thu (doanh thu), điểm danh, bài tập, đánh giá. null = lớp bình thường.
    public DateTime? DeletedAt { get; set; }

    public Course Course { get; set; } = null!;
    public User Teacher { get; set; } = null!;
    public List<ClassSchedule> Schedules { get; set; } = new();
    public List<Enrollment> Enrollments { get; set; } = new();
}