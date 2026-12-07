export function inspectUrlInput(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return { kind: "empty", message: "Paste a URL or choose a sample to get started." };
  if (/\s/.test(trimmed)) return { kind: "warning", message: "This contains whitespace. Check that you copied the complete URL." };
  try {
    const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : \`https://\${trimmed}\`;
    const parsed = new URL(candidate);
    if (!["http:", "https:"].includes(parsed.protocol)) return { kind: "warning", message: "Only HTTP and HTTPS links can be scanned." };
    if (!parsed.hostname) return { kind: "warning", message: "The URL must include a hostname." };
    if (parsed.username || parsed.password) return { kind: "warning", message: "This URL contains embedded credentials. Do not open it; the scanner will validate it." };
    return { kind: "valid", hostname: parsed.hostname, message: \`Destination host detected: \${parsed.hostname}\` };
  } catch {
    return { kind: "warning", message: "The URL format looks incomplete. Check the address before scanning." };
  }
}
