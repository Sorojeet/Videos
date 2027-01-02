import {isIndoors} from './places';
import type {AmbienceId, Scene} from './schema';

/** A background sound and how loud it plays. Every file is equally loud to begin with. */
type Bed = [AmbienceId, number];
type Setting = Pick<Scene, 'place' | 'time' | 'weather' | 'ambience' | 'black'>;

const places: Record<Scene['place'], (night: boolean) => Bed[]> = {
  meadow: (night) => (night ? [['crickets', 0.45], ['breeze', 0.6]] : [['breeze', 0.7], ['birds', 0.5]]),
  village: (night) => (night ? [['crickets', 0.25], ['breeze', 0.6]] : [['breeze', 0.6], ['birds', 0.4]]),
  city: (night) => [['traffic', night ? 0.65 : 1]],
  beach: () => [['waves', 1]],
  snow: () => [['wind', 0.8]],
  moon: () => [['space', 0.8]],
  bedroom: () => [['room', 0.35]],
  rooftop: (night) => [['traffic', night ? 0.4 : 0.7], ['breeze', 0.5]],
  kitchen: () => [['room', 0.25], ['fridge', 0.3]],
};

/** What is heard behind a scene, from where and when it is. A scene's own `ambience` replaces it. */
export const ambienceOf = ({place, time, weather, ambience, black}: Setting): Bed[] => {
  if (ambience) return ambience.map((id) => [id, 0.8]);
  if (black) return [];
  const usual = places[place](time === 'night');
  // There is no weather on the moon.
  if (place === 'moon') return usual;
  if (isIndoors(place)) return weather === 'rain' ? [...usual, ['raininside', 0.6]] : weather === 'snowing' ? [...usual, ['wind', 0.3]] : usual;
  // Birds and crickets keep quiet in bad weather.
  const still = usual.filter(([id]) => id !== 'birds' && id !== 'crickets');
  if (weather === 'rain') return [...still, ['rain', 1]];
  if (weather === 'snowing' || weather === 'snowy') return [...still.filter(([id]) => id !== 'breeze' && id !== 'wind'), ['wind', weather === 'snowing' ? 0.9 : 0.6]];
  return usual;
};
