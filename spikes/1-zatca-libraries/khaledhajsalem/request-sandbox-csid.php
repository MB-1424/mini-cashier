<?php

declare(strict_types=1);

// Spike 1: ask ZATCA's developer-portal sandbox for a compliance certificate (CSID).
// Dummy seller data only. The sandbox's fixed one-time code is public (ZATCA developer portal).
// Output goes to ../out/sandbox/, which git ignores: the key and the secret are never committed
// and never printed.

use KhaledHajSalem\Zatca\Services\ZatcaAPIService;
use KhaledHajSalem\Zatca\Support\CertificateBuilder;

require __DIR__ . '/vendor/autoload.php';

$out = dirname(__DIR__) . '/out/sandbox';

$builder = new CertificateBuilder();
$builder->setOrganizationIdentifier('399999999900003')
    ->setSerialNumber('MiniCashierSpike', 'V1', 'SPIKE-0001')
    ->setCommonName('Mini Cashier Spike')
    ->setCountryName('SA')
    ->setOrganizationName('Sample Shop')
    ->setOrganizationalUnitName('Riyadh Branch')
    ->setAddress('RRRD2929')
    ->setInvoiceType(100) // simplified documents only
    ->setProduction(false)
    ->setBusinessCategory('Retail');
$builder->generate();

file_put_contents($out . '/private-key.pem', $builder->getPrivateKey());

$result = new ZatcaAPIService('sandbox')->requestComplianceCertificate($builder->getCsr(), '123345');

file_put_contents($out . '/credentials.json', json_encode([
    'certificate' => $result->getCertificate(),
    'secret' => $result->getSecret(),
    'requestId' => $result->getRequestId(),
], JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT));

echo 'Compliance certificate stored. Request id length: ', strlen($result->getRequestId()), PHP_EOL;
