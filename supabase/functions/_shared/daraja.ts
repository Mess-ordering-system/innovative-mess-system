function requiredEnv(name: string, fallbackName?: string): string {
  const value = Deno.env.get(name) ?? (fallbackName ? Deno.env.get(fallbackName) : undefined);
  if (!value) throw new Error(`Missing required secret: ${name}`);
  return value;
}

function darajaBaseUrl(): string {
  const environment = requiredEnv('DARAJA_ENV');
  if (environment === 'sandbox') return 'https://sandbox.safaricom.co.ke';
  if (environment === 'production') return 'https://api.safaricom.co.ke';
  throw new Error('DARAJA_ENV must be sandbox or production.');
}

async function readDarajaPayload(response: Response): Promise<Record<string, unknown>> {
  try {
    const payload: unknown = await response.json();
    return payload && typeof payload === 'object'
      ? payload as Record<string, unknown>
      : {};
  } catch {
    throw new Error(`Daraja returned an invalid response (HTTP ${response.status}).`);
  }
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

let cachedAccessToken: { token: string; expiresAt: number } | null = null;
let accessTokenRequest: Promise<string> | null = null;

async function getAccessToken(): Promise<string> {
  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now()) {
    console.info('Daraja OAuth token cache hit.');
    return cachedAccessToken.token;
  }
  if (accessTokenRequest) return accessTokenRequest;

  accessTokenRequest = fetchAccessToken();
  try {
    return await accessTokenRequest;
  } finally {
    accessTokenRequest = null;
  }
}

async function fetchAccessToken(): Promise<string> {
  const startedAt = performance.now();
  const credentials = btoa(
    `${requiredEnv('DARAJA_CONSUMER_KEY')}:${requiredEnv('DARAJA_CONSUMER_SECRET')}`,
  );
  const response = await fetch(
    `${darajaBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { Authorization: `Basic ${credentials}` } },
  );
  const payload = await readDarajaPayload(response);
  if (!response.ok || typeof payload.access_token !== 'string') {
    throw new Error(`Daraja OAuth was rejected (HTTP ${response.status}).`);
  }
  const expiresIn = Number(payload.expires_in);
  if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
    throw new Error('Daraja OAuth response did not include a valid token expiry.');
  }
  cachedAccessToken = {
    token: payload.access_token,
    expiresAt: Date.now() + Math.max(0, expiresIn - 60) * 1000,
  };
  console.info('Daraja OAuth token fetched:', {
    durationMs: Math.round(performance.now() - startedAt),
    cacheDurationSeconds: Math.max(0, expiresIn - 60),
  });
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
  const secret = requiredEnv('DARAJA_CALLBACK_SECRET', 'CALLBACK_SECRET');
  const callbackUrl = `${requiredEnv('SUPABASE_URL')}/functions/v1/mpesa-callback/${encodeURIComponent(secret)}`;
  const accessToken = await getAccessToken();
  const stkStartedAt = performance.now();
  const response = await fetch(`${darajaBaseUrl()}/mpesa/stkpush/v1/processrequest`, {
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
  const payload = await readDarajaPayload(response);
  if (
    !response.ok ||
    payload.ResponseCode !== '0' ||
    typeof payload.CheckoutRequestID !== 'string'
  ) {
    console.info('Daraja STK request rejected:', {
      durationMs: Math.round(performance.now() - stkStartedAt),
      httpStatus: response.status,
    });
    throw new Error(`Daraja rejected the STK Push request (HTTP ${response.status}).`);
  }
  console.info('Daraja STK request accepted:', {
    durationMs: Math.round(performance.now() - stkStartedAt),
  });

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
  const response = await fetch(`${darajaBaseUrl()}/mpesa/stkpushquery/v1/query`, {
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
  const payload = await readDarajaPayload(response);
  if (!response.ok) {
    throw new Error(`Daraja rejected the STK Query request (HTTP ${response.status}).`);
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
