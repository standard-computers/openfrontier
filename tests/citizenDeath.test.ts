import { describe, it as test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { Stranger } from '../src/types/game';
import { applyCitizenHunger } from '../src/lib/citizenFood';
import { removeDeadCitizens } from '../src/lib/citizenDeath';
import { countBuildingOccupants } from '../src/lib/citizenBuildings';
import { readCitizenSnapshot } from '../src/lib/citizenPersistence';

const citizen = (id: string, health: number): Stranger => ({
  id,
  name: id,
  color: '#888888',
  position: { x: 0, y: 0 },
  health,
  inventory: [],
});

describe('citizen death', () => {
  test('a citizen whose hunger reduces health to zero is removed', () => {
    const starving = { ...citizen('starving', 1), lastNutritionHour: 0 };
    const survivor = citizen('survivor', 80);
    const hungry = applyCitizenHunger(starving, 24);

    assert.equal(hungry.health, 0);
    assert.deepEqual(removeDeadCitizens([hungry, survivor]).map(person => person.id), ['survivor']);
  });

  test('death removes a building occupant and clears the surviving partner relationship', () => {
    const dying = { ...citizen('dying', 0), buildingKey: '0,0:house', partnerId: 'widow' };
    const widow = { ...citizen('widow', 50), buildingKey: '0,0:house', partnerId: 'dying' };
    const result = removeDeadCitizens([dying, widow]);

    assert.equal(result.length, 1);
    assert.equal(result[0].partnerId, undefined);
    assert.equal(countBuildingOccupants(result).get('0,0:house'), 1);
  });

  test('dead citizens stay removed after a saved snapshot round-trip', () => {
    const survivors = removeDeadCitizens([citizen('dead', 0), citizen('alive', 25)]);
    const restored = readCitizenSnapshot(JSON.parse(JSON.stringify({ strangers: survivors, revision: 2 })));

    assert.deepEqual(restored.strangers?.map(person => person.id), ['alive']);
    assert.equal(restored.revision, 2);
  });

  test('living citizens retain their state and array identity when nobody died', () => {
    const citizens = [citizen('one', 1), citizen('two', 100)];
    assert.equal(removeDeadCitizens(citizens), citizens);
  });
});
