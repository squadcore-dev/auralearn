function createRealtimeChangeBuffer() {
  const changes = new Map();
  return {
    enqueue(event) {
      if (!event || typeof event.key !== "string" || !event.key) {
        throw new Error("Realtime change requires a stable record key.");
      }
      changes.set(event.key, event);
    },
    takeIf(isReady) {
      if (typeof isReady !== "function" || !isReady()) return [];
      const batch = [...changes.values()];
      changes.clear();
      return batch;
    },
    requeue(events) {
      for (const event of events) {
        if (!changes.has(event.key)) changes.set(event.key, event);
      }
    },
    deleteWhere(predicate) {
      for (const [key, event] of changes) {
        if (predicate(event)) changes.delete(key);
      }
    },
    clear() {
      changes.clear();
    },
    get size() {
      return changes.size;
    }
  };
}

export { createRealtimeChangeBuffer };
