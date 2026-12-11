/** Joining is a server mutation: adopt its snapshot without replaying membership as a client edit. */
export async function adoptJoinedWorkspace<T>(options: {
  writer: { flush: () => Promise<void>; generation: number }
  load: () => Promise<{ document: T; revision: number }>
  current: () => T
  adopt: (snapshot: { document: T; revision: number; generation: number }, current: T) => boolean
}): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    await options.writer.flush()
    const generation = options.writer.generation
    const snapshot = await options.load()
    if (options.adopt({ ...snapshot, generation }, options.current())) return snapshot.document
  }
  throw new Error('You joined this project. Your other changes are still syncing; close this dialog and wait for them to finish.')
}

export function projectJoinError(status: string) {
  if (status === 'already_member') return 'You are already in this project.'
  if (status === 'locked') return 'Too many attempts. Try again in 15 minutes.'
  if (status === 'expired') return 'This project code has expired. Ask the owner for a new one.'
  return 'That project code is invalid or expired.'
}
