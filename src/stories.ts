import {storySchema, type Story} from './core/schema';

const files = require.context('../stories', false, /\.json$/);

/** Every JSON file in /stories, checked. A mistake names the file and the field. */
export const stories: {id: string; story: Story}[] = files.keys().map((key) => {
  const id = key.replace(/^\.\/|\.json$/g, '');
  const result = storySchema.safeParse(files(key));
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  ${i.path.join('.') || 'story'}: ${i.message}`);
    throw new Error(`stories/${id}.json has a problem:\n${problems.join('\n')}`);
  }
  return {id, story: result.data};
});
