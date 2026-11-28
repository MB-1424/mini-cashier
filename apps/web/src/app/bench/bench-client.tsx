'use client';

import { itemListResponse } from '@mini-cashier/contracts';
import { useState, type ReactNode } from 'react';
import type { z } from 'zod';
import { newRequestKey, riyals, send, textField, type Reply, type Show } from './bench-api';

// A bare page to try the API by hand on staging (plan F, Step 2). It plays the part of a
// handheld: it keeps the device and session tokens in memory only, shows exactly what the
// server sends, and never computes an amount (MON-12).

type Item = z.infer<typeof itemListResponse>['items'][number];

interface Credentials {
  readonly enrolmentCode: string;
  readonly userCode: string;
  readonly pin: string;
}

interface Tokens {
  readonly deviceToken: string;
  readonly sessionToken: string;
}

function SetupPanel(props: { readonly show: Show; readonly onReady: (c: Credentials) => void }) {
  const [benchToken, setBenchToken] = useState('');
  const setUp = async () => {
    const reply = await send('تجهيز متجر تجريبي', '/api/bench/setup', {
      method: 'POST',
      headers: { 'x-bench-token': benchToken, 'idempotency-key': newRequestKey() },
    });
    props.show(reply);
    props.onReady({
      enrolmentCode: textField(reply.json, 'enrolmentCode'),
      userCode: textField(reply.json, 'cashierCode'),
      pin: textField(reply.json, 'cashierPin'),
    });
  };
  return (
    <section>
      <h2>1. التجهيز</h2>
      <input
        placeholder="رمز التجهيز"
        value={benchToken}
        onChange={(event) => {
          setBenchToken(event.target.value);
        }}
      />
      <button type="button" onClick={() => void setUp()}>
        جهّز متجرًا تجريبيًا
      </button>
    </section>
  );
}

function SignInPanel(props: {
  readonly show: Show;
  readonly credentials: Credentials;
  readonly onSignedIn: (tokens: Tokens, items: readonly Item[]) => void;
}) {
  const signIn = async () => {
    const enrolled = await send('تسجيل الجهاز', '/api/v1/devices/enrol', {
      method: 'POST',
      headers: { 'idempotency-key': newRequestKey() },
      body: { enrolmentCode: props.credentials.enrolmentCode },
    });
    props.show(enrolled);
    const deviceToken = textField(enrolled.json, 'deviceToken');
    const signedIn = await send('دخول الكاشير', '/api/v1/sessions', {
      method: 'POST',
      headers: { 'x-device-token': deviceToken, 'idempotency-key': newRequestKey() },
      body: { userCode: props.credentials.userCode, pin: props.credentials.pin },
    });
    props.show(signedIn);
    const sessionToken = textField(signedIn.json, 'sessionToken');
    const listed = await send('الأصناف', '/api/v1/items', {
      method: 'GET',
      headers: { 'x-device-token': deviceToken, authorization: `Bearer ${sessionToken}` },
    });
    const items = itemListResponse.safeParse(listed.json);
    props.onSignedIn({ deviceToken, sessionToken }, items.success ? items.data.items : []);
  };
  return (
    <section>
      <h2>2. تسجيل الجهاز ودخول الكاشير</h2>
      <p dir="ltr">
        {props.credentials.enrolmentCode} / {props.credentials.userCode} / {props.credentials.pin}
      </p>
      <button type="button" onClick={() => void signIn()}>
        سجّل الجهاز وادخل
      </button>
    </section>
  );
}

type CashierHeaders = Readonly<Record<string, string>>;

function headersFor(tokens: Tokens): CashierHeaders {
  return { 'x-device-token': tokens.deviceToken, authorization: `Bearer ${tokens.sessionToken}` };
}

function ItemPicker(props: {
  readonly show: Show;
  readonly headers: CashierHeaders;
  readonly items: readonly Item[];
  readonly onCreated: (saleId: string) => void;
}) {
  const [quantities, setQuantities] = useState<Readonly<Record<string, string>>>({});
  const createSale = async () => {
    const lines = props.items
      .map((item) => ({ itemId: item.id, quantity: Number(quantities[item.id] ?? '0') }))
      .filter((line) => line.quantity > 0);
    const reply = await send('إنشاء عملية بيع', '/api/v1/sales', {
      method: 'POST',
      headers: { ...props.headers, 'idempotency-key': newRequestKey() },
      body: { lines },
    });
    props.show(reply);
    props.onCreated(textField(reply.json, 'id'));
  };
  return (
    <div>
      {props.items.map((item) => (
        <div key={item.id}>
          {item.name} — {riyals(item.priceHalalas)} ريال{' '}
          <input
            inputMode="numeric"
            placeholder="الكمية"
            aria-label={`الكمية: ${item.name}`}
            value={quantities[item.id] ?? ''}
            onChange={(event) => {
              setQuantities((current) => ({ ...current, [item.id]: event.target.value }));
            }}
          />
        </div>
      ))}
      <button type="button" onClick={() => void createSale()}>
        أنشئ عملية البيع
      </button>
    </div>
  );
}

function SaleActions(props: {
  readonly show: Show;
  readonly headers: CashierHeaders;
  readonly saleId: string;
}) {
  const [reference, setReference] = useState('');
  const confirm = async (body: object, copies: number) => {
    const key = newRequestKey();
    const title = copies > 1 ? 'تأكيد مكرر بنفس المفتاح' : 'تأكيد الدفع وإصدار الفاتورة';
    const replies = await Promise.all(
      Array.from({ length: copies }, () =>
        send(title, `/api/v1/sales/${props.saleId}/confirm`, {
          method: 'POST',
          headers: { ...props.headers, 'idempotency-key': key },
          body,
        }),
      ),
    );
    replies.forEach(props.show);
  };
  const cancel = async () => {
    props.show(
      await send('إلغاء العملية', `/api/v1/sales/${props.saleId}/cancel`, {
        method: 'POST',
        headers: { ...props.headers, 'idempotency-key': newRequestKey() },
      }),
    );
  };
  return (
    <div>
      <input
        placeholder="رقم موافقة البطاقة"
        value={reference}
        onChange={(event) => {
          setReference(event.target.value);
        }}
      />
      <button type="button" onClick={() => void confirm({ method: 'cash' }, 1)}>
        ادفع نقدًا
      </button>
      <button type="button" onClick={() => void confirm({ method: 'card_recorded', reference }, 1)}>
        سجّل دفع بطاقة
      </button>
      <button type="button" onClick={() => void confirm({ method: 'cash' }, 2)}>
        أرسل التأكيد مرتين معًا
      </button>
      <button type="button" onClick={() => void cancel()}>
        ألغِ العملية
      </button>
    </div>
  );
}

function SalePanel(props: {
  readonly show: Show;
  readonly tokens: Tokens;
  readonly items: readonly Item[];
}) {
  const [saleId, setSaleId] = useState('');
  const headers = headersFor(props.tokens);
  return (
    <section>
      <h2>3. البيع</h2>
      <ItemPicker show={props.show} headers={headers} items={props.items} onCreated={setSaleId} />
      {saleId === '' ? null : <SaleActions show={props.show} headers={headers} saleId={saleId} />}
    </section>
  );
}

export function BenchClient(): ReactNode {
  const [credentials, setCredentials] = useState<Credentials>({
    enrolmentCode: '',
    userCode: '',
    pin: '',
  });
  const [tokens, setTokens] = useState<Tokens | null>(null);
  const [items, setItems] = useState<readonly Item[]>([]);
  const [replies, setReplies] = useState<readonly Reply[]>([]);
  const show: Show = (reply) => {
    setReplies((current) => [reply, ...current]);
  };
  return (
    <main>
      <h1>منصة الاختبار (staging فقط)</h1>
      <p>
        بيانات وهمية. كل تجهيز ينشئ متجرًا تجريبيًا جديدًا. الفواتير غير موقّعة (الموقّع الحقيقي في
        الخطوة 3).
      </p>
      <SetupPanel show={show} onReady={setCredentials} />
      <SignInPanel
        show={show}
        credentials={credentials}
        onSignedIn={(signedIn, listed) => {
          setTokens(signedIn);
          setItems(listed);
        }}
      />
      {tokens === null ? null : <SalePanel show={show} tokens={tokens} items={items} />}
      <section>
        <h2>ردود الخادم</h2>
        {replies.map((reply, index) => (
          <pre key={String(replies.length - index)} dir="ltr">
            {reply.title} → {reply.status}
            {'\n'}
            {JSON.stringify(reply.json, null, 2)}
          </pre>
        ))}
      </section>
    </main>
  );
}
