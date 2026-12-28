const DARAJA_BASE_URL = 'https://sandbox.safaricom.co.ke';

function requiredEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing required secret: ${name}`);
  return value;
}

function nairobiTimestamp(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}${value.month}${value.day}${value.hour}${value.minute}${value.second}`;
}

async function getAccessToken(): Promise<string> {
  const credentials = btoa(
    `${requiredEnv('DARAJA_CONSUMER_KEY')}:${requiredEnv('DARAJA_CONSUMER_SECRET')}`,
  );
  const response = await fetch(
    `${DARAJA_BASE_URL}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { Authorization: `Basic ${credentials}` } },
  );
  const payload = await response.json();
  if (!response.ok || typeof payload.access_token !== 'string') {
    throw new Error(`Daraja OAuth failed: ${payload.errorMessage ?? response.statusText}`);
  }
  return payload.access_token;
}

export interface StkPushResult {
  checkoutRequestId: string;
  merchantRequestId: string | null;
}

export async function startStkPush(input: {
  phone: string;
  amountKes: number;
  orderNo: string;
}): Promise<StkPushResult> {
  const shortCode = requiredEnv('DARAJA_SHORTCODE');
  const timestamp = nairobiTimestamp();
  const password = btoa(`${shortCode}${requiredEnv('DARAJA_PASSKEY')}${timestamp}`);
  const secret = requiredEnv('DARAJA_CALLBACK_SECRET');
  const callbackUrl = `${requiredEnv('SUPABASE_URL')}/functions/v1/mpesa-callback/${encodeURIComponent(secret)}`;
  const accessToken = await getAccessToken();
  const response = await fetch(`${DARAJA_BASE_URL}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      BusinessShortCode: shortCode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: input.amountKes,
      PartyA: input.phone,
      PartyB: shortCode,
      PhoneNumber: input.phone,
      CallBackURL: callbackUrl,
      AccountReference: input.orderNo,
      TransactionDesc: `Mess order ${input.orderNo}`,
    }),
  });
  const payload = await response.json();
  if (
    !response.ok ||
    payload.ResponseCode !== '0' ||
    typeof payload.CheckoutRequestID !== 'string'
  ) {
    throw new Error(`Daraja STK push failed: ${payload.errorMessage ?? payload.ResponseDescription ?? response.statusText}`);
  }

  return {
    checkoutRequestId: payload.CheckoutRequestID,
    merchantRequestId: typeof payload.MerchantRequestID === 'string'
      ? payload.MerchantRequestID
      : null,
  };
}

export interface StkQueryResult {
  resultCode: number | null;
  resultDescription: string;
  receipt: string | null;
}

export async function queryStkPush(checkoutRequestId: string): Promise<StkQueryResult> {
  const shortCode = requiredEnv('DARAJA_SHORTCODE');
  const timestamp = nairobiTimestamp();
  const password = btoa(`${shortCode}${requiredEnv('DARAJA_PASSKEY')}${timestamp}`);
  const accessToken = await getAccessToken();
  const response = await fetch(`${DARAJA_BASE_URL}/mpesa/stkpushquery/v1/processquery`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      BusinessShortCode: shortCode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    }),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(`Daraja status query failed: ${payload.errorMessage ?? response.statusText}`);
  }

  const resultCode = Number.isInteger(Number(payload.ResultCode))
    ? Number(payload.ResultCode)
    : null;
  return {
    resultCode,
    resultDescription: String(payload.ResultDesc ?? payload.ResponseDescription ?? 'Payment status pending.'),
    receipt: typeof payload.MpesaReceiptNumber === 'string'
      ? payload.MpesaReceiptNumber
      : null,
  };
}
