import { expect, test, vi } from "vitest";
import { setImmediate } from "node:timers/promises";
import { Long } from "../../vendor/long.js";
import { instantiateNoopLogger } from "../logging.js";
import { AuthenticationManager } from "./authentication_manager.js";
import { LocalSyncState } from "./local_state.js";

function createManager(initialAuthTokenReuse = false) {
  const syncState = new LocalSyncState();
  const socket = {
    resumeSocket: vi.fn(),
    tryRestartSocket: vi.fn(),
    clearAuth: vi.fn(() => syncState.clearAuth()),
  };
  const logger = instantiateNoopLogger({ verbose: false });
  vi.spyOn(logger, "error");
  const manager = new AuthenticationManager(
    syncState,
    {
      authenticate: (token) => syncState.setAuth(token).baseVersion,
      stopSocket: async () => {},
      pauseSocket: () => {},
      ...socket,
    },
    {
      refreshTokenLeewaySeconds: 10,
      logger,
      initialAuthTokenReuse,
    },
  );
  return { manager, socket, syncState, logger };
}

test("a throwing fetchToken is handled like a null token", async () => {
  const { manager, socket, logger } = createManager();
  const onAuthChange = vi.fn();

  await manager.setConfig(async () => {
    throw new Error("Network request failed");
  }, onAuthChange);

  expect(onAuthChange).toHaveBeenCalledWith(false);
  expect(socket.resumeSocket).toHaveBeenCalled();
  expect(logger.error).toHaveBeenCalled();
});

test("the socket restarts when fetchToken throws during reauthentication", async () => {
  const { manager, socket, syncState } = createManager();
  const onAuthChange = vi.fn();
  await manager.setConfig(async ({ forceRefreshToken }) => {
    if (forceRefreshToken) {
      throw new Error("Network request failed");
    }
    return "cached-token";
  }, onAuthChange);

  manager.onAuthError({
    type: "AuthError",
    error: "Token expired",
    baseVersion: 0,
    authUpdateAttempted: true,
  });

  await vi.waitFor(() => expect(socket.tryRestartSocket).toHaveBeenCalled());
  expect(onAuthChange).toHaveBeenCalledWith(false);
  expect(syncState.hasAuth()).toBe(false);
});

test.each([true, false])(
  "a rejected refetch keeps the confirmed token until an AuthError (initialAuthTokenReuse: %s)",
  async (initialAuthTokenReuse) => {
    vi.useFakeTimers();
    const unhandled: unknown[] = [];
    const onUnhandled = (error: unknown) => unhandled.push(error);
    process.on("unhandledRejection", onUnhandled);
    const { manager, socket, syncState } = createManager(initialAuthTokenReuse);
    try {
      const encode = (value: object) =>
        Buffer.from(JSON.stringify(value)).toString("base64url");
      const now = Math.floor(Date.now() / 1000);
      const jwt = (iat: number, exp: number) =>
        `${encode({ alg: "none" })}.${encode({ iat, exp, sub: "user" })}.sig`;
      const token = jwt(now, now + 3600);
      const freshToken = jwt(now + 3600, now + 7200);
      const fetchToken = vi
        .fn()
        .mockResolvedValueOnce(token)
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockResolvedValueOnce(freshToken);
      const onAuthChange = vi.fn();
      await manager.setConfig(fetchToken, onAuthChange);
      const ts = Long.fromNumber(0);
      manager.onTransition({
        type: "Transition",
        startVersion: { querySet: 0, ts, identity: 0 },
        endVersion: { querySet: 0, ts, identity: 1 },
        modifications: [],
        clientClockSkew: 0,
      });

      await vi.advanceTimersByTimeAsync(3590 * 1000);
      await setImmediate();

      expect(unhandled).toEqual([]);
      expect(socket.clearAuth).not.toHaveBeenCalled();
      expect(syncState.getAuth()?.value).toBe(token);
      expect(onAuthChange.mock.calls).toEqual([[true]]);

      socket.tryRestartSocket.mockClear();
      manager.onAuthError({
        type: "AuthError",
        error: "Token expired",
        baseVersion: 1,
        authUpdateAttempted: false,
      });
      await setImmediate();

      expect(syncState.getAuth()?.value).toBe(freshToken);
      expect(socket.tryRestartSocket).toHaveBeenCalledOnce();
      expect(onAuthChange.mock.calls).toEqual([[true]]);
    } finally {
      manager.stop();
      process.off("unhandledRejection", onUnhandled);
      vi.useRealTimers();
    }
  },
);
