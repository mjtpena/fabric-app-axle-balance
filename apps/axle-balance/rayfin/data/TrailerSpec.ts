import { entity, int, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create')
@role('authenticated', 'update')
@role('authenticated', 'delete')
export class TrailerSpec {
  @uuid()
  id!: string;

  @text({ min: 2, max: 40 })
  name!: string;

  @int()
  lengthMm!: number;

  @int()
  widthMm!: number;

  @int()
  tareKg!: number;

  @int()
  maxPayloadKg!: number;

  @int()
  kingpinMm!: number;

  @int()
  axleGroupMm!: number;

  @int()
  tractorWheelbaseMm!: number;

  @int()
  fifthWheelOffsetMm!: number;

  @int()
  maxKingpinKg!: number;

  @int()
  maxAxleGroupKg!: number;

  @int()
  maxDriveAxleKg!: number;
}
