import { banner, icon, logo, LOGO_SIZE } from "./compose.ts";
import { render } from "./render.ts";

Object.assign(window, { brand: { banner, icon, logo, LOGO_SIZE, render } });
