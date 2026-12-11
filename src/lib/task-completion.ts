import type { Task } from '../data'

/** Preserve historical records; new completions always name the acting user. */
export function completionActor(task: Task): string | undefined {
  return task.completedBy ?? [...task.activity].reverse().find(item => /marked as (done|fixed)|moved to Done|merged PR/i.test(item.text))?.who ?? task.fixedBy ?? task.assignee
}

export function completionFields(task: Pick<Task, 'type'>, done: boolean, actor: string, date: string): Pick<Task, 'doneAt' | 'completedBy' | 'fixedBy'> {
  return { doneAt: done ? date : undefined, completedBy: done ? actor : undefined, fixedBy: done && task.type === 'Bug' ? actor : undefined }
}
