/**
 * Le chemin du retour vers le hub des mini-jeux.
 *
 * Un jeu dont on ne sort pas est un cul-de-sac : le match fini, on doit pouvoir
 * aller en choisir un autre sans passer par la barre d'adresse. Il n'apparaît
 * qu'à deux endroits — l'accueil et la fin d'un match — et reste volontairement
 * discret : il ne doit jamais concurrencer une action de jeu.
 */

const HUB_URL = 'https://arcade.tombp.fr';

export function BackToHub({ className = '' }: { className?: string }) {
  return (
    <a
      href={HUB_URL}
      className={`mm-hub ${className}`}
      title="Retour au hub des mini-jeux"
    >
      <span aria-hidden="true" className="mm-hub-arrow">
        ←
      </span>
      Arcade
    </a>
  );
}
