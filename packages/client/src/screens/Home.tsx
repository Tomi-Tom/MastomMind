/**
 * Accueil : choisir un pseudo, puis ouvrir une table ou en rejoindre une.
 *
 * Aucun réglage ne se prend ici. Les six réglages vivent au salon, une fois la
 * table ouverte : c'est là que les deux joueurs peuvent les lire avant de
 * commencer, et arriver à une table sans savoir à quoi on joue est le meilleur
 * moyen de se croire volé au premier verdict surprenant.
 *
 * L'écran doit surtout apprendre la règle qui compte : les indices disent
 * *combien*, jamais *où*. On l'écrit, et on le montre.
 */

import { motion } from 'motion/react';
import { useState, type FormEvent, type ReactNode } from 'react';

import { DEFAULT_OPTIONS } from '@mastommind/engine';

import { DosDeBoite } from '@tombp/arcade';

import { colourOf, SPRING } from '../anim/tokens.js';
import { ColourChip } from '../components/ColourChip.js';
import { createTable, joinTable } from '../lib/actions.js';
import { loadName, MAX_NAME_LENGTH } from '../lib/identity.js';
import { CODE_LENGTH } from '../lib/router.js';

/** Le code montré en exemple : quatre couleurs, quatre formes, aucun doublon. */
const SAMPLE_CODE = [0, 2, 4, 1];

export function Home({ initialCode }: { initialCode: string }) {
  const [name, setName] = useState(loadName);
  const [code, setCode] = useState(initialCode);
  const [tab, setTab] = useState<'create' | 'join'>(initialCode ? 'join' : 'create');
  const [busy, setBusy] = useState(false);

  const trimmed = name.trim();
  const ready =
    trimmed.length > 0 && (tab === 'create' || code.trim().length === CODE_LENGTH) && !busy;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    // Les actions signalent elles-mêmes leurs échecs au joueur.
    if (tab === 'create') await createTable(trimmed, DEFAULT_OPTIONS);
    else await joinTable(code, trimmed);
    setBusy(false);
  };

  return (
    <div className="mm-deck min-h-full overflow-auto">
      <motion.div
        initial={{ y: 22, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING.panel}
      >
        {/* Le dos de la boîte pose lui-même le retour, le son, le numéro de
            cartouche, le titre, le sous-titre, le pitch et la signature : tout
            ce qui suit est ce qui appartient à MastomMind et à lui seul.
            `arcade-dos-commandes` est une rangée qui s'enroule — une seule
            colonne dedans, sinon la vignette et le formulaire se mettent côte
            à côte. */}
        <DosDeBoite id="TBP-004">
          <div className="flex w-full flex-col">
            <Demo />

            <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
              <Field label="Votre pseudo">
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={MAX_NAME_LENGTH}
                  autoFocus
                  placeholder="Jean-Mi"
                  className="mm-inset w-full px-3.5 py-3 text-sm outline-none"
                />
              </Field>

              <div className="mm-seg" role="tablist" aria-label="Ouvrir ou rejoindre">
                <Tab active={tab === 'create'} onClick={() => setTab('create')}>
                  Ouvrir une table
                </Tab>
                <Tab active={tab === 'join'} onClick={() => setTab('join')}>
                  Rejoindre
                </Tab>
              </div>

              {tab === 'join' ? (
                <Field label="Code de la table">
                  <input
                    value={code}
                    onChange={(event) =>
                      setCode(event.target.value.toUpperCase().slice(0, CODE_LENGTH))
                    }
                    placeholder="ABCD"
                    autoComplete="off"
                    spellCheck={false}
                    className="mm-inset tnum w-full px-3 py-3 text-center text-3xl font-bold tracking-[0.4em] outline-none"
                    style={{ color: 'var(--neon)' }}
                  />
                </Field>
              ) : (
                <p
                  className="mm-inset px-3.5 py-3 text-xs leading-relaxed"
                  style={{ color: 'var(--ink-mid)' }}
                >
                  Vous serez l’hôte : c’est vous qui réglez le mode, la longueur du code et le
                  nombre d’essais, qui pouvez installer un robot en face, et qui lancez le
                  match.
                </p>
              )}

              <button type="submit" disabled={!ready} className="mm-neon rounded-2xl px-4 py-3.5 text-base">
                {tab === 'create' ? 'Ouvrir la table' : 'Rejoindre la table'}
              </button>
            </form>
          </div>
        </DosDeBoite>
      </motion.div>
    </div>
  );
}

/**
 * La règle du jeu en une image : un code, un verdict, et le rappel qu'il n'est
 * pas aligné.
 *
 * C'est le seul élément décoratif de l'écran, et il fait tout le travail
 * pédagogique : on voit que les pions ont des formes, et on lit que les deux
 * pastilles de droite ne désignent aucune colonne.
 */
function Demo() {
  return (
    <div className="mm-inset mt-6 flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5" aria-label="Un code de quatre couleurs" role="img">
          {SAMPLE_CODE.map((colour, column) => (
            <motion.span
              key={column}
              initial={{ y: -12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ ...SPRING.chip, delay: 0.07 * column }}
            >
              <ColourChip colour={colour} size="md" label={colourOf(colour).name} />
            </motion.span>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="hud">Verdict</span>
          <span
            className="tnum rounded-lg px-2 py-1 text-sm font-bold"
            style={{ background: 'var(--neon-soft)', color: 'var(--neon)' }}
          >
            ●● 2
          </span>
          <span
            className="tnum rounded-lg px-2 py-1 text-sm font-bold"
            style={{ background: 'rgb(207 214 221 / 0.08)', color: 'var(--ink-mid)' }}
          >
            ○ 1
          </span>
        </div>
      </div>

      <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-lo)' }}>
        Deux bien placés, un de la bonne couleur mais mal placé. Le verdict dit{' '}
        <strong style={{ color: 'var(--ink-mid)' }}>combien</strong>, jamais{' '}
        <strong style={{ color: 'var(--ink-mid)' }}>où</strong> : c’est à vous de
        déduire.
      </p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="hud">{label}</span>
      {children}
    </label>
  );
}

function Tab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onClick} className="mm-seg-item">
      {active && (
        <motion.span
          layoutId="home-tab"
          className="absolute inset-0 rounded-[0.65rem]"
          style={{ background: 'var(--neon)' }}
          transition={SPRING.toggle}
        />
      )}
      <span className="relative" style={{ color: active ? '#0c0e12' : undefined }}>
        {children}
      </span>
    </button>
  );
}
