import {Composition, Folder} from 'remotion';
import {formats, storySchema, styleIds, type Story} from './core/schema';
import {voiced} from './core/voice';
import {sceneStarts, StoryVideo} from './StoryVideo';
import {REEL_SECONDS, StyleReel} from './StyleReel';
import {stories} from './stories';

const FPS = 30;

const measure = ({props}: {props: Story}) => {
  const [width, height] = formats[props.format];
  const sceneFrames = sceneStarts(voiced(props), FPS);
  const last = sceneFrames.at(-1);
  // Passed along so that scripts/sheet.mjs can find each scene.
  return {props: {...props, sceneFrames}, width, height, fps: FPS, durationInFrames: last ? last.start + last.frames : 1};
};

export const Root: React.FC = () => {
  const demo = stories.find((s) => s.id === 'demo') ?? stories[0];
  return (
    <>
      <Folder name="Stories">
        {stories.map(({id, story}) => (
          <Composition key={id} id={id} component={StoryVideo} schema={storySchema} defaultProps={story} calculateMetadata={measure} />
        ))}
      </Folder>
      <Folder name="Styles">
        {styleIds.map((style) => (
          <Composition key={style} id={`style-${style}`} component={StoryVideo} schema={storySchema} defaultProps={{...demo.story, style}} calculateMetadata={measure} />
        ))}
        <Composition
          id="style-reel"
          component={StyleReel}
          schema={storySchema}
          defaultProps={demo.story}
          calculateMetadata={(input) => ({...measure(input), durationInFrames: Math.round(REEL_SECONDS * FPS) * styleIds.length})}
        />
      </Folder>
    </>
  );
};
