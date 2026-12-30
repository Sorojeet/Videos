import {Audio} from '@remotion/media';
import {useMemo} from 'react';
import {AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {activeLine, mouthAt, voiced, type SpokenLine, type SpokenScene} from './core/voice';
import {cameraAt} from './core/camera';
import {lerp, smooth} from './core/math';
import {lookOf, propsFor} from './core/places';
import {actorAt} from './core/pose';
import type {Cast, Story} from './core/schema';
import {World2D} from './engine2d/World2D';
import {World3D} from './engine3d/World3D';
import {Sky} from './overlay/Sky';
import {Caption, Title, Wipe} from './overlay/Text';
import './overlay/fonts';
import {styles} from './styles';
import type {Style} from './styles/types';

export const SceneView: React.FC<{scene: SpokenScene; cast: Cast[]; style: Style; seed: string; offset?: number}> = ({scene, cast, style, seed, offset = 0}) => {
  const frame = useCurrentFrame() + offset;
  const {fps, width, height} = useVideoConfig();
  const seconds = frame / fps;
  const rate = Math.min(style.posesPerSecond, fps);
  const t = Math.floor(seconds * rate + 1e-6) / rate;
  const props = useMemo(() => propsFor(scene.place, seed), [scene.place, seed]);
  const look = useMemo(() => lookOf(scene.place, scene.time), [scene.place, scene.time]);
  const people = scene.actors.flatMap((actor, i) => {
    const member = cast.find((c) => c.id === actor.who);
    const state = actorAt(actor, scene, i, t);
    const mouth = mouthAt(scene.lines, actor.who, t);
    if (mouth !== undefined) state.pose = {...state.pose, mouth};
    return member ? [{cast: member, state, blink: (t + i * 1.3) % 3.4 < 0.13}] : [];
  });
  // The camera steps with the poses, or a followed character would jitter against it.
  const world = {place: scene.place, look, props, people, t, shot: cameraAt(scene, t, width / height)};
  const frames = Math.round(scene.seconds * fps);
  const line = scene.caption ? undefined : activeLine(scene, seconds);
  return (
    <AbsoluteFill>
      <Sky style={style} look={look} t={t} fireworks={scene.sky === 'fireworks'} />
      {style.engine === '3d' ? <World3D style={style} {...world} /> : <World2D style={style} {...world} />}
      {scene.title ? <Title look={style.text} text={scene.title} frame={frame} frames={frames} /> : null}
      {scene.caption ? <Caption look={style.text} text={scene.caption} frame={frame} frames={frames} /> : null}
      {line ? <Caption key={line.start} look={style.text} text={line.text} words={line.words} frame={frame - line.start * fps} frames={(line.until - line.start) * fps} /> : null}
    </AbsoluteFill>
  );
};

export const sceneStarts = (story: {scenes: {seconds: number}[]}, fps: number) => {
  let at = 0;
  return story.scenes.map((scene) => {
    const frames = Math.round(scene.seconds * fps);
    const start = at;
    at += frames;
    return {start, frames};
  });
};

const Speech: React.FC<{lines: SpokenLine[]}> = ({lines}) => {
  const {fps} = useVideoConfig();
  return lines.map((line, i) =>
    line.file ? (
      <Sequence key={i} name={`${line.who ?? 'Narrator'}: ${line.text}`} from={Math.round(line.start * fps)} layout="none">
        <Audio src={staticFile(line.file)} />
      </Sequence>
    ) : null,
  );
};

/** `speech` lists when someone is talking, in seconds, so the music can make room. */
export const Music: React.FC<{file?: string; speech?: [number, number][]}> = ({file, speech = []}) => {
  const {durationInFrames, fps} = useVideoConfig();
  if (!file) return null;
  return (
    <Audio
      src={staticFile(`music/${file}`)}
      loop
      loopVolumeCurveBehavior="extend"
      volume={(f) => {
        const s = f / fps;
        const quiet = speech.reduce((q, [a, b]) => Math.max(q, smooth(a - 0.35, a, s) * (1 - smooth(b, b + 0.5, s))), 0);
        const fade = interpolate(f, [0, 0.3 * fps, durationInFrames - 1.2 * fps, durationInFrames - 1], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
        return fade * lerp(0.7, 0.16, quiet);
      }}
    />
  );
};

export const StoryVideo: React.FC<Story> = (props) => {
  const story = useMemo(() => voiced(props), [props]);
  const {fps} = useVideoConfig();
  const style = styles[story.style];
  const wipe = Math.round(fps * 0.5);
  const starts = sceneStarts(story, fps);
  return (
    <AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
      {story.scenes.map((scene, i) => (
        <Sequence key={i} name={`Scene ${i + 1}: ${scene.place}`} from={starts[i].start} durationInFrames={starts[i].frames}>
          <SceneView scene={scene} cast={story.cast} style={style} seed={story.seed} />
          <Speech lines={scene.lines} />
        </Sequence>
      ))}
      {starts.slice(1).map(({start}, i) => (
        <Sequence key={`wipe${i}`} name="Wipe" from={start - Math.round(wipe / 2)} durationInFrames={wipe}>
          <WipeNow color={style.text.accent} frames={wipe} />
        </Sequence>
      ))}
      <Music file={story.music} speech={story.scenes.flatMap((scene, i) => scene.lines.map((l): [number, number] => [starts[i].start / fps + l.start, starts[i].start / fps + l.end]))} />
    </AbsoluteFill>
  );
};

const WipeNow: React.FC<{color: string; frames: number}> = ({color, frames}) => <Wipe color={color} frame={useCurrentFrame()} frames={frames} />;
