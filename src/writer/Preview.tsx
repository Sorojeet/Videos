import {Player, type PlayerRef} from '@remotion/player';
import {useEffect, useImperativeHandle, useMemo, useRef, type Ref} from 'react';
import {formats, type Story} from '../core/schema';
import {voiced} from '../core/voice';
import {sceneStarts, StoryVideo} from '../StoryVideo';
import type {Tts} from './claude';

const FPS = 30;
/** Claude's voices. */
const READERS = ['buttery', 'airy', 'rounded', 'glassy'];
export type PreviewHandle = {playScene: (scene: number) => void; stop: () => void};

/** Plays the story with the same code that renders the video, at half size so that phones keep up. */
export const Preview: React.FC<{story: Story; tts: Tts | null; still?: number; onScene: (scene: number) => void; ref?: Ref<PreviewHandle>}> = ({story, tts, still = 0, onScene, ref}) => {
  const player = useRef<PlayerRef>(null);
  const timed = useMemo(() => voiced(story), [story]);
  const starts = useMemo(() => sceneStarts(timed, FPS), [timed]);
  const total = Math.max(1, starts.at(-1)!.start + starts.at(-1)!.frames);
  const lines = useMemo(() => timed.scenes.flatMap((s, i) => s.lines.map((l) => ({text: l.text, who: l.who ?? '', frame: starts[i].start + Math.round(l.start * FPS), recorded: Boolean(l.file)}))), [timed, starts]);
  const played = useRef(false);

  // Lines with no recording yet are read by Claude's voice, and the picture waits for each one.
  const reading = useRef<{next: number; waiting: boolean} | null>(null);
  /** True while the reading moves the player itself, so its own seeks don't count as someone pressing pause. */
  const own = useRef(false);
  const aloud = tts !== null && lines.some((l) => !l.recorded);
  const read = (from: number) => {
    if (!tts || !aloud) return;
    const first = lines.findIndex((l) => l.frame >= from - 8);
    if (first < 0) return;
    const mine = {next: first, waiting: false};
    reading.current = mine;
    // Each speaker is read in a voice of their own. The recorded voices are only made with the video.
    const speakers = [...new Set(lines.map((l) => l.who))];
    const voiceOf = (who: string) => (speakers.length > 1 ? {voice: READERS[speakers.indexOf(who) % READERS.length]} : {});
    tts.speak(lines.slice(first).map(({text, who}, i) => ({text, ...voiceOf(who), id: String(first + i)})), {rate: 1.15, language: 'en'}).catch(() => undefined).finally(() => {
      if (reading.current !== mine) return;
      reading.current = null;
      if (mine.waiting) player.current?.play();
    });
  };
  const hush = () => {
    if (!reading.current) return;
    reading.current = null;
    tts?.stop();
  };

  useEffect(() => {
    const p = player.current;
    if (!p) return;
    const onPlay = () => {
      if (own.current || reading.current) return;
      if (!played.current) {
        played.current = true;
        p.seekTo(0);
        read(0);
      } else read(p.getCurrentFrame());
    };
    const onPause = () => {
      if (!own.current && !reading.current?.waiting) hush();
    };
    const onFrame = ({detail: {frame}}: {detail: {frame: number}}) => {
      onScene(starts.findLastIndex((s) => s.start <= frame));
      const r = reading.current;
      const gate = r && lines[r.next]?.frame;
      if (r && !r.waiting && gate !== undefined && gate !== null && frame >= gate && p.isPlaying()) {
        r.waiting = true;
        p.pause();
      }
    };
    const off = tts?.onLine(({id}) => {
      const r = reading.current;
      if (!r || id === undefined) return;
      r.next = Number(id) + 1;
      r.waiting = false;
      const {frame} = lines[Number(id)];
      own.current = true;
      if (Math.abs(p.getCurrentFrame() - frame) > 6) p.seekTo(frame);
      if (!p.isPlaying()) p.play();
      own.current = false;
    });
    p.addEventListener('play', onPlay);
    p.addEventListener('pause', onPause);
    p.addEventListener('ended', hush);
    p.addEventListener('frameupdate', onFrame);
    return () => {
      p.removeEventListener('play', onPlay);
      p.removeEventListener('pause', onPause);
      p.removeEventListener('ended', hush);
      p.removeEventListener('frameupdate', onFrame);
      if (typeof off === 'function') off();
      hush();
    };
  }, [story, tts, starts, lines]);

  useImperativeHandle(ref, () => ({
    playScene: (scene) => {
      const p = player.current;
      if (!p) return;
      played.current = true;
      p.pause();
      hush();
      p.seekTo(starts[scene].start);
      p.play();
    },
    stop: () => player.current?.pause(),
  }), [starts]);

  return (
    <Player
      ref={player}
      component={StoryVideo}
      inputProps={story}
      durationInFrames={total}
      compositionWidth={formats[story.format][0] / 2}
      compositionHeight={formats[story.format][1] / 2}
      fps={FPS}
      controls
      clickToPlay
      initialFrame={Math.min(total - 1, starts[Math.min(still, starts.length - 1)].start + 20)}
      acknowledgeRemotionLicense
      numberOfSharedAudioTags={0}
      style={{width: '100%', height: '100%'}}
      errorFallback={() => <p className="oops">This scene can't be drawn on this device.</p>}
    />
  );
};
