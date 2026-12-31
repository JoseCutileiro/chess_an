import { ENGINE_FOLDER, ENGINE_SOURCE_URL, ENGINE_VERSION } from '../../engine/engineConfig';

/** GPL-3.0: visitors must be able to get the source of what they are served. */
const APP_SOURCE_URL = 'https://github.com/JoseCutileiro/chess_an';

export function Footer() {
  const link = 'underline underline-offset-2 hover:text-ink';
  return (
    <footer className="mx-auto max-w-[1500px] px-3 py-8 text-sm text-muted sm:px-5">
      <a className={link} href={APP_SOURCE_URL} rel="noreferrer">OpenChessReview source code</a> (GPL-3.0). Analysis by Stockfish.js {ENGINE_VERSION}, licensed under{' '}
      <a className={link} href={`${ENGINE_FOLDER}/COPYING.txt`}>GPL-3.0</a>.{' '}
      <a className={link} href={ENGINE_SOURCE_URL} rel="noreferrer">Engine source code</a>
      {' · '}
      <a className={link} href={`${ENGINE_FOLDER}/SOURCE.txt`}>Build details</a>
      {' · '}
      <a className={link} href={`${import.meta.env.BASE_URL}THIRD_PARTY_LICENSES.md`}>Other licences</a>
    </footer>
  );
}
