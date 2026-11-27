import { boolean, entity, int, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.plannedBy) })
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.plannedBy),
  exclude: ['plannedBy', 'tripId'],
})
@role('authenticated', 'delete', { policy: (claims, item) => claims.sub.eq(item.plannedBy) })
export class Pallet {
  @uuid()
  id!: string;

  @uuid()
  tripId!: string;

  @uuid()
  stopId!: string;

  @text({ min: 2, max: 30 })
  ref!: string;

  @int()
  weightKg!: number;

  @int()
  lengthMm!: number;

  @int()
  widthMm!: number;

  @int()
  heightMm!: number;

  @boolean()
  stackable!: boolean;

  @boolean()
  fragile!: boolean;

  @int({ optional: true })
  slot?: number;

  @int({ optional: true })
  layer?: number;

  @text({ min: 1, max: 120 })
  plannedBy!: string;
}
