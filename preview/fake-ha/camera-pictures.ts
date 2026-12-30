/** Invented pictures for the cameras of the demo house, painted here. */

const [W, H] = [640, 360];

type Paint = (c: CanvasRenderingContext2D) => void;

const shape = (c: CanvasRenderingContext2D, color: string, ...points: number[]): void => {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
  c.fill();
};
const oval = (
  c: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  rx: number,
  ry = rx,
): void => {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
};

/** The path to the street, and somebody with a parcel. */
const frontDoor: Paint = (c) => {
  shape(c, "#bcd8ea", 0, 0, W, 0, W, 130, 0, 130);
  shape(c, "#8c97a3", 0, 118, W, 112, W, 150, 0, 152);
  shape(c, "#7fae6a", 0, 145, W, 140, W, H, 0, H);
  for (let x = -20; x < W; x += 58) oval(c, x % 4 ? "#4f8a4d" : "#5b9a55", x, 138, 44, 32);
  shape(c, "#c9c3b8", 285, 150, 345, 150, 520, H, 170, H);
  c.strokeStyle = "#ada699";
  c.lineWidth = 3;
  for (const [y, a, b] of [
    [175, 268, 372],
    [210, 246, 408],
    [258, 216, 458],
    [318, 180, 512],
  ] as const) {
    c.beginPath();
    c.moveTo(a, y);
    c.lineTo(b, y);
    c.stroke();
  }
  shape(c, "#5c4636", 432, 128, 444, 128, 444, 206, 432, 206);
  shape(c, "#a8493c", 414, 104, 462, 104, 462, 138, 414, 138);
  oval(c, "rgba(0,0,0,0.25)", 318, 292, 46, 9);
  shape(c, "#2f3a4a", 298, 222, 314, 222, 312, 290, 298, 290);
  shape(c, "#2f3a4a", 318, 222, 336, 222, 338, 290, 324, 290);
  shape(c, "#d98a2b", 290, 146, 344, 146, 340, 228, 294, 228);
  oval(c, "#e6b48f", 317, 124, 17, 20);
  shape(c, "#39424f", 296, 116, 340, 116, 334, 100, 302, 100);
  shape(c, "#b98d5b", 284, 170, 334, 170, 334, 208, 284, 208);
  shape(c, "#d8b98b", 304, 170, 313, 170, 313, 208, 304, 208);
};

/** A car in the garage. */
const garage: Paint = (c) => {
  shape(c, "#aeb4bb", 0, 0, W, 0, W, H, 0, H);
  shape(c, "#8d949c", 0, 230, W, 214, W, H, 0, H);
  shape(c, "#c7ccd1", 60, 20, 360, 26, 360, 206, 60, 214);
  c.strokeStyle = "#b2b8be";
  c.lineWidth = 3;
  for (let y = 56; y < 200; y += 36) {
    c.beginPath();
    c.moveTo(60, y + 2);
    c.lineTo(360, y);
    c.stroke();
  }
  oval(c, "rgba(0,0,0,0.3)", 330, 306, 210, 22);
  shape(
    c,
    "#5f7c95",
    120,
    236,
    176,
    210,
    236,
    158,
    400,
    152,
    470,
    206,
    530,
    222,
    536,
    292,
    128,
    300,
  );
  shape(c, "#25303c", 246, 168, 312, 164, 312, 206, 200, 210);
  shape(c, "#25303c", 324, 163, 394, 161, 446, 204, 324, 206);
  for (const x of [204, 458]) {
    oval(c, "#20252c", x, 292, 38);
    oval(c, "#99a2ab", x, 292, 19);
  }
  shape(c, "#f7e7b0", 126, 244, 152, 240, 152, 258, 128, 262);
  shape(c, "#8a6a4c", 540, 60, 630, 58, 630, 196, 540, 200);
};

/** A film: a lighthouse in the evening. */
const lighthouse: Paint = (c) => {
  shape(c, "#26365c", 0, 0, W, 0, W, H, 0, H);
  shape(c, "#e58a5b", 0, 150, W, 150, W, 230, 0, 230);
  shape(c, "#f5c27a", 0, 200, W, 200, W, 250, 0, 250);
  shape(c, "#1c4a63", 0, 240, W, 240, W, H, 0, H);
  shape(c, "rgba(255,240,180,0.45)", 330, 88, W, 10, W, 150);
  shape(c, "#22303c", 200, H, 270, 262, 390, 258, 470, H);
  shape(c, "#f3efe6", 300, 270, 310, 110, 350, 110, 360, 270);
  shape(c, "#c5483d", 304, 210, 307, 165, 353, 165, 356, 210);
  shape(c, "#ffe9a8", 314, 110, 314, 78, 346, 78, 346, 110);
  shape(c, "#c5483d", 306, 78, 330, 54, 354, 78);
};

/** A record: two paper boats. */
const boats: Paint = (c) => {
  shape(c, "#f2d5b8", 0, 0, W, 0, W, H, 0, H);
  oval(c, "#e2674a", 420, 110, 58);
  shape(c, "#3f7f8c", 0, 235, W, 225, W, H, 0, H);
  shape(c, "#ffffff", 190, 215, 310, 215, 285, 262, 215, 262);
  shape(c, "#e9edf0", 220, 215, 250, 140, 280, 215);
  shape(c, "#ffffff", 350, 262, 460, 262, 438, 304, 372, 304);
  shape(c, "#dde4e8", 378, 262, 405, 195, 432, 262);
};

const PAINT = { front_door: frontDoor, garage, lighthouse, boats } as const;

export function cameraPicture(name: keyof typeof PAINT): string {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [W, H];
  const c = canvas.getContext("2d")!;
  PAINT[name](c);
  if (name === "lighthouse" || name === "boats") return canvas.toDataURL("image/webp", 0.85);
  c.font = "600 17px system-ui, sans-serif";
  c.fillStyle = "rgba(0,0,0,0.45)";
  c.fillRect(10, 10, 74, 26);
  c.fillStyle = "#fff";
  c.fillText("DEMO", 20, 29);
  return canvas.toDataURL("image/webp", 0.85);
}
