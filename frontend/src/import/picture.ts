/** Turns a picture file or a page of a PDF into a picture that the server accepts. */

/** Longest side. Large enough to read small numbers on a plan, small enough for a tablet. */
export const MAX_SIDE = 4096;
const MAX_UPLOAD = 14 * 1024 * 1024;

export interface PreparedPicture {
  readonly blob: Blob;
  readonly width: number;
  readonly height: number;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> =>
  new Promise((resolve) => {
    canvas.toBlob(resolve, type, quality);
  });

/** Lines stay sharp as PNG. Photos would get too large and become JPEG. */
export async function canvasToPicture(
  canvas: HTMLCanvasElement,
  isPhoto: boolean,
): Promise<PreparedPicture> {
  const { width, height } = canvas;
  if (!isPhoto) {
    const png = await toBlob(canvas, "image/png");
    if (png && png.size <= MAX_UPLOAD) return { blob: png, width, height };
  }
  for (const quality of [0.9, 0.75, 0.5]) {
    const jpeg = await toBlob(canvas, "image/jpeg", quality);
    if (jpeg && jpeg.size <= MAX_UPLOAD) return { blob: jpeg, width, height };
  }
  throw new Error("The picture is too large");
}

/**
 * Draws the picture again. This makes it smaller when needed, turns photos of a phone the
 * right way up, and removes hidden data such as the place where a photo was taken.
 */
export async function preparePicture(
  file: Blob,
  isPhoto: boolean,
  longest = MAX_SIDE,
): Promise<PreparedPicture> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const k = Math.min(1, longest / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * k));
    const context = canvas.getContext("2d")!;
    // JPEG has no transparency, and lines on a transparent background need paper.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await canvasToPicture(canvas, isPhoto);
  } finally {
    URL.revokeObjectURL(url);
  }
}
