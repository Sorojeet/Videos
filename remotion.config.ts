import {Config} from '@remotion/cli/config';

Config.setEntryPoint('src/index.ts');
Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
// "angle" uses your graphics card. On a machine without one, set STUDIO_GL=swangle.
Config.setChromiumOpenGlRenderer((process.env.STUDIO_GL ?? 'angle') as 'angle' | 'swangle');
// Only needed where Remotion can't download its own browser.
if (process.env.STUDIO_BROWSER) Config.setBrowserExecutable(process.env.STUDIO_BROWSER);
