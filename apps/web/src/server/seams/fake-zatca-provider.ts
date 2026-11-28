import 'server-only';
import { createHash } from 'node:crypto';
import type { DocumentToSign, SignedDocument, ZatcaProvider } from './zatca-provider';

// The stand-in signer of Step 2 (plan F, Step 2: "signer faked"). Its documents are clearly
// marked as not signed and are never valid for ZATCA. It refuses to run in production.
// Deterministic: the same document gives the same hash, XML and QR.

function tlv(tag: number, value: string): Buffer {
  const bytes = Buffer.from(value, 'utf8');
  return Buffer.concat([Buffer.from([tag, bytes.length]), bytes]);
}

/** Integer halalas as "123.45", for the QR fields. */
function riyals(halalas: number): string {
  const whole = (halalas - (halalas % 100)) / 100;
  return `${String(whole)}.${String(halalas % 100).padStart(2, '0')}`;
}

export function fakeSign(document: DocumentToSign): SignedDocument {
  const hash = createHash('sha256')
    .update(
      JSON.stringify([
        document.kind,
        document.number,
        document.previousHash,
        document.issuedAt,
        document.payableHalalas,
      ]),
    )
    .digest('base64');
  const signedXml =
    `<!-- NOT SIGNED: produced by the Step 2 fake signer -->` +
    `<FakeDocument kind="${document.kind}" number="${String(document.number)}" ` +
    `previousHash="${document.previousHash}" hash="${hash}" issuedAt="${document.issuedAt}"/>`;
  const qr = Buffer.concat([
    tlv(1, document.sellerName),
    tlv(2, document.sellerVatNumber),
    tlv(3, document.issuedAt),
    tlv(4, riyals(document.payableHalalas)),
    tlv(5, riyals(document.vatHalalas)),
  ]).toString('base64');
  return { hash, signedXml, qr };
}

export function createFakeZatcaProvider(appEnv: 'local' | 'staging' | 'production'): ZatcaProvider {
  if (appEnv === 'production') {
    throw new Error('the fake signer never runs in production');
  }
  return { sign: (document) => Promise.resolve(fakeSign(document)) };
}
