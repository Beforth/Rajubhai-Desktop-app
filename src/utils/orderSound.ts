/**
 * The new-order sound for a website (online) order: a recording of a ringing phone
 * (public/sounds/new-order.mp3) that loops until somebody answers the order.
 *
 * It plays through the Web Audio API. Browsers only let a page make sound after the user has
 * touched it once, so the audio context is unlocked on the first click or key press. A ring
 * that is started earlier is queued on the locked context and begins the moment it unlocks;
 * once unlocked, the context keeps working with no further clicks.
 */

const SOUND_URL = '/sounds/new-order.mp3'

let context: AudioContext | null = null
let buffer: Promise<AudioBuffer | null> | null = null
let source: AudioBufferSourceNode | null = null
let wanted = false
let unlockBound = false

function getContext(): AudioContext | null {
  if (context) return context
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  try {
    context = new Ctor()
  } catch {
    context = null
  }
  return context
}

function loadBuffer(): Promise<AudioBuffer | null> {
  const ctx = getContext()
  if (!ctx) return Promise.resolve(null)
  buffer ??= fetch(SOUND_URL)
    .then((response) => response.arrayBuffer())
    .then((data) => ctx.decodeAudioData(data))
    .catch(() => {
      buffer = null // try again on the next order
      return null
    })
  return buffer
}

function unlock() {
  const ctx = getContext()
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {})
  }
}

/**
 * Fallback for a page nobody has clicked yet: a system notification plays the OS notification
 * sound with no click, once the user has allowed notifications for this site.
 */
export function notifyNewOrder(title: string, body: string): void {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  try {
    new Notification(title, { body, icon: '/logo.png', tag: 'new-order', requireInteraction: true })
  } catch {
    // some browsers only allow notifications through a service worker
  }
}

/** Call once at start-up: unlocks sound on the first click or key press, and loads the file. */
export function bindOrderSoundUnlock(): () => void {
  void loadBuffer()
  if ('Notification' in window && Notification.permission === 'default') {
    void Notification.requestPermission().catch(() => {})
  }
  if (unlockBound) return () => {}
  unlockBound = true
  const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'click', 'touchstart']
  events.forEach((name) => window.addEventListener(name, unlock, { passive: true }))
  return () => {
    unlockBound = false
    events.forEach((name) => window.removeEventListener(name, unlock))
  }
}

/**
 * Starts the ring and keeps it going until stopOrderRinging(). Safe to call repeatedly.
 * Resolves false when the browser has not allowed sound yet (no click on the page); the ring
 * is then already queued and starts on the next click or key press.
 */
export async function startOrderRinging(): Promise<boolean> {
  wanted = true
  const ctx = getContext()
  if (!ctx) return false
  unlock()
  if (!source) {
    const data = await loadBuffer()
    // stopOrderRinging() may have been called while the file was loading.
    if (!data || !wanted || source) return ctx.state === 'running'
    const node = ctx.createBufferSource()
    node.buffer = data
    node.loop = true
    node.connect(ctx.destination)
    node.start()
    source = node
  }
  return ctx.state === 'running'
}

/** Stops the ring. */
export function stopOrderRinging(): void {
  wanted = false
  if (!source) return
  try {
    source.stop()
  } catch {
    // already stopped
  }
  source.disconnect()
  source = null
}
