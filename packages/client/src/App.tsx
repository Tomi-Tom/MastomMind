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

import { LienArcade } from '@tombp/arcade';

import type { NoticePayload, SyncPayload } from '@mastommind/engine';

import {
  ANNOUNCEMENT_MS,
  NOTICE_MS,
  prefersReducedMotion,
  REDUCED_TEMPO,
  SPRING,
} from './anim/tokens.js';
import { Signature } from './components/Signature.js';
import { joinTable } from './lib/actions.js';
import { loadName, loadToken } from './lib/identity.js';
import { createSyncQueue } from './lib/queue.js';
import { useRoute } from './lib/router.js';
import { useStore, type Announcement, type Notice } from './lib/store.js';
import { socket } from './lib/socket.js';
import { Duel } from './screens/Duel.js';
import { Home } from './screens/Home.js';
import { Lobby } from './screens/Lobby.js';

export function App() {
  const route = useRoute();
  const room = useStore((state) => state.room);
  const game = useStore((state) => state.game);
  const connected = useStore((state) => state.connected);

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
      { tempo: prefersReducedMotion() ? REDUCED_TEMPO : 1 },
    );
  }, []);

  // Chaque reconnexion ouvre un socket neuf, que le serveur ne rattache à
  // personne : il faut se réinscrire à la table, sinon on reste connecté sans
  // plus rien recevoir. `epoch` déclenche cette reprise.
  const [epoch, setEpoch] = useState(0);

  useEffect(() => {
    const store = useStore.getState();
    const onSync = (payload: SyncPayload) => queue.push(payload);
    const onNotice = ({ message, tone }: NoticePayload) => store.pushNotice(message, tone);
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

  const screen =
    room === null ? (
      <Home initialCode={code} />
    ) : room.status === 'lobby' ? (
      <Lobby room={room} />
    ) : (
      <Duel room={room} />
    );

  // Un match fini doit pouvoir se quitter sans passer par la barre d'adresse :
  // le retour au hub apparaît au moment où l'on cherche la sortie, et nulle
  // part ailleurs pendant la partie.
  const over = room !== null && (room.status === 'finished' || game?.phase === 'match-over');

  return (
    <div className="relative h-full">
      {screen}

      {/*
        Annonces et avis descendent du même haut d'écran.
        Les avis vivaient en bas ; depuis que la ligne de saisie y est ancrée,
        un avis posé là recouvre le bouton « Proposer » à l'instant précis où le
        joueur en a besoin. En haut, ils ne masquent qu'un score déjà lu.
      */}
      <div
        className="pointer-events-none fixed inset-x-0 z-110 flex flex-col items-center gap-2 px-4"
        style={{ top: 'var(--mm-bandeau-top, 1rem)' }}
      >
        <Announcements />
        <Notices />
      </div>

      {over && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-100 flex justify-center">
          <div className="pointer-events-auto anim-rise flex flex-col items-center gap-2">
            <LienArcade id="TBP-004" />
            <Signature />
          </div>
        </div>
      )}

      <AnimatePresence>
        {!connected && (
          <motion.div
            initial={{ y: -30 }}
            animate={{ y: 0 }}
            exit={{ y: -30 }}
            transition={SPRING.panel}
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

function Notices() {
  const notices = useStore((state) => state.notices);
  const dismiss = useStore((state) => state.dismissNotice);
  return (
    <div className="flex flex-col items-center gap-2">
      <AnimatePresence initial={false}>
        {notices.map((notice) => (
          <NoticeCard key={notice.id} notice={notice} onDone={() => dismiss(notice.id)} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function NoticeCard({ notice, onDone }: { notice: Notice; onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <motion.div
      layout
      initial={{ y: 14, opacity: 0, scale: 0.96 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: 8, opacity: 0, scale: 0.96 }}
      transition={SPRING.badge}
      className="pointer-events-auto rounded-xl px-4 py-2.5 text-sm font-semibold"
      style={{
        background: notice.tone === 'error' ? 'var(--danger)' : 'rgb(12 17 34 / 0.94)',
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
            onDone={() => dismiss(announcement.id)}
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
  onDone: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onDone, ANNOUNCEMENT_MS);
    return () => clearTimeout(timer);
  }, [onDone]);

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
        background: 'rgb(12 17 34 / 0.94)',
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
