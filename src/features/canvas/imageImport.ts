const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
const MAX_EDGE = 1600;

/** Compresses a user-selected image into a bounded WebP data URL for local canvas storage. */
export async function compressCanvasImage(file: File): Promise<string> {
  const supportedTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp"]);
  if (!supportedTypes.has(file.type.toLowerCase())) throw new Error("暂不支持这种图片格式，请使用 PNG、JPG、WebP、GIF 或 BMP。");
  if (file.size <= 0) throw new Error("图片文件为空，请重新选择。");
  if (file.size > MAX_SOURCE_BYTES) throw new Error("图片原文件不能超过 12 MB。");
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("无法读取这张图片。"));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new window.Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error("无法解码这张图片。"));
    element.src = source;
  });
  if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40_000_000) {
    throw new Error("图片分辨率过大，请先缩小图片后再导入（最多约 4000 万像素）。");
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前环境无法处理图片。");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const result = canvas.toDataURL("image/webp", 0.82);
  if (result.length > 1_200_000) throw new Error("压缩后的图片仍然过大，请换一张图片。");
  return result;
}
