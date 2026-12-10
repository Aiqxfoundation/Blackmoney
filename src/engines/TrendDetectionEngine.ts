import type { ChannelDirection, DetectedChannel } from '../types/market';

export class TrendDetectionEngine {
  /**
   * Anchors trend bias to the PREVIOUS completed channel (not the short-term forming wiggle),
   * while still exposing the current forming channel's direction separately.
   */
  static determineTrend(
    previousChannel: DetectedChannel | null,
    formingChannel: DetectedChannel | null,
    minorChannel: DetectedChannel | null
  ): ChannelDirection {
    if (previousChannel && previousChannel.quality !== 'REJECTED') {
      return previousChannel.direction;
    }
    if (previousChannel) {
      return previousChannel.direction;
    }
    if (formingChannel && formingChannel.quality !== 'REJECTED') {
      return formingChannel.direction;
    }
    if (minorChannel && minorChannel.quality !== 'REJECTED') {
      return minorChannel.direction;
    }
    return 'SIDEWAYS';
  }
}
