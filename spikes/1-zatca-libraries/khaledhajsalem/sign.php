<?php

declare(strict_types=1);

// Spike 1: build and sign one spike document with khaledhajsalem/zatca-php.
// Usage: php sign.php <document.json> <signed.xml>
// Every amount comes from the JSON; the library's calculateTotals() is never called.
// The key and certificate are the sandbox ones under ../out/sandbox/ (never committed).

use KhaledHajSalem\Zatca\Data\InvoiceData;
use KhaledHajSalem\Zatca\Data\InvoiceLineData;
use KhaledHajSalem\Zatca\Data\SellerData;
use KhaledHajSalem\Zatca\Support\Certificate;
use KhaledHajSalem\Zatca\Support\InvoiceSigner;
use KhaledHajSalem\Zatca\ZatcaInvoice;

require __DIR__ . '/vendor/autoload.php';

[, $documentPath, $outputPath] = $argv;
$document = json_decode(file_get_contents($documentPath), true, 512, JSON_THROW_ON_ERROR);

$invoice = new InvoiceData();
$invoice->setInvoiceNumber($document['number'])
    ->simplified()
    ->setIssueDate($document['issueDate'])
    ->setIssueTime($document['issueTime'])
    ->setCurrencyCode('SAR')
    ->setDocumentCurrencyCode('SAR')
    ->setTaxCurrencyCode('SAR')
    ->setInvoiceCounter((string) $document['counter'])
    ->setPreviousInvoiceHash($document['previousHash']);

if ($document['kind'] === 'credit-note') {
    $invoice->creditNote()
        ->addBillingReference(['id' => $document['refersTo']])
        ->addPaymentMeans(['code' => '10', 'instruction_note' => $document['reason']]);
} else {
    $invoice->taxInvoice()->addPaymentMeans(['code' => '10']);
}

$seller = $document['seller'];
$invoice->setSeller(
    (new SellerData())
        ->setRegistrationName($seller['name'])
        ->setVatNumber($seller['vatNumber'])
        ->setPartyIdentification($seller['commercialRegistration'])
        ->setPartyIdentificationId('CRN')
        ->setStreetName($seller['street'])
        ->setBuildingNumber($seller['buildingNumber'])
        ->setPlotIdentification($seller['additionalNumber'])
        ->setCitySubdivisionName($seller['district'])
        ->setCityName($seller['city'])
        ->setPostalZone($seller['postalCode'])
        ->setCountryCode($seller['country']),
);

foreach ($document['lines'] as $line) {
    $lineData = (new InvoiceLineData())
        ->setId($line['id'])
        ->setItemName($line['name'])
        ->setQuantity((float) $line['quantity'])
        ->setUnitPrice((float) $line['price'])
        ->setTaxPercent(15.0)
        ->setLineExtensionAmount((float) $line['net'])
        ->setTaxExclusiveAmount((float) $line['net'])
        ->setTaxAmount((float) $line['vat'])
        ->setTaxInclusiveAmount((float) $line['withVat']);
    if ($line['baseQuantity'] !== null) {
        $lineData->setBaseQuantity((float) $line['baseQuantity']);
    }
    $invoice->addLine($lineData);
}

$totals = $document['totals'];
$invoice->setTaxTotalAmount((float) $totals['vat'])
    ->setTaxExclusiveAmount((float) $totals['net'])
    ->setTaxInclusiveAmount((float) $totals['inclusive'])
    ->setAllowanceTotalAmount(0.0)
    ->setPayableRoundingAmount((float) $totals['rounding'])
    ->setPayableAmount((float) $totals['payable']);

$xml = new ZatcaInvoice()->generateXml($invoice, $document['uuid']);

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
    'library' => 'khaledhajsalem/zatca-php',
], JSON_THROW_ON_ERROR));
