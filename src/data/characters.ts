import type { AvatarGender } from '@/store/authStore';

export interface CharacterOption {
  name: string;
  gender: AvatarGender;
  imagePath: string;
  // Name of the character's GLB in public/models-3d/avatars/<woman|man> (and the value saved as avatarName).
  glbName: string;
  // Real height of the model in metres (the camera aims at the head of each character).
  height: number;
  // Where the face is in the sprite (pixels of its 819x1024 image): centre x, centre y and the side of the square that
  // frames it. Used for the round thumbnails (CharacterThumb).
  face: readonly [number, number, number];
  // The people the character belongs to: its description is shown on the selection screen.
  race: RaceId;
}

export type RaceId = 'draconiano' | 'elfo' | 'enano' | 'gnomo' | 'humano' | 'tiflin';

export interface Race {
  // Name of the people in the admin panel and the CSV, e.g. «Gnomos».
  name: string;
  // Three words that sum up what they are good at, shown as chips over the description (the same for both genders).
  traits: readonly [string, string, string];
  // How the people is called as a whole («Los gnomos», «Las gnomas») and its description, one for each gender.
  people: Record<AvatarGender, string>;
  description: Record<AvatarGender, string>;
}

// Written by Universidad y Culturas (the male versions first, the female ones on 2026-12-04) so that students choose a
// character for who it is, not only for its looks. Every character plays the same: the description is about origin and
// personality, not about different abilities in the game. The picture is enough for the looks.
export const RACES: Record<RaceId, Race> = {
  tiflin: {
    name: 'Tiefling',
    traits: ['Astucia', 'Persuasión', 'Intuición'],
    people: { male: 'Los tiefling', female: 'Las tiefling' },
    description: {
      male: 'Son criaturas de apariencia humana con ascendencia de algún ser infernal. Son conocidos por su astucia, persuasión y encanto personal, lo que los convierte en excelentes negociadores y líderes inspiradores. Poseen una gran intuición para reconocer emociones e intenciones ajenas, además de una notable resistencia a las temperaturas extremas y ciertas formas de magia.',
      female:
        'Son criaturas de apariencia humana con ascendencia de algún ser infernal. Son conocidas por su astucia, persuasión y encanto personal, lo que las convierte en excelentes negociadoras y lideresas inspiradoras. Poseen una gran intuición para reconocer emociones e intenciones ajenas, además de una notable resistencia a las temperaturas extremas y ciertas formas de magia.',
    },
  },
  humano: {
    name: 'Humanos',
    traits: ['Adaptabilidad', 'Aprendizaje', 'Perseverancia'],
    people: { male: 'Los humanos', female: 'Las humanas' },
    description: {
      male: 'Los humanos son la más adaptable, flexible y ambiciosa de todas las razas comunes, y poseen diversos gustos, moralidades, costumbres y hábitos. Descienden de pioneros y conquistadores que llegaron al reino hace mucho tiempo. Se destacan por su capacidad de aprendizaje, resolución de problemas y facilidad para adaptarse a entornos desconocidos. Su perseverancia y versatilidad les permiten afrontar casi cualquier desafío.',
      female:
        'Las humanas son la más adaptable, flexible y ambiciosa de todas las razas comunes, y poseen diversos gustos, moralidades, costumbres y hábitos. Descienden de pioneros y conquistadores que llegaron al reino hace mucho tiempo. Se destacan por su capacidad de aprendizaje, resolución de problemas y facilidad para adaptarse a entornos desconocidos. Su perseverancia y versatilidad les permiten afrontar casi cualquier desafío.',
    },
  },
  gnomo: {
    name: 'Gnomos',
    traits: ['Ingenio', 'Curiosidad', 'Creatividad'],
    people: { male: 'Los gnomos', female: 'Las gnomas' },
    description: {
      male: 'Son pequeñas criaturas, pero grandes en el disfrute de la vida; les encanta explorar, investigar, crear y jugar. Saben que no todas las razas gozan de su sentido del humor, pero aun así disfrutan de su compañía. Son ingeniosos, curiosos y creativos, con una extraordinaria facilidad para inventar objetos, resolver acertijos y encontrar soluciones poco convencionales. Su imaginación los lleva a experimentar constantemente.',
      female:
        'Son pequeñas criaturas, pero grandes en el disfrute de la vida; les encanta explorar, investigar, crear y jugar. Saben que no todas las razas gozan de su sentido del humor, pero aun así disfrutan de su compañía. Son ingeniosas, curiosas y creativas, con una extraordinaria facilidad para inventar objetos, resolver acertijos y encontrar soluciones poco convencionales. Su imaginación las lleva a experimentar constantemente.',
    },
  },
  enano: {
    name: 'Enanos',
    traits: ['Fortaleza', 'Disciplina', 'Lealtad'],
    people: { male: 'Los enanos', female: 'Las enanas' },
    description: {
      male: 'Son poco dados a las risas y a las bromas y suelen mostrarse recelosos con los desconocidos, aunque son generosos con quienes ganan su confianza. Se dice que fueron forjados con hierro y mithril en la forja de las almas, en el corazón de las montañas, lo que los hace muy fuertes y resistentes. Son disciplinados, perseverantes y excelentes artesanos. Su pensamiento estratégico y su lealtad los convierten en grandes protectores.',
      female:
        'Son poco dadas a las risas y a las bromas y suelen mostrarse recelosas con los desconocidos, aunque son generosas con quienes ganan su confianza. Se dice que fueron forjadas con hierro y mithril en la forja de las almas, en el corazón de las montañas, lo que las hace muy fuertes y resistentes. Son disciplinadas, perseverantes y excelentes artesanas. Su pensamiento estratégico y su lealtad las convierten en grandes protectoras.',
    },
  },
  elfo: {
    name: 'Elfos',
    traits: ['Agilidad', 'Observación', 'Naturaleza'],
    people: { male: 'Los elfos', female: 'Las elfas' },
    description: {
      male: 'Son una de las razas más enigmáticas y esbeltas del reino; tienden a ser un poco más bajos y delgados que los humanos. Son amables y mantienen una conexión especial con la naturaleza. Se dice que hace muchos años llegaron directamente desde el reino de las hadas. Poseen sentidos agudos, gran agilidad y una extraordinaria capacidad de observación. Son conocedores de plantas y animales, y tienen una especial afinidad por la magia natural.',
      female:
        'Son una de las razas más enigmáticas y esbeltas del reino; tienden a ser un poco más bajas y delgadas que los humanos. Son amables y mantienen una conexión especial con la naturaleza. Se dice que hace muchos años llegaron directamente desde el reino de las hadas. Poseen sentidos agudos, gran agilidad y una extraordinaria capacidad de observación. Son conocedoras de plantas y animales, y tienen una especial afinidad por la magia natural.',
    },
  },
  draconiano: {
    name: 'Draconianos',
    traits: ['Fuerza', 'Valentía', 'Honor'],
    people: { male: 'Los draconianos', female: 'Las draconianas' },
    description: {
      male: 'Conocidos como hombres-dragón, fueron creados mediante un ritual mágico a partir de los huevos de dragón encontrados tras su desaparición. Son pocos los que habitan estas tierras y su destreza en la batalla es única. Se distinguen por su fuerza extraordinaria, resistencia e instinto de combate. Algunos pueden liberar energía elemental mediante su aliento. Son valientes, disciplinados y orgullosos, con un profundo sentido del honor y la protección de sus aliados.',
      female:
        'Conocidas como mujer-dragón, fueron creadas mediante un ritual mágico a partir de los huevos de dragón encontrados tras su desaparición. Son pocas las que habitan estas tierras y su destreza en la batalla es única. Se distinguen por su fuerza extraordinaria, resistencia e instinto de combate. Algunas pueden liberar energía elemental mediante su aliento. Son valientes, disciplinadas y orgullosas, con un profundo sentido del honor y la protección de sus aliados.',
    },
  },
};

export const CHARACTERS: CharacterOption[] = [
  { name: 'Draconiana', gender: 'female', imagePath: '/sprites-2d/woman/Draconiana.png', glbName: 'Draconiana', height: 1.8, face: [345, 156, 233], race: 'draconiano' },
  { name: 'Elfa', gender: 'female', imagePath: '/sprites-2d/woman/Elfa.png', glbName: 'Elfa', height: 1.74, face: [414, 177, 220], race: 'elfo' },
  { name: 'Enana', gender: 'female', imagePath: '/sprites-2d/woman/Enana.png', glbName: 'Enana', height: 1.3, face: [393, 440, 190], race: 'enano' },
  { name: 'Gnoma', gender: 'female', imagePath: '/sprites-2d/woman/Gnomo.png', glbName: 'Gnoma', height: 1.0, face: [411, 405, 197], race: 'gnomo' },
  { name: 'Humana', gender: 'female', imagePath: '/sprites-2d/woman/Humana.png', glbName: 'Humana', height: 1.68, face: [412, 171, 235], race: 'humano' },
  { name: 'Tiefling (Mujer)', gender: 'female', imagePath: '/sprites-2d/woman/Tiflin.png', glbName: 'TiflinMujer', height: 1.68, face: [418, 138, 252], race: 'tiflin' },
  { name: 'Draconiano', gender: 'male', imagePath: '/sprites-2d/man/Draconiano.png', glbName: 'Draconiano', height: 1.9, face: [425, 175, 215], race: 'draconiano' },
  { name: 'Elfo', gender: 'male', imagePath: '/sprites-2d/man/Elfo.png', glbName: 'Elfo', height: 1.82, face: [368, 247, 221], race: 'elfo' },
  { name: 'Enano', gender: 'male', imagePath: '/sprites-2d/man/Enano.png', glbName: 'Enano', height: 1.35, face: [386, 480, 180], race: 'enano' },
  { name: 'Gnomo', gender: 'male', imagePath: '/sprites-2d/man/Gnomo.png', glbName: 'Gnomo', height: 1.05, face: [400, 430, 197], race: 'gnomo' },
  { name: 'Humano', gender: 'male', imagePath: '/sprites-2d/man/Humano.png', glbName: 'Humano', height: 1.78, face: [391, 143, 253], race: 'humano' },
  { name: 'Tiefling (Hombre)', gender: 'male', imagePath: '/sprites-2d/man/Tiflin.png', glbName: 'TiflinHombre', height: 1.78, face: [399, 160, 232], race: 'tiflin' },
];

// The people of a saved character, or null while it has none (or an unknown one): for the admin panel and the CSV,
// where the choice is read for what the student chose, not only for the picture.
export function raceOfAvatar(avatarName: string | undefined): Race | null {
  const character = CHARACTERS.find((candidate) => candidate.glbName === avatarName);
  return character ? RACES[character.race] : null;
}

// Who a character is, in its own gender: its people («Las gnomas»), what it is good at and its description. Shown when
// choosing it, in the profile and in the manual.
export function characterStory(character: CharacterOption) {
  const race = RACES[character.race];
  return { people: race.people[character.gender], traits: race.traits, description: race.description[character.gender] };
}

// «Tiefling (Mujer)» → «Tiefling»: where the gender is already written next to it.
export const shortName = (character: CharacterOption) => character.name.replace(/ \((Mujer|Hombre)\)$/, '');

// Used when the profile has no (or an unknown) character, e.g. while the selection screen is still pending.
export const DEFAULT_CHARACTER = CHARACTERS[1];

export const findCharacter = (avatarName: string | undefined): CharacterOption =>
  CHARACTERS.find((character) => character.glbName === avatarName) ?? DEFAULT_CHARACTER;

// Folder shared by the models and the animation clips of each gender.
export const genderFolder = (gender: AvatarGender) => (gender === 'male' ? 'man' : 'woman');

export const avatarModelUrl = (avatarName: string | undefined) => {
  const character = findCharacter(avatarName);
  return `/models-3d/avatars/${genderFolder(character.gender)}/${character.glbName}.glb`;
};

// A character lost to a third "bajo" can never be chosen again. If every character has been lost, the whole cast
// becomes available once more: the player must always be able to return.
export function availableCharacters(lostCharacters: readonly string[] | undefined): CharacterOption[] {
  const lost = new Set(lostCharacters ?? []);
  const free = CHARACTERS.filter((character) => !lost.has(character.glbName));
  return free.length ? free : CHARACTERS;
}
