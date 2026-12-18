import { AppWindow, File, FileAudio, FileImage, FileText, FileVideo } from "lucide-react";

export function fileGlyph(path: string) {
  const ext = path.split(".").pop()?.toLowerCase() || "";
  if (["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext)) return <FileImage size={20} />;
  if (["mp3", "wav", "flac", "m4a"].includes(ext)) return <FileAudio size={20} />;
  if (["mp4", "mov", "mkv", "avi"].includes(ext)) return <FileVideo size={20} />;
  if (["txt", "md", "pdf", "doc", "docx", "rtf"].includes(ext)) return <FileText size={20} />;
  if (ext === "exe" || ext === "lnk") return <AppWindow size={20} />;
  return <File size={20} />;
}
