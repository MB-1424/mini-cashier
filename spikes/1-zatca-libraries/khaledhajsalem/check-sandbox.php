<?php

declare(strict_types=1);

// Spike 1: send one signed document to ZATCA's developer-portal sandbox compliance check and
// print the result as one JSON line. Works for XML signed by either library.
// Usage: php check-sandbox.php <signed.xml>   (expects <signed.xml>.meta.json next to it)

use KhaledHajSalem\Zatca\Exceptions\ZatcaApiException;
use KhaledHajSalem\Zatca\Services\ZatcaAPIService;

require __DIR__ . '/vendor/autoload.php';

[, $xmlPath] = $argv;
$meta = json_decode(file_get_contents($xmlPath . '.meta.json'), true, 512, JSON_THROW_ON_ERROR);
$credentials = json_decode(
    file_get_contents(dirname(__DIR__) . '/out/sandbox/credentials.json'),
    true,
    512,
    JSON_THROW_ON_ERROR,
);
$strip = static fn(string $pem): string => (string) preg_replace('/-----[A-Z ]+-----|\s+/', '', $pem);

$api = new ZatcaAPIService('sandbox');
try {
    $response = $api->validateInvoiceCompliance(
        $strip($credentials['certificate']),
        $credentials['secret'],
        (string) file_get_contents($xmlPath),
        $meta['hash'],
        $meta['uuid'],
    );
} catch (ZatcaApiException $exception) {
    $response = ['exception' => $exception->getMessage(), 'context' => $exception->getContext()];
}

$results = $response['validationResults'] ?? $response['context']['response']['validationResults'] ?? [];
$codes = static fn(array $messages): array => array_map(
    static fn(array $message): string => ($message['code'] ?? '?') . ': ' . ($message['message'] ?? ''),
    $messages,
);
echo json_encode([
    'http' => $api->getLastStatusCode(),
    'status' => $results['status'] ?? null,
    'reportingStatus' => $response['reportingStatus'] ?? null,
    'errors' => $codes($results['errorMessages'] ?? []),
    'warnings' => $codes($results['warningMessages'] ?? []),
    'other' => $results === [] ? $response : null,
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), PHP_EOL;
