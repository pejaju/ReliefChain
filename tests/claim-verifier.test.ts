import { describe, it, expect, beforeEach } from "vitest";

interface OracleData {
  eventId: string;
  severity: bigint;
  timestamp: bigint;
  location: string;
}

interface DisasterEvent {
  severity: bigint;
  timestamp: bigint;
  verified: boolean;
  location: string;
}

interface UserClaim {
  claimAmount: bigint;
  verified: boolean;
  submittedAt: bigint;
}

const mockContract = {
  admin: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
  oracle: "ST000000000000000000002AMW42H",
  minSeverityThreshold: 50n,
  oracleDataExpiry: 144n,
  blockHeight: 1000n,
  oracleData: new Map<string, OracleData>(),
  disasterEvents: new Map<string, DisasterEvent>(),
  userClaims: new Map<string, UserClaim>(),

  isAdmin(caller: string): boolean {
    return caller === this.admin;
  },

  isOracle(caller: string): boolean {
    return caller === this.oracle;
  },

  isValidPrincipal(user: string): boolean {
    return user !== "SP000000000000000000002Q6VF78";
  },

  isDataExpired(timestamp: bigint): boolean {
    return this.blockHeight - timestamp > this.oracleDataExpiry;
  },

  setOracle(caller: string, newOracle: string) {
    if (!this.isAdmin(caller)) return { error: 100 };
    if (!this.isValidPrincipal(newOracle)) return { error: 102 };
    this.oracle = newOracle;
    return { value: true };
  },

  setMinSeverity(caller: string, threshold: bigint) {
    if (!this.isAdmin(caller)) return { error: 100 };
    if (threshold > 100n) return { error: 106 };
    this.minSeverityThreshold = threshold;
    return { value: true };
  },

  setOracleExpiry(caller: string, blocks: bigint) {
    if (!this.isAdmin(caller)) return { error: 100 };
    if (blocks <= 0n) return { error: 106 };
    this.oracleDataExpiry = blocks;
    return { value: true };
  },

  submitOracleData(caller: string, requestId: string, eventId: string, severity: bigint, location: string) {
    if (!this.isOracle(caller)) return { error: 100 };
    if (severity > 100n) return { error: 106 };
    if (eventId.length === 0 || location.length === 0) return { error: 101 };
    this.oracleData.set(requestId, { eventId, severity, timestamp: this.blockHeight, location });
    return { value: true };
  },

  verifyDisaster(caller: string, eventId: string, requestId: string) {
    if (!this.isOracle(caller)) return { error: 100 };
    const data = this.oracleData.get(requestId);
    if (!data) return { error: 108 };
    if (this.isDataExpired(data.timestamp)) return { error: 105 };
    if (data.severity < this.minSeverityThreshold) return { error: 106 };
    this.disasterEvents.set(eventId, {
      severity: data.severity,
      timestamp: this.blockHeight,
      verified: true,
      location: data.location,
    });
    return { value: true };
  },

  submitClaim(caller: string, eventId: string, claimAmount: bigint) {
    if (!this.isValidPrincipal(caller)) return { error: 104 };
    if (eventId.length === 0) return { error: 101 };
    if (claimAmount <= 0n) return { error: 106 };
    if (this.userClaims.has(`${caller}-${eventId}`)) return { error: 107 };
    this.userClaims.set(`${caller}-${eventId}`, { claimAmount, verified: false, submittedAt: this.blockHeight });
    return { value: true };
  },

  verifyClaim(caller: string, user: string, eventId: string) {
    if (!this.isOracle(caller)) return { error: 100 };
    if (!this.isValidPrincipal(user)) return { error: 104 };
    const claim = this.userClaims.get(`${user}-${eventId}`);
    if (!claim) return { error: 108 };
    const event = this.disasterEvents.get(eventId);
    if (!event || !event.verified) return { error: 103 };
    this.userClaims.set(`${user}-${eventId}`, { ...claim, verified: true });
    return { value: true };
  },

  getDisasterEvent(eventId: string) {
    return { value: this.disasterEvents.get(eventId) || { severity: 0n, timestamp: 0n, verified: false, location: "" } };
  },

  getUserClaim(user: string, eventId: string) {
    return { value: this.userClaims.get(`${user}-${eventId}`) || { claimAmount: 0n, verified: false, submittedAt: 0n } };
  },
};

describe("ClaimVerifier Contract", () => {
  beforeEach(() => {
    mockContract.admin = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
    mockContract.oracle = "ST000000000000000000002AMW42H";
    mockContract.minSeverityThreshold = 50n;
    mockContract.oracleDataExpiry = 144n;
    mockContract.blockHeight = 1000n;
    mockContract.oracleData = new Map();
    mockContract.disasterEvents = new Map();
    mockContract.userClaims = new Map();
  });

  it("should set oracle by admin", () => {
    const result = mockContract.setOracle(mockContract.admin, "ST2CY5...");
    expect(result).toEqual({ value: true });
    expect(mockContract.oracle).toBe("ST2CY5...");
  });

  it("should reject set oracle by non-admin", () => {
    const result = mockContract.setOracle("ST2CY5...", "ST3NB...");
    expect(result).toEqual({ error: 100 });
  });

  it("should submit oracle data", () => {
    const result = mockContract.submitOracleData(mockContract.oracle, "req1", "evt1", 75n, "New York");
    expect(result).toEqual({ value: true });
    expect(mockContract.oracleData.get("req1")).toEqual({
      eventId: "evt1",
      severity: 75n,
      timestamp: 1000n,
      location: "New York",
    });
  });

  it("should verify disaster event", () => {
    mockContract.submitOracleData(mockContract.oracle, "req1", "evt1", 75n, "New York");
    const result = mockContract.verifyDisaster(mockContract.oracle, "evt1", "req1");
    expect(result).toEqual({ value: true });
    expect(mockContract.disasterEvents.get("evt1")).toEqual({
      severity: 75n,
      timestamp: 1000n,
      verified: true,
      location: "New York",
    });
  });

  it("should reject verification with expired data", () => {
    mockContract.submitOracleData(mockContract.oracle, "req1", "evt1", 75n, "New York");
    mockContract.blockHeight = 1200n; // Past expiry (144 blocks)
    const result = mockContract.verifyDisaster(mockContract.oracle, "evt1", "req1");
    expect(result).toEqual({ error: 105 });
  });

  it("should submit user claim", () => {
    const result = mockContract.submitClaim("ST2CY5...", "evt1", 1000n);
    expect(result).toEqual({ value: true });
    expect(mockContract.userClaims.get("ST2CY5...-evt1")).toEqual({
      claimAmount: 1000n,
      verified: false,
      submittedAt: 1000n,
    });
  });

  it("should verify user claim", () => {
    mockContract.submitOracleData(mockContract.oracle, "req1", "evt1", 75n, "New York");
    mockContract.verifyDisaster(mockContract.oracle, "evt1", "req1");
    mockContract.submitClaim("ST2CY5...", "evt1", 1000n);
    const result = mockContract.verifyClaim(mockContract.oracle, "ST2CY5...", "evt1");
    expect(result).toEqual({ value: true });
    expect(mockContract.userClaims.get("ST2CY5...-evt1")?.verified).toBe(true);
  });

  it("should reject claim verification for unverified event", () => {
    mockContract.submitClaim("ST2CY5...", "evt1", 1000n);
    const result = mockContract.verifyClaim(mockContract.oracle, "ST2CY5...", "evt1");
    expect(result).toEqual({ error: 103 });
  });
});