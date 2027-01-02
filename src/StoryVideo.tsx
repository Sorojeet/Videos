import {Audio} from '@remotion/media';
import {useMemo} from 'react';
import {AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {activeLine, mouthAt, voiced, type SpokenLine, type SpokenScene} from './core/voice';
import {cameraAt, inTheWay} from './core/camera';
import {directed} from './core/director';
import {clamp, ease, lerp, smooth} from './core/math';
import {clockAt, joltAt, laughAt, lightsAt, messageTimes, riftAt} from './core/drama';
import {litGround, rigFor} from './core/lighting';
import {ambienceOf} from './core/ambience';
import {covers, hangingCity, isIndoors, lookOf, placed, propsFor, settled} from './core/places';
import {actorAt} from './core/pose';
import type {AmbienceId, Cast, Story} from './core/schema';
import {joined} from './core/skeleton';
import {World2D} from './engine2d/World2D';
import {World3D} from './engine3d/World3D';
import {Atmosphere, Falling} from './overlay/Atmosphere';
import {Sunbeams} from './overlay/Sunbeams';
import {Lighting, Vignette} from './overlay/Lighting';
import {PhoneScreen} from './overlay/PhoneScreen';
import {Sky} from './overlay/Sky';
import {Caption, FilmTitle, OneWord, SmallCaption, Title, Wipe} from './overlay/Text';
import './overlay/fonts';
import {styles} from './styles';
import type {Style} from './styles/types';

export const SceneView: React.FC<{scene: SpokenScene; cast: Cast[]; style: Style; seed: string; offset?: number; captions?: Story['captions']}> = ({scene, cast, style, seed, offset = 0, captions = 'lines'}) => {
  const frame = useCurrentFrame() + offset;
  const {fps, width, height} = useVideoConfig();
  const seconds = frame / fps;
  const rate = Math.min(style.posesPerSecond, fps);
  const t = Math.floor(seconds * rate + 1e-6) / rate;
  const rift = riftAt(scene, t);
  const props = useMemo(() => {
    const blocking = inTheWay(scene, width / height, cast, style.body);
    return [...propsFor(scene.place, seed).filter((p) => !blocking(p)), ...placed(scene.props, scene.place, seed), ...covers(scene, cast, style.body.legWidth * style.body.scale), ...(rift.open ? hangingCity(seed) : [])];
  }, [scene, cast, seed, style, width, height, rift.open]);
  const look = useMemo(() => {
    const plain = lookOf(scene.place, scene.time, scene.weather);
    if (!style.cinematic) return plain;
    const [ground, ground2] = litGround(plain.ground, plain.ground2, scene.place === 'snow' || scene.weather === 'snowy' || scene.weather === 'snowing');
    return {...plain, ground, ground2};
  }, [style, scene.place, scene.time, scene.weather]);
  const rig = useMemo(() => (style.cinematic ? rigFor(scene.place, scene.time, scene.tone) : undefined), [style, scene.place, scene.time, scene.tone]);
  const known = scene.actors.filter((a) => cast.some((c) => c.id === a.who));
  const people = joined(scene.actors.flatMap((actor, i) => {
    const member = cast.find((c) => c.id === actor.who);
    const state = actorAt(actor, scene, i, t);
    const mouth = mouthAt(scene.lines, actor.who, t);
    if (mouth !== undefined) state.pose = {...state.pose, mouth};
    const ha = actor.action === 'laugh' ? laughAt(scene, t) : undefined;
    if (ha !== undefined) state.pose = {...state.pose, mouth: 0.35 + ha * 0.65, lean: -0.06 + ha * 0.06, nod: -0.12 + ha * 0.09};
    return member ? [{cast: member, state, size: actor.size, up: actor.up, blink: actor.eyes === 'closed' || (actor.blinkAt === undefined ? (t + i * 1.3) % 3.4 < 0.13 : t >= actor.blinkAt && t < actor.blinkAt + 0.3)}] : [];
  }), known.map((a) => a.action), style.body, t);
  const lights = lightsAt(scene, t);
  const jolt = joltAt(scene, t);
  const night = scene.time === 'night' || scene.place === 'moon';
  const mood = {night, lamp: night && lights.room > 0.5, hall: lights.hall > 0.5, jolt, visitor: scene.visitor, snow: scene.weather === 'snowy' || scene.weather === 'snowing', clock: clockAt(scene, t), earth: Boolean(scene.earth), t, open: scene.opens === undefined ? 0 : ease((t - scene.opens) / 1.3)};
  const shot = cameraAt(scene, t, width / height, cast, style.body);
  const before = cameraAt(scene, Math.max(0, t - 1 / fps), width / height, cast, style.body);
  // Heavy knocks shake the frame a little.
  shot.target = [shot.target[0], shot.target[1] + jolt * 0.012, shot.target[2]];
  // The camera steps with the poses, or a followed character would jitter against it.
  const world = {place: scene.place, look, props, people, mood, t, shot, before, follows: scene.camera.move === 'follow', lights, rig, angle: scene.camera.angle};
  const frames = Math.round(scene.seconds * fps);
  const line = scene.caption ? undefined : activeLine(scene, seconds);
  const said = line ? (line.subtitle ?? line.text) : '';
  const picture = scene.black ? null : (
    <Atmosphere scene={scene} t={seconds} lit={Boolean(rig)}>
      <Sky shot={shot} style={style} rig={rig} look={look} t={t} fireworks={scene.sky === 'fireworks'} earth={scene.earth} moons={scene.moons} />
      {style.engine === '3d' ? <World3D style={style} {...world} /> : <World2D style={style} {...world} />}
      {rig ? null : <Lighting scene={scene} shot={shot} people={people} lights={lights} t={t} />}
      {scene.phone ? <PhoneScreen look={style.text} phone={scene.phone} times={messageTimes(scene)} t={seconds} /> : null}
      {rig && !isIndoors(scene.place) ? <Sunbeams rig={rig} t={t} /> : null}
      {rift.flash > 0 || rift.open ? <AbsoluteFill style={{background: 'linear-gradient(#ffffff, #d9c8ff 60%, #9fb4ff)', mixBlendMode: 'screen', opacity: rift.flash}} /> : null}
      <Falling weather={scene.weather} t={t} />
      {style.vignette ? <Vignette amount={style.vignette} /> : null}
    </Atmosphere>
  );
  return (
    <AbsoluteFill style={scene.black ? {background: '#000'} : undefined}>
      {picture}
      {scene.title ? (scene.titleStyle === 'film' ? <FilmTitle look={style.text} text={scene.title} frame={frame} frames={frames} /> : <Title look={style.text} text={scene.title} frame={frame} frames={frames} />) : null}
      {scene.caption ? <Caption look={style.text} text={scene.caption} frame={frame} frames={frames} /> : null}
      {line && said && captions === 'words' ? <OneWord look={style.text} text={said} words={said === line.text ? line.words : undefined} frame={frame - line.start * fps} frames={frames} seconds={line.end - line.start} /> : null}
      {line && said && captions === 'small' ? <SmallCaption text={said} /> : null}
      {line && said && captions === 'lines' ? <Caption key={line.start} look={style.text} text={said} words={said === line.text ? line.words : undefined} frame={frame - line.start * fps} frames={(line.until - line.start) * fps} /> : null}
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

/** How much room someone talking needs at a second, 0 to 1. */
const talking = (speech: [number, number][], s: number) => speech.reduce((q, [a, b]) => Math.max(q, smooth(a - 0.35, a, s) * (1 - smooth(b, b + 0.5, s))), 0);

/** Effects step back while someone speaks, as the music does, and fade at the cut instead of stopping dead. */
const Effects: React.FC<{scene: SpokenScene}> = ({scene}) => {
  const {fps} = useVideoConfig();
  const speech = scene.lines.map((l): [number, number] => [l.start, l.end]);
  const buzzes = scene.phone ? messageTimes(scene).filter((_, i) => scene.phone?.messages[i].buzz).map((at) => ({sound: 'buzz' as const, at, volume: 0.8})) : [];
  return [...scene.sounds, ...buzzes].map(({sound, at, volume}, i) => (
    <Sequence key={i} name={`Sound: ${sound}`} from={Math.round(at * fps)} layout="none">
      <Audio src={staticFile(`sounds/${sound}.mp3`)} volume={(f) => volume * lerp(1, 0.45, talking(speech, at + f / fps)) * (1 - smooth(scene.seconds - 0.15, scene.seconds, at + f / fps))} />
    </Sequence>
  ));
};

/** `speech` lists when someone is talking, in seconds, so the music can make room. */
export const Music: React.FC<{file?: string; speech?: [number, number][]; silent?: [number, number][]; hush?: [number, number][]}> = ({file, speech = [], silent = [], hush = []}) => {
  const {durationInFrames, fps} = useVideoConfig();
  if (!file) return null;
  return (
    <Audio
      src={staticFile(`music/${file}`)}
      loop
      loopVolumeCurveBehavior="extend"
      volume={(f) => {
        const s = f / fps;
        if (silent.some(([a, b]) => s >= a - 0.05 && s < b)) return 0;
        // Music leaves quickly and comes back slowly.
        const hushed = hush.reduce((q, [a, b]) => Math.max(q, smooth(a - 0.5, a, s) * (1 - smooth(b, b + 1.4, s))), 0);
        const quiet = talking(speech, s);
        const fade = interpolate(f, [0, 0.3 * fps, durationInFrames - 1.2 * fps, durationInFrames - 1], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
        return fade * lerp(0.7, 0.16, quiet) * (1 - hushed * 0.75);
      }}
    />
  );
};

/** Seconds in each background sound, and how long one copy takes to melt into the next. */
const BED = 32;
const MELT = 2;

/** The sound of each place. It runs on through every shot there, and melts into the next place, so cuts are never heard. */
const Ambience: React.FC<{scenes: SpokenScene[]; starts: {start: number; frames: number}[]}> = ({scenes, starts}) => {
  const {durationInFrames, fps} = useVideoConfig();
  const total = durationInFrames / fps;
  const spans = scenes.map((scene, i) => ({
    beds: new Map(ambienceOf(scene)),
    from: starts[i].start / fps,
    calm: scene.hush ? 0.55 : 1,
    speech: scene.lines.map((l): [number, number] => [starts[i].start / fps + l.start, starts[i].start / fps + l.end]),
  }));
  const speech = spans.flatMap((s) => s.speech);
  const levelAt = (id: AmbienceId, s: number) => spans.reduce((level, {beds, from, calm}, i) => {
    const own = (beds.get(id) ?? 0) * calm;
    return i === 0 ? own : lerp(level, own, smooth(from - 0.25, from + 0.35, s));
  }, 0);
  const ids = [...new Set(spans.flatMap(({beds}) => [...beds.keys()]))];
  return ids.flatMap((id) =>
    Array.from({length: Math.ceil(total / (BED - MELT))}, (_, copy) => {
      const from = copy * (BED - MELT);
      return (
        <Sequence key={`${id}${copy}`} name={`Background: ${id}`} from={Math.round(from * fps)} durationInFrames={BED * fps} layout="none">
          <Audio
            src={staticFile(`ambience/${id}.mp3`)}
            volume={(f) => {
              const t = f / fps;
              const s = from + t;
              // Two copies share the loudness evenly while one melts into the other.
              const melt = Math.sin((Math.PI / 2) * (copy ? clamp(t / MELT) : 1)) * Math.cos((Math.PI / 2) * clamp((t - (BED - MELT)) / MELT));
              // It sits under the music, and lower still under speech.
              const ends = smooth(0, 0.4, s) * (1 - smooth(total - 1.2, total - 0.05, s));
              return levelAt(id, s) * melt * ends * 0.7 * lerp(1, 0.5, talking(speech, s));
            }}
          />
        </Sequence>
      );
    }),
  );
};

export const StoryVideo: React.FC<Story> = (props) => {
  const story = useMemo(() => voiced(props), [props]);
  const {fps} = useVideoConfig();
  const style = styles[story.style];
  const wipe = Math.round(fps * 0.5);
  const starts = sceneStarts(story, fps);
  const scenes = useMemo(() => directed({...story, scenes: story.scenes.map((s) => settled(s, story.cast))}, style.engine === '2d'), [story, style]);
  return (
    <AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
      {scenes.map((scene, i) => (
        <Sequence key={i} name={`Scene ${i + 1}: ${scene.place}`} from={starts[i].start} durationInFrames={starts[i].frames} premountFor={20}>
          <SceneView scene={scene} cast={story.cast} style={style} seed={story.seed} captions={story.captions} />
          <Speech lines={scene.lines} />
          <Effects scene={scene} />
        </Sequence>
      ))}
      {starts.map(({start}, i) => {
        const enter = story.scenes[i].enter ?? story.enter;
        if (i === 0 || enter === 'cut') return null;
        return (
          <Sequence key={`enter${i}`} name={enter} from={start - Math.round(wipe / 2)} durationInFrames={wipe}>
            {enter === 'wipe' ? <WipeNow color={style.text.accent} frames={wipe} /> : <FadeNow frames={wipe} />}
          </Sequence>
        );
      })}
      <Ambience scenes={story.scenes} starts={starts} />
      <Music file={story.music} speech={story.scenes.flatMap((scene, i) => scene.lines.map((l): [number, number] => [starts[i].start / fps + l.start, starts[i].start / fps + l.end]))} silent={story.scenes.flatMap((scene, i): [number, number][] => (scene.black ? [[starts[i].start / fps, (starts[i].start + starts[i].frames) / fps]] : []))} hush={story.scenes.flatMap((scene, i): [number, number][] => (scene.hush ? [[starts[i].start / fps, (starts[i].start + starts[i].frames) / fps]] : []))} />
    </AbsoluteFill>
  );
};

const WipeNow: React.FC<{color: string; frames: number}> = ({color, frames}) => <Wipe color={color} frame={useCurrentFrame()} frames={frames} />;

/** Down to black and up again. */
const FadeNow: React.FC<{frames: number}> = ({frames}) => (
  <AbsoluteFill style={{background: '#000', opacity: interpolate(useCurrentFrame(), [0, frames / 2, frames], [0, 1, 0], {extrapolateRight: 'clamp'})}} />
);
