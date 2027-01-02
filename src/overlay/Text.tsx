import {AbsoluteFill, interpolate, spring, useVideoConfig} from 'remotion';
import type {TextLook} from '../styles/types';

type Props = {look: TextLook; text: string; frame: number; frames: number};

const edge = (color: string | undefined, width: number): React.CSSProperties =>
  color ? {WebkitTextStroke: `${width}px ${color}`, paintOrder: 'stroke fill'} : {};

export const Title: React.FC<Props> = ({look, text, frame, frames}) => {
  const {fps, width, height} = useVideoConfig();
  const size = Math.min(width * 0.086, height * 0.15) * (look.titleScale ?? 1);
  const out = interpolate(frame, [frames - 0.4 * fps, frames - 0.1 * fps], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  // A new line in the text starts a new row.
  const rows = text.split('\n').map((row) => row.split(/\s+/));
  return (
    <AbsoluteFill style={{alignItems: 'center', top: height * 0.1, opacity: out}}>
      {rows.map((row, r) => (
      <div key={r} style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: `0 ${size * 0.28}px`, maxWidth: '88%', rotate: `${look.tilt ?? 0}deg`}}>
        {row.map((word, w) => {
          const i = w + rows.slice(0, r).flat().length;
          const pop = look.calm ? 1 : spring({frame: frame - 6 - i * 4, fps, config: {damping: 11, stiffness: 140}});
          const seen = look.calm ? interpolate(frame, [6 + i * 5, 24 + i * 5], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : 1;
          return (
            <span
              key={i}
              style={{
                fontFamily: `'${look.font}'`,
                fontSize: size,
                lineHeight: 1.08,
                color: '#ffffff',
                textTransform: look.uppercase ? 'uppercase' : 'none',
                opacity: seen,
                scale: `${pop}`,
                translate: `0 ${(1 - pop) * size * 0.5}px`,
                filter: `drop-shadow(0 ${size * 0.05}px 0 ${look.edge ?? '#00000040'})`,
                ...edge(look.edge ?? '#1f2338', size * 0.12),
              }}
            >
              {word}
            </span>
          );
        })}
      </div>
      ))}
    </AbsoluteFill>
  );
};

/** A film's title card: widely spaced letters that fade in slowly in the middle and drift apart. */
export const FilmTitle: React.FC<Props> = ({text, frame, frames}) => {
  const {fps, width, height} = useVideoConfig();
  const rows = text.split('\n');
  const size = Math.min(height * 0.16, (width * 1.05) / Math.max(...rows.map((row) => row.length)));
  const seen = interpolate(frame, [0.2 * fps, 1.6 * fps, frames - 0.9 * fps, frames - 0.1 * fps], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const spacing = 0.2 + 0.07 * (frame / frames);
  return (
    <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', opacity: seen}}>
      {rows.map((row, i) => (
        // The space after the last letter would push the row off centre.
        <div key={i} style={{fontFamily: "'Outfit Light'", fontSize: size, lineHeight: 1.35, letterSpacing: `${spacing}em`, marginRight: `-${spacing}em`, whiteSpace: 'nowrap', color: '#f6f1ea', textTransform: 'uppercase', textShadow: `0 0 ${size * 0.5}px rgba(255, 70, 60, 0.55)`}}>{row}</div>
      ))}
    </AbsoluteFill>
  );
};

/** `words` gives the second each word is spoken. Without it, words appear at reading speed. */
export const Caption: React.FC<Props & {words?: number[]}> = ({look, text, frame, frames, words: spoken}) => {
  const {fps, width, height} = useVideoConfig();
  const size = Math.min(width * 0.046, height * 0.05);
  const words = text.split(/\s+/);
  // Words arrive at reading speed, but always finish well before the scene does.
  const perWord = Math.min(0.24 * fps, (frames * 0.6) / words.length);
  const start = 0.3 * fps;
  const enter = look.calm ? 1 : spring({frame: frame - 2, fps, config: {damping: 16}});
  const out = interpolate(frame, [frames - 0.35 * fps, frames - 0.1 * fps], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) * (look.calm ? interpolate(frame, [0, 6], [0, 1], {extrapolateRight: 'clamp'}) : 1);
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: height * (height > width ? 0.16 : 0.07), opacity: out}}>
      <div
        style={{
          fontFamily: `'${look.font}'`,
          fontSize: size,
          lineHeight: 1.25,
          color: look.color,
          background: look.panel,
          borderRadius: Math.min(look.radius, size),
          borderBottom: `${size * 0.12}px solid ${look.accent}`,
          textTransform: look.uppercase ? 'uppercase' : 'none',
          padding: `${size * (0.32 + (look.drop ?? 0))}px ${size * 0.75}px ${size * 0.32}px`,
          maxWidth: '84%',
          textAlign: 'center',
          textWrap: 'balance',
          rotate: `${look.tilt ?? 0}deg`,
          translate: `0 ${(1 - enter) * height * 0.2}px`,
        }}
      >
        {words.map((word, i) => {
          const from = spoken?.[i] === undefined ? start + i * perWord : spoken[i] * fps - 2;
          const said = interpolate(frame, [from, from + 4], [0.25, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          return (
            <span key={i} style={{opacity: said}}>
              {word}{' '}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/** A film subtitle: small, still, and with no panel. A dark edge and a soft shadow keep it readable over a bright picture. */
export const SmallCaption: React.FC<{text: string}> = ({text}) => {
  const {width, height} = useVideoConfig();
  const size = Math.min(width, height) * 0.043;
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: height * (height > width ? 0.17 : 0.07)}}>
      <div style={{fontFamily: "'Outfit'", fontSize: size, lineHeight: 1.3, color: '#ffffff', maxWidth: '78%', textAlign: 'center', textWrap: 'balance', filter: `drop-shadow(0 ${size * 0.04}px ${size * 0.12}px rgba(0, 0, 0, 0.75))`, ...edge('#0b0d14', size * 0.13)}}>{text}</div>
    </AbsoluteFill>
  );
};

/** One big word at a time, popping in as it is spoken. `seconds` is how long the line lasts. */
export const OneWord: React.FC<Props & {words?: number[]; seconds: number}> = ({look, text, frame, words: spoken, seconds}) => {
  const {fps, width, height} = useVideoConfig();
  const words = text.split(/\s+/);
  const starts = words.map((_, i) => (spoken?.[i] ?? (i * seconds) / words.length) * fps - 1);
  const now = Math.max(0, starts.findLastIndex((s) => s <= frame));
  const word = words[now].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}!?%]+$/gu, '');
  const age = frame - starts[now];
  const pop = look.calm ? 1 : interpolate(age, [0, 2, 4], [0.72, 1.08, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  // Long words shrink to fit.
  const size = Math.min(width * 0.115, height * 0.11, (width * 1.45) / Math.max(1, word.length));
  return (
    <AbsoluteFill style={{alignItems: 'center', top: height * (height > width ? 0.63 : 0.76)}}>
      <span style={{fontFamily: `'${look.font}'`, fontSize: size, lineHeight: 1, color: '#ffffff', textTransform: look.uppercase ? 'uppercase' : 'none', scale: `${pop}`, filter: `drop-shadow(0 ${size * 0.05}px 0 #00000059)`, ...edge(look.edge ?? '#141016', size * 0.2)}}>
        {word}
      </span>
    </AbsoluteFill>
  );
};

/** A panel of colour that sweeps across the cut between two scenes. */
export const Wipe: React.FC<{color: string; frame: number; frames: number}> = ({color, frame, frames}) => {
  const x = interpolate(frame, [0, frames], [-135, 135]);
  return <AbsoluteFill style={{background: color, translate: `${x}% 0`, transform: 'skewX(-12deg) scaleX(1.3)'}} />;
};
