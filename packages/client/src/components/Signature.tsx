/**
 * La signature de l'auteur.
 *
 * Elle suit exactement la discipline de `LienArcade` : une étiquette de coin,
 * discrète, qui ne dispute jamais l'attention à une action de jeu. Elle se pose
 * donc aux deux mêmes moments — l'accueil et la fin d'un match — et jamais
 * pendant qu'on déduit un code.
 *
 * Le lien s'ouvre dans un onglet neuf : un joueur qui clique par curiosité au
 * milieu d'une partie perdrait sa table et sa socket en quittant la page, et
 * une signature n'a pas le droit de coûter un match. `rel="noreferrer"`
 * implique `noopener`, donc la page ouverte n'a aucune prise sur celle-ci.
 */

/** Le domaine nu ne répond pas : seul `www` est servi. Sans lui, lien mort. */
const SITE_URL = 'https://www.tombp.fr';

export function Signature({ className = '' }: { className?: string }) {
  return (
    <p className={`mm-sign ${className}`}>
      fait par{' '}
      <a
        href={SITE_URL}
        target="_blank"
        rel="noreferrer"
        className="mm-sign-link"
        title="Le site de Tomi-Tom (nouvel onglet)"
      >
        <span className="mm-sign-name">Tomi-Tom</span>
      </a>
    </p>
  );
}
