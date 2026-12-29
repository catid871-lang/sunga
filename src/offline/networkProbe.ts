export interface NetworkProbeResult {
  isOnline: boolean;
  latencyMs: number | null;
}

/**
 * Sonde réseau réelle au-delà de la simple propriété booléenne `navigator.onLine`
 * pour éviter les faux positifs en cas de portail captif ou de Wi-Fi sans accès Internet à Kinshasa.
 */
export async function probeNetworkReachability(
  timeoutMs: number = 3500,
): Promise<NetworkProbeResult> {
  const browserOnline =
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true;

  if (!browserOnline) {
    return { isOnline: false, latencyMs: null };
  }

  const start = Date.now();
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    const res = await fetch('/manifest.webmanifest?probe=' + start, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    const latencyMs = Date.now() - start;
    return {
      isOnline: res.ok || res.status < 500,
      latencyMs,
    };
  } catch {
    return { isOnline: false, latencyMs: null };
  }
}
