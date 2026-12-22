import { Network } from '@poki/netlib';
import type { NetMsg } from './protocol';

/**
 * Id de jeu Netlib (lib P2P WebRTC de Poki, signalisation et TURN hébergés gratuitement, sans compte) :
 * un UUID propre à Xiao Flyff (ex-MMO Farm), pour que ses groupes ne se mélangent pas à ceux de Xiao Swarm.
 */
const NETLIB_GAME_ID = 'c29aee9f-aaa2-4c09-8c2a-b81025cb6934';

/** Joueurs max dans un groupe. */
export const MAX_PARTY = 8;

export type NetStatus = 'solo' | 'connecting' | 'online';

/**
 * Réseau du jeu : un « groupe » (lobby Netlib) où tous les joueurs sont reliés entre eux (maillage P2P).
 * Le chef du groupe (leader Netlib, le créateur au départ, remplacé automatiquement s'il part) fait vivre les mobs ;
 * chaque joueur fait vivre son propre personnage. Seul fichier du jeu qui connaît Netlib.
 */
export class Net {
  status: NetStatus = 'solo';
  code: string | null = null;
  onMessage: ((peerId: string, msg: NetMsg) => void) | null = null;
  onPeerLeft: ((peerId: string) => void) | null = null;
  onPeerJoined: ((peerId: string) => void) | null = null;
  /** Le groupe est perdu (fermeture, erreur) : retour au solo. */
  onClosed: ((reason: string) => void) | null = null;
  /** Le chef du groupe a changé (on vient peut-être de le devenir). */
  onLeader: (() => void) | null = null;

  private net: Network | null = null;
  private ready: Promise<void> | null = null;
  private created = false;

  get id(): string {
    return this.net?.id ?? 'local';
  }

  get online(): boolean {
    return this.status === 'online';
  }

  /** Ce joueur fait vivre les mobs : en solo, ou chef du groupe. */
  get isLeader(): boolean {
    if (!this.online || !this.net) return true;
    const leader = this.net.currentLeader;
    return leader ? leader === this.net.id : this.created;
  }

  /** Id du chef du groupe (null : inconnu ou hors ligne). */
  get leaderId(): string | null {
    if (!this.online || !this.net) return null;
    return this.net.currentLeader ?? (this.created ? this.net.id : null);
  }

  get peerCount(): number {
    return this.net?.peers.size ?? 0;
  }

  private network(): Network {
    if (this.net) return this.net;
    const net = new Network(NETLIB_GAME_ID);
    this.net = net;
    this.ready = new Promise((resolve) => net.once('ready', () => resolve()));
    net.on('connected', (peer) => this.onPeerJoined?.(peer.id));
    net.on('disconnected', (peer) => this.onPeerLeft?.(peer.id));
    net.on('leader', () => this.onLeader?.());
    net.on('message', (peer, _channel, data) => {
      if (typeof data !== 'string') return;
      try {
        this.onMessage?.(peer.id, JSON.parse(data) as NetMsg);
      } catch {
        // message illisible : ignoré
      }
    });
    net.on('close', (reason) => {
      this.net = null;
      this.ready = null;
      if (this.status !== 'solo') this.drop(reason ?? 'closed');
    });
    net.on('failed', () => this.drop('failed'));
    return net;
  }

  private drop(reason: string): void {
    this.status = 'solo';
    this.code = null;
    this.created = false;
    this.onClosed?.(reason);
  }

  /** Crée un groupe privé ; renvoie son code. */
  async host(): Promise<string> {
    const net = this.network();
    this.status = 'connecting';
    try {
      await this.ready;
      const code = await net.create({ maxPlayers: MAX_PARTY, public: false, codeFormat: 'short' });
      this.created = true;
      this.code = code;
      this.status = 'online';
      return code;
    } catch (e) {
      this.status = 'solo';
      throw e;
    }
  }

  async join(code: string): Promise<void> {
    const net = this.network();
    this.status = 'connecting';
    try {
      await this.ready;
      const lobby = await net.join(code);
      if (!lobby) throw new Error('not-found');
      this.created = false;
      this.code = lobby.code;
      this.status = 'online';
    } catch (e) {
      this.status = 'solo';
      throw e;
    }
  }

  async leave(): Promise<void> {
    const net = this.net;
    this.status = 'solo';
    this.code = null;
    this.created = false;
    if (net) await net.leave().catch(() => undefined);
  }

  send(peerId: string, msg: NetMsg, reliable = true): void {
    if (!this.online || !this.net) return;
    try {
      this.net.send(reliable ? 'reliable' : 'unreliable', peerId, JSON.stringify(msg));
    } catch {
      // pair pas encore prêt ou déjà parti : message perdu
    }
  }

  broadcast(msg: NetMsg, reliable = true): void {
    if (!this.online || !this.net || this.net.peers.size === 0) return;
    try {
      this.net.broadcast(reliable ? 'reliable' : 'unreliable', JSON.stringify(msg));
    } catch {
      // idem
    }
  }
}
