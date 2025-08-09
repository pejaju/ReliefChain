import { describe, it, expect, beforeEach } from "vitest";

interface Pool {
  balance: bigint;
  isActive: boolean;
  totalContributions: bigint;
}

interface Contribution {
  amount: bigint;
}

interface Payout {
  amount: bigint;
  timestamp: bigint;
}

const mockContract = {
  admin: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
  poolManager: "ST000000000000000000002AMW42H",
  claimVerifier: "ST000000000000000000002AMW42H",
  totalPayouts: 0n,
  pools: new Map<string, Pool>(),
  contributions: new Map<string, Contribution>(),
  payouts: new Map<string, Payout>(),
  blockHeight: 1000n,

  isAdmin(caller: string): boolean {
    return caller === this.admin;
  },

  isPoolManager(caller: string): boolean {
    return caller === this.poolManager;
  },

  isValidPrincipal(user: string): boolean {
    return user !== "SP000000000000000000002Q6VF78";
  },

  setPoolManager(caller: string, newManager: string) {
    if (!this.isAdmin(caller)) return { error: 100 };
    if (!this.isValidPrincipal(newManager)) return { error: 102 };
    this.poolManager = newManager;
    return { value: true };
  },

  setClaimVerifier(caller: string, newVerifier: string) {
    if (!this.isAdmin(caller)) return { error: 100 };
    if (!this.isValidPrincipal(newVerifier)) return { error: 102 };
    this.claimVerifier = newVerifier;
    return { value: true };
  },

  registerPool(caller: string, poolId: string, initialBalance: bigint) {
    if (!this.isPoolManager(caller)) return { error: 100 };
    if (poolId.length === 0) return { error: 105 };
    if (initialBalance <= 0n) return { error: 104 };
    this.pools.set(poolId, { balance: initialBalance, isActive: true, totalContributions: initialBalance });
    return { value: true };
  },

  updatePoolBalance(caller: string, poolId: string, amount: bigint, add: boolean) {
    if (!this.isPoolManager(caller)) return { error: 100 };
    const pool = this.pools.get(poolId);
    if (!pool) return { error: 105 };
    if (!pool.isActive) return { error: 106 };
    const newBalance = add ? pool.balance + amount : pool.balance >= amount ? pool.balance - amount : 0n;
    this.pools.set(poolId, { ...pool, balance: newBalance });
    return { value: true };
  },

  recordContribution(caller: string, user: string, poolId: string, amount: bigint) {
    if (!this.isPoolManager(caller)) return { error: 100 };
    if (!this.isValidPrincipal(user)) return { error: 102 };
    if (amount <= 0n) return { error: 104 };
    const key = `${user}-${poolId}`;
    const current = this.contributions.get(key)?.amount || 0n;
    this.contributions.set(key, { amount: current + amount });
    return { value: true };
  },

  distributePayout(caller: string, poolId: string, eventId: string, claimants: string[], amounts: bigint[]) {
    if (caller !== this.claimVerifier) return { error: 100 };
    const pool = this.pools.get(poolId);
    if (!pool) return { error: 105 };
    if (!pool.isActive) return { error: 106 };
    if (claimants.length === 0 || claimants.length !== amounts.length) return { error: 104 };
    let totalAmount = 0n;
    for (const amount of amounts) {
      if (amount <= 0n) return { error: 108 };
      totalAmount += amount;
    }
    if (pool.balance < totalAmount) return { error: 101 };
    for (let i = 0; i < claimants.length; i++) {
      const claimant = claimants[i];
      if (!this.isValidPrincipal(claimant)) return { error: 102 };
      this.pools.set(poolId, { ...pool, balance: pool.balance - amounts[i] });
      this.payouts.set(`${claimant}-${eventId}`, { amount: amounts[i], timestamp: this.blockHeight });
      this.totalPayouts += amounts[i];
    }
    return { value: true };
  },

  refundExcess(caller: string, poolId: string, user: string, amount: bigint) {
    if (!this.isPoolManager(caller)) return { error: 100 };
    if (!this.isValidPrincipal(user)) return { error: 102 };
    if (amount <= 0n) return { error: 104 };
    const pool = this.pools.get(poolId);
    if (!pool) return { error: 105 };
    if (!pool.isActive) return { error: 106 };
    if (pool.balance < amount) return { error: 101 };
    this.pools.set(poolId, { ...pool, balance: pool.balance - amount });
    return { value: true };
  },

  closePool(caller: string, poolId: string) {
    if (!this.isPoolManager(caller)) return { error: 100 };
    const pool = this.pools.get(poolId);
    if (!pool) return { error: 105 };
    this.pools.set(poolId, { ...pool, isActive: false });
    return { value: true };
  },

  getPool(poolId: string) {
    return { value: this.pools.get(poolId) || { balance: 0n, isActive: false, totalContributions: 0n } };
  },

  getContribution(user: string, poolId: string) {
    return { value: this.contributions.get(`${user}-${poolId}`)?.amount || 0n };
  },

  getPayout(user: string, eventId: string) {
    return { value: this.payouts.get(`${user}-${eventId}`) || { amount: 0n, timestamp: 0n } };
  },

  getTotalPayouts() {
    return { value: this.totalPayouts };
  },
};

describe("PayoutDistributor Contract", () => {
  beforeEach(() => {
    mockContract.admin = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
    mockContract.poolManager = "ST000000000000000000002AMW42H";
    mockContract.claimVerifier = "ST000000000000000000002AMW42H";
    mockContract.totalPayouts = 0n;
    mockContract.pools = new Map();
    mockContract.contributions = new Map();
    mockContract.payouts = new Map();
    mockContract.blockHeight = 1000n;
  });

  it("should set pool manager by admin", () => {
    const result = mockContract.setPoolManager(mockContract.admin, "ST2CY5...");
    expect(result).toEqual({ value: true });
    expect(mockContract.poolManager).toBe("ST2CY5...");
  });

  it("should reject set pool manager by non-admin", () => {
    const result = mockContract.setPoolManager("ST2CY5...", "ST3NB...");
    expect(result).toEqual({ error: 100 });
  });

  it("should set claim verifier by admin", () => {
    const result = mockContract.setClaimVerifier(mockContract.admin, "ST2CY5...");
    expect(result).toEqual({ value: true });
    expect(mockContract.claimVerifier).toBe("ST2CY5...");
  });

  it("should register pool", () => {
    const result = mockContract.registerPool(mockContract.poolManager, "pool1", 1000n);
    expect(result).toEqual({ value: true });
    expect(mockContract.pools.get("pool1")).toEqual({
      balance: 1000n,
      isActive: true,
      totalContributions: 1000n,
    });
  });

  it("should update pool balance", () => {
    mockContract.registerPool(mockContract.poolManager, "pool1", 1000n);
    const result = mockContract.updatePoolBalance(mockContract.poolManager, "pool1", 500n, true);
    expect(result).toEqual({ value: true });
    expect(mockContract.pools.get("pool1")?.balance).toBe(1500n);
  });

  it("should record contribution", () => {
    mockContract.registerPool(mockContract.poolManager, "pool1", 1000n);
    const result = mockContract.recordContribution(mockContract.poolManager, "ST2CY5...", "pool1", 500n);
    expect(result).toEqual({ value: true });
    expect(mockContract.contributions.get("ST2CY5...-pool1")?.amount).toBe(500n);
  });

  it("should reject payout if insufficient funds", () => {
    mockContract.registerPool(mockContract.poolManager, "pool1", 1000n);
    const result = mockContract.distributePayout(mockContract.claimVerifier, "pool1", "evt1", ["ST2CY5..."], [1500n]);
    expect(result).toEqual({ error: 101 });
  });

  it("should reject payout by non-verifier", () => {
    mockContract.registerPool(mockContract.poolManager, "pool1", 1000n);
    const result = mockContract.distributePayout("ST2CY5...", "pool1", "evt1", ["ST2CY5..."], [500n]);
    expect(result).toEqual({ error: 100 });
  });

  it("should refund excess funds", () => {
    mockContract.registerPool(mockContract.poolManager, "pool1", 1000n);
    const result = mockContract.refundExcess(mockContract.poolManager, "pool1", "ST2CY5...", 500n);
    expect(result).toEqual({ value: true });
    expect(mockContract.pools.get("pool1")?.balance).toBe(500n);
  });

  it("should close pool", () => {
    mockContract.registerPool(mockContract.poolManager, "pool1", 1000n);
    const result = mockContract.closePool(mockContract.poolManager, "pool1");
    expect(result).toEqual({ value: true });
    expect(mockContract.pools.get("pool1")?.isActive).toBe(false);
  });

  it("should reject payout to closed pool", () => {
    mockContract.registerPool(mockContract.poolManager, "pool1", 1000n);
    mockContract.closePool(mockContract.poolManager, "pool1");
    const result = mockContract.distributePayout(mockContract.claimVerifier, "pool1", "evt1", ["ST2CY5..."], [500n]);
    expect(result).toEqual({ error: 106 });
  });
});