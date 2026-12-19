// Base64 encoded, royalty-free, short sound files to avoid external requests.
const SOUND_DATA = {
  click: 'data:audio/wav;base64,UklGRlgAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhCAAAAEB/AIA/',
  hit: 'data:audio/wav;base64,UklGRlIAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhWgAAAP//AAD/AP8A/wD/AP4A/gD9AP4A/QD9APwA/AD7APwA+wD7APoA+gD6APkA+gD5APkA+QD4APgA+AD4APcA+AD3APgA9wD3APYA9wD2APYA9gD1APUA9QD1APQA9ADzAPMA8wDyAPIA8QDxAPAA8ADvAO8A7gDtAO0A6wDrAOkA6QDoAOgA5wDnAOYA5QDKAOUAygDKAMgAyADG',
  bust: 'data:audio/wav;base64,UklGRkAAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhQgAAAEB/AIA/gACAPwAAgD8AAIA/AACAPwAAgD8AAIA/AACAPwAAgD8AAIA/AACAPwAAgD8AAIA/AACAPwAAgD8AAIA/AABA',
  win: 'data:audio/wav;base64,UklGRlYBAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhVAEAAIAAAP//9f/vP/E/8j/zf/Y/+38FwBqAUsB/wJBAvADDQRoBH4FMAcCB+kH3QjJCZkJrAnTCg8L2gwvDSgOJA5bDrQPCg/KD/EQFxEFEfMStxNbE/4UfBXIFqYWzxe2GBoZpBnOGx4c0x1XHgIe5x8AIAIgKiEcIdYidiYgJ+MogCn+KzAsxS3DLvEv+TChMcQyqDOhNIA1mDXJNzY4fTknOvw7eDyNPTU+1UAlQjFE+UanSC9LI0x3TjtQRVFnUn9Ty1RrVdJXjlj+WflbcF29XzVhbGKcZRVnu2jsavtr6m0mbqxvZ3BccqV0rXYneNt52XrqfF59+X61gAeBx4MvhV6GH4b3iRqLAI1kjdKOUpFclHaWkZkrm1WdAp6Xn/ihAaHSoqGjYKO9pQ2m1qcHp/6p/qupraqvtbCisbW0YbZNuCa457lYuv693L9RgP+CJ4QDhaeHeYkHjEeNS498kZ2VaZden3yhpqSpp62pua2sr7SxuLO4vLq9v8HCwsXGx8jJysvMzc7P0NHS09TV1tfY2drb3N3e3+Dh4uPk5ebn6Onq6+zt7u/w8fLz9PX29/j5+vv8/f7/',
} as const;

export type SoundName = keyof typeof SOUND_DATA;
export type SoundCategory = 'ui' | 'sfx' | 'announcer';

const audioCache: Partial<Record<SoundName, HTMLAudioElement>> = {};

export function playSound(name: SoundName, volume = 1.0): void {
  if (!Number.isFinite(volume) || volume <= 0 || typeof Audio === 'undefined') return;

  let sound = audioCache[name];
  if (!sound) {
    sound = new Audio(SOUND_DATA[name]);
    audioCache[name] = sound;
  }

  sound.currentTime = 0;
  sound.volume = Math.max(0, Math.min(1, volume));
  sound.play().catch(() => {
    // Ignore autoplay restrictions before first user gesture
  });
}
