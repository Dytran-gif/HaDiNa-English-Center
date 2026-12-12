using System.ComponentModel.DataAnnotations;

namespace EnglishCenter.Api.Dtos.Admin;

public class AdminProfileInput
{
    [Required, StringLength(150)] public string FullName { get; set; } = "";
    [StringLength(20), VnPhone]
    public string? Phone { get; set; }
}
