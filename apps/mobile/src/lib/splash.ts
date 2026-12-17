/**
 * Where the native launch image draws the logo, so JS screens can start from the exact same
 * pixels. app.json shows splash-icon.png (a 1024 canvas) 120pt wide, centred on screen; the mark
 * spans 664 units of that canvas and its centre sits 28 units below the canvas centre.
 */
const SCALE = 120 / 1024;
export const SPLASH_MARK_SIZE = 664 * SCALE;
export const SPLASH_MARK_OFFSET_Y = 28 * SCALE;
