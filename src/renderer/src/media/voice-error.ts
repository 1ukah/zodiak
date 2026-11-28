/** A voice connection failure. `retry` means the network failed and joining again may work. */
export class VoiceError extends Error {
  constructor(message: string, readonly retry: boolean) {
    super(message)
    this.name = 'VoiceError'
  }
}
