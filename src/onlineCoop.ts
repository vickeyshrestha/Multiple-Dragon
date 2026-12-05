import { RealtimeChannel } from '@supabase/supabase-js';
import { getSessionToken, getSupabaseClient } from './supabaseClient';
import { EnemyState, EnemyType, FighterId, ItemType, PlayerState } from './types';

export type OnlinePool = 'desktop' | 'mobile';
export type OnlinePlatform = 'windows' | 'mac' | 'web' | 'mobile';

export interface OnlineRoomInfo {
  roomCode: string;
  hostName: string;
  hostFighter: FighterId;
  stage: 1 | 2 | 3 | 4 | 5;
  playerCount: number;
  maxPlayers: 4;
  inGame: boolean;
  platform: OnlinePlatform;
  takenFighters: FighterId[];
  version?: string;
  updatedAt: number;
}

export interface OnlineInputPacket {
  peerId: string;
  mx: number;
  mz: number;
  punch: boolean;
  kick: boolean;
  jump: boolean;
  special: boolean;
}

export interface OnlinePlayerSnap {
  slotNum: 1 | 2 | 3 | 4;
  peerId: string;
  name: string;
  fighter: FighterId;
  x: number;
  z: number;
  yOffset: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  state: PlayerState;
  animTime: number;
  hp: number;
  maxHp: number;
  lives: number;
  score: number;
  koCount: number;
  specialUses: number;
  specialTier?: number;
  invulnTimer: number;
  hitFlash: number;
  soccerKickStep: number;
}

export interface OnlineEnemySnap {
  id: string;
  type: EnemyType;
  name: string;
  x: number;
  z: number;
  yOffset: number;
  facing: 1 | -1;
  state: EnemyState;
  animTime: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
}

export interface OnlineStatePacket {
  t: number;
  stage: 1 | 2 | 3 | 4 | 5;
  stage3Phase: 'street' | 'elevator' | 'rooftop';
  cameraX: number;
  elapsed: number;
  paused: boolean;
  goArrowTimer: number;
  bossIntroPending: boolean;
  hostFighter: FighterId;
  players: OnlinePlayerSnap[];
  enemies: OnlineEnemySnap[];
  items: Array<{ id: string; type: ItemType; x: number; z: number }>;
  breakables: Array<{ id: string; type: 'crate' | 'car'; x: number; z: number; hp: number }>;
  balls: Array<{ owner: string; x: number; z: number; yOffset: number; active: boolean }>;
  bossCutscene: {
    speaker: 'player' | 'boss';
    name: string;
    text: string;
    isOutro: boolean;
  } | null;
  stageIntro: { stage: 1 | 2 | 3 | 4 | 5; timer: number; duration: number } | null;
}

export type OnlineSfxType = 'punch' | 'kick' | 'heavy' | 'ko' | 'pickup' | 'whoosh' | 'police' | 'boss_voice';

export interface OnlineSfxEvent {
  sfx: OnlineSfxType;
  arg?: number;
}

export interface OnlineJoinRequest {
  peerId: string;
  name: string;
  preferredFighter: FighterId;
  platform: OnlinePlatform;
  version?: string;
}

export interface OnlineJoinAccept {
  peerId: string;
  accepted: boolean;
  slotNum?: 2 | 3 | 4;
  fighter?: FighterId;
  hostFighter?: FighterId;
  stage?: 1 | 2 | 3 | 4 | 5;
  reason?: string;
}

export function detectOnlinePlatform(isPc: boolean): OnlinePlatform {
  if (!isPc) return 'mobile';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const win = typeof window !== 'undefined' ? (window as unknown as { desktopApp?: { isDesktop?: boolean } }) : undefined;
  if (win?.desktopApp?.isDesktop) {
    return /mac/i.test(ua) ? 'mac' : 'windows';
  }
  return 'web';
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export class OnlineCoopManager {
  public readonly peerId: string = getSessionToken();
  private lobbyChannel: RealtimeChannel | null = null;
  private roomChannel: RealtimeChannel | null = null;
  private activePool: OnlinePool = 'desktop';
  private activeRoomCode = '';
  private activeHostInfo: OnlineRoomInfo | null = null;
  private onRoomsCb: ((rooms: OnlineRoomInfo[]) => void) | null = null;
  private rtcPeers = new Map<string, { pc: RTCPeerConnection; dc: RTCDataChannel | null }>();
  private roomHandlers: {
    onGuestInput?: (inp: OnlineInputPacket) => void;
    onHostState?: (snap: OnlineStatePacket) => void;
  } = {};
  public role: 'none' | 'host' | 'guest' = 'none';
  public rooms: OnlineRoomInfo[] = [];

  private closeAllRtcPeers(): void {
    for (const [, entry] of this.rtcPeers) {
      try {
        entry.dc?.close();
        entry.pc.close();
      } catch {
        // ignore
      }
    }
    this.rtcPeers.clear();
  }

  private setupRtcPeer(remotePeerId: string, initiator: boolean): RTCPeerConnection {
    const existing = this.rtcPeers.get(remotePeerId);
    if (existing) return existing.pc;

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });
    const entry: { pc: RTCPeerConnection; dc: RTCDataChannel | null } = { pc, dc: null };
    this.rtcPeers.set(remotePeerId, entry);

    const wireDc = (dc: RTCDataChannel) => {
      entry.dc = dc;
      dc.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as { ev: string; payload: unknown };
          if (msg.ev === 'guest_input') this.roomHandlers.onGuestInput?.(msg.payload as OnlineInputPacket);
          else if (msg.ev === 'host_state') this.roomHandlers.onHostState?.(msg.payload as OnlineStatePacket);
        } catch {
          // ignore malformed packet
        }
      };
      dc.onclose = () => {
        if (entry.dc === dc) entry.dc = null;
      };
    };

    if (initiator) {
      const dc = pc.createDataChannel('game', { ordered: false, maxRetransmits: 0 });
      wireDc(dc);
    } else {
      pc.ondatachannel = (ev) => wireDc(ev.channel);
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate && this.roomChannel) {
        void this.roomChannel.send({
          type: 'broadcast',
          event: 'rtc_ice',
          payload: { from: this.peerId, to: remotePeerId, candidate: ev.candidate.toJSON() },
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        entry.dc = null;
      }
    };

    if (initiator) {
      void pc
        .createOffer()
        .then((offer) => pc.setLocalDescription(offer).then(() => offer))
        .then((offer) => {
          void this.roomChannel?.send({
            type: 'broadcast',
            event: 'rtc_offer',
            payload: { from: this.peerId, to: remotePeerId, sdp: offer },
          });
        })
        .catch(() => {});
    }
    return pc;
  }

  public isAvailable(): boolean {
    return getSupabaseClient() !== null;
  }

  private mergeRoom(info: OnlineRoomInfo): void {
    if (!info || !info.roomCode) return;
    const now = Date.now();
    const filtered = this.rooms.filter((r) => r.roomCode !== info.roomCode && now - r.updatedAt < 15000);
    filtered.push({ ...info, updatedAt: now });
    filtered.sort((a, b) => b.updatedAt - a.updatedAt);
    this.rooms = filtered;
    this.onRoomsCb?.(this.rooms);
  }

  public async openLobby(pool: OnlinePool, onRooms: (rooms: OnlineRoomInfo[]) => void): Promise<void> {
    const sb = getSupabaseClient();
    if (!sb) return;
    this.onRoomsCb = onRooms;
    if (this.lobbyChannel && this.activePool === pool) {
      void this.lobbyChannel.send({ type: 'broadcast', event: 'room_query', payload: { from: this.peerId } });
      return;
    }
    await this.closeLobby();
    this.activePool = pool;
    this.onRoomsCb = onRooms;

    const ch = sb.channel(`cik-lobby-${pool}`, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: this.peerId },
      },
    });

    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState<OnlineRoomInfo>();
      const list: OnlineRoomInfo[] = [];
      for (const key of Object.keys(state)) {
        const entries = state[key];
        if (entries && entries.length > 0) {
          const r = entries[0];
          if (r && r.roomCode) list.push(r);
        }
      }
      for (const existing of this.rooms) {
        if (Date.now() - existing.updatedAt < 8000 && !list.some((r) => r.roomCode === existing.roomCode)) {
          list.push(existing);
        }
      }
      list.sort((a, b) => b.updatedAt - a.updatedAt);
      this.rooms = list;
      this.onRoomsCb?.(list);
    });

    ch.on('broadcast', { event: 'room_announce' }, ({ payload }) => {
      this.mergeRoom(payload as OnlineRoomInfo);
    });

    ch.on('broadcast', { event: 'room_close' }, ({ payload }) => {
      const p = payload as { roomCode?: string };
      if (p?.roomCode) {
        this.rooms = this.rooms.filter((r) => r.roomCode !== p.roomCode);
        this.onRoomsCb?.(this.rooms);
      }
    });

    ch.on('broadcast', { event: 'room_query' }, () => {
      if (this.role === 'host' && this.activeHostInfo) {
        void ch.send({ type: 'broadcast', event: 'room_announce', payload: { ...this.activeHostInfo, updatedAt: Date.now() } });
      }
    });

    await new Promise<void>((resolve) => {
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          resolve();
        }
      });
    });
    this.lobbyChannel = ch;
    if (this.activeHostInfo && this.role === 'host') {
      await this.publishHostRoom(this.activeHostInfo);
    } else {
      void ch.send({ type: 'broadcast', event: 'room_query', payload: { from: this.peerId } });
    }
  }

  public async closeLobby(): Promise<void> {
    if (this.lobbyChannel) {
      const sb = getSupabaseClient();
      try {
        await this.lobbyChannel.untrack();
        await sb?.removeChannel(this.lobbyChannel);
      } catch {
        // ignore
      }
      this.lobbyChannel = null;
    }
  }

  public async publishHostRoom(info: OnlineRoomInfo): Promise<void> {
    this.activeHostInfo = info;
    if (!this.lobbyChannel) {
      await this.openLobby(this.activePool, () => {});
    }
    if (!this.lobbyChannel) return;
    try {
      await this.lobbyChannel.track(info);
      await this.lobbyChannel.send({ type: 'broadcast', event: 'room_announce', payload: info });
    } catch {
      // ignore
    }
  }

  public async unpublishHostRoom(): Promise<void> {
    const closingCode = this.activeHostInfo?.roomCode;
    this.activeHostInfo = null;
    if (!this.lobbyChannel) return;
    try {
      if (closingCode) {
        await this.lobbyChannel.send({ type: 'broadcast', event: 'room_close', payload: { roomCode: closingCode } });
      }
      await this.lobbyChannel.untrack();
    } catch {
      // ignore
    }
  }

  public async joinRoom(
    pool: OnlinePool,
    roomCode: string,
    role: 'host' | 'guest',
    handlers: {
      onJoinRequest?: (req: OnlineJoinRequest) => void;
      onJoinAccept?: (acc: OnlineJoinAccept) => void;
      onGuestInput?: (inp: OnlineInputPacket) => void;
      onHostState?: (snap: OnlineStatePacket) => void;
      onSfx?: (ev: OnlineSfxEvent) => void;
      onPeerLeft?: (peerId: string) => void;
    }
  ): Promise<void> {
    const sb = getSupabaseClient();
    if (!sb) throw new Error('Online multiplayer requires Supabase connection.');
    await this.leaveRoom();

    this.activePool = pool;
    this.activeRoomCode = roomCode.toUpperCase();
    this.role = role;
    this.roomHandlers = {
      onGuestInput: handlers.onGuestInput,
      onHostState: handlers.onHostState,
    };

    const ch = sb.channel(`cik-room-${pool}-${this.activeRoomCode}`, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: this.peerId },
      },
    });

    ch.on('broadcast', { event: 'join_req' }, ({ payload }) => {
      const req = payload as OnlineJoinRequest;
      handlers.onJoinRequest?.(req);
      if (role === 'host' && req?.peerId) {
        this.setupRtcPeer(req.peerId, true);
      }
    });
    ch.on('broadcast', { event: 'rtc_offer' }, ({ payload }) => {
      const msg = payload as { from: string; to: string; sdp: RTCSessionDescriptionInit };
      if (!msg || msg.to !== this.peerId) return;
      const pc = this.setupRtcPeer(msg.from, false);
      void pc
        .setRemoteDescription(new RTCSessionDescription(msg.sdp))
        .then(() => pc.createAnswer())
        .then((ans) => pc.setLocalDescription(ans).then(() => ans))
        .then((ans) => {
          void ch.send({ type: 'broadcast', event: 'rtc_answer', payload: { from: this.peerId, to: msg.from, sdp: ans } });
        })
        .catch(() => {});
    });
    ch.on('broadcast', { event: 'rtc_answer' }, ({ payload }) => {
      const msg = payload as { from: string; to: string; sdp: RTCSessionDescriptionInit };
      if (!msg || msg.to !== this.peerId) return;
      const entry = this.rtcPeers.get(msg.from);
      if (entry) {
        void entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp)).catch(() => {});
      }
    });
    ch.on('broadcast', { event: 'rtc_ice' }, ({ payload }) => {
      const msg = payload as { from: string; to: string; candidate: RTCIceCandidateInit };
      if (!msg || msg.to !== this.peerId || !msg.candidate) return;
      const entry = this.rtcPeers.get(msg.from);
      if (entry) {
        void entry.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
      }
    });
    ch.on('broadcast', { event: 'join_acc' }, ({ payload }) => {
      handlers.onJoinAccept?.(payload as OnlineJoinAccept);
    });
    ch.on('broadcast', { event: 'guest_input' }, ({ payload }) => {
      handlers.onGuestInput?.(payload as OnlineInputPacket);
    });
    ch.on('broadcast', { event: 'host_state' }, ({ payload }) => {
      handlers.onHostState?.(payload as OnlineStatePacket);
    });
    ch.on('broadcast', { event: 'sfx' }, ({ payload }) => {
      handlers.onSfx?.(payload as OnlineSfxEvent);
    });
    ch.on('broadcast', { event: 'peer_leave' }, ({ payload }) => {
      const p = payload as { peerId?: string };
      if (p?.peerId) handlers.onPeerLeft?.(p.peerId);
    });
    ch.on('presence', { event: 'leave' }, ({ key }) => {
      if (key) handlers.onPeerLeft?.(key);
    });

    await new Promise<void>((resolve, reject) => {
      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          try {
            await ch.track({ peerId: this.peerId, role });
          } catch {
            // ignore
          }
          resolve();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          reject(new Error(`Room connection failed (${status})`));
        }
      });
    });

    this.roomChannel = ch;
  }

  public sendJoinRequest(req: OnlineJoinRequest): void {
    void this.roomChannel?.send({ type: 'broadcast', event: 'join_req', payload: req });
  }

  public sendJoinAccept(acc: OnlineJoinAccept): void {
    void this.roomChannel?.send({ type: 'broadcast', event: 'join_acc', payload: acc });
  }

  public sendGuestInput(inp: OnlineInputPacket): void {
    const raw = JSON.stringify({ ev: 'guest_input', payload: inp });
    let sentP2P = false;
    for (const [, entry] of this.rtcPeers) {
      if (entry.dc && entry.dc.readyState === 'open') {
        try {
          entry.dc.send(raw);
          sentP2P = true;
        } catch {
          // fallback below
        }
      }
    }
    if (!sentP2P) {
      void this.roomChannel?.send({ type: 'broadcast', event: 'guest_input', payload: inp });
    }
  }

  public sendHostState(snap: OnlineStatePacket): void {
    const raw = JSON.stringify({ ev: 'host_state', payload: snap });
    let anyOpen = false;
    let allOpen = this.rtcPeers.size > 0;
    for (const [, entry] of this.rtcPeers) {
      if (entry.dc && entry.dc.readyState === 'open') {
        try {
          entry.dc.send(raw);
          anyOpen = true;
        } catch {
          allOpen = false;
        }
      } else {
        allOpen = false;
      }
    }
    if (!anyOpen || !allOpen) {
      void this.roomChannel?.send({ type: 'broadcast', event: 'host_state', payload: snap });
    }
  }

  public sendSfx(ev: OnlineSfxEvent): void {
    void this.roomChannel?.send({ type: 'broadcast', event: 'sfx', payload: ev });
  }

  public async leaveRoom(): Promise<void> {
    this.closeAllRtcPeers();
    this.roomHandlers = {};
    if (this.roomChannel) {
      const sb = getSupabaseClient();
      try {
        await this.roomChannel.send({ type: 'broadcast', event: 'peer_leave', payload: { peerId: this.peerId } });
        await this.roomChannel.untrack();
        await sb?.removeChannel(this.roomChannel);
      } catch {
        // ignore
      }
      this.roomChannel = null;
    }
    this.role = 'none';
    this.activeRoomCode = '';
    await this.unpublishHostRoom();
  }

  public getRoomInfo(): { pool: OnlinePool; roomCode: string } {
    return { pool: this.activePool, roomCode: this.activeRoomCode };
  }
}
