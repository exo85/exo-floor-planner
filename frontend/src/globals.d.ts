/** Set by Vite from package.json. */
declare const PLANHAUS_VERSION: string;
/** Where the files of pdf.js are, relative to the script. Set by Vite. */
declare const PDFJS_FOLDER: string;

interface Window {
  customCards?: {
    type: string;
    name: string;
    description?: string;
    preview?: boolean;
    documentationURL?: string;
  }[];
}
