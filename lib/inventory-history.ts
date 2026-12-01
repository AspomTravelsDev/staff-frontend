export function formatInventoryHistoryNote(notes?: string): string {
  if (!notes) return "Asset record updated.";
  const split = notes.indexOf(": {");
  if (split < 0) return notes;
  try {
    const record = JSON.parse(notes.slice(split + 2)) as {
      before?: Record<string, unknown>;
      after?: Record<string, unknown>;
      notes?: string;
    };
    if (!record.after || typeof record.after !== "object") return notes;
    const before = record.before ?? {};
    const changes = Object.entries(record.after).filter(
      ([key, value]) => value !== before[key],
    );
    const text = changes
      .map(
        ([key, value]) =>
          `${key.replaceAll("_", " ")}: ${before[key] ?? "Not recorded"} → ${value ?? "Not recorded"}`,
      )
      .join("\n");
    return [notes.slice(0, split), text, record.notes].filter(Boolean).join("\n");
  } catch {
    return notes;
  }
}
