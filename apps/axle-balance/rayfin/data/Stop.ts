import { date, entity, int, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.plannedBy) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.plannedBy),
  exclude: ['plannedBy', 'tripId'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.plannedBy) })
export class Stop {
  @uuid()
  id!: string;

  @uuid()
  tripId!: string;

  @int()
  seq!: number;

  @text({ min: 2, max: 60 })
  name!: string;

  @date()
  arriveBy!: Date;

  @text({ min: 1, max: 120 })
  plannedBy!: string;
}
