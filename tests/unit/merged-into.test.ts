import { describe, expect, it } from 'vitest'
import { planMergedInto, type MergeLog, type StatusRevision } from '../../server/db/backfill'

/** What one merge-words call leaves behind: the absorbed word's revision and the log row on the kept word. */
function merge(absorbId: number, keepId: number, at: number, revisionNo = 2) {
  const reason = `دمج «كلمة ${absorbId}» في «كلمة ${keepId}»`
  const revision: StatusRevision = { wordId: absorbId, revisionNo, status: 'deleted', reason, at }
  const log: MergeLog = { keepId, reason: `${reason}: 3 مدخل نُقل، 0 أُعيد`, at }
  return { revision, log }
}

const words = (...ids: number[]) => new Set(ids)

describe('planMergedInto (#69: merged_into for merges made before it existed)', () => {
  it('pairs a merge by its timestamp and reason', () => {
    const m = merge(2, 1, 1000)
    expect(planMergedInto([2], [m.revision], [m.log], words(1, 2))).toEqual({
      set: [{ wordId: 2, keepId: 1, reason: m.revision.reason }],
      skipped: [],
    })
  })

  it('fills each link of a chain, so /c/ can walk it', () => {
    const first = merge(3, 2, 1000)
    const second = merge(2, 1, 2000)
    const plan = planMergedInto([2, 3], [first.revision, second.revision], [first.log, second.log], words(1, 2, 3))
    expect(plan.set.map(s => [s.wordId, s.keepId])).toEqual([[2, 1], [3, 2]])
  })

  it('does not pair a log row from another moment or another merge', () => {
    const m = merge(2, 1, 1000)
    const other = merge(5, 4, 1000)
    const late = { ...m.log, at: 1001 }
    expect(planMergedInto([2], [m.revision], [late, other.log], words(1, 2, 4, 5))).toEqual({
      set: [],
      skipped: [{ wordId: 2, why: 'no merge in the log' }],
    })
  })

  it('reports a merge that two log rows could be, and fills nothing', () => {
    const m = merge(2, 1, 1000)
    const twin = { ...m.log, keepId: 7 }
    expect(planMergedInto([2], [m.revision], [m.log, twin], words(1, 2, 7))).toEqual({
      set: [],
      skipped: [{ wordId: 2, why: '2 merges match' }],
    })
  })

  it('leaves out a word deleted without a merge, and one deleted again after being restored', () => {
    const byHand: StatusRevision = { wordId: 4, revisionNo: 3, status: 'deleted', reason: 'مكرّرة', at: 500 }
    const m = merge(2, 1, 1000)
    const restored: StatusRevision = { wordId: 2, revisionNo: 3, status: 'active', reason: null, at: 2000 }
    const deletedAgain: StatusRevision = { wordId: 2, revisionNo: 4, status: 'deleted', reason: 'حذف', at: 3000 }
    expect(planMergedInto([2, 4], [m.revision, restored, deletedAgain, byHand], [m.log], words(1, 2, 4))).toEqual({ set: [], skipped: [] })
  })

  it('takes the newest merge when a word was merged, restored and merged again', () => {
    const first = merge(2, 1, 1000, 2)
    const restored: StatusRevision = { wordId: 2, revisionNo: 3, status: 'active', reason: null, at: 2000 }
    const second = merge(2, 5, 3000, 4)
    const plan = planMergedInto([2], [second.revision, restored, first.revision], [first.log, second.log], words(1, 2, 5))
    expect(plan.set).toEqual([{ wordId: 2, keepId: 5, reason: second.revision.reason }])
  })

  it('refuses a kept word that is the word itself or no longer exists', () => {
    const self = merge(2, 2, 1000)
    const gone = merge(3, 9, 2000)
    expect(planMergedInto([2, 3], [self.revision, gone.revision], [self.log, gone.log], words(2, 3)).skipped).toEqual([
      { wordId: 2, why: 'merged into itself' },
      { wordId: 3, why: 'kept word 9 is missing' },
    ])
  })
})
