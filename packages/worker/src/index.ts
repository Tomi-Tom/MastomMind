/**
 * MastomMind dans un Durable Object.
 *
 * ## Pourquoi
 *
 * Deux défauts, une seule cause : le salon vivait dans une invocation de
 * fonction. Une invocation est **bornée à 300 s**, ce qui coupait une partie
 * ordinaire — composer un code prend une minute, une manche disputée en prend
 * plusieurs, et le plafond tombait au milieu. Et une invocation **se duplique**,
 * ce qui éparpillait les tables entre des processus qui ne se voyaient pas et
 * les effaçait toutes au moindre redéploiement.
 *
 * Un Durable Object n'a pas d'invocation : aucune durée maximale, un seul
 * exemplaire nommé, et un stockage à lui. Les trois problèmes tombent ensemble.
 *
 * ## Un objet par jeu, pas un par table
 *
 * Un objet par table serait le dessin canonique. Mais le client se connecte
 * **avant** de savoir à quelle table il va : il faudrait revoir tout le flux
 * d'accueil pour n'ouvrir la connexion qu'une fois le code connu. L'objet
 * unique évite ce détour, le serveur y tourne tel quel avec son gestionnaire
 * multi-tables, et le client n'a rien à apprendre. L'objet étant monofilaire,
 * deux actions ne s'y croisent jamais.
 *
 * ## Ce qui reste à faire
 *
 * L'**hibernation** n'est pas activée : tant qu'une connexion est ouverte,
 * l'objet reste éveillé et sa durée est comptée. Le palier gratuit offre ~28 h
 * d'objet éveillé par jour, ce qui couvre très largement le trafic actuel. Le
 * jour où on l'activera, la persistance est déjà là — c'est elle qui rendrait
 * la reconstruction possible après une éviction.
 */

import { CHANNEL_PATH } from '@mastommind/engine';
import { ChannelIO, wireGame, type MinimalIO } from '@mastommind/server';

import { Debit, FERMETURE_DEBIT, origineAdmise } from './porte.js';
import { DurableRoomStore } from './store.js';

export interface Env {
  SALON: DurableObjectNamespace;
  /** Les pages admises à ouvrir le canal (voir `porte.ts`). */
  ORIGINES?: string;
}

/** `idFromName` est déterministe : tout le monde atterrit au même endroit. */
const SINGLETON = 'salon';

export class Salon implements DurableObject {
  private readonly io = new ChannelIO();

  constructor(state: DurableObjectState) {
    const store = new DurableRoomStore(state.storage);
    const { manager } = wireGame(this.io as unknown as MinimalIO, store);

    // `blockConcurrencyWhile` retient toute requête jusqu'à la fin de la
    // relecture. C'est indispensable : un joueur qui arriverait avant se
    // verrait répondre « aucune table avec ce code » et perdrait sa place —
    // exactement le défaut qu'on répare.
    void state.blockConcurrencyWhile(async () => {
      const restored = manager.restore(await store.load());
      if (restored > 0) console.log(`Tables retrouvées : ${String(restored)}`);
    });
  }

  fetch(request: Request): Response {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Ce point d’entrée attend une connexion WebSocket', { status: 426 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    const session = this.io.attach(
      {
        send: (data) => {
          // Une socket qui se ferme pendant qu'on lui parle n'est pas une erreur.
          try {
            server.send(data);
          } catch {
            /* la fermeture suit, elle fera le ménage */
          }
        },
        close: () => {
          server.close();
        },
      },
      // L'adresse réelle du client, telle que Cloudflare la connaît. Elle ne
      // sert qu'au bridage des créations de table.
      request.headers.get('CF-Connecting-IP') ?? '',
    );

    // Une connexion ne se termine qu'une fois, qu'on la coupe ou qu'elle parte.
    let fini = false;
    const bye = (): void => {
      if (fini) return;
      fini = true;
      session.close();
    };

    // Le seau de jetons de cette connexion (voir `porte.ts`).
    const debit = new Debit();
    server.addEventListener('message', (event: MessageEvent) => {
      if (fini) return;
      if (!debit.accepter()) {
        server.close(FERMETURE_DEBIT, 'debit');
        bye();
        return;
      }
      session.receive(String(event.data));
    });

    server.addEventListener('close', bye);
    server.addEventListener('error', bye);

    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  fetch(request: Request, env: Env): Response | Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') return Response.json({ ok: true });
    // Le chemin du canal est celui du protocole, et rien d'autre : aucune
    // variable d'hébergement ne peut le déplacer. Un jeu voisin s'est fait
    // écraser ce chemin par une variable de `vercel.json`, et la production est
    // tombée.
    if (url.pathname !== CHANNEL_PATH) return new Response('Rien ici', { status: 404 });
    if (!origineAdmise(request.headers.get('Origin'), env.ORIGINES)) {
      return new Response('Origine refusée', { status: 403 });
    }

    return env.SALON.get(env.SALON.idFromName(SINGLETON)).fetch(request);
  },
};
