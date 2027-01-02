import type {ReactNode} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import {ease} from '../core/math';
import type {Call} from '../core/schema';

/** What a video call puts round the picture: the edge of the phone, who it is, how long it has lasted, and the buttons. */
export const CallScreen: React.FC<{call: Call; t: number}> = ({call, t}) => {
  const {width, height} = useVideoConfig();
  const u = Math.min(width, height) / 100;
  const tall = height > width;
  const [m, s] = call.since.split(':').map(Number);
  const passed = m * 60 + s + Math.floor(t);
  const clock = `${Math.floor(passed / 60)}:${String(passed % 60).padStart(2, '0')}`;
  const button = (key: string, color: string, icon: ReactNode) => (
    <div key={key} style={{width: u * 7.4, height: u * 7.4, borderRadius: '50%', background: color, display: 'grid', placeItems: 'center'}}>
      <svg width={u * 4} height={u * 4} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
    </div>
  );
  return (
    <AbsoluteFill style={{fontFamily: "'Outfit'", color: '#ffffff'}}>
      <div style={{position: 'absolute', inset: 0, borderRadius: u * 8, boxShadow: `0 0 0 ${u * 9}px #05070d`}} />
      <div style={{position: 'absolute', inset: u * 1.6, borderRadius: u * 6.4, boxShadow: `0 0 0 ${u * 1.7}px #05070d, inset 0 0 0 ${u * 0.25}px #3a4258`}} />
      <div style={{position: 'absolute', left: u * 6, top: u * 5, display: 'flex', alignItems: 'center', gap: u * 1.6, padding: `${u}px ${u * 2.4}px`, borderRadius: u * 4, background: 'rgba(5, 7, 13, 0.5)', fontSize: u * 3.5}}>
        <span style={{width: u * 1.4, height: u * 1.4, borderRadius: '50%', background: '#4ade80', opacity: 0.6 + 0.4 * Math.sin(t * 4)}} />
        <span>{call.name}</span>
        <span style={{opacity: 0.75, fontVariantNumeric: 'tabular-nums'}}>{clock}</span>
      </div>
      <div style={{position: 'absolute', ...(tall ? {top: u * 5, right: u * 6} : {right: u * 5.5, top: 0, bottom: 0}), display: 'flex', flexDirection: tall ? 'row' : 'column', justifyContent: 'center', gap: u * 3}}>
        {button('turn', 'rgba(5, 7, 13, 0.5)', <path d="M4 11a8 8 0 0 1 14-4l2 2M20 4v5h-5M20 13a8 8 0 0 1-14 4l-2-2M4 20v-5h5" />)}
        {button('end', '#e5342e', <path d="M4 15v-2c4-4 12-4 16 0v2h-4v-2.4c-2.5-.8-5.5-.8-8 0V15z" fill="#ffffff" />)}
        {button('mic', 'rgba(5, 7, 13, 0.5)', <path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4" />)}
      </div>
    </AbsoluteFill>
  );
};

/** The picture swings round as the phone changes to its other camera. */
export const Flip: React.FC<{t: number; children: ReactNode}> = ({t, children}) => {
  const p = ease(t / 0.45);
  return (
    <AbsoluteFill style={{background: '#05070d', perspective: 2400}}>
      <AbsoluteFill style={p < 1 ? {transform: `rotateY(${(1 - p) * -88}deg)`, filter: `blur(${(1 - p) * 14}px)`} : undefined}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};
