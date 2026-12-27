/**
 * Le salon : qui joue, et à quoi.
 *
 * C'est l'écran qui décide du match. Les six réglages y sont écrits en toutes
 * lettres, avec ce que chacun change réellement (R15) : l'hôte les règle, son
 * adversaire les lit. Les options se figent au lancement et pour tout le match
 * (R14, D21), donc c'est ici, et seulement ici, qu'on en discute.
 *
 * Un point mérite l'attention : sans doublon, il faut au moins autant de
 * couleurs que de colonnes (R18). Le serveur corrigerait tout seul (R19) — mais
 * en silence. On grise donc les choix impossibles, on écrit pourquoi, et quand
 * un autre réglage force la correction, on l'annonce avant de l'envoyer.
 */

import { motion } from 'motion/react';
import { useState, type ReactNode } from 'react';

import {
  countCodes,
  DEFAULT_BOT_LEVEL,
  winThreshold,
  type GameMode,
  type PlayerInfo,
  type RoomOptions,
  type RoomView,
} from '@mastommind/engine';

import {
  applyOption,
  choiceBlockedBy,
  BOT_LEVEL_CHOICES,
  COLONNES_CHOICES,
  COULEURS_CHOICES,
  ESSAIS_CHOICES,
  formatCount,
  MANCHES_CHOICES,
  MODE_CHOICES,
  OPTION_COPY,
  SPRING,
  type OptionChoice,
} from '../anim/tokens.js';
import { ColourChip, ColourPalette } from '../components/ColourChip.js';
import { addBot, chooseSeat, leaveTable, removeBot, setBotLevel, startGame, updateOptions } from '../lib/actions.js';
import { invitationLink } from '../lib/router.js';
import { selectMe, useStore } from '../lib/store.js';
import { useTelephone } from '../lib/telephone.js';
import { SalonPoche } from '../poche/SalonPoche.js';
import { useTrain } from '../train/geometrie.js';
import { SalonTrain } from '../train/SalonTrain.js';

export function Lobby({ room }: { room: RoomView }) {
  const train = useTrain();
  const telephone = useTelephone();
  if (telephone) return <SalonPoche room={room} />;
  if (train) return <SalonTrain room={room} />;
  return <LobbySouple room={room} />;
}

/** Le salon en disposition souple : téléphone, petite fenêtre. */
function LobbySouple({ room }: { room: RoomView }) {
  const playerId = useStore((state) => state.playerId);
  const pushNotice = useStore((state) => state.pushNotice);
  const me = selectMe({ room, playerId });
  const isHost = me?.isHost ?? false;

  const options = room.options;
  const seats = Array.from({ length: room.maxPlayers }, (_, seat) => seat);
  const count = room.players.length;
  const canStart = count === room.minPlayers;

  /**
   * Change un réglage.
   *
   * On passe par `applyOption` plutôt que d'envoyer la valeur brute : la
   * cohérence R18 est rétablie ici, et la phrase qui l'explique est dite au
   * joueur au lieu d'être subie.
   */
  const set = (patch: Partial<RoomOptions>) => {
    const update = applyOption(options, patch);
    if (update.correction !== null) pushNotice(update.correction);
    void updateOptions(update.options);
  };

  const copyLink = async () => {
    const link = invitationLink(room.code, location.origin);
    try {
      await navigator.clipboard.writeText(link);
      pushNotice('Lien d’invitation copié');
    } catch {
      pushNotice(`Partagez le code ${room.code}`);
    }
  };

  return (
    <div className="mm-deck min-h-full overflow-auto p-4 sm:p-6">
      <motion.main
        initial={{ y: 16, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING.panel}
        className="mx-auto flex w-[min(56rem,100%)] flex-col gap-4 pb-24"
      >
        <header className="mm-glass flex flex-wrap items-center justify-between gap-4 rounded-[24px] p-5">
          <div>
            <p className="hud">Code de la table</p>
            <p
              className="tnum text-[2.5rem] leading-none font-bold tracking-[0.22em]"
              style={{ color: 'var(--neon)', textShadow: '0 0 26px rgb(242 165 65 / 0.45)' }}
            >
              {room.code}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void copyLink()} className="mm-ghost px-4 py-2.5 text-sm">
              Copier l’invitation
            </button>
            <button type="button" onClick={() => void leaveTable()} className="mm-ghost px-4 py-2.5 text-sm">
              Quitter
            </button>
          </div>
        </header>

        <section className="mm-glass rounded-[24px] p-5">
          <SectionTitle title="À la table" aside="MastomMind se joue à deux" />
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {seats.map((seat) => (
              <SeatCard
                key={seat}
                seat={seat}
                player={room.players.find((candidate) => candidate.seat === seat)}
                playerId={playerId}
                isHost={isHost}
              />
            ))}
          </div>
        </section>

        {/*
          Un `<details>` natif plutôt qu'un pli maison : il se replie sans
          JavaScript, la touche Entrée l'ouvre, et le lecteur d'écran annonce
          son état sans qu'on ait à le lui dire.

          Ouvert pour l'hôte, replié pour l'invité. Ce n'est pas une question
          de droit d'écriture mais de ce qu'on est venu faire : l'hôte vient
          régler le match, l'invité vient le rejoindre — et six réglages
          qu'il ne peut pas toucher poussaient « Lancer le match » à 173 px
          sous le pli. Repliés, jamais retirés : il doit pouvoir lire à quoi
          il joue avant de commencer.
        */}
        <details className="mm-glass rounded-[24px] p-5" open={isHost}>
          <summary className="flex cursor-pointer list-none items-baseline justify-between gap-3">
            <h2 className="font-mono text-base font-bold tracking-tight">Réglages du match</h2>
            <span className="hud">{isHost ? 'vous décidez' : 'réglés par l’hôte — voir'}</span>
          </summary>

          <div className="mt-4 flex flex-col gap-5">
            <ModeSetting mode={options.mode} editable={isHost} onPick={(mode) => set({ mode })} />

            <div className="grid gap-4 sm:grid-cols-2">
              <NumberSetting
                id="manches"
                choices={MANCHES_CHOICES}
                options={options}
                value={options.manches}
                editable={isHost}
                onPick={(manches) => set({ manches })}
                footer={`Il faut ${String(winThreshold(options.manches))} manche${winThreshold(options.manches) > 1 ? 's' : ''} pour emporter le match.`}
              />
              <NumberSetting
                id="essais"
                choices={ESSAIS_CHOICES}
                options={options}
                value={options.essais}
                editable={isHost}
                onPick={(essais) => set({ essais })}
                footer={null}
              />
              <NumberSetting
                id="colonnes"
                choices={COLONNES_CHOICES}
                options={options}
                value={options.colonnes}
                editable={isHost}
                onPick={(colonnes) => set({ colonnes })}
                footer={null}
              />
              <NumberSetting
                id="couleurs"
                choices={COULEURS_CHOICES}
                options={options}
                value={options.couleurs}
                editable={isHost}
                onPick={(couleurs) => set({ couleurs })}
                footer={
                  options.doublons
                    ? null
                    : `Sans doublon, la réserve ne peut pas descendre sous ${String(options.colonnes)} — la longueur du code.`
                }
              />
            </div>

            <DoublonsSetting
              value={options.doublons}
              editable={isHost}
              onToggle={(doublons) => set({ doublons })}
            />
          </div>

          <Preview options={options} />

          {!isHost && (
            <p className="mt-4 text-xs" style={{ color: 'var(--ink-lo)' }}>
              Seul l’hôte modifie les réglages. Ils se figent au lancement et ne bougent plus
              de tout le match.
            </p>
          )}
        </details>

      </motion.main>

      <div className="mm-barre-lobby fixed inset-x-0 bottom-0 z-40 flex justify-center p-3">
        <div className="w-[min(56rem,100%)]">
          {isHost ? (
            <button
              type="button"
              onClick={() => void startGame()}
              disabled={!canStart}
              className="mm-neon w-full rounded-[20px] px-4 py-4 text-lg"
            >
              {canStart ? 'Lancer le match' : 'Il manque un joueur — invitez, ou posez un robot'}
            </button>
          ) : (
            <p className="py-3 text-center text-sm" style={{ color: 'var(--ink-mid)' }}>
              {canStart
                ? 'Tout est prêt — l’hôte peut lancer le match.'
                : 'En attente d’un second joueur…'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ title, aside }: { title: string; aside?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="font-mono text-base font-bold tracking-tight">{title}</h2>
      {aside !== undefined && <span className="hud">{aside}</span>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Les sièges                                                          */
/* ------------------------------------------------------------------ */

/**
 * Un siège.
 *
 * Le numéro de siège n'est pas décoratif : en mode alterné, c'est lui que le
 * moteur tire au sort pour désigner qui compose en premier (R79). On l'affiche
 * donc, et on laisse échanger tant qu'on est au salon.
 */
function SeatCard({
  seat,
  player,
  playerId,
  isHost,
}: {
  seat: number;
  player: PlayerInfo | undefined;
  playerId: string | null;
  /** Composer la table — robot compris — revient à l'hôte seul. */
  isHost: boolean;
}) {
  const accent = seat === 0 ? 'var(--neon)' : 'var(--signal)';

  if (player === undefined) {
    return (
      <div className="mm-inset flex items-center gap-2 p-2">
        <button
          type="button"
          onClick={() => void chooseSeat(seat)}
          className="flex flex-1 items-center gap-3 rounded-xl px-2 py-2 text-left text-sm font-semibold transition hover:brightness-125"
          style={{ color: 'var(--ink-lo)' }}
        >
          <span
            className="grid size-9 place-items-center rounded-full text-lg"
            style={{ border: `2px dashed ${accent}`, color: accent }}
          >
            +
          </span>
          Prendre le siège {seat + 1}
        </button>
        {isHost && (
          <button type="button" onClick={() => void addBot(seat)} className="mm-ghost min-h-11 px-3 py-2 text-xs">
            + Robot
          </button>
        )}
      </div>
    );
  }

  const isMe = player.id === playerId;

  return (
    <motion.div
      layout
      transition={SPRING.badge}
      className="flex flex-col gap-2 rounded-2xl px-3 py-2.5"
      style={{
        background: `linear-gradient(100deg, ${seat === 0 ? 'var(--neon-soft)' : 'var(--signal-soft)'} 0%, rgb(8 10 13 / 0.4) 68%)`,
        boxShadow: isMe ? `inset 0 0 0 1.5px ${accent}` : 'inset 0 0 0 1px var(--line-soft)',
      }}
    >
      <div className="flex items-center gap-3">
        <span
          className="tnum grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold"
          style={{ background: 'rgb(8 10 13 / 0.7)', color: accent, boxShadow: `inset 0 0 0 1px ${accent}` }}
        >
          {seat + 1}
        </span>

        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-bold">
            {player.name}
            {isMe && <span style={{ color: 'var(--ink-lo)' }}> (vous)</span>}
          </span>
          <span className="hud">Siège {seat + 1}</span>
        </span>

        <span className="flex shrink-0 items-center gap-1.5">
          {player.isHost && <Badge tone="neon">Hôte</Badge>}
          {player.isBot && <Badge tone="mute">Robot</Badge>}
          {!player.connected && !player.isBot && <Badge tone="danger">Absent</Badge>}
          {player.isBot && isHost && (
            <button
              type="button"
              onClick={() => void removeBot(seat)}
              className="grid size-6 place-items-center rounded-full text-sm transition hover:brightness-150"
              style={{ background: 'rgb(8 10 13 / 0.7)', color: 'var(--ink-mid)' }}
            >
              ×<span className="sr-only">Retirer le robot</span>
            </button>
          )}
          {!isMe && !player.isBot && (
            <button type="button" onClick={() => void chooseSeat(seat)} className="mm-ghost px-2 py-1 text-[10px]">
              Échanger
            </button>
          )}
        </span>
      </div>
      {player.isBot && (
        <div className="mm-seg" role="radiogroup" aria-label="Niveau du robot">
          {BOT_LEVEL_CHOICES.map((choice) => {
            const checked = choice.value === (player.botLevel ?? DEFAULT_BOT_LEVEL);
            return (
              <button
                key={choice.value}
                type="button"
                role="radio"
                aria-checked={checked}
                disabled={!isHost}
                title={choice.note ?? undefined}
                onClick={() => {
                  if (!checked) void setBotLevel(choice.value, seat);
                }}
                className="mm-seg-item"
              >
                {checked && (
                  <span className="absolute inset-0 rounded-[0.65rem]" style={{ background: 'var(--neon)' }} />
                )}
                <span className="relative">{choice.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}



function Badge({ tone, children }: { tone: 'neon' | 'mute' | 'danger'; children: ReactNode }) {
  const color = tone === 'neon' ? 'var(--neon)' : tone === 'danger' ? 'var(--danger)' : 'var(--ink-lo)';
  return (
    <span
      className="rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-[0.08em] uppercase"
      style={{ color, background: 'rgb(8 10 13 / 0.6)' }}
    >
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Les six réglages                                                    */
/* ------------------------------------------------------------------ */

/**
 * Le mode de jeu.
 *
 * Le seul réglage qui mérite deux vraies cartes plutôt qu'un sélecteur : les
 * deux modes ne se gagnent pas de la même façon, et le libellé seul ne le dit
 * pas.
 */
function ModeSetting({
  mode,
  editable,
  onPick,
}: {
  mode: GameMode;
  editable: boolean;
  onPick: (mode: GameMode) => void;
}) {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="hud mb-2">{OPTION_COPY.mode.label}</legend>
      <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label={OPTION_COPY.mode.label}>
        {MODE_CHOICES.map((choice) => {
          const active = choice.value === mode;
          return (
            <button
              key={choice.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={!editable}
              onClick={() => onPick(choice.value)}
              className="flex flex-col gap-1.5 rounded-2xl p-3.5 text-left transition"
              style={{
                cursor: editable ? 'pointer' : 'default',
                background: active ? 'var(--neon-soft)' : 'rgb(8 10 13 / 0.45)',
                boxShadow: active
                  ? 'inset 0 0 0 1.5px var(--neon-line)'
                  : 'inset 0 0 0 1px var(--line-soft)',
              }}
            >
              <span
                className="font-mono text-sm font-bold"
                style={{ color: active ? 'var(--neon)' : 'var(--ink-hi)' }}
              >
                {choice.label}
              </span>
              <span className="text-xs leading-snug" style={{ color: 'var(--ink-mid)' }}>
                {choice.note}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Un réglage numérique : quelques valeurs, une phrase d'effet, un sélecteur. */
function NumberSetting({
  id,
  choices,
  value,
  options,
  editable,
  onPick,
  footer,
}: {
  id: keyof RoomOptions;
  choices: readonly OptionChoice<number>[];
  value: number;
  options: RoomOptions;
  editable: boolean;
  onPick: (value: number) => void;
  /** Phrase de conséquence, recalculée par l'appelant. `null` si le titre suffit. */
  footer: string | null;
}) {
  const copy = OPTION_COPY[id];
  const active = choices.find((choice) => choice.value === value);

  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="hud mb-1.5">{copy.label}</legend>
      <div className="mm-seg" role="radiogroup" aria-label={copy.label}>
        {choices.map((choice) => {
          const blocked = choiceBlockedBy(id, choice.value, options);
          const checked = choice.value === value;
          return (
            <button
              key={choice.value}
              type="button"
              role="radio"
              aria-checked={checked}
              disabled={!editable || blocked !== null}
              title={blocked ?? choice.note ?? undefined}
              onClick={() => onPick(choice.value)}
              className="mm-seg-item"
            >
              {checked && (
                <motion.span
                  layoutId={`seg-${id}`}
                  className="absolute inset-0 rounded-[0.65rem]"
                  style={{ background: 'var(--neon)' }}
                  transition={SPRING.toggle}
                />
              )}
              <span className="relative">{choice.label}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs leading-snug" style={{ color: 'var(--ink-lo)' }}>
        {copy.hint}
        {active?.note != null && (
          <span style={{ color: 'var(--ink-mid)' }}> — {active.note}.</span>
        )}
        {footer !== null && <span className="block">{footer}</span>}
      </p>
    </fieldset>
  );
}

/** Le seul réglage booléen : un interrupteur, et sa conséquence écrite. */
function DoublonsSetting({
  value,
  editable,
  onToggle,
}: {
  value: boolean;
  editable: boolean;
  onToggle: (value: boolean) => void;
}) {
  const copy = OPTION_COPY.doublons;
  return (
    <label
      className="flex gap-3 rounded-2xl p-3.5 transition"
      style={{
        cursor: editable ? 'pointer' : 'default',
        background: value ? 'var(--neon-soft)' : 'rgb(8 10 13 / 0.45)',
        boxShadow: value ? 'inset 0 0 0 1.5px var(--neon-line)' : 'inset 0 0 0 1px var(--line-soft)',
      }}
    >
      <input
        type="checkbox"
        className="sr-only"
        checked={value}
        disabled={!editable}
        onChange={() => onToggle(!value)}
      />
      <Switch checked={value} muted={!editable} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-mono text-sm font-bold">{copy.label}</span>
        <span className="text-xs leading-snug" style={{ color: 'var(--ink-mid)' }}>
          {value
            ? copy.hint
            : 'Toutes les couleurs d’un code sont différentes. La déduction est plus rapide, et la réserve ne peut pas être plus petite que le code.'}
        </span>
      </span>
    </label>
  );
}

function Switch({ checked, muted }: { checked: boolean; muted: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="relative mt-0.5 block h-6 w-11 shrink-0 rounded-full transition-colors"
      style={{
        background: checked ? 'var(--neon)' : 'rgb(8 10 13 / 0.8)',
        boxShadow: 'inset 0 2px 5px rgb(0 0 0 / 0.7), inset 0 0 0 1px var(--line-soft)',
        filter: muted ? 'saturate(0.3)' : undefined,
      }}
    >
      <motion.span
        className="absolute top-0.5 size-5 rounded-full"
        style={{
          background: checked ? '#eaf1ff' : '#39456b',
          boxShadow: '0 1px 3px rgb(0 0 0 / 0.6)',
        }}
        animate={{ left: checked ? 22 : 2 }}
        transition={SPRING.toggle}
      />
    </span>
  );
}

/**
 * Ce à quoi ressemble la partie réglée.
 *
 * Un aperçu vaut mieux qu'une somme de nombres : on voit la longueur réelle du
 * code, la réserve réelle de couleurs, et le nombre de codes possibles — la
 * seule mesure honnête de la difficulté choisie.
 */
function Preview({ options }: { options: RoomOptions }) {
  const columns = Array.from({ length: options.colonnes }, (_, index) => index);
  return (
    <div className="mm-inset mt-5 flex flex-wrap items-center justify-between gap-4 p-4">
      <div className="flex flex-col gap-2">
        <span className="hud">Le code à trouver</span>
        <div className="flex gap-1.5">
          {columns.map((column) => (
            <ColourChip key={column} colour={null} masked size="md" />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="hud">Réserve</span>
        <ColourPalette couleurs={options.couleurs} size="sm" showName={false} />
      </div>

      <div className="flex flex-col gap-1">
        <span className="hud">Codes possibles</span>
        <span className="tnum text-xl font-bold" style={{ color: 'var(--neon)' }}>
          {formatCount(countCodes(options))}
        </span>
        <span className="text-[11px]" style={{ color: 'var(--ink-lo)' }}>
          en {options.essais} essais
        </span>
      </div>
    </div>
  );
}
