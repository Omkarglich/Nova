import type { Blink, NovaState } from '../types';

/**
 * Incoming, unopened and unexpired Blinks addressed to any Profile of this
 * Account. Blinks are only shown in Friends mode, so callers should gate on
 * the active Life Mode being Friends.
 */
export function incomingBlinks(state: NovaState, now = Date.now()): Blink[] {
  const ownLayerIds = new Set(state.layers.filter((layer) => layer.isOwn).map((layer) => layer.id));
  const hidden = new Set([...state.blockedLayerIds, ...state.mutedLayerIds]);
  return (state.blinks ?? [])
    .filter(
      (blink) =>
        !blink.openedAt &&
        blink.expiresAt > now &&
        !ownLayerIds.has(blink.senderLayerId) &&
        ownLayerIds.has(blink.recipientLayerId) &&
        !hidden.has(blink.senderLayerId),
    )
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function unreadBlinkCount(state: NovaState, now = Date.now()): number {
  return incomingBlinks(state, now).length;
}
