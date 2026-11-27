import { date, entity, int, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', { policy: (claims, item) => claims.sub.eq(item.recordedBy) })
export class Weighing {
  @uuid()
  id!: string;

  @uuid()
  tripId!: string;

  @date()
  at!: Date;

  @int()
  kingpinKg!: number;

  @int()
  axleGroupKg!: number;

  @int()
  driveAxleKg!: number;

  @text({ min: 1, max: 120 })
  recordedBy!: string;
}
