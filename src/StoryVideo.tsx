import {Audio} from '@remotion/media';
import {useMemo} from 'react';
import {AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {cameraAt} from './core/camera';
import {lookOf, propsFor} from './core/places';
import {actorAt} from './core/pose';
import type {Cast, Scene, Story} from './core/schema';
import {World2D} from './engine2d/World2D';
import {World3D} from './engine3d/World3D';
import {Sky} from './overlay/Sky';
import {Caption, Title, Wipe} from './overlay/Text';
import './overlay/fonts';
import {styles} from './styles';
import type {Style} from './styles/types';

export const SceneView: React.FC<{scene: Scene; cast: Cast[]; style: Style; seed: string; offset?: number}> = ({scene, cast, style, seed, offset = 0}) => {
  const frame = useCurrentFrame() + offset;
  const {fps, width, height} = useVideoConfig();
  const seconds = frame / fps;
  const rate = Math.min(style.posesPerSecond, fps);
  const t = Math.floor(seconds * rate + 1e-6) / rate;
  const props = useMemo(() => propsFor(scene.place, seed), [scene.place, seed]);
  const look = useMemo(() => lookOf(scene.place, scene.time), [scene.place, scene.time]);
  const people = scene.actors.flatMap((actor, i) => {
    const member = cast.find((c) => c.id === actor.who);
    return member ? [{cast: member, state: actorAt(actor, scene, i, t), blink: (t + i * 1.3) % 3.4 < 0.13}] : [];
  });
  // The camera steps with the poses, or a followed character would jitter against it.
  const world = {place: scene.place, look, props, people, t, shot: cameraAt(scene, t, width / height)};
  const frames = Math.round(scene.seconds * fps);
  return (
    <AbsoluteFill>
      <Sky style={style} look={look} t={t} />
      {style.engine === '3d' ? <World3D style={style} {...world} /> : <World2D style={style} {...world} />}
      {scene.title ? <Title look={style.text} text={scene.title} frame={frame} frames={frames} /> : null}
      {scene.caption ? <Caption look={style.text} text={scene.caption} frame={frame} frames={frames} /> : null}
    </AbsoluteFill>
  );
};

export const sceneStarts = (story: Story, fps: number) => {
  let at = 0;
  return story.scenes.map((scene) => {
    const frames = Math.round(scene.seconds * fps);
    const start = at;
    at += frames;
    return {start, frames};
  });
};

export const Music: React.FC<{file?: string}> = ({file}) => {
  const {durationInFrames, fps} = useVideoConfig();
  if (!file) return null;
  return (
    <Audio
      src={staticFile(`music/${file}`)}
      loop
      volume={(f) => interpolate(f, [0, 0.3 * fps, durationInFrames - 1.2 * fps, durationInFrames - 1], [0, 0.7, 0.7, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}
    />
  );
};

export const StoryVideo: React.FC<Story> = (story) => {
  const {fps} = useVideoConfig();
  const style = styles[story.style];
  const wipe = Math.round(fps * 0.5);
  const starts = sceneStarts(story, fps);
  return (
    <AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
      {story.scenes.map((scene, i) => (
        <Sequence key={i} name={`Scene ${i + 1}: ${scene.place}`} from={starts[i].start} durationInFrames={starts[i].frames}>
          <SceneView scene={scene} cast={story.cast} style={style} seed={story.seed} />
        </Sequence>
      ))}
      {starts.slice(1).map(({start}, i) => (
        <Sequence key={`wipe${i}`} name="Wipe" from={start - Math.round(wipe / 2)} durationInFrames={wipe}>
          <WipeNow color={style.text.accent} frames={wipe} />
        </Sequence>
      ))}
      <Music file={story.music} />
    </AbsoluteFill>
  );
};

const WipeNow: React.FC<{color: string; frames: number}> = ({color, frames}) => <Wipe color={color} frame={useCurrentFrame()} frames={frames} />;
