'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoundPhase } from './aviator.types';

type AudioKey = 'music' | 'flying' | 'crash';
type Preferences = Record<AudioKey, boolean>;
type AudioNodes = { source: AudioBufferSourceNode; gain: GainNode };

const STORAGE_KEY = 'aviator-audio-preferences-v1';
const AUDIO_URLS: Record<AudioKey, string> = {
  music: '/CasinProject/audio/aviator/background-music.mp3',
  flying: '/CasinProject/audio/aviator/flying.mp3',
  crash: '/CasinProject/audio/aviator/crash.mp3',
};
const DEFAULTS: Preferences = { music: true, flying: true, crash: true };

export function useAviatorAudio(phase: RoundPhase) {
  const [preferences, setPreferences] = useState<Preferences>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [assetsReady, setAssetsReady] = useState(false);
  const contextRef = useRef<AudioContext | null>(null);
  const buffersRef = useRef<Partial<Record<AudioKey, AudioBuffer>>>({});
  const nodesRef = useRef<Partial<Record<AudioKey, AudioNodes>>>({});
  const phaseRef = useRef<RoundPhase>(phase);
  const preferencesRef = useRef<Preferences>(DEFAULTS);
  const pendingRef = useRef<Partial<Record<'flying' | 'crash', boolean>>>({});
  const unlockedRef = useRef(false);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    preferencesRef.current = preferences;
    if (ready) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  }, [preferences, ready]);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<Preferences>;
        setPreferences({
          music: parsed.music !== false,
          flying: parsed.flying !== false,
          crash: parsed.crash !== false,
        });
      }
    } catch {
      // Keep the default enabled preferences if local storage is unavailable.
    } finally {
      setReady(true);
    }
  }, []);

  const stop = useCallback((key: AudioKey) => {
    const node = nodesRef.current[key];
    if (!node) return;
    try { node.source.stop(); } catch { /* already stopped */ }
    node.source.disconnect();
    node.gain.disconnect();
    delete nodesRef.current[key];
  }, []);

  const play = useCallback((key: AudioKey, loop = false) => {
    const context = contextRef.current;
    const buffer = buffersRef.current[key];
    if (!context || context.state !== 'running' || !buffer || !preferencesRef.current[key]) return;
    // Background music is a single persistent loop; never restart it on every touch/unlock.
    if (key === 'music' && loop && nodesRef.current.music) return;
    if (key === 'music') stop('music');
    if (key === 'flying') stop('flying');
    if (key === 'crash') stop('crash');

    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = loop;
    gain.gain.value = key === 'music' ? 0.24 : key === 'flying' ? 0.72 : 0.9;
    source.connect(gain);
    gain.connect(context.destination);
    source.start(0);
    nodesRef.current[key] = { source, gain };
    source.onended = () => {
      if (nodesRef.current[key]?.source === source) {
        delete nodesRef.current[key];
        source.disconnect();
        gain.disconnect();
      }
    };
  }, [stop]);

  const unlock = useCallback(async () => {
    let context = contextRef.current;
    if (!context) {
      const AudioContextConstructor = window.AudioContext;
      if (!AudioContextConstructor) return;
      context = new AudioContextConstructor();
      contextRef.current = context;
    }
    try {
      await context.resume();
      unlockedRef.current = context.state === 'running';
      if (!unlockedRef.current) return;
      if (preferencesRef.current.music) play('music', true);
      if (phaseRef.current === 'flying' && pendingRef.current.flying && preferencesRef.current.flying) play('flying');
      if (phaseRef.current === 'crashed' && pendingRef.current.crash && preferencesRef.current.crash) play('crash');
      pendingRef.current = {};
    } catch {
      // Browser audio policy can defer playback until the next user gesture.
    }
  }, [play]);

  useEffect(() => {
    let context: AudioContext;
    try {
      const AudioContextConstructor = window.AudioContext;
      if (!AudioContextConstructor) {
        setAssetsReady(true);
        return;
      }
      context = new AudioContextConstructor();
      contextRef.current = context;
    } catch {
      // Audio is optional; an unsupported browser must not block game entry.
      setAssetsReady(true);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setAssetsReady(false);
    const assetDeadline = window.setTimeout(() => {
      controller.abort();
      if (!cancelled) setAssetsReady(true);
    }, 7000);

    const loadAudioAssets = async () => {
      await Promise.all((Object.keys(AUDIO_URLS) as AudioKey[]).map(async key => {
        try {
          const response = await fetch(AUDIO_URLS[key], { signal: controller.signal });
          if (!response.ok) throw new Error(`Audio request failed: ${key}`);
          const data = await response.arrayBuffer();
          const decoded = await context.decodeAudioData(data);
          if (cancelled) return;
          buffersRef.current[key] = decoded;
          if (key === 'music' && unlockedRef.current && preferencesRef.current.music) play('music', true);
          if (key === 'flying' && pendingRef.current.flying && phaseRef.current === 'flying' && preferencesRef.current.flying && unlockedRef.current) {
            pendingRef.current.flying = false;
            play('flying');
          }
          if (key === 'crash' && pendingRef.current.crash && phaseRef.current === 'crashed' && preferencesRef.current.crash && unlockedRef.current) {
            pendingRef.current.crash = false;
            play('crash');
          }
        } catch (error) {
          if (!controller.signal.aborted) console.error(`[Aviator audio] Could not load ${key} sound.`, error);
        }
      }));
      if (!cancelled) {
        window.clearTimeout(assetDeadline);
        setAssetsReady(true);
      }
    };
    void loadAudioAssets();

    const handleGesture = () => { void unlock(); };
    const pauseAudioWhenHidden = () => {
      if (document.visibilityState === 'hidden') {
        if (context.state === 'running') void context.suspend().catch(() => {});
      } else if (unlockedRef.current && context.state === 'suspended') {
        void context.resume().catch(() => {});
      }
    };
    const pauseAudioOnPageHide = () => {
      if (context.state === 'running') void context.suspend().catch(() => {});
    };
    const resumeAudioOnPageShow = () => {
      if (unlockedRef.current && document.visibilityState === 'visible' && context.state === 'suspended') {
        void context.resume().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', pauseAudioWhenHidden);
    window.addEventListener('pagehide', pauseAudioOnPageHide);
    window.addEventListener('pageshow', resumeAudioOnPageShow);
    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture);
    return () => {
      cancelled = true;
      window.clearTimeout(assetDeadline);
      controller.abort();
      document.removeEventListener('visibilitychange', pauseAudioWhenHidden);
      window.removeEventListener('pagehide', pauseAudioOnPageHide);
      window.removeEventListener('pageshow', resumeAudioOnPageShow);
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('keydown', handleGesture);
      (Object.keys(nodesRef.current) as AudioKey[]).forEach(stop);
      void context.close();
      contextRef.current = null;
      buffersRef.current = {};
      pendingRef.current = {};
      unlockedRef.current = false;
    };
  }, [play, stop, unlock]);

  useEffect(() => {
    if (!ready || !unlockedRef.current) return;
    if (preferences.music) play('music', true);
    else stop('music');
  }, [preferences.music, ready, play, stop]);

  useEffect(() => {
    if (phase === 'flying') {
      stop('crash');
      pendingRef.current.crash = false;
      if (preferencesRef.current.flying) {
        if (unlockedRef.current && buffersRef.current.flying) play('flying');
        else pendingRef.current.flying = true;
      }
    } else if (phase === 'crashed') {
      stop('flying');
      pendingRef.current.flying = false;
      if (preferencesRef.current.crash) {
        if (unlockedRef.current && buffersRef.current.crash) play('crash');
        else pendingRef.current.crash = true;
      }
    } else {
      stop('flying');
      pendingRef.current.flying = false;
      pendingRef.current.crash = false;
    }
  }, [phase, play, stop]);

  useEffect(() => {
    if (!preferences.flying) {
      stop('flying');
      pendingRef.current.flying = false;
    }
    if (!preferences.crash) {
      stop('crash');
      pendingRef.current.crash = false;
    }
  }, [preferences.flying, preferences.crash, stop]);

  const setMusicEnabled = (value: boolean) => setPreferences(current => ({ ...current, music: value }));
  const setFlyingEnabled = (value: boolean) => setPreferences(current => ({ ...current, flying: value }));
  const setCrashEnabled = (value: boolean) => setPreferences(current => ({ ...current, crash: value }));

  return {
    assetsReady,
    musicEnabled: preferences.music,
    flyingEnabled: preferences.flying,
    crashEnabled: preferences.crash,
    setMusicEnabled,
    setFlyingEnabled,
    setCrashEnabled,
  };
}
