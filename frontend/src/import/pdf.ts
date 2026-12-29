/**
 * Reads PDF files with pdf.js. Only loaded when somebody imports a PDF.
 * The file is parsed in a worker and never leaves the browser. Scripts in it never run.
 */
import {
  GlobalWorkerOptions,
  OPS,
  PasswordResponses,
  getDocument,
  type PDFDocumentProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import { ImportError } from "./files.ts";
import { readPdfPage } from "./pdf-drawing.ts";
import { MAX_SIDE, canvasToPicture, type PreparedPicture } from "./picture.ts";

const folder = new URL(PDFJS_FOLDER, import.meta.url).href;
GlobalWorkerOptions.workerSrc = `${folder}pdf.worker.js`;

/** Asks for the password. `wrong` is true after a mistake. Returns null to stop. */
export type AskPassword = (wrong: boolean) => Promise<string | null>;

/** `size` is the page in points. */
export type PdfLines = Awaited<ReturnType<typeof readPdfPage>>;

export class PdfFile {
  private readonly document: PDFDocumentProxy;

  private constructor(document: PDFDocumentProxy) {
    this.document = document;
  }

  /** Returns null when the user did not type a password. */
  static async open(file: Blob, askPassword: AskPassword): Promise<PdfFile | null> {
    const task = getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      cMapUrl: `${folder}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${folder}standard_fonts/`,
      wasmUrl: `${folder}wasm/`,
      iccUrl: `${folder}iccs/`,
      enableXfa: false,
      // Pictures larger than this would crash a phone.
      maxImageSize: 16384 * 16384,
      verbosity: 0,
    });
    let stopped = false;
    const enterPassword = async (
      answer: (password: string) => void,
      reason: number,
    ): Promise<void> => {
      const password = await askPassword(reason === PasswordResponses.INCORRECT_PASSWORD);
      if (password === null) {
        stopped = true;
        await task.destroy();
      } else {
        answer(password);
      }
    };
    task.onPassword = (answer: (password: string) => void, reason: number) => {
      void enterPassword(answer, reason);
    };
    try {
      return new PdfFile(await task.promise);
    } catch (error) {
      if (stopped) return null;
      console.warn("Exo Floor Planner: can not read this PDF.", error);
      throw new ImportError("error_damaged");
    }
  }

  get pages(): number {
    return this.document.numPages;
  }

  close(): void {
    void this.document.loadingTask.destroy();
  }

  /** Draws a page so that its longest side has `side` pixels. */
  async draw(number: number, side: number): Promise<HTMLCanvasElement> {
    const page = await this.document.getPage(number);
    const { width, height } = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: side / Math.max(width, height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    try {
      await page.render({ canvas, viewport, background: "#ffffff" }).promise;
    } catch (error) {
      console.warn("Exo Floor Planner: can not draw this page.", error);
      throw new ImportError("error_damaged");
    } finally {
      page.cleanup();
    }
    return canvas;
  }

  /** The lines and texts of a page. A scan has none, only an image. */
  async lines(number: number): Promise<PdfLines> {
    const page = await this.document.getPage(number);
    try {
      return await readPdfPage(page, OPS);
    } finally {
      page.cleanup();
    }
  }

  /** Width of a page in points. */
  async width(number: number): Promise<number> {
    return (await this.document.getPage(number)).getViewport({ scale: 1 }).width;
  }

  /** The page as a picture to trace. */
  async picture(number: number): Promise<PreparedPicture> {
    return canvasToPicture(await this.draw(number, MAX_SIDE), false);
  }
}
