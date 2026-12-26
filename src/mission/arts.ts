/** The inventory is provisional until the site boundary and source models are verified. */
export const ARTS_OBJECTIVES = [
  { id: 'palau', name: 'Palau de les Arts', kind: 'building' },
  { id: 'hemisferic', name: 'Hemisfèric', kind: 'building' },
  { id: 'museu', name: 'Museu de les Ciències', kind: 'building' },
  { id: 'umbracle', name: 'Umbracle', kind: 'building' },
  { id: 'agora', name: 'Àgora', kind: 'building' },
  { id: 'oceanografic', name: 'Oceanogràfic', kind: 'building' },
  { id: 'assut', name: "Pont de l'Assut de l'Or", kind: 'bridge' },
  { id: 'montolivet', name: 'Pont de Montolivet', kind: 'bridge' },
  { id: 'other-bridges', name: 'Otros puentes del complejo', kind: 'bridge' },
] as const

export type ArtsObjectiveId = (typeof ARTS_OBJECTIVES)[number]['id']
export type ObjectiveParts = Partial<Record<ArtsObjectiveId, readonly number[]>>

/** Count original pieces once. An objective without a model cannot be completed. */
export class ArtsMission {
  private readonly parts = new Map<ArtsObjectiveId, readonly number[]>()
  private readonly detached = new Set<number>()

  constructor(models: ObjectiveParts = {}) {
    const assigned = new Set<number>()
    for (const objective of ARTS_OBJECTIVES) {
      const ids = [...(models[objective.id] ?? [])]
      for (const id of ids) {
        if (!Number.isSafeInteger(id) || id < 0 || assigned.has(id))
          throw new Error(`Invalid or duplicate mission part: ${id}`)
        assigned.add(id)
      }
      this.parts.set(objective.id, ids)
    }
  }

  detach(id: number) {
    if ([...this.parts.values()].some((parts) => parts.includes(id))) this.detached.add(id)
  }

  status(id: ArtsObjectiveId) {
    const parts = this.parts.get(id)
    if (!parts) throw new Error(`Unknown mission objective: ${id}`)
    const demolished = parts.filter((part) => this.detached.has(part)).length
    return { total: parts.length, demolished, complete: parts.length > 0 && demolished === parts.length }
  }

  get complete() {
    return ARTS_OBJECTIVES.every(({ id }) => this.status(id).complete)
  }

  reset() {
    this.detached.clear()
  }
}
