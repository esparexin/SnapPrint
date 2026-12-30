import { describe, expect, it } from 'vitest';
import { BSON, Db, IndexDescription } from 'mongodb';
import { ensureIndexes, getClient, getDb, MONGO_CLIENT_OPTIONS } from './db.js';

describe('Database Indexes & Connection State', () => {
  it('configures MongoClient with ignoreUndefined: true to prevent BSON null coercion', () => {
    expect(MONGO_CLIENT_OPTIONS.ignoreUndefined).toBe(true);

    // Without ignoreUndefined, BSON serializes undefined optional properties as null
    const legacySerialized = BSON.deserialize(
      BSON.serialize({ assetId: 'ast_1', widthPx: undefined }, { ignoreUndefined: false })
    );
    expect(legacySerialized.widthPx).toBeNull();

    // With MONGO_CLIENT_OPTIONS.ignoreUndefined (true), undefined optional properties are omitted
    const fixedSerialized = BSON.deserialize(
      BSON.serialize(
        { assetId: 'ast_1', widthPx: undefined },
        { ignoreUndefined: MONGO_CLIENT_OPTIONS.ignoreUndefined }
      )
    );
    expect('widthPx' in fixedSerialized).toBe(false);
  });

  it('throws descriptive error when getDb() is called before connectDb()', () => {
    expect(() => getDb()).toThrow('Database not connected. Call connectDb() first.');
  });

  it('getClient() returns null when not connected', () => {
    expect(getClient()).toBeNull();
  });

  it('ensureIndexes creates all required collection indexes including users and operator_sessions', async () => {
    const createdIndexes: Record<string, IndexDescription[]> = {};

    const mockDb = {
      collection: (name: string) => ({
        createIndexes: async (indexes: IndexDescription[]) => {
          createdIndexes[name] = indexes;
          return indexes.map((i) => i.name ?? 'index');
        },
      }),
    } as unknown as Db;

    await ensureIndexes(mockDb);

    // Verify users collection indexes
    expect(createdIndexes['users']).toBeDefined();
    expect(createdIndexes['users']).toHaveLength(3);
    expect(createdIndexes['users']).toContainEqual({
      key: { id: 1 },
      unique: true,
      name: 'uid_user_id',
    });
    expect(createdIndexes['users']).toContainEqual({
      key: { email: 1 },
      unique: true,
      name: 'uid_user_email',
    });
    expect(createdIndexes['users']).toContainEqual({
      key: { status: 1, createdAt: -1, id: 1 },
      name: 'idx_user_status_created_id',
    });

    // Verify operator_sessions collection indexes
    expect(createdIndexes['operator_sessions']).toBeDefined();
    expect(createdIndexes['operator_sessions']).toHaveLength(3);
    expect(createdIndexes['operator_sessions']).toContainEqual({
      key: { sessionId: 1 },
      unique: true,
      name: 'uid_operator_session_id',
    });
    expect(createdIndexes['operator_sessions']).toContainEqual({
      key: { userId: 1, status: 1 },
      name: 'idx_operator_session_user_status',
    });
    expect(createdIndexes['operator_sessions']).toContainEqual({
      key: { expiresAt: 1 },
      expireAfterSeconds: 0,
      name: 'ttl_operator_session_expiry',
    });

    // Verify existing collections remain untouched
    expect(createdIndexes['studios']).toBeDefined();
    expect(createdIndexes['user_memberships']).toBeDefined();
    expect(createdIndexes['qr_sessions']).toBeDefined();
    expect(createdIndexes['photo_assets']).toBeDefined();

    // Verify orders, payments, and webhook_events indexes
    expect(createdIndexes['orders']).toBeDefined();
    expect(createdIndexes['orders']).toContainEqual({
      key: { studioId: 1, createdAt: -1 },
      name: 'idx_order_studio_created',
    });
    expect(createdIndexes['orders']).toContainEqual({
      key: { studioId: 1, status: 1, createdAt: -1 },
      name: 'idx_order_studio_status_created',
    });
    expect(createdIndexes['payments']).toBeDefined();
    expect(createdIndexes['payments']).toContainEqual({
      key: { studioId: 1, orderId: 1, createdAt: 1 },
      name: 'idx_payment_studio_order_created',
    });
    expect(createdIndexes['webhook_events']).toBeDefined();
    expect(createdIndexes['webhook_events']).toContainEqual({
      key: { eventId: 1 },
      unique: true,
      name: 'uid_webhook_event_id',
    });

    // Verify email_otps indexes
    expect(createdIndexes['email_otps']).toBeDefined();
    expect(createdIndexes['email_otps']).toHaveLength(3);
    expect(createdIndexes['email_otps']).toContainEqual({
      key: { id: 1 },
      unique: true,
      name: 'uid_email_otp_id',
    });
    expect(createdIndexes['email_otps']).toContainEqual({
      key: { email: 1, intent: 1, status: 1 },
      name: 'idx_email_otp_email_intent_status',
    });
    expect(createdIndexes['email_otps']).toContainEqual({
      key: { expiresAt: 1 },
      expireAfterSeconds: 0,
      name: 'ttl_email_otp_expiry',
    });

    // Verify email_change_challenges indexes
    expect(createdIndexes['email_change_challenges']).toBeDefined();
    expect(createdIndexes['email_change_challenges']).toHaveLength(3);
    expect(createdIndexes['email_change_challenges']).toContainEqual({
      key: { id: 1 },
      unique: true,
      name: 'uid_email_change_challenge_id',
    });
    expect(createdIndexes['email_change_challenges']).toContainEqual({
      key: { userId: 1, status: 1 },
      name: 'idx_email_change_user_status',
    });
    expect(createdIndexes['email_change_challenges']).toContainEqual({
      key: { expiresAt: 1 },
      expireAfterSeconds: 0,
      name: 'ttl_email_change_expiry',
    });

    // Verify print_jobs indexes
    expect(createdIndexes['print_jobs']).toBeDefined();
    expect(createdIndexes['print_jobs']).toContainEqual({
      key: { jobId: 1 },
      unique: true,
      name: 'uid_print_job_id',
    });

    // Verify agent_devices indexes
    expect(createdIndexes['agent_devices']).toBeDefined();
    expect(createdIndexes['agent_devices']).toContainEqual({
      key: { deviceToken: 1 },
      unique: true,
      name: 'uid_agent_device_token',
    });
    expect(createdIndexes['agent_devices']).toContainEqual({
      key: { studioId: 1, status: 1, lastHeartbeatAt: -1 },
      name: 'idx_agent_device_studio_status_heartbeat',
    });

    // Verify studio_printers indexes
    expect(createdIndexes['studio_printers']).toBeDefined();
    expect(createdIndexes['studio_printers']).toContainEqual({
      key: { studioId: 1, id: 1 },
      unique: true,
      name: 'uid_studio_printer_id',
    });

    // Verify subscriptions and subscription_orders indexes
    expect(createdIndexes['subscriptions']).toBeDefined();
    expect(createdIndexes['subscriptions']).toContainEqual({
      key: { studioId: 1 },
      unique: true,
      name: 'uid_subscription_studio_id',
    });
    expect(createdIndexes['subscription_orders']).toBeDefined();
    expect(createdIndexes['subscription_orders']).toContainEqual({
      key: { gatewayOrderId: 1 },
      unique: true,
      name: 'uid_sub_order_gateway_order',
    });

    // Verify newly added indexes
    expect(createdIndexes['payments']).toContainEqual({
      key: { status: 1 },
      name: 'idx_payment_status',
    });
    expect(createdIndexes['print_jobs']).toContainEqual({
      key: { studioId: 1, jobId: 1 },
      unique: true,
      name: 'uid_print_job_studio_id',
    });
    expect(createdIndexes['print_jobs']).toContainEqual({
      key: { studioId: 1, orderId: 1, itemId: 1 },
      unique: true,
      name: 'uid_print_job_studio_order_item',
    });
    expect(createdIndexes['studio_paper_sizes']).toContainEqual({
      key: { studioId: 1, id: 1 },
      unique: true,
      name: 'uid_studio_paper_size_id',
    });
    expect(createdIndexes['studio_paper_sizes']).toContainEqual({
      key: { studioId: 1, printerId: 1, normalizedKey: 1 },
      unique: true,
      name: 'uid_studio_paper_size_printer_spec',
    });
    expect(createdIndexes['studio_paper_sizes']).toContainEqual({
      key: { studioId: 1, printerId: 1 },
      name: 'idx_studio_paper_size_printer',
    });
    expect(createdIndexes['platform_audit_logs']).toContainEqual({
      key: { timestamp: -1 },
      name: 'idx_platform_audit_log_timestamp',
    });
    expect(createdIndexes['platform_audit_logs']).toContainEqual({
      key: { targetId: 1 },
      name: 'idx_platform_audit_log_target',
    });
    expect(createdIndexes['subscription_plans']).toContainEqual({
      key: { id: 1 },
      unique: true,
      name: 'uid_subscription_plan_id',
    });
    expect(createdIndexes['subscription_plans']).toContainEqual({
      key: { isActive: 1 },
      name: 'idx_subscription_plan_active',
    });
  });
});
