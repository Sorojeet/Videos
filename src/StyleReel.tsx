import {AbsoluteFill, Sequence, useVideoConfig} from 'remotion';
import {styleIds, type Story} from './core/schema';
import {Music, SceneView} from './StoryVideo';
import {styles} from './styles';

export const REEL_SECONDS = 1.75;

/** One continuous scene that changes style every couple of seconds. */
export const StyleReel: React.FC<Story> = (story) => {
  const {fps, height} = useVideoConfig();
  const each = Math.round(REEL_SECONDS * fps);
  const scene = {...story.scenes[0], seconds: REEL_SECONDS * styleIds.length, title: undefined, caption: undefined, lines: []};
  return (
    <AbsoluteFill style={{background: '#000'}}>
      {styleIds.map((id, i) => {
        const {text, name} = styles[id];
        return (
          <Sequence key={id} name={name} from={i * each} durationInFrames={each}>
            <SceneView scene={scene} cast={story.cast} style={styles[id]} seed={story.seed} offset={i * each} />
            <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: height * 0.07}}>
              <div
                style={{
                  fontFamily: `'${text.font}'`,
                  fontSize: height * 0.065,
                  color: text.color,
                  background: text.panel,
                  borderRadius: Math.min(text.radius, height * 0.05),
                  borderBottom: `${height * 0.008}px solid ${text.accent}`,
                  padding: `${height * (0.012 + (text.drop ?? 0) * 0.065)}px ${height * 0.045}px ${height * 0.012}px`,
                  textTransform: text.uppercase ? 'uppercase' : 'none',
                }}
              >
                {name}
              </div>
            </AbsoluteFill>
          </Sequence>
        );
      })}
      <Music file={story.music} />
    </AbsoluteFill>
  );
};
