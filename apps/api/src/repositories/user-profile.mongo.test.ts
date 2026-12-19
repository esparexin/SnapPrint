import { afterAll, afterEach, describe, expect, it } from 'vitest';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from '../test-mongo-helper.js';
import { updateUserProfile } from './user-profile.repository.js';
import { createUser, toPublicUser, USERS_COLLECTION } from './user.repository.js';

describe('User Profile Persistence Semantics (Real MongoDB)', () => {
  let ctx: RealMongoTestContext | null = null;

  afterEach(async () => {
    if (ctx) {
      await ctx.cleanup();
      ctx = null;
    }
  });

  afterAll(async () => {
    await stopSharedTestMongoServer();
  });

  it('distinguishes omitted vs explicitly cleared optional fields using $unset without writing BSON null', async () => {
    ctx = await createRealMongoTestContext('snapprint_test_user_profile');
    const created = await createUser(ctx.db, {
      id: 'usr_prof_real_1',
      email: 'owner@profile-test.dev',
      name: 'Owner One',
      phone: '+919876543210',
    });
    expect(created.phone).toBe('+919876543210');

    // 1. Valid address update with omitted addressLine2 stores no null addressLine2
    const withAddress = await updateUserProfile(ctx.db, created.id, {
      address: {
        addressLine1: '42 Station Road',
        city: 'Guntur',
        state: 'Andhra Pradesh',
        pincode: '522001',
        country: 'India',
      },
    });
    expect(withAddress.phone).toBe('+919876543210');
    expect(withAddress.address?.addressLine1).toBe('42 Station Road');
    expect(withAddress.address?.addressLine2).toBeUndefined();

    const rawAfterAddress = await ctx.db
      .collection(USERS_COLLECTION)
      .findOne({ id: created.id }, { projection: { _id: 0 } });
    expect(rawAfterAddress).toBeTruthy();
    expect('addressLine2' in (rawAfterAddress?.address as Record<string, unknown>)).toBe(false);

    // 2. Omitted phone/address during name update leaves existing phone & address intact
    const renamed = await updateUserProfile(ctx.db, created.id, { name: 'Owner Renamed' });
    expect(renamed.name).toBe('Owner Renamed');
    expect(renamed.phone).toBe('+919876543210');
    expect(renamed.address?.pincode).toBe('522001');

    // 3. Clearing addressLine2 via whitespace string omits addressLine2 in DB without writing null
    const updatedLine2Empty = await updateUserProfile(ctx.db, created.id, {
      address: {
        addressLine1: '42 Station Road',
        addressLine2: '   ',
        city: 'Guntur',
        state: 'Andhra Pradesh',
        pincode: '522001',
        country: 'India',
      },
    });
    expect(updatedLine2Empty.address?.addressLine2).toBeUndefined();
    const rawLine2 = await ctx.db
      .collection(USERS_COLLECTION)
      .findOne({ id: created.id }, { projection: { _id: 0 } });
    expect('addressLine2' in (rawLine2?.address as Record<string, unknown>)).toBe(false);

    // 4. Explicitly clearing phone & address uses $unset instead of persisting BSON null
    const cleared = await updateUserProfile(ctx.db, created.id, {
      phone: null,
      address: null,
    });
    expect(cleared.phone).toBeUndefined();
    expect(cleared.address).toBeUndefined();

    const rawCleared = await ctx.db
      .collection(USERS_COLLECTION)
      .findOne({ id: created.id }, { projection: { _id: 0 } });
    expect('phone' in (rawCleared as Record<string, unknown>)).toBe(false);
    expect('address' in (rawCleared as Record<string, unknown>)).toBe(false);

    // 5. Explicitly clearing phone via empty string also $unsets phone cleanly
    await updateUserProfile(ctx.db, created.id, { phone: '+919123456789' });
    const clearedEmptyStr = await updateUserProfile(ctx.db, created.id, { phone: '   ' });
    expect(clearedEmptyStr.phone).toBeUndefined();
    const rawAfterEmptyStr = await ctx.db
      .collection(USERS_COLLECTION)
      .findOne({ id: created.id }, { projection: { _id: 0 } });
    expect('phone' in (rawAfterEmptyStr as Record<string, unknown>)).toBe(false);
  });

  it('normalizes legacy MongoDB null optional profile fields to undefined on read and update', async () => {
    ctx = await createRealMongoTestContext('snapprint_test_user_profile_legacy');
    const now = new Date();
    await ctx.db.collection(USERS_COLLECTION).insertOne({
      id: 'usr_prof_legacy_1',
      email: 'legacy@profile-test.dev',
      name: 'Legacy User',
      phone: null,
      address: {
        addressLine1: '10 Temple Street',
        addressLine2: null,
        city: 'Tenali',
        state: 'Andhra Pradesh',
        pincode: '522201',
        country: 'India',
      },
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });

    const rawLegacy = await ctx.db
      .collection(USERS_COLLECTION)
      .findOne({ id: 'usr_prof_legacy_1' }, { projection: { _id: 0 } });
    const normalizedRead = toPublicUser(rawLegacy as never);
    expect(normalizedRead.phone).toBeUndefined();
    expect(normalizedRead.address?.addressLine1).toBe('10 Temple Street');
    expect(normalizedRead.address?.addressLine2).toBeUndefined();

    const afterNameOnly = await updateUserProfile(ctx.db, 'usr_prof_legacy_1', {
      name: 'Legacy Updated',
    });
    expect(afterNameOnly.name).toBe('Legacy Updated');
    expect(afterNameOnly.phone).toBeUndefined();
    expect(afterNameOnly.address?.addressLine2).toBeUndefined();
  });
});
