export interface GatewayOrderPaymentStatus {
  captured: boolean;
  gatewayPaymentId?: string;
  capturedAt?: string;
}

export async function fetchRazorpayOrderPayments(
  gatewayOrderId: string,
  authHeader: string
): Promise<GatewayOrderPaymentStatus> {
  if (!gatewayOrderId || gatewayOrderId.startsWith('order_mock_')) {
    return { captured: false };
  }
  try {
    const url = `https://api.razorpay.com/v1/orders/${encodeURIComponent(gatewayOrderId)}/payments`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: authHeader },
    });
    if (!res.ok) return { captured: false };
    const data = (await res.json()) as {
      items?: Array<{ id: string; status?: string; captured?: boolean; created_at?: number }>;
    };
    const match = (data.items ?? []).find((p) => p.status === 'captured' || p.captured === true);
    if (!match) return { captured: false };
    const capturedAt =
      typeof match.created_at === 'number'
        ? new Date(match.created_at * 1000).toISOString()
        : new Date().toISOString();
    return { captured: true, gatewayPaymentId: match.id, capturedAt };
  } catch {
    return { captured: false };
  }
}
