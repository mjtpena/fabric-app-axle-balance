import { date, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

export type TripStatus = 'planning' | 'loading' | 'sealed' | 'departed';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.plannedBy) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.plannedBy),
  exclude: ['plannedBy'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.plannedBy) })
export class Trip {
  @uuid()
  id!: string;

  @text({ min: 2, max: 30 })
  ref!: string;

  @date()
  departAt!: Date;

  @uuid()
  specId!: string;

  @set('planning', 'loading', 'sealed', 'departed')
  status!: TripStatus;

  @text({ min: 1, max: 120 })
  plannedBy!: string;
}
