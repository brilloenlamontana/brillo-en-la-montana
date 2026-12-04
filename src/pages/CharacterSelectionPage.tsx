import { useEffect, useState, type FormEvent } from 'react';
import { useOnboardingRedirect } from '@/app/onboarding';
import { UserMenu } from '@/components/auth/UserMenu';
import { CharacterThumb } from '@/components/CharacterThumb';
import { availableCharacters, CHARACTERS, characterStory, shortName } from '@/data/characters';
import { useMenuMusic } from '@/game/engine/audio/useMenuMusic';
import { SoundToggle } from '@/game/hud/SoundToggle';
import { isNicknameTaken, saveCharacter } from '@/services/userService';
import { useAuthStore, type AvatarGender } from '@/store/authStore';

const GENDERS: { gender: AvatarGender; label: string; imagePath: string }[] = [
  { gender: 'female', label: 'Mujer', imagePath: '/sprites-2d/woman/Elfa.png' },
  { gender: 'male', label: 'Hombre', imagePath: '/sprites-2d/man/Elfo.png' },
];

// The player first chooses woman or man, then one of that gender's characters and a nickname; saving it completes the
// onboarding and the redirect opens the world. Characters lost to a third "bajo" are no longer offered.
export default function CharacterSelectionPage() {
  const step = useOnboardingRedirect('/seleccion-personaje');
  useMenuMusic();
  const lostCharacters = useAuthStore((state) => state.user?.lostCharacters);
  const [gender, setGender] = useState<AvatarGender | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [nickname, setNickname] = useState('');

  // The arrows of the keyboard move the carousel too (not while writing the nickname).
  useEffect(() => {
    if (!gender) return;
    const count = availableCharacters(lostCharacters).filter((character) => character.gender === gender).length;
    if (count < 2) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === 'ArrowRight') setCurrentIndex((prev) => (Math.min(prev, count - 1) + 1) % count);
      else if (event.key === 'ArrowLeft') setCurrentIndex((prev) => (Math.min(prev, count - 1) - 1 + count) % count);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gender, lostCharacters]);

  if (step !== 'personaje') return null;

  const available = availableCharacters(lostCharacters);
  const lost = CHARACTERS.filter((character) => !available.includes(character));
  const characters = available.filter((character) => character.gender === gender);
  const currentChar = characters[Math.min(currentIndex, characters.length - 1)];

  const chooseGender = (next: AvatarGender | null) => {
    setGender(next);
    setCurrentIndex(0);
  };
  const handleNext = () => setCurrentIndex((prev) => (prev + 1) % characters.length);
  const handlePrev = () => setCurrentIndex((prev) => (prev - 1 + characters.length) % characters.length);

  const handleSelect = async (event: FormEvent) => {
    event.preventDefault();
    const name = nickname.trim();
    const user = useAuthStore.getState().user;
    if (!name) {
      alert('Por favor ingresa un nickname');
      return;
    }
    if (!user || !currentChar) return;
    const character = { nickname: name, avatarName: currentChar.glbName, gender: currentChar.gender };
    try {
      if (await isNicknameTaken(user.uid, name)) {
        alert(`El nickname «${name}» no está disponible: otro aventurero ya lo usa. Prueba con otro.`);
        return;
      }
      await saveCharacter(user.uid, character);
      useAuthStore.getState().updateUser(character);
    } catch (error) {
      console.error('Could not save the character:', error);
      alert('Hubo un error al guardar tu personaje. Inténtalo de nuevo.');
    }
  };

  const lostNotice = lost.length > 0 && (
    <div className="mb-3 sm:mb-4 w-full max-w-xl rounded-2xl border border-papel-400 bg-papel-200 px-4 py-3 text-center text-xs sm:text-sm text-madera-900 shadow-xs" role="status">
      <p className="font-bold">Acabaste de perder: ya no puedes volver a jugar con {lost.map((character) => character.name).join(', ')}.</p>
      <p className="mt-0.5">Puedes volver a entrar, pero tienes que escoger otro personaje y comenzar desde cero, con tres estrellas.</p>
    </div>
  );

  if (!gender || !currentChar) {
    return (
      <div className="flex flex-col items-center h-[100dvh] w-full bg-gradient-to-br from-papel-50 via-papel-200/25 to-papel-100 text-madera-800 font-sans relative overflow-hidden px-4 py-3 sm:py-5 select-none">
        {/* pt-14 below lg: room for the sound / manual / profile bar (UserMenu), which sits over the top right corner. */}
        <div className="z-10 w-full max-w-4xl px-2 sm:px-4 flex-1 min-h-0 flex flex-col items-center justify-center pt-14 lg:pt-0 [@media(max-height:600px)]:pt-0">
          <h1 className="font-serif text-2xl sm:text-4xl md:text-5xl [@media(max-height:700px)]:!text-3xl font-extrabold mb-1.5 sm:mb-2 text-center text-madera-900 tracking-tight">
            Crea tu Aventurero
          </h1>
          <p className="text-xs sm:text-base text-madera-500 mb-4 sm:mb-6 [@media(max-height:700px)]:mb-3 text-center max-w-md px-2 leading-relaxed">
            Primero elige si tu aventurero será mujer u hombre
          </p>
          {lostNotice}
          <div className="grid grid-cols-2 gap-3 sm:gap-6 w-full max-w-xl">
            {GENDERS.map((option) => {
              const count = available.filter((character) => character.gender === option.gender).length;
              return (
                <button
                  key={option.gender}
                  type="button"
                  disabled={count === 0}
                  onClick={() => chooseGender(option.gender)}
                  className="group flex flex-col items-center rounded-3xl border border-madera-600/20 bg-papel-50 p-3 sm:p-5 shadow-sm transition-all hover:border-madera-600 hover:shadow-lg active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-madera-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <img src={option.imagePath} alt="" className="h-[min(15rem,34dvh)] object-contain drop-shadow-xl transition-transform duration-300 group-hover:scale-105" />
                  <span className="mt-3 text-lg sm:text-2xl font-bold text-madera-900">{option.label}</span>
                  <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-madera-500">
                    {count === 0 ? 'Sin personajes disponibles' : `${count} ${count === 1 ? 'personaje' : 'personajes'}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <UserMenu leading={<SoundToggle />} />
      </div>
    );
  }

  const story = characterStory(currentChar);
  const currentPosition = characters.indexOf(currentChar);
  const genderLabel = currentChar.gender === 'male' ? 'Hombre' : 'Mujer';
  // The gender is already written next to the name.
  const displayName = shortName(currentChar);

  return (
    <div className="flex flex-col items-center h-[100dvh] w-full bg-gradient-to-br from-papel-50 via-papel-200/25 to-papel-100 text-madera-800 font-sans relative overflow-hidden px-4 py-3 sm:py-5 select-none">
      {/* Background ambient decorations in Univalle tones */}
      <div className="absolute top-[-10%] left-[-10%] w-[60vw] max-w-[420px] h-[60vw] max-h-[420px] bg-carmesi/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[60vw] max-w-[420px] h-[60vw] max-h-[420px] bg-oro-600/5 rounded-full blur-3xl pointer-events-none" />

      <div className="z-10 w-full max-w-5xl px-1 sm:px-4 flex-1 min-h-0 flex flex-col items-center pt-14 lg:pt-0 [@media(max-height:600px)]:pt-0">
        <h1 className="font-serif text-2xl sm:text-4xl md:text-5xl [@media(min-height:601px)_and_(max-height:700px)]:!text-3xl [@media(max-height:600px)]:!text-xl font-extrabold mb-1 sm:mb-2 text-center text-madera-900 tracking-tight">
          Crea tu Aventurero
        </h1>
        <p className="text-xs sm:text-base text-madera-500 mb-2 sm:mb-4 [@media(max-height:600px)]:hidden text-center max-w-lg px-2 leading-relaxed">
          Conoce a cada personaje, elige el que más se parezca a ti y dale un nombre. Una vez empieces la aventura no podrás cambiarlo.
        </p>

        <button
          type="button"
          onClick={() => chooseGender(null)}
          className="mb-2 sm:mb-3 [@media(max-height:600px)]:mb-1 inline-flex items-center gap-1.5 rounded-full border border-madera-600/20 bg-papel-50 px-4 py-1.5 text-xs sm:text-sm font-semibold text-madera-600 shadow-xs hover:text-madera-600 hover:border-madera-600 transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" />
          </svg>
          <span>{genderLabel} · cambiar</span>
        </button>

        {/* The character on the left (above, on a phone held upright) and who it is on the right (below). */}
        <div className="flex-1 min-h-0 w-full flex flex-col md:flex-row md:items-stretch gap-2 sm:gap-4 md:gap-6 md:max-h-[36rem]">
          <div className="flex flex-col min-h-[7rem] flex-[0.8] md:flex-1 md:min-w-0">
            {/* Carousel */}
            <div className="relative flex items-center justify-center w-full flex-1 min-h-0">
              <button
                type="button"
                onClick={handlePrev}
                className="absolute left-1 sm:left-3 z-20 p-2.5 sm:p-3 bg-papel-50/90 hover:bg-papel-50 text-madera-600 rounded-2xl shadow-md hover:shadow-lg border border-madera-600/20 active:scale-95 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-madera-600 cursor-pointer group disabled:hidden"
                disabled={characters.length < 2}
                aria-label="Anterior personaje"
              >
                <svg className="w-5 h-5 sm:w-6 sm:h-6 group-hover:-translate-x-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" />
                </svg>
              </button>

              <div className="flex justify-center items-center overflow-hidden absolute inset-0 perspective-1000">
                {characters.map((char, index) => {
                  let relativeIndex = index - currentPosition;
                  if (relativeIndex < -Math.floor(characters.length / 2)) relativeIndex += characters.length;
                  if (relativeIndex > Math.floor(characters.length / 2)) relativeIndex -= characters.length;

                  const isCenter = relativeIndex === 0;
                  const isVisible = Math.abs(relativeIndex) <= 2 && (characters.length > 4 || Math.abs(relativeIndex) <= 1);

                  if (!isVisible) return null;

                  return (
                    <div
                      key={char.glbName}
                      className={`absolute transition-all duration-500 ease-out flex flex-col items-center justify-end
                        ${isCenter ? 'z-10 scale-100 opacity-100' : 'z-0 opacity-40'}
                      `}
                      style={{
                        transform: `translateX(${relativeIndex * 45}%) scale(${isCenter ? 1 : 0.75 - Math.abs(relativeIndex) * 0.1})`,
                        height: '100%',
                      }}
                    >
                      <img
                        src={char.imagePath}
                        alt={isCenter ? char.name : ''}
                        className="object-contain max-h-[105%] w-auto drop-shadow-2xl"
                        style={{ filter: isCenter ? 'none' : 'grayscale(35%)' }}
                      />
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="absolute right-1 sm:right-3 z-20 p-2.5 sm:p-3 bg-papel-50/90 hover:bg-papel-50 text-madera-600 rounded-2xl shadow-md hover:shadow-lg border border-madera-600/20 active:scale-95 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-madera-600 cursor-pointer group disabled:hidden"
                disabled={characters.length < 2}
                aria-label="Siguiente personaje"
              >
                <svg className="w-5 h-5 sm:w-6 sm:h-6 group-hover:translate-x-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            {/* Every character of the chosen gender, as faces: one tap takes the carousel to it. */}
            {characters.length > 1 && (
              <div className="mt-2 flex justify-center gap-1.5 sm:gap-2 flex-shrink-0" role="group" aria-label="Personajes">
                {characters.map((char, index) => {
                  const selected = index === currentPosition;
                  return (
                    <button
                      key={char.glbName}
                      type="button"
                      onClick={() => setCurrentIndex(index)}
                      aria-label={char.name}
                      aria-pressed={selected}
                      title={char.name}
                      className={`rounded-full p-0.5 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-madera-600 ${
                        selected ? 'bg-oro-600 scale-110 shadow-md' : 'bg-madera-600/15 opacity-70 hover:opacity-100 hover:bg-madera-600/40'
                      }`}
                    >
                      <CharacterThumb character={char} className="w-8 h-8 sm:w-10 sm:h-10 [@media(max-height:600px)]:!w-7 [@media(max-height:600px)]:!h-7" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Who the character is: what they are good at and its story, then the name and the start. */}
          <section
            aria-labelledby="ficha-personaje"
            className="flex flex-col min-h-0 flex-1 md:flex-none md:w-[25rem] lg:w-[27rem] rounded-3xl border border-madera-600/20 bg-papel-50/95 shadow-sm p-3 sm:p-5 [@media(max-height:600px)]:!p-3"
          >
            <div key={currentChar.glbName} className="ficha-in flex flex-col min-h-0 flex-1">
              <div className="flex items-baseline justify-between gap-3 flex-shrink-0">
                <h2 id="ficha-personaje" className="font-serif text-xl sm:text-2xl [@media(max-height:600px)]:!text-lg font-bold text-madera-900 tracking-tight">
                  {displayName}
                </h2>
                <span className="text-[11px] sm:text-xs font-semibold text-madera-500 uppercase tracking-wider whitespace-nowrap">
                  {genderLabel} · {currentPosition + 1} de {characters.length}
                </span>
              </div>
              <ul className="flex flex-wrap gap-1.5 mt-2 flex-shrink-0" aria-label="Se destacan por">
                {story.traits.map((trait) => (
                  <li key={trait} className="rounded-full border border-oro-600/60 bg-oro-300/25 px-2.5 py-0.5 text-[11px] sm:text-xs font-semibold text-madera-800">
                    {trait}
                  </li>
                ))}
              </ul>

              <p className="mt-2 sm:mt-3 [@media(max-height:600px)]:!mt-1.5 flex-1 min-h-[3.5rem] overflow-y-auto pr-1 text-[13px] sm:text-sm [@media(max-height:600px)]:!text-[13px] leading-relaxed text-madera-800 select-text">
                {story.description}
              </p>
            </div>

            <p className="mt-2 text-[11px] sm:text-xs text-madera-500 italic flex-shrink-0 [@media(max-height:600px)]:hidden">
              Todos los personajes juegan igual: elige el que más vaya contigo.
            </p>

            {/* Nickname Form */}
            <form onSubmit={handleSelect} className="mt-2 sm:mt-3 [@media(max-height:600px)]:!mt-2 flex flex-col sm:flex-row md:flex-col [@media(max-height:600px)]:!flex-row gap-2 w-full flex-shrink-0">
              <div className="relative flex-1 min-w-0">
                <input
                  type="text"
                  placeholder="Tu nickname"
                  aria-label="Nombre de tu aventurero"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  className="uv-input text-base sm:text-sm font-medium !pr-12 [@media(max-height:600px)]:!py-2 [@media(max-height:600px)]:!pl-3 [@media(max-height:600px)]:!pr-3 [@media(max-height:600px)]:!text-sm"
                  maxLength={16}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-madera-400 pointer-events-none [@media(max-height:600px)]:hidden">
                  {nickname.length}/16
                </span>
              </div>
              <button type="submit" className="uv-btn-primary whitespace-nowrap text-sm sm:text-base py-3 px-7 [@media(max-height:600px)]:!py-2 [@media(max-height:600px)]:!px-4 [@media(max-height:600px)]:!text-sm">
                <span>Comenzar Aventura</span>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </button>
            </form>
          </section>
        </div>
      </div>

      <UserMenu leading={<SoundToggle />} />
    </div>
  );
}
