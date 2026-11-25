<?php

declare(strict_types=1);

// Spike 1: build and sign one spike document with sevaske/php-zatca-xml.
// Usage: php sign.php <document.json> <signed.xml>
// Every amount comes from the JSON. Version 3.5.0 has no input for the payable rounding amount
// (BT-114) and its mapper has none for the price base quantity (BT-149); when a document needs
// one, this script adds the element to the unsigned XML itself and records that in the
// ".meta.json" file ("patched"). The key and certificate are the sandbox ones under
// ../out/sandbox/ (never committed).

use Saleh7\Zatca\GeneratorInvoice;
use Saleh7\Zatca\Helpers\Certificate;
use Saleh7\Zatca\InvoiceSigner;
use Saleh7\Zatca\Mappers\InvoiceMapper;

require __DIR__ . '/vendor/autoload.php';

const CBC = 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2';
const CAC = 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2';

[, $documentPath, $outputPath] = $argv;
$document = json_decode(file_get_contents($documentPath), true, 512, JSON_THROW_ON_ERROR);
$seller = $document['seller'];
$totals = $document['totals'];
$vatCategory = [['percent' => 15.0, 'taxScheme' => ['id' => 'VAT']]];

$data = [
    'uuid' => $document['uuid'],
    'id' => $document['number'],
    'issueDate' => $document['issueDate'] . ' ' . $document['issueTime'],
    'issueTime' => $document['issueDate'] . ' ' . $document['issueTime'],
    'delivery' => ['actualDeliveryDate' => $document['issueDate'] . ' ' . $document['issueTime']],
    'currencyCode' => 'SAR',
    'taxCurrencyCode' => 'SAR',
    'languageID' => 'en',
    'invoiceType' => [
        'invoice' => 'simplified',
        'type' => $document['kind'] === 'credit-note' ? 'credit' : 'invoice',
        'isThirdParty' => false,
        'isNominal' => false,
        'isExport' => false,
        'isSummary' => false,
        'isSelfBilled' => false,
    ],
    'additionalDocuments' => [
        ['id' => 'ICV', 'uuid' => (string) $document['counter']],
        ['id' => 'PIH', 'attachment' => ['content' => $document['previousHash']]],
    ],
    'supplier' => [
        'registrationName' => $seller['name'],
        'taxId' => $seller['vatNumber'],
        'identificationId' => $seller['commercialRegistration'],
        'identificationType' => 'CRN',
        'address' => [
            'street' => $seller['street'],
            'buildingNumber' => $seller['buildingNumber'],
            'subdivision' => $seller['district'],
            'city' => $seller['city'],
            'postalZone' => $seller['postalCode'],
            'country' => $seller['country'],
        ],
    ],
    'customer' => [],
    'paymentMeans' => $document['kind'] === 'credit-note'
        ? ['code' => '10', 'note' => $document['reason']]
        : ['code' => '10'],
    'taxTotal' => [
        'taxAmount' => (float) $totals['vat'],
        'subTotals' => [[
            'taxableAmount' => (float) $totals['net'],
            'taxAmount' => (float) $totals['vat'],
            'taxCategory' => $vatCategory[0],
        ]],
    ],
    'legalMonetaryTotal' => [
        'lineExtensionAmount' => (float) $totals['net'],
        'taxExclusiveAmount' => (float) $totals['net'],
        'taxInclusiveAmount' => (float) $totals['inclusive'],
        'prepaidAmount' => 0.0,
        'payableAmount' => (float) $totals['payable'],
        'allowanceTotalAmount' => 0.0,
    ],
    'invoiceLines' => array_map(static fn(array $line): array => [
        'id' => $line['id'],
        'unitCode' => 'PCE',
        'quantity' => (float) $line['quantity'],
        'lineExtensionAmount' => (float) $line['net'],
        'item' => ['name' => $line['name'], 'classifiedTaxCategory' => $vatCategory],
        'price' => ['amount' => (float) $line['price'], 'unitCode' => 'PCE'],
        'taxTotal' => ['taxAmount' => (float) $line['vat'], 'roundingAmount' => (float) $line['withVat']],
    ], $document['lines']),
];
if ($document['kind'] === 'credit-note') {
    $data['billingReferences'] = [['id' => $document['refersTo']]];
}

$xml = GeneratorInvoice::invoice(new InvoiceMapper()->mapToInvoice($data))->getXML();

// What the library cannot express is added to the unsigned XML here.
$patched = [];
$dom = new DOMDocument();
$dom->preserveWhiteSpace = true;
$dom->loadXML($xml);
$xpath = new DOMXPath($dom);
$xpath->registerNamespace('cbc', CBC);
$xpath->registerNamespace('cac', CAC);

if ((float) $totals['rounding'] !== 0.0) {
    $payable = $xpath->query('//cac:LegalMonetaryTotal/cbc:PayableAmount')->item(0);
    $rounding = $dom->createElementNS(CBC, 'cbc:PayableRoundingAmount', $totals['rounding']);
    $rounding->setAttribute('currencyID', 'SAR');
    $payable->parentNode->insertBefore($rounding, $payable);
    $patched[] = 'PayableRoundingAmount';
}
foreach ($document['lines'] as $index => $line) {
    if ($line['baseQuantity'] === null) {
        continue;
    }
    $price = $xpath->query('//cac:InvoiceLine/cac:Price')->item($index);
    $baseQuantity = $dom->createElementNS(CBC, 'cbc:BaseQuantity', $line['baseQuantity']);
    $baseQuantity->setAttribute('unitCode', 'PCE');
    $priceAmount = $xpath->query('cbc:PriceAmount', $price)->item(0);
    $price->insertBefore($baseQuantity, $priceAmount->nextSibling);
    $patched['BaseQuantity'] = 'BaseQuantity';
}
if ($patched !== []) {
    $xml = $dom->saveXML();
}

$sandbox = dirname(__DIR__) . '/out/sandbox';
$credentials = json_decode(file_get_contents($sandbox . '/credentials.json'), true, 512, JSON_THROW_ON_ERROR);
$strip = static fn(string $pem): string => (string) preg_replace('/-----[A-Z ]+-----|\s+/', '', $pem);
$certificate = new Certificate(
    $strip($credentials['certificate']),
    $strip((string) file_get_contents($sandbox . '/private-key.pem')),
    $credentials['secret'],
);

$signed = InvoiceSigner::signInvoice($xml, $certificate);
file_put_contents($outputPath, $signed->getXML());
file_put_contents($outputPath . '.meta.json', json_encode([
    'uuid' => $document['uuid'],
    'hash' => $signed->getHash(),
    'library' => 'sevaske/php-zatca-xml',
    'patched' => array_values($patched),
], JSON_THROW_ON_ERROR));
