import {AbsoluteFill, useVideoConfig} from 'remotion';
import {arrive} from '../core/drama';
import type {Phone} from '../core/schema';
import type {TextLook} from '../styles/types';

/** A phone held up to the viewer. `times` is the second each message lands. */
export const PhoneScreen: React.FC<{look: TextLook; phone: Phone; times: number[]; t: number}> = ({look, phone, times, t}) => {
  const {width, height} = useVideoConfig();
  const h = Math.min(height * 0.66, width * 1.5);
  const w = h * 0.54;
  const u = w / 100;
  const landed = times.filter((at) => t >= at && phone.messages[times.indexOf(at)].buzz);
  const since = landed.length ? t - Math.max(...landed) : 9;
  // The phone rattles as it buzzes.
  const buzz = since < 0.55 ? Math.sin(since * 150) * (1 - since / 0.55) : 0;
  const renamed = phone.becomes !== undefined ? arrive(phone.becomesAt, t, 0.12) : 0;
  const name = renamed > 0.5 ? (phone.becomes ?? '') : phone.from;
  const unknown = /^unknown/i.test(name);
  // The name breaks up for a moment as it changes.
  const glitch = phone.becomes !== undefined && Math.abs(t - phone.becomesAt - 0.1) < 0.3 ? Math.sin(t * 90) : 0;
  const bubble = (text: string, key: string, at?: number) => {
    const p = at === undefined ? 1 : arrive(at, t, 0.2);
    if (p <= 0) return null;
    return (
      <div key={key} style={{alignSelf: 'flex-start', maxWidth: '92%', marginTop: u * 3 * p, padding: `${u * 3}px ${u * 4.4}px`, borderRadius: `${u * 5}px ${u * 5}px ${u * 5}px ${u * 1.2}px`, background: at === undefined ? '#1c2233' : '#2a3350', color: at === undefined ? '#8f97ab' : '#f6f7fb', fontSize: u * 7.8, lineHeight: 1.28, textWrap: 'pretty', opacity: p, translate: `0 ${(1 - p) * u * 8}px`}}>
        {text}
      </div>
    );
  };
  return (
    <AbsoluteFill style={{alignItems: 'center', background: 'rgba(3, 5, 12, 0.72)', fontFamily: `'${look.font}'`}}>
      <div style={{position: 'absolute', width: w * 2.2, height: h * 1.3, top: height * 0.08 - h * 0.15, background: 'radial-gradient(closest-side, rgba(120, 160, 255, 0.28), transparent)'}} />
      <div style={{position: 'absolute', top: height * 0.08, width: w, height: h, borderRadius: u * 11, background: '#05070d', border: `${u * 0.8}px solid #3a4258`, boxSizing: 'border-box', padding: u * 2.6, translate: `${buzz * u * 1.3}px ${(1 - arrive(-0.1, t, 0.35)) * height * 0.04}px`, rotate: `${buzz * 0.5}deg`}}>
        <div style={{position: 'relative', width: '100%', height: '100%', borderRadius: u * 8.5, overflow: 'hidden', background: 'linear-gradient(#10141f, #0a0d16)', display: 'flex', flexDirection: 'column', color: '#f6f7fb'}}>
          <div style={{display: 'flex', justifyContent: 'space-between', padding: `${u * 3}px ${u * 7}px 0`, fontSize: u * 5.2}}>
            <span>{phone.clock}</span>
            <span style={{width: u * 9, height: u * 4.4, marginTop: u * 1.6, border: `${u * 0.6}px solid #f6f7fb`, borderRadius: u * 1.2, boxSizing: 'border-box', padding: u * 0.5}}>
              <span style={{display: 'block', width: '22%', height: '100%', background: '#ff5147'}} />
            </span>
          </div>
          <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: u * 1.6, padding: `${u * 3}px 0 ${u * 4}px`, borderBottom: `${u * 0.4}px solid #232a3d`}}>
            <div style={{width: u * 17, height: u * 17, borderRadius: '50%', background: !unknown ? look.accent : '#39425c', display: 'grid', placeItems: 'center', fontSize: u * 9.5}}>{unknown ? '?' : name[0]}</div>
            <div style={{fontSize: u * (unknown ? 7 : 11), lineHeight: 1.15, translate: `${glitch * u * 2}px 0`, textShadow: glitch ? `${u * 1.2}px 0 #ff2b3d, ${-u * 1.2}px 0 #37d5ff` : 'none'}}>{name}</div>
          </div>
          <div style={{flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', padding: `${u * 2}px ${u * 4.5}px`}}>
            {phone.earlier.map((text, i) => bubble(text, `e${i}`))}
            {phone.messages.map(({text}, i) => bubble(text, `m${i}`, times[i]))}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
