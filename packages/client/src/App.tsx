/**
 * Racine du client : branchement du socket, choix de l'écran, messages.
 *
 * Tout ce qui vient du serveur passe par la file d'affichage (`queue.ts`) et
 * jamais directement par le magasin : c'est elle qui décide du rythme, et elle
 * doit rester le seul chemin, sans quoi une charge utile appliquée en direct
 * ferait apparaître un verdict avant sa proposition.
 */

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';

import { useVolume } from '@tombp/arcade';

import type { NoticePayload, SyncPayload } from '@mastommind/engine';

import {
  ANNOUNCEMENT_MS,
  NOTICE_MS,
  SPRING,
} from './anim/tokens.js';
import { auPremierGeste, synchroniserVolume } from './audio/moteur.js';
import { joinTable } from './lib/actions.js';
import { loadName, loadToken } from './lib/identity.js';
import { createSyncQueue } from './lib/queue.js';
import { tempoAffichage } from './lib/tempo.js';
import { useRoute } from './lib/router.js';
import { useStore, type Announcement, type Notice } from './lib/store.js';
import { socket } from './lib/socket.js';
import { Duel } from './screens/Duel.js';
import { Home } from './screens/Home.js';
import { Lobby } from './screens/Lobby.js';
import { useTelephone } from './lib/telephone.js';
import { Local } from './poche/Local.js';
import { useTrain } from './train/geometrie.js';

export function App() {
  const route = useRoute();
  const room = useStore((state) => state.room);
  const game = useStore((state) => state.game);
  const connected = useStore((state) => state.connected);
  const train = useTrain();
  // Sur un seul téléphone, la table du téléphone sert partout : c'est la même.
  const local = route.name === 'local';
  const poche = useTelephone() || local;

  // Le son est branché ici, une fois, parce qu'il porte sur toute
  // l'application : accroché à `Duel`, il serait perdu à chaque retour au
  // salon, et rouvert au match suivant.
  //
  // Le contexte n'ouvre qu'au premier geste du joueur — un navigateur refuse
  // de le faire avant, et Chrome écrit un avertissement *par note programmée*
  // tant qu'on insiste. L'action est vide : ouvrir suffit, ce qui doit sonner
  // sonnera de lui-même.
  const { volume, coupe } = useVolume();

  useEffect(() => auPremierGeste(() => undefined), []);
  useEffect(() => {
    synchroniserVolume(volume, coupe);
  }, [volume, coupe]);

  // Une seule file pour toute la vie de l'application : elle porte l'horloge
  // des animations, la recréer ramènerait la grille au présent d'un coup.
  const queue = useMemo(() => {
    const store = useStore.getState();
    return createSyncQueue(
      {
        applyState: store.applyState,
        playBeat: store.playBeat,
        setSyncing: store.setSyncing,
      },
      { tempo: tempoAffichage() },
    );
  }, []);

  // Chaque reconnexion ouvre un socket neuf, que le serveur ne rattache à
  // personne : il faut se réinscrire à la table, sinon on reste connecté sans
  // plus rien recevoir. `epoch` déclenche cette reprise.
  const [epoch, setEpoch] = useState(0);

  useEffect(() => {
    const store = useStore.getState();
    const onSync = (payload: SyncPayload) => queue.push(payload);
    const onNotice = (notice: NoticePayload) => store.receiveNotice(notice);
    const onConnect = () => {
      store.setConnected(true);
      setEpoch((value) => value + 1);
    };
    const onDisconnect = () => {
      store.setConnected(false);
      // Ce qui restait à jouer décrit un état qu'on ne peut plus confirmer :
      // on le jette plutôt que d'animer dans le vide.
      queue.clear();
    };

    socket.on('sync', onSync);
    socket.on('notice', onNotice);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    store.setConnected(socket.connected);
    return () => {
      socket.off('sync', onSync);
      socket.off('notice', onNotice);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, [queue]);

  // Reprise automatique, au chargement comme après une coupure : on ne rejoint
  // tout seul que si l'on a déjà une place à cette table et un pseudo connu.
  const code = route.name === 'table' ? route.code : '';
  useEffect(() => {
    if (!connected || code === '') return;
    const name = loadName();
    if (name === '' || loadToken(code) === undefined) return;
    void joinTable(code, name);
  }, [connected, code, epoch]);

  const screen = local ? (
    <Local />
  ) : room === null ? (
    <Home initialCode={code} />
  ) : room.status === 'lobby' ? (
    <Lobby room={room} />
  ) : (
    <Duel room={room} />
  );

  return (
    /*
      Deux rangées, et l'ordre est celui de la lecture : la bande d'annonce
      d'abord, l'écran ensuite.

      La bande vivait « par-dessus », à une distance du haut réglée en pixels
      (`--mm-bandeau-top`) — 9 203 px² de recouvrement avec le tableau des
      scores quand l'audit l'a mesurée, et une valeur juste seulement tant que
      rien au-dessus ne change de taille. Dans le flux, elle **pousse** : le
      recouvrement devient impossible à toute largeur, sans un seul nombre à
      tenir à jour.

      Les avis descendent du même haut d'écran. Ils vivaient en bas ; depuis que
      la ligne de saisie y est ancrée, un avis posé là recouvre le bouton
      « Proposer » à l'instant précis où le joueur en a besoin.
    */
    <div
      className="relative grid h-full grid-rows-[auto_1fr]"
      data-app-shell
      {...(poche ? { 'data-poche': '' } : train ? { 'data-train': '' } : {})}
    >
      <Bandeau />

      <div className="min-h-0" data-app-screen>
        {screen}
      </div>

      <AnimatePresence>
        {!connected && !local && (
          <motion.div
            initial={{ y: -30 }}
            animate={{ y: 0 }}
            exit={{ y: -30 }}
            transition={SPRING.panel}
            data-app-liaison
            className="fixed inset-x-0 top-0 z-120 py-1.5 text-center font-mono text-xs font-bold"
            style={{ background: 'var(--danger)', color: '#1a0303' }}
            role="status"
          >
            Liaison perdue — reconnexion en cours…
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * La rangée du haut.
 *
 * Elle ne réserve sa marge que lorsqu'elle porte quelque chose : une bande
 * vide qui garde ses douze pixels décalerait tout l'écran en permanence pour
 * une annonce qui n'existe pas.
 */
function Bandeau() {
  const announcements = useStore((state) => state.announcements);
  const notices = useStore((state) => state.notices);
  const vide = announcements.length === 0 && notices.length === 0;

  return (
    <div
      data-app-bande
      className={`pointer-events-none z-110 flex flex-col items-center gap-2 px-4 ${
        vide ? '' : 'pt-[max(0.75rem,env(safe-area-inset-top))] pb-1'
      }`}
    >
      <Announcements />
      <Notices />
    </div>
  );
}

function Notices() {
  const notices = useStore((state) => state.notices);
  const dismiss = useStore((state) => state.dismissNotice);
  return (
    <div className="flex flex-col items-center gap-2">
      <AnimatePresence initial={false}>
        {notices.map((notice) => (
          <NoticeCard key={notice.id} notice={notice} onDone={dismiss} />
        ))}
      </AnimatePresence>
    </div>
  );
}

/*
 * La minuterie ne dépend que de l'identifiant (et du `dismiss` stable du
 * magasin) : une fonction neuve à chaque rendu la relançait à chaque `sync`,
 * et l'annonce restait affichée tant que des coups arrivaient (audit P2-4).
 */
function NoticeCard({ notice, onDone }: { notice: Notice; onDone: (id: number) => void }) {
  const id = notice.id;
  useEffect(() => {
    const timer = setTimeout(() => onDone(id), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [id, onDone]);

  return (
    <motion.div
      layout
      initial={{ y: 14, opacity: 0, scale: 0.96 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: 8, opacity: 0, scale: 0.96 }}
      transition={SPRING.badge}
      className="pointer-events-auto rounded-xl px-4 py-2.5 text-sm font-semibold"
      style={{
        background: notice.tone === 'error' ? 'var(--danger)' : 'rgb(24 28 34 / 0.94)',
        color: notice.tone === 'error' ? '#1a0303' : 'var(--ink-hi)',
        boxShadow: 'var(--lift-3), inset 0 0 0 1px var(--line-soft)',
      }}
      role="status"
    >
      {notice.message}
    </motion.div>
  );
}

function Announcements() {
  const announcements = useStore((state) => state.announcements);
  const dismiss = useStore((state) => state.dismissAnnouncement);
  return (
    <div className="flex flex-col items-center gap-2">
      <AnimatePresence initial={false}>
        {announcements.map((announcement) => (
          <AnnouncementCard
            key={announcement.id}
            announcement={announcement}
            onDone={dismiss}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}

function AnnouncementCard({
  announcement,
  onDone,
}: {
  announcement: Announcement;
  onDone: (id: number) => void;
}) {
  const id = announcement.id;
  useEffect(() => {
    const timer = setTimeout(() => onDone(id), ANNOUNCEMENT_MS);
    return () => clearTimeout(timer);
  }, [id, onDone]);

  const accent =
    announcement.tone === 'bad'
      ? 'var(--danger)'
      : announcement.tone === 'good'
        ? 'var(--good)'
        : 'var(--neon)';

  return (
    <motion.div
      layout
      initial={{ y: -16, opacity: 0, scale: 0.94 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: -10, opacity: 0, scale: 0.94 }}
      transition={SPRING.badge}
      className="flex items-center gap-3 rounded-2xl px-4 py-2.5"
      style={{
        background: 'rgb(24 28 34 / 0.94)',
        boxShadow: `var(--lift-3), inset 0 0 0 1px ${accent}`,
        backdropFilter: 'blur(10px)',
      }}
      role="status"
    >
      {announcement.seat !== null && (
        <span
          className="tnum grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold"
          style={{ color: accent, boxShadow: `inset 0 0 0 1px ${accent}` }}
        >
          {announcement.seat + 1}
        </span>
      )}
      <span className="font-mono text-sm font-bold" style={{ color: accent }}>
        {announcement.text}
      </span>
      {announcement.detail !== null && (
        <span className="text-xs" style={{ color: 'var(--ink-lo)' }}>
          {announcement.detail}
        </span>
      )}
    </motion.div>
  );
}
