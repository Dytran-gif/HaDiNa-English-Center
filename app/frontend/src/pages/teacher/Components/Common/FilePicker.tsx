import { useRef, useState } from "react";
import { fmtSize } from "./format";

// Ô chọn file: kéo thả hoặc bấm để chọn; hiện tên + dung lượng, có nút gỡ / thay.
// current: file đang có trên máy chủ (khi sửa bài) - hiện kèm nút "Thay file" / "Gỡ file".

const extOf = (name: string) => (name.split(".").pop() ?? "").toUpperCase().slice(0, 4);

export default function FilePicker({ file, onChange, accept, maxMb, hint, current, onRemoveCurrent }: {
  file: File | null;
  onChange: (file: File | null) => void;
  accept: string;
  maxMb: number;
  hint?: string;
  current?: string | null;
  onRemoveCurrent?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const allowed = accept.split(",").map(x => x.trim().toLowerCase());

  function pick(f: File | undefined | null) {
    setError("");
    if (!f) return;
    const ext = "." + (f.name.split(".").pop() ?? "").toLowerCase();
    if (!allowed.includes(ext)) { setError(`Chỉ nhận ${allowed.join(", ").toUpperCase().replace(/\./g, "")}`); return; }
    if (f.size > maxMb * 1024 * 1024) { setError(`File ${fmtSize(f.size)} vượt quá ${maxMb} MB`); return; }
    onChange(f);
  }

  const chooser = (
    <input ref={input} type="file" accept={accept} hidden
      onChange={e => { pick(e.target.files?.[0]); e.target.value = ""; }} />
  );

  if (file || current) {
    const name = file?.name ?? current!;
    return (
      <div>
        <div className="t-file">
          <span className="t-file__icon" aria-hidden>{extOf(name)}</span>
          <span className="t-file__meta">
            <span className="t-file__name">{name}</span>
            <span className="t-muted t-small">{file ? `${fmtSize(file.size)} · file mới, sẽ tải lên khi lưu` : "File hiện tại"}</span>
          </span>
          <button type="button" className="teacher-action-link" onClick={() => input.current?.click()}>Thay file</button>
          <button type="button" className="teacher-action-link teacher-action-danger"
            onClick={() => { if (file) onChange(null); else onRemoveCurrent?.(); }}>
            {file && current ? "Bỏ file mới" : "Gỡ file"}
          </button>
        </div>
        {chooser}
        {error && <span className="t-danger-text t-small">{error}</span>}
      </div>
    );
  }

  return (
    <div>
      <div className={`t-drop${over ? " is-over" : ""}`} role="button" tabIndex={0}
        onClick={() => input.current?.click()}
        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.current?.click(); } }}
        onDragOver={e => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]); }}>
        Kéo thả file vào đây hoặc <strong>bấm để chọn</strong>
        {hint && <div className="t-small" style={{ marginTop: 4 }}>{hint}</div>}
      </div>
      {chooser}
      {error && <span className="t-danger-text t-small">{error}</span>}
    </div>
  );
}
