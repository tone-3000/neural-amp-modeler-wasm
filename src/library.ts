/**
 * The open-source library kept in this repository: DI clips to play through
 * a model, impulse responses, and NAM A2 models. Each entry is a name and a
 * URL, served from the repository; nothing here is bundled.
 *
 *   import { models, irs, inputs } from 'neural-amp-modeler-wasm/library';
 */

/** Where the library is served from. */
export const LIBRARY_URL =
  'https://raw.githubusercontent.com/tone-3000/neural-amp-modeler-wasm/main/library';

export interface LibraryItem {
  name: string;
  url: string;
}

export interface LibraryIr extends LibraryItem {
  /** The wet/dry it is meant to be heard at: 1 for a cabinet. */
  mix: number;
}

const at = <T extends { file: string }>(folder: string, items: T[]) =>
  items.map(({ file, ...rest }) => ({
    ...rest,
    url: `${LIBRARY_URL}/${folder}/${encodeURIComponent(file)}`,
  }));

/** DI recordings (guitar and bass, 48 kHz mono). */
export const inputs: LibraryItem[] = at('inputs', [
  { name: 'Brit - Guitar', file: 'Brit - Guitar.wav' },
  { name: 'Celestial - Guitar', file: 'Celestial - Guitar.wav' },
  { name: 'Cream - Guitar', file: 'Cream - Guitar.wav' },
  { name: 'Decapitated - Guitar', file: 'Decapitated - Guitar.wav' },
  { name: 'Downtown - Bass', file: 'Downtown - Bass.wav' },
  { name: "Drivin' - Bass", file: "Drivin' - Bass.wav" },
  { name: 'Fast Thrash - Guitar', file: 'Fast Thrash - Guitar.wav' },
  { name: 'Fear - Guitar', file: 'Fear - Guitar.wav' },
  { name: 'Frogger - Bass', file: 'Frogger - Bass.wav' },
  { name: 'Garden - Bass', file: 'Garden - Bass.wav' },
  { name: 'Groove Thrash - Guitar', file: 'Groove Thrash - Guitar.wav' },
  { name: 'Hammer Lead - Guitar', file: 'Hammer Lead - Guitar.wav' },
  { name: 'Harmonics - Guitar', file: 'Harmonics - Guitar.wav' },
  { name: 'Honky - Guitar', file: 'Honky - Guitar.wav' },
  { name: 'Hotrod - Guitar', file: 'Hotrod - Guitar.wav' },
  { name: 'Jazz Hop - Guitar', file: 'Jazz Hop - Guitar.wav' },
  { name: 'Jazz Trot - Guitar', file: 'Jazz Trot - Guitar.wav' },
  { name: 'John - Guitar', file: 'John - Guitar.wav' },
  { name: 'Lunar - Guitar', file: 'Lunar - Guitar.wav' },
  { name: 'Mayer - Guitar', file: 'Mayer - Guitar.wav' },
  { name: 'Metalcore - Guitar', file: 'Metalcore - Guitar.wav' },
  { name: 'Pluck - Guitar', file: 'Pluck - Guitar.wav' },
  { name: 'Pop Punk - Guitar', file: 'Pop Punk - Guitar.wav' },
  { name: 'Power - Guitar', file: 'Power - Guitar.wav' },
  { name: 'Power Thrash - Guitar', file: 'Power Thrash - Guitar.wav' },
  { name: 'Progression -  Guitar', file: 'Progression -  Guitar.wav' },
  { name: 'Raid - Guitar', file: 'Raid - Guitar.wav' },
  { name: "Rollin' - Bass", file: "Rollin' - Bass.wav" },
  { name: 'Rotary - Guitar', file: 'Rotary - Guitar.wav' },
  { name: 'Slide Lead - Guitar', file: 'Slide Lead - Guitar.wav' },
  { name: "Smokin' - Bass", file: "Smokin' - Bass.wav" },
  { name: 'Smooth - Guitar', file: 'Smooth - Guitar.wav' },
  { name: 'Stroke - Guitar', file: 'Stroke - Guitar.wav' },
  { name: 'Tomb - Guitar', file: 'Tomb - Guitar.wav' },
]);

/** Speaker cabinets, then reverbs. */
export const irs: LibraryIr[] = at('irs', [
  { name: 'Mesa 412 OS', file: 'mesa.wav', mix: 1 },
  { name: 'Celestion G12 Vintage', file: 'celestion.wav', mix: 1 },
  { name: 'Eminence Governor', file: 'eminence.wav', mix: 1 },
  { name: 'Ampeg 8x10', file: 'ampeg.wav', mix: 1 },
  { name: 'EMT 140 Plate Reverb', file: 'plate.wav', mix: 0.3 },
  { name: 'Fender Spring Reverb', file: 'spring.wav', mix: 0.35 },
]);

/** NAM A2 captures of amplifiers. */
export const models: LibraryItem[] = at('models', [
  { name: 'Fender Deluxe Reverb', file: 'deluxe-a2.nam' },
  { name: 'Marshall JCM800', file: 'jcm.nam' },
  { name: 'Vox AC10', file: 'ac10.nam' },
  { name: 'Dumble Overdrive Special', file: 'dumble.nam' },
  { name: 'Ampeg V-2', file: 'ampeg.nam' },
  { name: 'Boosted EVH 5153', file: '5153.nam' },
  { name: 'Roland JC-120', file: 'jc.nam' },
]);
