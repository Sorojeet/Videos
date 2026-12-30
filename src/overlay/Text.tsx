import {AbsoluteFill, interpolate, spring, useVideoConfig} from 'remotion';
import type {TextLook} from '../styles/types';

type Props = {look: TextLook; text: string; frame: number; frames: number};

const edge = (color: string | undefined, width: number): React.CSSProperties =>
  color ? {WebkitTextStroke: `${width}px ${color}`, paintOrder: 'stroke fill'} : {};

export const Title: React.FC<Props> = ({look, text, frame, frames}) => {
  const {fps, width, height} = useVideoConfig();
  const size = Math.min(width * 0.086, height * 0.15) * (look.titleScale ?? 1);
  const out = interpolate(frame, [frames - 0.4 * fps, frames - 0.1 * fps], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{alignItems: 'center', top: height * 0.1, opacity: out}}>
      <div style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: `0 ${size * 0.28}px`, maxWidth: '88%', rotate: `${look.tilt ?? 0}deg`}}>
        {text.split(/\s+/).map((word, i) => {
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

/** A panel of colour that sweeps across the cut between two scenes. */
export const Wipe: React.FC<{color: string; frame: number; frames: number}> = ({color, frame, frames}) => {
  const x = interpolate(frame, [0, frames], [-135, 135]);
  return <AbsoluteFill style={{background: color, translate: `${x}% 0`, transform: 'skewX(-12deg) scaleX(1.3)'}} />;
};
