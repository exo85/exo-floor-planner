/** Set by Vite from package.json. */
declare const PLANHAUS_VERSION: string;

interface Window {
  customCards?: {
    type: string;
    name: string;
    description?: string;
    preview?: boolean;
    documentationURL?: string;
  }[];
}
